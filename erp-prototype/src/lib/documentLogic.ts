import { DOC_META, FIELD_LABELS } from '@/config/documentTypes'
import { fmtSeq, round2, todayISO, uid } from '@/lib/format'
import type {
  DocumentFormValues,
  DocumentHeader,
  DocumentItem,
  DocumentType,
  JournalEntry,
} from '@/types/erp'

/* ──────────────────────────── 即時欄位運算 ──────────────────────────── */

/** 小計 = 數量 × 單價 × (折扣率 / 100) */
export function calcSubtotal(it: Pick<DocumentItem, 'qty' | 'unitPrice' | 'discountRate'>) {
  const qty = Number(it.qty) || 0
  const price = Number(it.unitPrice) || 0
  const rate = Number(it.discountRate)
  return round2(qty * price * ((Number.isFinite(rate) ? rate : 100) / 100))
}

export const TAX_RATE = 0.05

export function calcTotals(items: Pick<DocumentItem, 'qty' | 'unitPrice' | 'discountRate' | 'inspectPassedQty' | 'inspectRejectedQty'>[]) {
  let qty = 0
  let passed = 0
  let rejected = 0
  let untaxed = 0
  for (const it of items) {
    qty += Number(it.qty) || 0
    passed += Number(it.inspectPassedQty) || 0
    rejected += Number(it.inspectRejectedQty) || 0
    untaxed += calcSubtotal(it)
  }
  untaxed = round2(untaxed)
  const tax = Math.round(untaxed * TAX_RATE)
  return { qty, passed, rejected, untaxed, tax, total: round2(untaxed + tax), lines: items.length }
}

export function newBlankItem(seqNo: number, deliveryDate = todayISO()): DocumentItem {
  return {
    id: uid('it'),
    seqNo,
    itemNo: '',
    itemName: '',
    unit: 'PCS',
    qty: 1,
    inspectPassedQty: 0,
    inspectRejectedQty: 0,
    unitPrice: 0,
    discountRate: 100,
    subtotal: 0,
    deliveryDate,
    isClosed: false,
    remarks: '',
  }
}

/** 重新編排項次並重算小計 */
export function normalizeItems(items: DocumentItem[]): DocumentItem[] {
  return items.map((it, i) => ({ ...it, seqNo: i + 1, subtotal: calcSubtotal(it) }))
}

/* ──────────────────────────── 單號 / 版本 ──────────────────────────── */

export function generateDocumentNo(type: DocumentType, docDate: string, existing: DocumentHeader[]) {
  const { prefix } = DOC_META[type]
  const ymd = docDate.replaceAll('-', '')
  const head = `${prefix}-${ymd}`
  const max = existing
    .filter((d) => d.documentNo.startsWith(head))
    .reduce((m, d) => Math.max(m, Number(d.documentNo.slice(head.length)) || 0), 0)
  return `${head}${String(max + 1).padStart(3, '0')}`
}

export const bumpVersion = (v: string) => `V${(Number(v.replace(/^V/, '')) || 1) + 1}`

/* ──────────────────────────── 前置單據拋轉 ──────────────────────────── */

/** 此來源單據是否可被拋轉到目標單據 */
export function canTransfer(source: DocumentHeader, target: DocumentType, all: DocumentHeader[]): boolean {
  if (!DOC_META[target].sourceTypes.includes(source.documentType)) return false
  if (target === 'INSPECTION') {
    // 進貨單須為「待驗收」且尚未開立驗收單
    return (
      source.status === 'PENDING_INSPECTION' &&
      !all.some((d) => d.documentType === 'INSPECTION' && d.sourceDocNo === source.documentNo)
    )
  }
  if (source.status !== 'APPROVED') return false
  return transferableItems(source, target).length > 0
}

/** 來源單據中可帶入的明細 */
export function transferableItems(source: DocumentHeader, target: DocumentType): DocumentItem[] {
  if (target === 'RETURN_NOTE') return source.items.filter((it) => !it.isClosed && it.inspectRejectedQty > 0)
  return source.items.filter((it) => !it.isClosed)
}

export interface TransferDraft {
  values: DocumentFormValues
  sourceDocId: string
  sourceItemIds: string[]
}

/** 依來源單據與勾選明細，產生目標單據的預設表單內容 */
export function buildTransferDraft(
  source: DocumentHeader,
  target: DocumentType,
  itemIds: string[],
  operator: string,
): TransferDraft {
  const crossModule = DOC_META[source.documentType].module !== DOC_META[target].module
  const picked = source.items.filter((it) => itemIds.includes(it.id))
  const items = normalizeItems(
    picked.map((it) => {
      const qty = target === 'RETURN_NOTE' ? it.inspectRejectedQty : it.qty
      const base: DocumentItem = {
        ...it,
        id: uid('it'),
        qty,
        isClosed: false,
        inspectPassedQty: 0,
        inspectRejectedQty: 0,
        remarks: `來源 ${source.documentNo}-${fmtSeq(it.seqNo)}`,
      }
      if (target === 'INSPECTION') base.inspectPassedQty = qty // 預設全數驗收，由驗收人員調整
      return base
    }),
  )
  return {
    sourceDocId: source.id,
    sourceItemIds: picked.map((i) => i.id),
    values: {
      docDate: todayISO(),
      // 銷售 → 採購 跨模組時，客戶需改為廠商，由使用者重新選擇
      partnerName: crossModule ? '' : source.partnerName,
      owner: crossModule ? operator : source.owner,
      sourceDocNo: source.documentNo,
      sourceDocType: source.documentType,
      items,
    },
  }
}

/* ──────────────────────────── 變更差異比對（日記簿） ──────────────────────────── */

type Change = NonNullable<JournalEntry['changes']>[number]

const ITEM_FIELDS: (keyof DocumentItem)[] = [
  'itemNo', 'itemName', 'unit', 'qty', 'inspectPassedQty', 'inspectRejectedQty',
  'unitPrice', 'discountRate', 'subtotal', 'deliveryDate', 'isClosed', 'remarks',
]

const show = (v: unknown) => {
  if (v === undefined || v === null || v === '') return '（空白）'
  if (typeof v === 'boolean') return v ? 'Y' : 'N'
  return String(v)
}

export function diffDocument(before: DocumentHeader, after: DocumentFormValues): Change[] {
  const changes: Change[] = []
  for (const f of ['docDate', 'partnerName', 'owner', 'sourceDocNo'] as const) {
    if ((before[f] ?? '') !== (after[f] ?? '')) {
      changes.push({ field: FIELD_LABELS[f], oldVal: show(before[f]), newVal: show(after[f]) })
    }
  }
  const oldMap = new Map(before.items.map((it) => [it.id, it]))
  const newIds = new Set(after.items.map((it) => it.id))
  for (const it of after.items) {
    const old = oldMap.get(it.id)
    const tag = `項次 ${fmtSeq(it.seqNo)}`
    if (!old) {
      changes.push({ field: `${tag} 新增`, oldVal: '—', newVal: `${it.itemNo} ${it.itemName} × ${it.qty}` })
      continue
    }
    for (const f of ITEM_FIELDS) {
      if (show(old[f]) !== show(it[f])) {
        changes.push({ field: `${tag} ${FIELD_LABELS[f] ?? f}`, oldVal: show(old[f]), newVal: show(it[f]) })
      }
    }
  }
  for (const old of before.items) {
    if (!newIds.has(old.id)) {
      changes.push({ field: `項次 ${fmtSeq(old.seqNo)} 刪除`, oldVal: `${old.itemNo} ${old.itemName} × ${old.qty}`, newVal: '—' })
    }
  }
  return changes
}

/* ──────────────────────────── 單據關聯鏈 ──────────────────────────── */

/** 往上追溯所有前置單據（由遠到近），往下列出所有後續單據 */
export function getDocumentChain(doc: DocumentHeader, all: DocumentHeader[]) {
  const ancestors: DocumentHeader[] = []
  let cur: DocumentHeader | undefined = doc
  const seen = new Set<string>([doc.id])
  while (cur?.sourceDocNo) {
    const parent = all.find((d) => d.documentNo === cur!.sourceDocNo)
    if (!parent || seen.has(parent.id)) break
    seen.add(parent.id)
    ancestors.unshift(parent)
    cur = parent
  }
  const descendants: { doc: DocumentHeader; depth: number }[] = []
  const walk = (d: DocumentHeader, depth: number) => {
    for (const c of all.filter((x) => x.sourceDocNo === d.documentNo)) {
      if (seen.has(c.id)) continue
      seen.add(c.id)
      descendants.push({ doc: c, depth })
      walk(c, depth + 1)
    }
  }
  walk(doc, 1)
  return { ancestors, descendants }
}

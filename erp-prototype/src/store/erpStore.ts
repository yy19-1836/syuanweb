import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { DOC_META } from '@/config/documentTypes'
import { buildSeed, USERS } from '@/data/mock'
import {
  bumpVersion,
  diffDocument,
  generateDocumentNo,
  normalizeItems,
} from '@/lib/documentLogic'
import { fmtQty, uid } from '@/lib/format'
import type {
  DocumentFormValues,
  DocumentHeader,
  DocumentType,
  JournalEntry,
} from '@/types/erp'

export interface TransferLink {
  sourceDocId: string
  sourceItemIds: string[]
}

type ActionResult = { ok: true; doc: DocumentHeader } | { ok: false; error: string }

interface ErpState {
  documents: DocumentHeader[]
  journals: JournalEntry[]
  currentUser: string

  setCurrentUser: (u: string) => void
  createDocument: (type: DocumentType, values: DocumentFormValues, transfer?: TransferLink) => ActionResult
  updateDocument: (id: string, values: DocumentFormValues) => ActionResult & { changed?: number }
  approveDocument: (id: string) => ActionResult
  deleteDocument: (id: string) => void
  resetDemo: () => void
}

const now = () => new Date().toISOString()

export const useErpStore = create<ErpState>()(
  persist(
    (set, get) => {
      /** 寫入日記簿（Audit Log） */
      const log = (e: Omit<JournalEntry, 'id' | 'timestamp' | 'operator'>): JournalEntry => ({
        id: uid('j'),
        timestamp: now(),
        operator: get().currentUser,
        ...e,
      })

      return {
        ...buildSeed(),
        currentUser: USERS[0],

        setCurrentUser: (u) => set({ currentUser: u }),

        createDocument: (type, values, transfer) => {
          const { documents } = get()
          const ts = now()
          const doc: DocumentHeader = {
            id: uid('doc'),
            documentNo: generateDocumentNo(type, values.docDate, documents),
            documentType: type,
            version: 'V1',
            docDate: values.docDate,
            partnerName: values.partnerName,
            owner: values.owner,
            sourceDocNo: values.sourceDocNo || undefined,
            sourceDocType: values.sourceDocNo ? values.sourceDocType : undefined,
            status: 'DRAFT',
            items: normalizeItems(values.items),
            createdAt: ts,
            updatedAt: ts,
          }
          const meta = DOC_META[type]
          const newJournals: JournalEntry[] = []
          let nextDocs = [...documents, doc]

          if (transfer) {
            const source = documents.find((d) => d.id === transfer.sourceDocId)
            if (!source) return { ok: false, error: '找不到前置來源單據' }
            newJournals.push(
              log({
                documentId: doc.id,
                actionType: 'CREATE',
                title: `由${DOC_META[source.documentType].label}拋轉建立`,
                description: `自前置單據 ${source.documentNo} 帶入 ${doc.items.length} 項明細。`,
                relatedDocNo: source.documentNo,
              }),
            )
            // 進貨單 → 驗收單：待驗收完成時才結案進貨單；其餘拋轉立即將來源明細結案
            const closeNow = type !== 'INSPECTION'
            let updatedSource = source
            if (closeNow) {
              const items = source.items.map((it) =>
                transfer.sourceItemIds.includes(it.id) ? { ...it, isClosed: true } : it,
              )
              const allClosed = items.every((it) => it.isClosed)
              updatedSource = { ...source, items, status: allClosed ? 'CLOSED' : source.status, updatedAt: ts }
              nextDocs = nextDocs.map((d) => (d.id === source.id ? updatedSource : d))
            }
            newJournals.push(
              log({
                documentId: source.id,
                actionType: 'TRANSFER',
                title: `拋轉至${meta.label}`,
                description: closeNow
                  ? `拋轉 ${transfer.sourceItemIds.length} 項明細${updatedSource.status === 'CLOSED' ? '，明細全數拋轉，單據自動結案。' : '，其餘明細保留待拋轉。'}`
                  : `已開立驗收單，待驗收完成後進貨單自動結案。`,
                relatedDocNo: doc.documentNo,
              }),
            )
          } else {
            newJournals.push(
              log({
                documentId: doc.id,
                actionType: 'CREATE',
                title: `建立${meta.label}`,
                description: `新增${meta.label} ${doc.documentNo}，共 ${doc.items.length} 項明細。`,
              }),
            )
          }

          set((s) => ({ documents: nextDocs, journals: [...s.journals, ...newJournals] }))
          return { ok: true, doc }
        },

        updateDocument: (id, values) => {
          const before = get().documents.find((d) => d.id === id)
          if (!before) return { ok: false, error: '單據不存在' }
          if (before.status === 'CLOSED') return { ok: false, error: '已結案單據不可修改' }

          const items = normalizeItems(values.items)
          const changes = diffDocument(before, { ...values, items })
          if (changes.length === 0) return { ok: true, doc: before, changed: 0 }

          // 已確認單據的修改視為「變更單」，版本號 +1
          const isRevision = before.status !== 'DRAFT'
          const version = isRevision ? bumpVersion(before.version) : before.version
          const after: DocumentHeader = {
            ...before,
            docDate: values.docDate,
            partnerName: values.partnerName,
            owner: values.owner,
            sourceDocNo: values.sourceDocNo || undefined,
            sourceDocType: values.sourceDocNo ? values.sourceDocType : undefined,
            items,
            version,
            updatedAt: now(),
          }
          const entry = log({
            documentId: id,
            actionType: 'REVISION',
            title: isRevision ? `單據變更 ${before.version} → ${version}` : '草稿修改',
            description: `共 ${changes.length} 個欄位異動。`,
            changes: isRevision ? [{ field: '版本', oldVal: before.version, newVal: version }, ...changes] : changes,
          })
          set((s) => ({
            documents: s.documents.map((d) => (d.id === id ? after : d)),
            journals: [...s.journals, entry],
          }))
          return { ok: true, doc: after, changed: changes.length }
        },

        approveDocument: (id) => {
          const { documents } = get()
          const doc = documents.find((d) => d.id === id)
          if (!doc) return { ok: false, error: '單據不存在' }
          if (doc.status !== 'DRAFT') return { ok: false, error: '僅「未確認」單據可執行確認' }

          const meta = DOC_META[doc.documentType]
          const ts = now()
          const entries: JournalEntry[] = []
          let nextDocs = documents
          let approved: DocumentHeader

          if (doc.documentType === 'INSPECTION') {
            // 驗收：無驗退的明細直接結案；有驗退者留待開立驗退單
            const items = doc.items.map((it) => ({ ...it, isClosed: it.inspectRejectedQty === 0 }))
            const passed = items.reduce((n, it) => n + it.inspectPassedQty, 0)
            const rejected = items.reduce((n, it) => n + it.inspectRejectedQty, 0)
            approved = {
              ...doc,
              items,
              status: items.every((it) => it.isClosed) ? 'CLOSED' : 'APPROVED',
              updatedAt: ts,
            }
            const summary = `驗收合格 ${fmtQty(passed)}、驗退 ${fmtQty(rejected)}。`
            entries.push(
              log({
                documentId: doc.id,
                actionType: 'INSPECT',
                title: '進貨驗收完成',
                description: rejected > 0 ? `${summary}驗退明細可拋轉退貨單。` : `${summary}全數合格，單據結案。`,
                changes: doc.items.map((it) => ({
                  field: `項次 ${String(it.seqNo).padStart(4, '0')} ${it.itemName}`,
                  oldVal: `進貨 ${fmtQty(it.qty)}`,
                  newVal: `驗收 ${fmtQty(it.inspectPassedQty)} / 驗退 ${fmtQty(it.inspectRejectedQty)}`,
                })),
              }),
            )
            // 回寫進貨單：結案
            const rn = documents.find((d) => d.documentNo === doc.sourceDocNo)
            if (rn) {
              nextDocs = nextDocs.map((d) =>
                d.id === rn.id
                  ? { ...d, status: 'CLOSED', items: d.items.map((it) => ({ ...it, isClosed: true })), updatedAt: ts }
                  : d,
              )
              entries.push(
                log({
                  documentId: rn.id,
                  actionType: 'INSPECT',
                  title: '驗收結果回寫',
                  description: `驗收單 ${doc.documentNo} 已確認：${summary}進貨單自動結案。`,
                  relatedDocNo: doc.documentNo,
                }),
              )
            }
          } else {
            approved = { ...doc, status: meta.approvedStatus, updatedAt: ts }
          }

          entries.push(
            log({
              documentId: doc.id,
              actionType: 'APPROVE',
              title: `${meta.label}確認`,
              description:
                approved.status === 'PENDING_INSPECTION'
                  ? `版本 ${doc.version} 已確認，貨品入待驗區，狀態轉為「待驗收」。`
                  : `版本 ${doc.version} 已確認。`,
            }),
          )
          nextDocs = nextDocs.map((d) => (d.id === id ? approved : d))
          set((s) => ({ documents: nextDocs, journals: [...s.journals, ...entries] }))
          return { ok: true, doc: approved }
        },

        deleteDocument: (id) =>
          set((s) => ({
            documents: s.documents.filter((d) => d.id !== id || d.status !== 'DRAFT'),
            journals: s.journals.filter((j) => j.documentId !== id),
          })),

        resetDemo: () => set({ ...buildSeed() }),
      }
    },
    { name: 'toward-erp-prototype', version: 1 },
  ),
)

/* ──────────────────────────── 介面狀態（不持久化） ──────────────────────────── */

export type EditorTarget =
  | { mode: 'list' }
  | { mode: 'edit'; docId: string }
  | { mode: 'new'; type: DocumentType; draft?: { values: DocumentFormValues; transfer: TransferLink } }

interface UiState {
  activeType: DocumentType
  view: EditorTarget
  journalDocId: string | null
  setActiveType: (t: DocumentType) => void
  openList: () => void
  openDoc: (doc: DocumentHeader) => void
  openNew: (type: DocumentType, draft?: { values: DocumentFormValues; transfer: TransferLink }) => void
  openJournal: (docId: string | null) => void
}

export const useUiStore = create<UiState>((set) => ({
  activeType: 'CUSTOMER_ORDER',
  view: { mode: 'list' },
  journalDocId: null,
  setActiveType: (t) => set({ activeType: t, view: { mode: 'list' } }),
  openList: () => set({ view: { mode: 'list' } }),
  openDoc: (doc) => set({ activeType: doc.documentType, view: { mode: 'edit', docId: doc.id } }),
  openNew: (type, draft) => set({ activeType: type, view: { mode: 'new', type, draft } }),
  openJournal: (docId) => set({ journalDocId: docId }),
}))

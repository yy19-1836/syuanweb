import { useCallback, useEffect, useMemo, useState } from 'react'
import { FormProvider, useForm, useWatch, type FieldErrors } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertCircle, ArrowLeft, ArrowRightLeft, CheckCheck, ClipboardCheck, FilePlus2, History,
  Link2, PencilLine, Save, Trash2, Undo2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { NativeSelect } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from '@/components/ui/toaster'
import { confirmAsync } from '@/components/ui/confirm'
import { DOC_META, getTargetTypes } from '@/config/documentTypes'
import { CUSTOMERS, USERS, VENDORS } from '@/data/mock'
import { calcTotals, canTransfer, newBlankItem, TAX_RATE } from '@/lib/documentLogic'
import { fmtDateTime, fmtMoney, fmtQty, todayISO } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useErpStore, useUiStore, type EditorTarget, type TransferLink } from '@/store/erpStore'
import { documentFormSchema, type DocumentFormValues, type DocumentHeader, type DocumentType } from '@/types/erp'
import { DocumentFlowStrip } from './DocumentList'
import { ItemsGrid } from './ItemsGrid'
import { StatusBadge } from './StatusBadge'
import { TransferDialog } from './TransferDialog'

type Target = Exclude<EditorTarget, { mode: 'list' }>

const toForm = (d: DocumentHeader): DocumentFormValues => ({
  docDate: d.docDate,
  partnerName: d.partnerName,
  owner: d.owner,
  sourceDocNo: d.sourceDocNo ?? '',
  sourceDocType: d.sourceDocType,
  items: d.items.map((it) => ({ ...it, remarks: it.remarks ?? '' })),
})

export function DocumentEditor({ target }: { target: Target }) {
  const doc = useErpStore((s) => (target.mode === 'edit' ? s.documents.find((d) => d.id === target.docId) : undefined))
  if (target.mode === 'edit' && !doc) return <p className="p-8 text-muted-foreground">單據不存在或已刪除。</p>
  const type = doc?.documentType ?? (target.mode === 'new' ? target.type : 'QUOTATION')
  // key：切換單據或版本時重建表單
  return (
    <EditorInner
      key={doc ? `${doc.id}-${doc.version}-${doc.status}` : `new-${type}-${target.mode === 'new' && target.draft ? target.draft.transfer.sourceDocId : ''}`}
      type={type}
      doc={doc}
      draft={target.mode === 'new' ? target.draft : undefined}
    />
  )
}

function EditorInner({
  type,
  doc,
  draft,
}: {
  type: DocumentType
  doc?: DocumentHeader
  draft?: { values: DocumentFormValues; transfer: TransferLink }
}) {
  const meta = DOC_META[type]
  const store = useErpStore()
  const { openList, openDoc, openNew, openJournal } = useUiStore()
  const isNew = !doc

  const [transfer, setTransfer] = useState<TransferLink | undefined>(draft?.transfer)
  const [revising, setRevising] = useState(false)
  const [pullOpen, setPullOpen] = useState(false)
  const [pushOpen, setPushOpen] = useState(false)

  const defaults = useMemo<DocumentFormValues>(
    () =>
      doc
        ? toForm(doc)
        : draft?.values ?? {
            docDate: todayISO(),
            partnerName: '',
            owner: store.currentUser,
            sourceDocNo: '',
            items: [newBlankItem(1)],
          },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )

  const form = useForm<DocumentFormValues>({
    resolver: zodResolver(documentFormSchema),
    defaultValues: defaults,
    mode: 'onSubmit',
    reValidateMode: 'onChange',
  })
  const { register, handleSubmit, reset, control, formState } = form
  const items = useWatch({ control, name: 'items' }) ?? []
  const sourceDocNo = useWatch({ control, name: 'sourceDocNo' })
  const totals = calcTotals(items)

  // 可編輯條件：新單據 / 未確認 / 已確認且進入變更模式
  const editable = isNew || doc.status === 'DRAFT' || (doc.status === 'APPROVED' && revising)
  const locked = !editable
  const partners = meta.partnerLabel === '客戶' ? CUSTOMERS : VENDORS
  const targets = doc ? getTargetTypes(doc.documentType).filter((t) => canTransfer(doc, t, store.documents)) : []

  const onSave = useCallback(
    (values: DocumentFormValues) => {
      if (isNew) {
        const r = store.createDocument(type, values, transfer)
        if (!r.ok) return toast.error('儲存失敗', r.error)
        toast.success(`${meta.label}已建立`, `單號 ${r.doc.documentNo}${transfer ? '（前置單據拋轉）' : ''}`)
        openDoc(r.doc)
      } else {
        const r = store.updateDocument(doc.id, values)
        if (!r.ok) return toast.error('儲存失敗', r.error)
        if (r.changed === 0) {
          toast.info('沒有任何異動')
          setRevising(false)
          return
        }
        toast.success(
          doc.status === 'DRAFT' ? '草稿已儲存' : `已產生變更版本 ${r.doc.version}`,
          `${r.changed} 個欄位異動已寫入日記簿`,
        )
        setRevising(false)
      }
    },
    [isNew, store, type, transfer, meta.label, openDoc, doc],
  )

  const onInvalid = (errs: FieldErrors<DocumentFormValues>) => {
    const n = flattenErrors(errs).length
    toast.error('欄位檢核未通過', `共 ${n} 項錯誤，請修正紅框欄位`)
  }

  const save = handleSubmit(onSave, onInvalid)

  // Ctrl+S 儲存
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        if (editable) save()
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [editable, save])

  const approve = () => {
    if (!doc) return
    if (formState.isDirty) return toast.error('請先儲存', '單據有未儲存的修改')
    const r = store.approveDocument(doc.id)
    if (!r.ok) return toast.error('確認失敗', r.error)
    toast.success(
      type === 'INSPECTION' ? '驗收完成' : `${meta.label}已確認`,
      r.doc.status === 'PENDING_INSPECTION' ? '狀態：待驗收，可拋轉進貨驗收單' : undefined,
    )
  }

  const leave = async () => {
    if (formState.isDirty && !(await confirmAsync('離開單據', '有尚未儲存的修改，確定離開？'))) return
    openList()
  }

  const errorList = flattenErrors(formState.errors)

  return (
    <FormProvider {...form}>
      {/* 沙盒 iframe 會攔截原生 submit，故儲存一律走按鈕 onClick / Ctrl+S */}
      <form onSubmit={(e) => e.preventDefault()} className="flex h-full flex-col">
        {/* ── 工具列 ── */}
        <div className="flex flex-wrap items-center gap-1 border-b bg-white px-3 py-1.5 shadow-sm">
          <Button type="button" variant="toolbar" size="sm" onClick={leave}>
            <ArrowLeft /> 列表
          </Button>
          <Sep />
          <Button type="button" variant="toolbar" size="sm" onClick={() => openNew(type)}>
            <FilePlus2 /> 新增
          </Button>
          <Button type="button" onClick={() => save()} variant={editable ? 'default' : 'toolbar'} size="sm" disabled={!editable}>
            <Save /> 儲存 <kbd className="ml-0.5 rounded bg-white/15 px-1 text-[10px]">Ctrl+S</kbd>
          </Button>
          {doc?.status === 'APPROVED' && !revising && (
            <Button type="button" variant="toolbar" size="sm" onClick={() => setRevising(true)}>
              <PencilLine className="text-amber-600" /> 變更
            </Button>
          )}
          {revising && (
            <Button
              type="button"
              variant="toolbar"
              size="sm"
              onClick={() => {
                reset(defaults)
                setRevising(false)
              }}
            >
              <Undo2 /> 放棄變更
            </Button>
          )}
          {doc?.status === 'DRAFT' && (
            <Button type="button" variant="toolbar" size="sm" onClick={approve}>
              {type === 'INSPECTION' ? <ClipboardCheck className="text-emerald-600" /> : <CheckCheck className="text-toward-blue" />}
              {type === 'INSPECTION' ? '驗收確認' : '確認'}
            </Button>
          )}
          <Sep />
          {isNew && meta.sourceTypes.length > 0 && (
            <Button type="button" variant="toolbar" size="sm" onClick={() => setPullOpen(true)}>
              <Link2 className="text-toward-blue" /> 前置單據帶入
            </Button>
          )}
          {doc && getTargetTypes(doc.documentType).length > 0 && (
            <Button
              type="button"
              variant="toolbar"
              size="sm"
              disabled={targets.length === 0 || revising}
              onClick={() => setPushOpen(true)}
              title={targets.length === 0 ? '需為已確認（進貨單為待驗收）且尚有未結案明細' : undefined}
            >
              <ArrowRightLeft className="text-toward-blue" /> 拋轉
            </Button>
          )}
          {doc && (
            <Button type="button" variant="toolbar" size="sm" onClick={() => openJournal(doc.id)}>
              <History className="text-toward-royal" /> 歷程 / 日記簿
            </Button>
          )}
          {doc?.status === 'DRAFT' && (
            <Button
              type="button"
              variant="toolbar"
              size="sm"
              className="ml-auto text-toward-red"
              onClick={async () => {
                if (!(await confirmAsync('刪除單據', `確定刪除 ${doc.documentNo}？`, true))) return
                store.deleteDocument(doc.id)
                toast.info('單據已刪除')
                openList()
              }}
            >
              <Trash2 /> 刪除
            </Button>
          )}
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto p-4">
          <DocumentFlowStrip active={type} />

          {/* ── 單頭 ── */}
          <section className="rounded-md border bg-white">
            <div className="flex flex-wrap items-center gap-3 border-b bg-gradient-to-r from-toward-mist to-white px-4 py-2.5">
              <div>
                <p className="text-[11px] text-muted-foreground">
                  {meta.label} · 單別 {meta.prefix}
                </p>
                <p className="font-mono text-[17px] font-bold text-toward-navy">
                  {doc?.documentNo ?? <span className="text-muted-foreground">（儲存後自動編號）</span>}
                </p>
              </div>
              <span className="rounded border border-toward-navy/20 bg-white px-1.5 font-mono text-[12px] text-toward-navy">
                {doc?.version ?? 'V1'}
              </span>
              {doc ? <StatusBadge status={doc.status} /> : <StatusBadge status="DRAFT" />}
              {revising && (
                <span className="rounded border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] text-amber-700">
                  變更中 → 儲存後產生 {`V${Number(doc!.version.slice(1)) + 1}`}
                </span>
              )}
              {transfer && isNew && (
                <span className="flex items-center gap-1 rounded border border-toward-cyan bg-toward-cyan/10 px-1.5 py-0.5 text-[11px] text-toward-royal">
                  <ArrowRightLeft className="size-3" /> 拋轉自 {sourceDocNo}
                </span>
              )}
              <div className="ml-auto grid grid-cols-3 gap-4 text-right">
                <Kpi label="未稅金額" value={fmtMoney(totals.untaxed)} />
                <Kpi label={`稅額 ${TAX_RATE * 100}%`} value={fmtMoney(totals.tax)} />
                <Kpi label="含稅總計" value={fmtMoney(totals.total)} strong />
              </div>
            </div>

            <fieldset disabled={locked} className="grid grid-cols-1 gap-x-6 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="單據日期" required error={formState.errors.docDate?.message}>
                <Input type="date" aria-invalid={!!formState.errors.docDate} {...register('docDate')} />
              </Field>
              <Field label={meta.partnerLabel} required error={formState.errors.partnerName?.message}>
                <NativeSelect aria-invalid={!!formState.errors.partnerName} {...register('partnerName')}>
                  <option value="">— 請選擇{meta.partnerLabel} —</option>
                  {partners.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label={meta.ownerLabel} required error={formState.errors.owner?.message}>
                <NativeSelect aria-invalid={!!formState.errors.owner} {...register('owner')}>
                  {USERS.map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="前置來源單號">
                <div className="flex gap-1">
                  <Input readOnly value={sourceDocNo || ''} placeholder="（無）" className="font-mono" tabIndex={-1} />
                  {doc?.sourceDocNo && (
                    <Button
                      type="button"
                      size="icon"
                      variant="outline"
                      title="開啟來源單據"
                      onClick={() => {
                        const src = store.documents.find((d) => d.documentNo === doc.sourceDocNo)
                        if (src) openDoc(src)
                      }}
                    >
                      <Link2 className="text-toward-blue" />
                    </Button>
                  )}
                </div>
              </Field>
            </fieldset>
          </section>

          {/* ── 單身 / 其他資訊 ── */}
          <Tabs defaultValue="items" className="rounded-md border bg-white">
            <TabsList className="bg-muted/40 pt-1">
              <TabsTrigger value="items">
                單身明細 <span className="num rounded-full bg-toward-navy/10 px-1.5 text-[10px]">{items.length}</span>
              </TabsTrigger>
              <TabsTrigger value="summary">金額彙總</TabsTrigger>
              <TabsTrigger value="info">其他資訊</TabsTrigger>
              {locked && (
                <span className="mb-1.5 ml-auto text-[11px] text-muted-foreground">
                  {doc?.status === 'APPROVED' ? '已確認單據為唯讀，點選「變更」以修改並產生新版本' : '此狀態下單據為唯讀'}
                </span>
              )}
            </TabsList>
            <TabsContent value="items">
              <fieldset disabled={locked} className="min-w-0">
                <ItemsGrid type={type} locked={locked} />
              </fieldset>
              {errorList.length > 0 && (
                <div className="m-3 rounded-md border border-toward-red/30 bg-toward-red/5 p-3 text-[12px] text-toward-red">
                  <p className="mb-1 flex items-center gap-1 font-semibold">
                    <AlertCircle className="size-3.5" /> 檢核錯誤（{errorList.length}）
                  </p>
                  <ul className="list-disc space-y-0.5 pl-5">
                    {errorList.slice(0, 8).map((e) => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </TabsContent>
            <TabsContent value="summary" className="p-4">
              <div className="grid max-w-xl grid-cols-2 gap-x-8 gap-y-2 text-[13px]">
                <Row k="明細筆數" v={`${totals.lines} 筆`} />
                <Row k={`${meta.qtyLabel}合計`} v={fmtQty(totals.qty)} />
                {meta.showInspection && (
                  <>
                    <Row k="驗收數量合計" v={fmtQty(totals.passed)} />
                    <Row k="驗退數量合計" v={fmtQty(totals.rejected)} tone="red" />
                  </>
                )}
                <Row k="未稅金額" v={fmtMoney(totals.untaxed)} />
                <Row k={`營業稅 (${TAX_RATE * 100}%)`} v={fmtMoney(totals.tax)} />
                <Row k="含稅總計" v={fmtMoney(totals.total)} tone="brand" />
              </div>
            </TabsContent>
            <TabsContent value="info" className="p-4">
              <div className="grid max-w-xl grid-cols-2 gap-x-8 gap-y-2 text-[13px]">
                <Row k="單據類型" v={`${meta.label}（${type}）`} />
                <Row k="版本號" v={doc?.version ?? 'V1'} />
                <Row k="來源單據類型" v={doc?.sourceDocType ? DOC_META[doc.sourceDocType].label : draft ? DOC_META[draft.values.sourceDocType!].label : '—'} />
                <Row k="建立時間" v={doc ? fmtDateTime(doc.createdAt) : '—'} />
                <Row k="最後異動" v={doc ? fmtDateTime(doc.updatedAt) : '—'} />
                <Row k="目前操作人員" v={store.currentUser} />
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </form>

      <TransferDialog
        open={pullOpen}
        onOpenChange={setPullOpen}
        targetType={type}
        onConfirm={(d) => {
          reset(d.values, { keepDefaultValues: true })
          setTransfer({ sourceDocId: d.sourceDocId, sourceItemIds: d.sourceItemIds })
          toast.success('已帶入前置單據', `${d.values.sourceDocNo}，共 ${d.values.items.length} 項明細`)
        }}
      />
      {doc && (
        <TransferDialog
          open={pushOpen}
          onOpenChange={setPushOpen}
          source={doc}
          onConfirm={(d, t) => openNew(t, { values: d.values, transfer: d })}
        />
      )}
    </FormProvider>
  )
}

/* ──────────────────────────── 小元件 ──────────────────────────── */

const Sep = () => <span className="mx-1 h-5 w-px bg-border" />

function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label>
        {label}
        {required && <span className="text-toward-red">*</span>}
      </Label>
      {children}
      {error && <p className="text-[11px] text-toward-red">{error}</p>}
    </div>
  )
}

function Kpi({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div>
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={cn('num font-bold', strong ? 'text-[17px] text-toward-blue' : 'text-[14px] text-toward-navy')}>{value}</p>
    </div>
  )
}

function Row({ k, v, tone }: { k: string; v: string; tone?: 'red' | 'brand' }) {
  return (
    <>
      <span className="text-muted-foreground">{k}</span>
      <span
        className={cn(
          'num text-right font-medium',
          tone === 'red' && 'text-toward-red',
          tone === 'brand' && 'text-[15px] font-bold text-toward-blue',
        )}
      >
        {v}
      </span>
    </>
  )
}

/** 將巢狀錯誤攤平成可讀清單 */
function flattenErrors(errs: FieldErrors<DocumentFormValues>): string[] {
  const out: string[] = []
  if (errs.docDate?.message) out.push(`單據日期：${errs.docDate.message}`)
  if (errs.partnerName?.message) out.push(`單頭：${errs.partnerName.message}`)
  if (errs.owner?.message) out.push(`單頭：${errs.owner.message}`)
  if (errs.items?.message) out.push(errs.items.message)
  if (errs.items?.root?.message) out.push(errs.items.root.message)
  if (Array.isArray(errs.items)) {
    errs.items.forEach((row, i) => {
      if (!row) return
      for (const v of Object.values(row) as { message?: string }[]) {
        if (v?.message) out.push(`項次 ${String(i + 1).padStart(4, '0')}：${v.message}`)
      }
    })
  }
  return out
}

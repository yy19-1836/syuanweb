import { useEffect, useMemo, useState } from 'react'
import { ArrowRight, Inbox, PackageCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DOC_META, getTargetTypes } from '@/config/documentTypes'
import { buildTransferDraft, canTransfer, transferableItems, type TransferDraft } from '@/lib/documentLogic'
import { fmtMoney, fmtQty, fmtSeq } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useErpStore } from '@/store/erpStore'
import type { DocumentHeader, DocumentType } from '@/types/erp'
import { StatusBadge } from './StatusBadge'

interface Props {
  open: boolean
  onOpenChange: (o: boolean) => void
  /** 「拉」模式：目前要新增的單據類型，從前置單據帶入 */
  targetType?: DocumentType
  /** 「推」模式：由這張單據拋轉到後續單據 */
  source?: DocumentHeader
  onConfirm: (draft: TransferDraft, target: DocumentType) => void
}

/**
 * 前置單據拋轉帶入視窗
 * - 拉 (pull)：在新增單據時，選擇前置單據並勾選要帶入的明細
 * - 推 (push)：在已確認單據上，選擇要拋轉的後續單據類型
 */
export function TransferDialog({ open, onOpenChange, targetType, source, onConfirm }: Props) {
  const documents = useErpStore((s) => s.documents)
  const currentUser = useErpStore((s) => s.currentUser)
  const mode = source ? 'push' : 'pull'

  const targetOptions = useMemo(
    () => (source ? getTargetTypes(source.documentType) : targetType ? [targetType] : []),
    [source, targetType],
  )
  const [target, setTarget] = useState<DocumentType | undefined>(targetOptions[0])
  const sourceTypeOptions = target ? DOC_META[target].sourceTypes : []
  const [sourceType, setSourceType] = useState<DocumentType | undefined>(sourceTypeOptions[0])
  const [sourceId, setSourceId] = useState<string | undefined>(source?.id)
  const [picked, setPicked] = useState<string[]>([])

  // 開啟時重設
  useEffect(() => {
    if (!open) return
    const t = targetOptions[0]
    setTarget(t)
    setSourceType(t ? DOC_META[t].sourceTypes[0] : undefined)
    setSourceId(source?.id)
  }, [open, source, targetOptions])

  const candidates = useMemo(() => {
    if (mode === 'push' || !target || !sourceType) return []
    return documents
      .filter((d) => d.documentType === sourceType && canTransfer(d, target, documents))
      .sort((a, b) => b.documentNo.localeCompare(a.documentNo))
  }, [mode, documents, target, sourceType])

  const srcDoc = source ?? documents.find((d) => d.id === sourceId)
  const items = srcDoc && target ? transferableItems(srcDoc, target) : []
  const blocked = !!(srcDoc && target && !canTransfer(srcDoc, target, documents))

  // 切換來源或目標時預設全選
  useEffect(() => {
    setPicked(items.map((i) => i.id))
  }, [srcDoc?.id, target, open]) // items 由這三者決定

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  const allPicked = items.length > 0 && picked.length === items.length

  const confirm = () => {
    if (!srcDoc || !target || picked.length === 0) return
    onConfirm(buildTransferDraft(srcDoc, target, picked, currentUser), target)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl gap-0 p-0">
        <DialogHeader>
          <DialogTitle>{mode === 'pull' ? `前置單據拋轉帶入 → ${target ? DOC_META[target].label : ''}` : `單據拋轉 ${source?.documentNo}`}</DialogTitle>
          <DialogDescription>
            {mode === 'pull'
              ? '選擇已確認的前置單據並勾選明細，系統將自動帶入單頭與單身資料。'
              : '選擇要產生的後續單據類型與明細，確認後開啟新單據供您檢查並儲存。'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-[420px] grid-cols-[280px_1fr] overflow-hidden">
          {/* 左：選擇來源 / 目標 */}
          <aside className="flex flex-col overflow-y-auto border-r bg-muted/30">
            {mode === 'push' ? (
              <>
                <p className="px-4 pt-3 pb-2 text-[11px] font-semibold text-muted-foreground">拋轉至</p>
                {targetOptions.map((t) => {
                  const ok = source ? canTransfer(source, t, documents) : false
                  return (
                    <button
                      key={t}
                      disabled={!ok}
                      onClick={() => setTarget(t)}
                      className={cn(
                        'mx-2 mb-1 flex items-center gap-2 rounded-md border px-3 py-2 text-left text-[13px] disabled:cursor-not-allowed disabled:opacity-45',
                        t === target ? 'border-toward-blue bg-white font-semibold text-toward-navy shadow-sm' : 'border-transparent hover:bg-white',
                      )}
                    >
                      <span className="font-mono text-[10px] text-muted-foreground">{DOC_META[t].prefix}</span>
                      {DOC_META[t].label}
                      {!ok && <span className="ml-auto text-[10px]">不可拋轉</span>}
                    </button>
                  )
                })}
              </>
            ) : (
              <>
                {sourceTypeOptions.length > 1 && (
                  <div className="flex gap-1 p-2">
                    {sourceTypeOptions.map((t) => (
                      <button
                        key={t}
                        onClick={() => {
                          setSourceType(t)
                          setSourceId(undefined)
                        }}
                        className={cn(
                          'flex-1 rounded px-2 py-1 text-[12px]',
                          t === sourceType ? 'bg-toward-navy text-white' : 'bg-white text-toward-navy hover:bg-toward-mist',
                        )}
                      >
                        {DOC_META[t].label}
                      </button>
                    ))}
                  </div>
                )}
                <p className="px-4 pt-2 pb-1 text-[11px] font-semibold text-muted-foreground">
                  可拋轉的{sourceType ? DOC_META[sourceType].label : ''}（{candidates.length}）
                </p>
                {candidates.length === 0 && (
                  <div className="flex flex-col items-center gap-2 px-4 py-10 text-center text-[12px] text-muted-foreground">
                    <Inbox className="size-8 text-toward-navy/30" />
                    目前沒有可拋轉的前置單據
                    <span className="text-[11px]">（需為已確認且尚有未結案明細{target === 'INSPECTION' ? '；進貨單需為待驗收' : ''}）</span>
                  </div>
                )}
                {candidates.map((d) => (
                  <button
                    key={d.id}
                    onClick={() => setSourceId(d.id)}
                    className={cn(
                      'mx-2 mb-1 rounded-md border px-3 py-2 text-left',
                      d.id === sourceId ? 'border-toward-blue bg-white shadow-sm' : 'border-transparent hover:bg-white',
                    )}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[12px] font-semibold text-toward-blue">{d.documentNo}</span>
                      <StatusBadge status={d.status} className="ml-auto" />
                    </div>
                    <p className="mt-0.5 text-[12px]">
                      {d.partnerName} · {d.docDate}
                    </p>
                  </button>
                ))}
              </>
            )}
          </aside>

          {/* 右：明細勾選 */}
          <section className="flex min-w-0 flex-col overflow-hidden">
            {srcDoc ? (
              <>
                <div className="flex items-center gap-3 border-b px-4 py-2.5">
                  <div>
                    <p className="text-[11px] text-muted-foreground">{DOC_META[srcDoc.documentType].label}</p>
                    <p className="font-mono text-[14px] font-semibold text-toward-navy">
                      {srcDoc.documentNo} <span className="text-[11px] text-muted-foreground">{srcDoc.version}</span>
                    </p>
                  </div>
                  <ArrowRight className="size-4 text-toward-cyan" />
                  <p className="text-[13px] font-semibold text-toward-blue">{target ? DOC_META[target].label : '—'}</p>
                  <span className="ml-auto text-[12px] text-muted-foreground">{srcDoc.partnerName}</span>
                </div>
                {blocked ? (
                  <p className="p-6 text-center text-[13px] text-toward-red">此單據目前不可拋轉至{target ? DOC_META[target].label : ''}。</p>
                ) : (
                  <div className="flex-1 overflow-auto">
                    <Table>
                      <TableHeader className="sticky top-0 bg-toward-mist">
                        <TableRow className="hover:bg-transparent">
                          <TableHead className="w-8">
                            <input
                              type="checkbox"
                              checked={allPicked}
                              onChange={() => setPicked(allPicked ? [] : items.map((i) => i.id))}
                              className="accent-toward-blue"
                              aria-label="全選"
                            />
                          </TableHead>
                          <TableHead>項次</TableHead>
                          <TableHead>品號</TableHead>
                          <TableHead>品名規格</TableHead>
                          <TableHead className="text-right">{target === 'RETURN_NOTE' ? '驗退數量' : '數量'}</TableHead>
                          <TableHead>單位</TableHead>
                          <TableHead className="text-right">單價</TableHead>
                          <TableHead className="text-right">小計</TableHead>
                          <TableHead>預交日</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {items.map((it) => (
                          <TableRow key={it.id} className="cursor-pointer" data-state={picked.includes(it.id) ? 'selected' : undefined} onClick={() => toggle(it.id)}>
                            <TableCell>
                              <input type="checkbox" readOnly checked={picked.includes(it.id)} className="accent-toward-blue" />
                            </TableCell>
                            <TableCell className="font-mono">{fmtSeq(it.seqNo)}</TableCell>
                            <TableCell className="font-mono">{it.itemNo}</TableCell>
                            <TableCell>{it.itemName}</TableCell>
                            <TableCell className="num text-right">{fmtQty(target === 'RETURN_NOTE' ? it.inspectRejectedQty : it.qty)}</TableCell>
                            <TableCell>{it.unit}</TableCell>
                            <TableCell className="num text-right">{fmtMoney(it.unitPrice)}</TableCell>
                            <TableCell className="num text-right">{fmtMoney(it.subtotal)}</TableCell>
                            <TableCell className="num">{it.deliveryDate}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-muted-foreground">
                <PackageCheck className="size-10 text-toward-navy/25" />
                <p className="text-[13px]">請於左側選擇前置單據</p>
              </div>
            )}
          </section>
        </div>

        <DialogFooter className="items-center">
          <span className="mr-auto text-[12px] text-muted-foreground">
            已選 <b className="text-toward-blue">{picked.length}</b> / {items.length} 項明細
          </span>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            取消
          </Button>
          <Button variant="brand" disabled={!srcDoc || !target || picked.length === 0 || blocked} onClick={confirm}>
            <ArrowRight /> 確認帶入
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import { useMemo, useState } from 'react'
import { ArrowRightLeft, ChevronRight, FilePlus2, History, Search } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { DOC_META, STATUS_META } from '@/config/documentTypes'
import { calcTotals } from '@/lib/documentLogic'
import { fmtDateTime, fmtMoney } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useErpStore, useUiStore } from '@/store/erpStore'
import { DOCUMENT_STATUSES, type DocumentStatus, type DocumentType } from '@/types/erp'
import { StatusBadge } from './StatusBadge'
import { TransferDialog } from './TransferDialog'

const FLOW: DocumentType[] = [
  'QUOTATION', 'CONTRACT_ORDER', 'CUSTOMER_ORDER', 'REQUISITION',
  'PURCHASE_ORDER', 'RECEIVING_NOTE', 'INSPECTION', 'RETURN_NOTE',
]

/** 單據流程導覽列：顯示整條「銷售 → 採購 → 進貨 → 驗收」作業鏈 */
export function DocumentFlowStrip({ active }: { active: DocumentType }) {
  const setActiveType = useUiStore((s) => s.setActiveType)
  return (
    <div className="flex items-center gap-0.5 overflow-x-auto rounded-md border bg-white px-2 py-1.5">
      {FLOW.map((t, i) => (
        <div key={t} className="flex items-center">
          <button
            onClick={() => setActiveType(t)}
            className={cn(
              'rounded px-2 py-1 text-[12px] whitespace-nowrap transition-colors',
              t === active ? 'bg-toward-blue font-semibold text-white' : 'text-toward-navy hover:bg-toward-mist',
            )}
          >
            {DOC_META[t].label}
          </button>
          {i < FLOW.length - 1 && <ChevronRight className="size-3.5 text-toward-cyan" />}
        </div>
      ))}
    </div>
  )
}

export function DocumentList({ type }: { type: DocumentType }) {
  const meta = DOC_META[type]
  const documents = useErpStore((s) => s.documents)
  const { openDoc, openNew, openJournal } = useUiStore()
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<DocumentStatus | 'ALL'>('ALL')
  const [pullOpen, setPullOpen] = useState(false)

  const ofType = useMemo(() => documents.filter((d) => d.documentType === type), [documents, type])
  const rows = useMemo(() => {
    const kw = q.trim().toLowerCase()
    return ofType
      .filter((d) => status === 'ALL' || d.status === status)
      .filter(
        (d) =>
          !kw ||
          [d.documentNo, d.partnerName, d.owner, d.sourceDocNo ?? '', ...d.items.map((i) => `${i.itemNo} ${i.itemName}`)]
            .join(' ')
            .toLowerCase()
            .includes(kw),
      )
      .sort((a, b) => b.documentNo.localeCompare(a.documentNo))
  }, [ofType, q, status])

  const statuses = DOCUMENT_STATUSES.filter((s) => s !== 'PENDING_INSPECTION' || type === 'RECEIVING_NOTE')

  return (
    <div className="flex flex-col gap-3 p-4">
      <DocumentFlowStrip active={type} />

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <p className="font-mono text-[11px] text-muted-foreground">單別 {meta.prefix}</p>
          <h1 className="text-xl font-bold text-toward-navy">{meta.label}維護作業</h1>
        </div>
        <div className="ml-auto flex gap-2">
          {meta.sourceTypes.length > 0 && (
            <Button variant="outline" onClick={() => setPullOpen(true)}>
              <ArrowRightLeft className="text-toward-blue" /> 由前置單據拋轉新增
            </Button>
          )}
          <Button onClick={() => openNew(type)}>
            <FilePlus2 /> 新增{meta.label}
          </Button>
        </div>
      </div>

      {/* 狀態統計卡 */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
        {(['ALL', ...statuses] as const).map((s) => {
          const count = s === 'ALL' ? ofType.length : ofType.filter((d) => d.status === s).length
          const active = status === s
          return (
            <button
              key={s}
              onClick={() => setStatus(s)}
              className={cn(
                'rounded-md border bg-white px-3 py-2 text-left transition-colors',
                active ? 'border-toward-blue ring-1 ring-toward-blue' : 'hover:border-toward-navy/30',
              )}
            >
              <p className="text-[11px] text-muted-foreground">{s === 'ALL' ? '全部單據' : STATUS_META[s].label}</p>
              <p className={cn('num text-lg font-bold', active ? 'text-toward-blue' : 'text-toward-navy')}>{count}</p>
            </button>
          )
        })}
      </div>

      <div className="rounded-md border bg-white">
        <div className="flex items-center gap-2 border-b px-3 py-2">
          <div className="relative w-72">
            <Search className="absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="搜尋單號、客戶/廠商、品號、品名…" className="pl-7" />
          </div>
          <span className="ml-auto text-[12px] text-muted-foreground">共 {rows.length} 筆</span>
        </div>
        <Table>
          <TableHeader className="bg-toward-mist">
            <TableRow className="hover:bg-transparent">
              <TableHead>單號</TableHead>
              <TableHead>版本</TableHead>
              <TableHead>單據日期</TableHead>
              <TableHead>{meta.partnerLabel}</TableHead>
              <TableHead>{meta.ownerLabel}</TableHead>
              <TableHead>前置來源單號</TableHead>
              <TableHead className="text-right">項數</TableHead>
              <TableHead className="text-right">未稅金額</TableHead>
              <TableHead>狀態</TableHead>
              <TableHead>最後異動</TableHead>
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={11} className="py-10 text-center text-muted-foreground">
                  查無資料。可點右上角「新增{meta.label}」{meta.sourceTypes.length > 0 && '或「由前置單據拋轉新增」'}。
                </TableCell>
              </TableRow>
            )}
            {rows.map((d) => (
              <TableRow key={d.id} className="cursor-pointer" onClick={() => openDoc(d)}>
                <TableCell className="font-mono font-medium text-toward-blue">{d.documentNo}</TableCell>
                <TableCell>
                  <span className="rounded bg-muted px-1 font-mono text-[11px]">{d.version}</span>
                </TableCell>
                <TableCell className="num">{d.docDate}</TableCell>
                <TableCell>{d.partnerName}</TableCell>
                <TableCell>{d.owner}</TableCell>
                <TableCell className="font-mono text-[12px] text-muted-foreground">{d.sourceDocNo ?? '—'}</TableCell>
                <TableCell className="num text-right">{d.items.length}</TableCell>
                <TableCell className="num text-right font-medium">{fmtMoney(calcTotals(d.items).untaxed)}</TableCell>
                <TableCell>
                  <StatusBadge status={d.status} />
                </TableCell>
                <TableCell className="num text-[12px] text-muted-foreground">{fmtDateTime(d.updatedAt)}</TableCell>
                <TableCell>
                  <Button
                    size="icon-sm"
                    variant="ghost"
                    title="單據歷程"
                    onClick={(e) => {
                      e.stopPropagation()
                      openJournal(d.id)
                    }}
                  >
                    <History className="text-toward-royal" />
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <TransferDialog
        open={pullOpen}
        onOpenChange={setPullOpen}
        targetType={type}
        onConfirm={(draft, target) => openNew(target, { values: draft.values, transfer: draft })}
      />
    </div>
  )
}

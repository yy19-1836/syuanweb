import { useMemo, useState } from 'react'
import { ArrowRightLeft, CheckCheck, ClipboardCheck, FilePlus2, GitBranch, PencilLine, X } from 'lucide-react'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { DOC_META, JOURNAL_META } from '@/config/documentTypes'
import { getDocumentChain } from '@/lib/documentLogic'
import { fmtDateTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useErpStore, useUiStore } from '@/store/erpStore'
import type { DocumentHeader, JournalEntry } from '@/types/erp'
import { StatusBadge } from './StatusBadge'

const ACTION_ICON: Record<JournalEntry['actionType'], typeof FilePlus2> = {
  CREATE: FilePlus2,
  REVISION: PencilLine,
  TRANSFER: ArrowRightLeft,
  APPROVE: CheckCheck,
  INSPECT: ClipboardCheck,
}

type Filter = 'ALL' | JournalEntry['actionType']

/** 側邊單據歷程與變更日記簿（Journal Timeline Drawer） */
export function JournalDrawer() {
  const docId = useUiStore((s) => s.journalDocId)
  const openJournal = useUiStore((s) => s.openJournal)
  const openDoc = useUiStore((s) => s.openDoc)
  const documents = useErpStore((s) => s.documents)
  const journals = useErpStore((s) => s.journals)
  const [filter, setFilter] = useState<Filter>('ALL')

  const doc = documents.find((d) => d.id === docId)
  const entries = useMemo(
    () =>
      journals
        .filter((j) => j.documentId === docId)
        .sort((a, b) => b.timestamp.localeCompare(a.timestamp)),
    [journals, docId],
  )
  const shown = entries.filter((e) => filter === 'ALL' || e.actionType === filter)
  const chain = doc ? getDocumentChain(doc, documents) : { ancestors: [], descendants: [] }

  const jump = (d: DocumentHeader) => {
    openDoc(d)
    openJournal(d.id)
  }
  const jumpNo = (no?: string) => {
    const d = documents.find((x) => x.documentNo === no)
    if (d) jump(d)
  }

  const counts = entries.reduce<Record<string, number>>((m, e) => ((m[e.actionType] = (m[e.actionType] ?? 0) + 1), m), {})

  return (
    <Drawer direction="right" open={!!doc} onOpenChange={(o) => !o && openJournal(null)}>
      <DrawerContent className="data-[vaul-drawer-direction=right]:sm:max-w-[500px]">
        {doc && (
          <>
            {/* 標頭 */}
            <div className="relative bg-toward-navy px-5 pt-4 pb-4 text-white">
              <DrawerClose className="absolute top-3 right-3 rounded p-1 text-white/70 hover:bg-white/10 hover:text-white" aria-label="關閉">
                <X className="size-4" />
              </DrawerClose>
              <DrawerTitle className="text-[15px]">單據歷程與變更日記簿</DrawerTitle>
              <DrawerDescription className="text-[11px] text-white/60">Journal Timeline · 所有建立、變更、拋轉、確認、驗收紀錄</DrawerDescription>
              <div className="mt-3 flex items-center gap-2">
                <span className="font-mono text-[15px] font-semibold">{doc.documentNo}</span>
                <span className="rounded bg-white/15 px-1.5 font-mono text-[11px]">{doc.version}</span>
                <StatusBadge status={doc.status} className="border-white/30" />
              </div>
              <p className="mt-1 text-[12px] text-white/70">
                {DOC_META[doc.documentType].label} · {doc.partnerName} · {doc.owner}
              </p>
              <span className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-toward-blue via-toward-cyan to-toward-blue" />
            </div>

            <div className="flex-1 overflow-y-auto">
              {/* 單據關聯鏈 */}
              <section className="border-b px-5 py-4">
                <p className="mb-2 flex items-center gap-1.5 text-[12px] font-semibold text-toward-navy">
                  <GitBranch className="size-3.5" /> 單據關聯（前置 → 後續）
                </p>
                <ol className="relative ml-1.5 border-l-2 border-dashed border-toward-cyan/60">
                  {[...chain.ancestors.map((d) => ({ doc: d, depth: 0, self: false })), { doc, depth: 0, self: true }, ...chain.descendants.map((x) => ({ ...x, self: false }))].map(
                    ({ doc: d, depth, self }) => (
                      <li key={d.id} className="relative py-1 pl-4" style={{ marginLeft: depth > 1 ? (depth - 1) * 12 : 0 }}>
                        <span
                          className={cn(
                            'absolute top-1/2 -left-[7px] size-3 -translate-y-1/2 rounded-full border-2 border-white',
                            self ? 'bg-toward-blue ring-2 ring-toward-blue/30' : 'bg-toward-cyan',
                          )}
                        />
                        <button
                          disabled={self}
                          onClick={() => jump(d)}
                          className={cn(
                            'flex w-full items-center gap-2 rounded px-2 py-1 text-left text-[12px]',
                            self ? 'bg-toward-mist font-semibold' : 'hover:bg-muted',
                          )}
                        >
                          <span className="w-16 shrink-0 text-muted-foreground">{DOC_META[d.documentType].label}</span>
                          <span className={cn('font-mono', self ? 'text-toward-navy' : 'text-toward-blue')}>{d.documentNo}</span>
                          <span className="font-mono text-[10px] text-muted-foreground">{d.version}</span>
                          <StatusBadge status={d.status} className="ml-auto" />
                        </button>
                      </li>
                    ),
                  )}
                </ol>
              </section>

              {/* 篩選 */}
              <div className="sticky top-0 z-10 flex flex-wrap gap-1 border-b bg-white/95 px-5 py-2 backdrop-blur">
                {(['ALL', 'CREATE', 'REVISION', 'TRANSFER', 'APPROVE', 'INSPECT'] as const).map((f) => {
                  const c = f === 'ALL' ? entries.length : counts[f] ?? 0
                  if (f !== 'ALL' && c === 0) return null
                  return (
                    <button
                      key={f}
                      onClick={() => setFilter(f)}
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px]',
                        filter === f ? 'border-toward-navy bg-toward-navy text-white' : 'hover:bg-muted',
                      )}
                    >
                      {f === 'ALL' ? '全部' : JOURNAL_META[f].label} {c}
                    </button>
                  )
                })}
              </div>

              {/* 時間軸 */}
              <ol className="px-5 py-4">
                {shown.length === 0 && <p className="py-8 text-center text-[12px] text-muted-foreground">尚無紀錄</p>}
                {shown.map((e, i) => {
                  const m = JOURNAL_META[e.actionType]
                  const Icon = ACTION_ICON[e.actionType]
                  return (
                    <li key={e.id} className="relative flex gap-3 pb-5">
                      {i < shown.length - 1 && <span className="absolute top-7 bottom-0 left-[13px] w-px bg-border" />}
                      <span className={cn('relative z-[1] flex size-7 shrink-0 items-center justify-center rounded-full text-white shadow', m.dot)}>
                        <Icon className="size-3.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={cn('rounded border px-1.5 text-[10px] font-medium', m.chip)}>{m.label}</span>
                          <span className="text-[13px] font-semibold text-toward-ink">{e.title}</span>
                        </div>
                        <p className="num mt-0.5 text-[11px] text-muted-foreground">
                          {fmtDateTime(e.timestamp)} · {e.operator}
                        </p>
                        <p className="mt-1 text-[12px] leading-relaxed text-toward-ink/85">{e.description}</p>
                        {e.relatedDocNo && (
                          <button
                            onClick={() => jumpNo(e.relatedDocNo)}
                            className="mt-1 inline-flex items-center gap-1 rounded border border-toward-cyan bg-toward-cyan/10 px-1.5 py-0.5 font-mono text-[11px] text-toward-royal hover:bg-toward-cyan/25"
                          >
                            <ArrowRightLeft className="size-3" /> {e.relatedDocNo}
                          </button>
                        )}
                        {e.changes && e.changes.length > 0 && (
                          <table className="mt-2 w-full overflow-hidden rounded border text-[11px]">
                            <thead className="bg-muted/70 text-muted-foreground">
                              <tr>
                                <th className="px-2 py-1 text-left font-medium">欄位</th>
                                <th className="px-2 py-1 text-left font-medium">變更前</th>
                                <th className="px-2 py-1 text-left font-medium">變更後</th>
                              </tr>
                            </thead>
                            <tbody>
                              {e.changes.map((c, k) => (
                                <tr key={k} className="border-t">
                                  <td className="px-2 py-1 text-toward-navy">{c.field}</td>
                                  <td className="num px-2 py-1 text-toward-red line-through decoration-toward-red/40">{c.oldVal}</td>
                                  <td className="num px-2 py-1 font-medium text-emerald-700">{c.newVal}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ol>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  )
}

import { STATUS_META } from '@/config/documentTypes'
import { cn } from '@/lib/utils'
import type { DocumentStatus } from '@/types/erp'

export function StatusBadge({ status, className }: { status: DocumentStatus; className?: string }) {
  const m = STATUS_META[status]
  return (
    <span className={cn('inline-flex items-center rounded-sm border px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap', m.className, className)}>
      {m.label}
    </span>
  )
}

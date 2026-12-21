import { create } from 'zustand'
import { CheckCircle2, AlertTriangle, Info, X } from 'lucide-react'
import { cn } from '@/lib/utils'

type ToastKind = 'success' | 'error' | 'info'
interface Toast { id: number; kind: ToastKind; title: string; description?: string }

interface ToastState {
  toasts: Toast[]
  push: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
}

let n = 0
export const useToast = create<ToastState>((set, get) => ({
  toasts: [],
  push: (t) => {
    const id = ++n
    set((s) => ({ toasts: [...s.toasts, { ...t, id }] }))
    setTimeout(() => get().dismiss(id), 3800)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })),
}))

export const toast = {
  success: (title: string, description?: string) => useToast.getState().push({ kind: 'success', title, description }),
  error: (title: string, description?: string) => useToast.getState().push({ kind: 'error', title, description }),
  info: (title: string, description?: string) => useToast.getState().push({ kind: 'info', title, description }),
}

const ICON = { success: CheckCircle2, error: AlertTriangle, info: Info }
const TONE = {
  success: 'border-l-toward-blue',
  error: 'border-l-toward-red',
  info: 'border-l-toward-cyan',
}
const ICON_TONE = { success: 'text-toward-blue', error: 'text-toward-red', info: 'text-toward-royal' }

export function Toaster() {
  const { toasts, dismiss } = useToast()
  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[100] flex w-80 flex-col gap-2">
      {toasts.map((t) => {
        const Icon = ICON[t.kind]
        return (
          <div
            key={t.id}
            role="status"
            className={cn('pointer-events-auto flex gap-2.5 rounded-md border border-l-4 bg-white p-3 shadow-lg', TONE[t.kind])}
          >
            <Icon className={cn('mt-0.5 size-4 shrink-0', ICON_TONE[t.kind])} />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-toward-ink">{t.title}</p>
              {t.description && <p className="mt-0.5 text-xs text-muted-foreground">{t.description}</p>}
            </div>
            <button onClick={() => dismiss(t.id)} className="text-muted-foreground hover:text-toward-ink" aria-label="關閉">
              <X className="size-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}

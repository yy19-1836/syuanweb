import { create } from 'zustand'
import { Button } from './button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './dialog'

/** 頁內確認視窗（取代 window.confirm，沙盒 iframe 中 window.confirm 會被封鎖） */
interface ConfirmState {
  open: boolean
  title: string
  message: string
  danger: boolean
  resolve?: (ok: boolean) => void
  ask: (title: string, message: string, danger?: boolean) => Promise<boolean>
  close: (ok: boolean) => void
}

export const useConfirm = create<ConfirmState>((set, get) => ({
  open: false,
  title: '',
  message: '',
  danger: false,
  ask: (title, message, danger = false) =>
    new Promise<boolean>((resolve) => set({ open: true, title, message, danger, resolve })),
  close: (ok) => {
    get().resolve?.(ok)
    set({ open: false, resolve: undefined })
  },
}))

export const confirmAsync = (title: string, message: string, danger?: boolean) =>
  useConfirm.getState().ask(title, message, danger)

export function ConfirmHost() {
  const { open, title, message, danger, close } = useConfirm()
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close(false)}>
      <DialogContent className="max-w-sm gap-0 p-0">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className="sr-only">{message}</DialogDescription>
        </DialogHeader>
        <p className="px-5 py-4 text-[13px]">{message}</p>
        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>取消</Button>
          <Button variant={danger ? 'destructive' : 'default'} onClick={() => close(true)} autoFocus>確定</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

import type { ReactNode } from 'react'
import { FileStack, FileText, RotateCcw, ShoppingCart, UserRound } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NativeSelect } from '@/components/ui/select'
import { toast } from '@/components/ui/toaster'
import { confirmAsync } from '@/components/ui/confirm'
import { DOC_META, MODULES } from '@/config/documentTypes'
import { USERS } from '@/data/mock'
import { cn } from '@/lib/utils'
import { useErpStore, useUiStore } from '@/store/erpStore'

export function AppShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex h-full flex-col">
      <TopBar />
      <div className="flex min-h-0 flex-1">
        <Sidebar />
        <main className="min-w-0 flex-1 overflow-auto">{children}</main>
      </div>
    </div>
  )
}

function TopBar() {
  const currentUser = useErpStore((s) => s.currentUser)
  const setCurrentUser = useErpStore((s) => s.setCurrentUser)
  const resetDemo = useErpStore((s) => s.resetDemo)
  const openList = useUiStore((s) => s.openList)

  return (
    <header className="relative flex h-12 shrink-0 items-center gap-4 bg-toward-navy px-4 text-white">
      <span className="flex size-8 items-center justify-center rounded bg-toward-blue">
        <FileStack className="size-4.5 text-white" />
      </span>
      <div className="leading-tight">
        <p className="text-[14px] font-semibold tracking-wide">ERP 單據管理作業・原型</p>
        <p className="text-[10px] text-white/60">Master-Detail Document Center · 採用拓緯品牌色</p>
      </div>
      <span className="hidden rounded border border-toward-cyan/60 bg-toward-cyan/15 px-2 py-0.5 text-[11px] text-toward-cyan sm:inline">
        提案 Demo · 為拓緯科技設計 · 非官方系統 · 範例資料
      </span>
      <div className="ml-auto flex items-center gap-3">
        <label className="flex items-center gap-1.5 text-[12px]">
          <UserRound className="size-4 text-toward-cyan" />
          <NativeSelect
            value={currentUser}
            onChange={(e) => setCurrentUser(e.target.value)}
            className="h-7 w-40 border-white/20 bg-white/10 text-white [&>option]:text-toward-ink"
            aria-label="目前操作人員"
          >
            {USERS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </NativeSelect>
        </label>
        <Button
          size="sm"
          variant="ghost"
          className="text-white/80 hover:bg-white/10 hover:text-white"
          onClick={async () => {
            if (!(await confirmAsync('重置範例資料', '重置後將清除所有修改並還原範例資料，確定？', true))) return
            resetDemo()
            openList()
            toast.info('已還原範例資料')
          }}
        >
          <RotateCcw /> 重置範例
        </Button>
      </div>
      {/* 官網的青色強調線 */}
      <span className="absolute inset-x-0 bottom-0 h-[3px] bg-gradient-to-r from-toward-blue via-toward-cyan to-toward-blue" />
    </header>
  )
}

const MODULE_ICON = { SALES: FileText, PURCHASE: ShoppingCart }

function Sidebar() {
  const documents = useErpStore((s) => s.documents)
  const activeType = useUiStore((s) => s.activeType)
  const setActiveType = useUiStore((s) => s.setActiveType)

  return (
    <nav className="hidden w-52 shrink-0 flex-col border-r bg-white md:flex">
      {MODULES.map((m) => {
        const Icon = MODULE_ICON[m.key]
        return (
          <div key={m.key} className="py-2">
            <p className="flex items-center gap-1.5 px-4 pt-2 pb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              <Icon className="size-3.5" /> {m.label}
            </p>
            {m.types.map((t) => {
              const meta = DOC_META[t]
              const count = documents.filter((d) => d.documentType === t).length
              const open = documents.filter((d) => d.documentType === t && d.status !== 'CLOSED').length
              const active = t === activeType
              return (
                <button
                  key={t}
                  onClick={() => setActiveType(t)}
                  className={cn(
                    'group flex w-full items-center gap-2 border-l-[3px] px-4 py-1.5 text-left text-[13px] transition-colors',
                    active
                      ? 'border-toward-blue bg-toward-mist font-semibold text-toward-navy'
                      : 'border-transparent text-toward-ink/80 hover:bg-muted hover:text-toward-navy',
                  )}
                >
                  <span className="w-9 font-mono text-[10px] text-muted-foreground">{meta.prefix}</span>
                  <span className="flex-1 truncate">{meta.label}</span>
                  {count > 0 && (
                    <span
                      className={cn(
                        'num rounded-full px-1.5 text-[10px]',
                        open > 0 ? 'bg-toward-cyan/20 text-toward-royal' : 'bg-muted text-muted-foreground',
                      )}
                      title={`未結案 ${open} / 全部 ${count}`}
                    >
                      {open}/{count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        )
      })}
      <div className="mt-auto border-t p-3 text-[10px] leading-relaxed text-muted-foreground">
        原型版本 · 資料僅存於您的瀏覽器
        <br />
        快捷鍵：<kbd className="rounded border px-1">Ctrl</kbd>+<kbd className="rounded border px-1">S</kbd> 儲存
      </div>
    </nav>
  )
}

import { cn } from '@/lib/utils'

/** 以 CSS 重現拓緯 TOWARD 字標（藍底白字 + 灰色錯位陰影） */
export function TowardLogo({ className }: { className?: string }) {
  return (
    <span className={cn('relative inline-block select-none', className)} aria-label="TOWARD">
      <span className="absolute top-[3px] left-[3px] h-full w-full bg-[#c7c7c7]" aria-hidden />
      <span className="relative block bg-toward-blue px-2 py-[1px] text-[15px] leading-6 font-bold tracking-[0.12em] text-white">
        TOWARD
      </span>
    </span>
  )
}

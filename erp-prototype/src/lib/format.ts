const moneyFmt = new Intl.NumberFormat('zh-TW', { minimumFractionDigits: 0, maximumFractionDigits: 2 })
const qtyFmt = new Intl.NumberFormat('zh-TW', { maximumFractionDigits: 3 })

export const fmtMoney = (n: number) => moneyFmt.format(Number.isFinite(n) ? n : 0)
export const fmtQty = (n: number) => qtyFmt.format(Number.isFinite(n) ? n : 0)
export const fmtSeq = (n: number) => String(n).padStart(4, '0')

/** 四捨五入到小數 2 位（避免浮點誤差，例如 0.1 + 0.2） */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const todayISO = () => new Date().toISOString().slice(0, 10)

export function fmtDateTime(iso: string) {
  const d = new Date(iso)
  const p = (x: number) => String(x).padStart(2, '0')
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export const uid = (prefix = 'id') =>
  `${prefix}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

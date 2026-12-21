import { useEffect } from 'react'
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form'
import { CopyPlus, Lock, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DOC_META } from '@/config/documentTypes'
import { findCatalogItem, ITEM_CATALOG } from '@/data/mock'
import { calcSubtotal, newBlankItem } from '@/lib/documentLogic'
import { fmtMoney, fmtQty, fmtSeq, uid } from '@/lib/format'
import { cn } from '@/lib/utils'
import type { DocumentFormValues, DocumentType } from '@/types/erp'

interface Props {
  type: DocumentType
  locked: boolean
}

/** 單身明細格：即時運算小計、品號開窗自動帶入、驗收/驗退互算 */
export function ItemsGrid({ type, locked }: Props) {
  const meta = DOC_META[type]
  const { control, register, setValue, getValues, formState } = useFormContext<DocumentFormValues>()
  const { fields, append, remove, insert } = useFieldArray({ control, name: 'items', keyName: 'key' })
  const items = useWatch({ control, name: 'items' }) ?? []
  const errs = formState.errors.items

  // 即時同步小計欄位（qty × unitPrice × discountRate / 100）
  useEffect(() => {
    items.forEach((it, i) => {
      const sub = calcSubtotal(it)
      if (it.subtotal !== sub) setValue(`items.${i}.subtotal`, sub, { shouldDirty: false })
    })
  }, [items, setValue])

  const num = { valueAsNumber: true } as const
  const cellErr = (i: number, f: keyof DocumentFormValues['items'][number]) =>
    !!(Array.isArray(errs) && errs[i]?.[f])

  const onItemNo = (i: number, value: string) => {
    const hit = findCatalogItem(value)
    if (!hit) return
    setValue(`items.${i}.itemName`, hit.itemName, { shouldDirty: true, shouldValidate: formState.isSubmitted })
    setValue(`items.${i}.unit`, hit.unit, { shouldDirty: true })
    setValue(`items.${i}.unitPrice`, hit.unitPrice, { shouldDirty: true })
  }

  // 驗收 / 驗退互算：輸入其一，另一欄自動補足至進貨數量
  const onPassed = (i: number, passed: number) => {
    const qty = getValues(`items.${i}.qty`) || 0
    if (Number.isFinite(passed)) setValue(`items.${i}.inspectRejectedQty`, Math.max(0, qty - passed), { shouldValidate: true })
  }
  const onRejected = (i: number, rejected: number) => {
    const qty = getValues(`items.${i}.qty`) || 0
    if (Number.isFinite(rejected)) setValue(`items.${i}.inspectPassedQty`, Math.max(0, qty - rejected), { shouldValidate: true })
  }

  const lastDate = items.at(-1)?.deliveryDate
  const addRow = () => append(newBlankItem(fields.length + 1, lastDate))

  return (
    <div className="flex min-h-0 flex-col">
      <datalist id="item-catalog">
        {ITEM_CATALOG.map((c) => (
          <option key={c.itemNo} value={c.itemNo}>
            {c.itemName}
          </option>
        ))}
      </datalist>

      <div className="overflow-auto">
        <table className="w-full border-collapse text-[13px]">
          <thead className="sticky top-0 z-10">
            <tr className="bg-toward-navy text-white [&>th]:border-r [&>th]:border-white/15 [&>th]:px-1.5 [&>th]:py-1.5 [&>th]:text-left [&>th]:text-[12px] [&>th]:font-medium [&>th]:whitespace-nowrap">
              <th className="w-[62px]" />
              <th className="w-12">項次</th>
              <th className="min-w-[92px]">品號 *</th>
              <th className="min-w-[240px]">品名規格 *</th>
              <th className="min-w-[56px]">單位</th>
              <th className="min-w-[88px] text-right">{meta.qtyLabel} *</th>
              {meta.showInspection && (
                <>
                  <th className="min-w-[84px] bg-emerald-700/60 text-right">驗收數量</th>
                  <th className="min-w-[84px] bg-toward-red/60 text-right">驗退數量</th>
                </>
              )}
              <th className="min-w-[96px] text-right">單價</th>
              <th className="min-w-[72px] text-right" title="100 = 不打折；95 = 95 折">折扣率%</th>
              <th className="min-w-[110px] text-right">小計</th>
              <th className="min-w-[136px]">預交日期</th>
              <th className="w-12 text-center">結案</th>
              <th className="min-w-[200px]">備註</th>
            </tr>
          </thead>
          <tbody>
            {fields.map((f, i) => {
              const row = items[i] ?? f
              const sub = calcSubtotal(row)
              const closed = !!row.isClosed
              const over =
                meta.showInspection && (row.inspectPassedQty || 0) + (row.inspectRejectedQty || 0) > (row.qty || 0)
              return (
                <tr
                  key={f.key}
                  className={cn(
                    'group border-b [&>td]:border-r [&>td]:border-border/70 [&>td]:p-0',
                    i % 2 ? 'bg-white' : 'bg-toward-mist/40',
                    closed && 'bg-muted/70 text-muted-foreground',
                  )}
                >
                  <td className="px-1">
                    <div className={cn('flex gap-0.5', locked && 'invisible')}>
                      <button
                        type="button"
                        title="於下方插入一列"
                        onClick={() => insert(i + 1, newBlankItem(i + 2, row.deliveryDate))}
                        className="rounded p-1 text-toward-royal hover:bg-toward-cyan/20"
                      >
                        <Plus className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        title="複製此列"
                        onClick={() => insert(i + 1, { ...getValues(`items.${i}`), id: uid('it'), isClosed: false })}
                        className="rounded p-1 text-toward-royal hover:bg-toward-cyan/20"
                      >
                        <CopyPlus className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        title="刪除此列"
                        disabled={fields.length === 1}
                        onClick={() => remove(i)}
                        className="rounded p-1 text-toward-red hover:bg-toward-red/10 disabled:opacity-30"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </td>
                  <td className="px-1.5 font-mono text-[12px]">
                    <span className="flex items-center gap-1">
                      {fmtSeq(i + 1)}
                      {closed && <Lock className="size-3" />}
                    </span>
                  </td>
                  <td>
                    <input
                      list="item-catalog"
                      className="grid-input font-mono"
                      aria-invalid={cellErr(i, 'itemNo')}
                      {...register(`items.${i}.itemNo`, { onChange: (e) => onItemNo(i, e.target.value) })}
                    />
                  </td>
                  <td>
                    <input className="grid-input" aria-invalid={cellErr(i, 'itemName')} {...register(`items.${i}.itemName`)} />
                  </td>
                  <td>
                    <input className="grid-input" {...register(`items.${i}.unit`)} />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="any"
                      className="grid-input num text-right" aria-invalid={cellErr(i, 'qty')}
                      {...register(`items.${i}.qty`, num)}
                    />
                  </td>
                  {meta.showInspection && (
                    <>
                      <td className={cn(over && 'bg-toward-red/10')}>
                        <input
                          type="number"
                          step="any"
                          min={0}
                          className="grid-input num text-right font-semibold text-emerald-700"
                          {...register(`items.${i}.inspectPassedQty`, { ...num, onChange: (e) => onPassed(i, e.target.valueAsNumber) })}
                        />
                      </td>
                      <td className={cn(over && 'bg-toward-red/10')}>
                        <input
                          type="number"
                          step="any"
                          min={0}
                          className="grid-input num text-right font-semibold text-toward-red"
                          {...register(`items.${i}.inspectRejectedQty`, { ...num, onChange: (e) => onRejected(i, e.target.valueAsNumber) })}
                        />
                      </td>
                    </>
                  )}
                  <td>
                    <input
                      type="number"
                      step="any"
                      className="grid-input num text-right" aria-invalid={cellErr(i, 'unitPrice')}
                      {...register(`items.${i}.unitPrice`, num)}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      step="any"
                      min={0}
                      max={100}
                      className="grid-input num text-right" aria-invalid={cellErr(i, 'discountRate')}
                      {...register(`items.${i}.discountRate`, num)}
                    />
                  </td>
                  <td className="num bg-toward-cyan/[0.07] px-1.5 text-right font-semibold text-toward-navy">{fmtMoney(sub)}</td>
                  <td>
                    <input type="date" className="grid-input num" aria-invalid={cellErr(i, 'deliveryDate')} {...register(`items.${i}.deliveryDate`)} />
                  </td>
                  <td className="text-center">
                    <input type="checkbox" className="size-3.5 accent-toward-blue" {...register(`items.${i}.isClosed`)} />
                  </td>
                  <td>
                    <input className="grid-input" {...register(`items.${i}.remarks`)} />
                  </td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr className="border-b bg-toward-mist font-semibold text-toward-navy [&>td]:px-1.5 [&>td]:py-1.5">
              <td colSpan={5} className="text-right text-[12px]">合計</td>
              <td className="num text-right">{fmtQty(items.reduce((n, it) => n + (Number(it.qty) || 0), 0))}</td>
              {meta.showInspection && (
                <>
                  <td className="num text-right text-emerald-700">{fmtQty(items.reduce((n, it) => n + (Number(it.inspectPassedQty) || 0), 0))}</td>
                  <td className="num text-right text-toward-red">{fmtQty(items.reduce((n, it) => n + (Number(it.inspectRejectedQty) || 0), 0))}</td>
                </>
              )}
              <td colSpan={2} />
              <td className="num text-right">{fmtMoney(items.reduce((n, it) => n + calcSubtotal(it), 0))}</td>
              <td colSpan={3} />
            </tr>
          </tfoot>
        </table>
      </div>

      {!locked && (
        <div className="flex items-center gap-2 border-b px-2 py-1.5">
          <Button type="button" size="sm" variant="ghost" onClick={addRow} className="text-toward-blue">
            <Plus /> 新增明細列
          </Button>
          <span className="text-[11px] text-muted-foreground">
            品號可輸入或下拉選擇（例：91001、61002、31005），自動帶入品名、單位與單價。
          </span>
        </div>
      )}
    </div>
  )
}

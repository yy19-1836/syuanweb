import { z } from 'zod'

/* ──────────────────────────── 基本列舉 ──────────────────────────── */

export const DOCUMENT_TYPES = [
  'QUOTATION', // 報價單
  'CONTRACT_ORDER', // 合約訂單
  'CUSTOMER_ORDER', // 客戶訂單
  'REQUISITION', // 請購單
  'PURCHASE_ORDER', // 採購單
  'RECEIVING_NOTE', // 進貨單
  'INSPECTION', // 進貨驗收單
  'RETURN_NOTE', // 退貨單 / 驗退單
] as const

export const DOCUMENT_STATUSES = ['DRAFT', 'PENDING_INSPECTION', 'APPROVED', 'CLOSED'] as const

export const JOURNAL_ACTIONS = ['CREATE', 'REVISION', 'TRANSFER', 'APPROVE', 'INSPECT'] as const

export const documentTypeSchema = z.enum(DOCUMENT_TYPES)
export const documentStatusSchema = z.enum(DOCUMENT_STATUSES)
export const journalActionSchema = z.enum(JOURNAL_ACTIONS)

// 單據類型定義
export type DocumentType = z.infer<typeof documentTypeSchema>

// 單據狀態
export type DocumentStatus = z.infer<typeof documentStatusSchema>

/* ──────────────────────────── 介面（與規格一致） ──────────────────────────── */

// 單身明細項目
export interface DocumentItem {
  id: string
  seqNo: number // 項次 (如 001, 002)
  itemNo: string // 品號 (如 91001, 61002)
  itemName: string // 品名規格 (如 無人機, 相機)
  unit: string // 單位
  qty: number // 進貨/應交數量
  inspectPassedQty: number // 驗收數量
  inspectRejectedQty: number // 驗退數量
  unitPrice: number // 單價
  discountRate: number // 折扣率 (%)
  subtotal: number // 小計 (自動計算: qty * unitPrice * (discountRate/100))
  deliveryDate: string // 預交日期
  isClosed: boolean // 明細結案標誌
  remarks?: string // 備註
}

// 單頭資料
export interface DocumentHeader {
  id: string
  documentNo: string // 單號 (如 C221-20260417001)
  documentType: DocumentType
  version: string // 版本號 (如 V1, V2)
  docDate: string // 單據日期
  partnerName: string // 客戶/廠商名稱 (如 標桿公司, 日生公司)
  owner: string // 業務/採購人員
  sourceDocNo?: string // 前置來源單號
  sourceDocType?: DocumentType
  status: DocumentStatus
  items: DocumentItem[]
  createdAt: string
  updatedAt: string
}

// 單據歷程與變更日記簿條目 (Journal Audit Log)
export interface JournalEntry {
  id: string
  documentId: string
  timestamp: string
  actionType: 'CREATE' | 'REVISION' | 'TRANSFER' | 'APPROVE' | 'INSPECT'
  operator: string
  title: string
  description: string
  changes?: { field: string; oldVal: string; newVal: string }[]
  relatedDocNo?: string
}

/* ──────────────────────────── Zod Schemas ──────────────────────────── */

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日期格式須為 YYYY-MM-DD')

/** 單身明細 Schema（完整資料模型） */
export const documentItemSchema = z
  .object({
    id: z.string().min(1),
    seqNo: z.number().int().positive(),
    itemNo: z.string().trim().min(1, '品號必填').max(20, '品號最多 20 碼'),
    itemName: z.string().trim().min(1, '品名規格必填'),
    unit: z.string().trim().min(1, '單位必填'),
    qty: z.number({ error: '數量須為數字' }).positive('數量須大於 0'),
    inspectPassedQty: z.number().min(0, '驗收數量不可為負'),
    inspectRejectedQty: z.number().min(0, '驗退數量不可為負'),
    unitPrice: z.number({ error: '單價須為數字' }).min(0, '單價不可為負'),
    discountRate: z.number().min(0, '折扣率介於 0 ~ 100').max(100, '折扣率介於 0 ~ 100'),
    subtotal: z.number().min(0),
    deliveryDate: isoDate,
    isClosed: z.boolean(),
    remarks: z.string().max(200, '備註最多 200 字').optional(),
  })
  .superRefine((it, ctx) => {
    if (it.inspectPassedQty + it.inspectRejectedQty > it.qty) {
      ctx.addIssue({
        code: 'custom',
        path: ['inspectPassedQty'],
        message: '驗收 + 驗退數量不可超過進貨數量',
      })
    }
  }) satisfies z.ZodType<DocumentItem>

/** 單頭 Schema（完整資料模型） */
export const documentHeaderSchema = z.object({
  id: z.string().min(1),
  documentNo: z.string().regex(/^[A-Z]\d{3}-\d{11}$/, '單號格式錯誤，如 C221-20260417001'),
  documentType: documentTypeSchema,
  version: z.string().regex(/^V\d+$/, '版本號格式為 V1, V2…'),
  docDate: isoDate,
  partnerName: z.string().trim().min(1, '客戶/廠商必填'),
  owner: z.string().trim().min(1, '人員必填'),
  sourceDocNo: z.string().optional(),
  sourceDocType: documentTypeSchema.optional(),
  status: documentStatusSchema,
  items: z.array(documentItemSchema).min(1, '單身至少需要一筆明細'),
  createdAt: z.string(),
  updatedAt: z.string(),
}) satisfies z.ZodType<DocumentHeader>

/** 日記簿條目 Schema */
export const journalEntrySchema = z.object({
  id: z.string(),
  documentId: z.string(),
  timestamp: z.string(),
  actionType: journalActionSchema,
  operator: z.string(),
  title: z.string(),
  description: z.string(),
  changes: z.array(z.object({ field: z.string(), oldVal: z.string(), newVal: z.string() })).optional(),
  relatedDocNo: z.string().optional(),
}) satisfies z.ZodType<JournalEntry>

/**
 * 表單用 Schema：編輯畫面只處理使用者可輸入的欄位，
 * 系統欄位（單號、狀態、時間戳記）由 Store 負責。
 */
export const documentFormSchema = z.object({
  docDate: isoDate,
  partnerName: z.string().trim().min(1, '客戶/廠商必填'),
  owner: z.string().trim().min(1, '人員必填'),
  sourceDocNo: z.string().optional(),
  sourceDocType: documentTypeSchema.optional(),
  items: z.array(documentItemSchema).min(1, '單身至少需要一筆明細'),
})

export type DocumentFormValues = z.infer<typeof documentFormSchema>

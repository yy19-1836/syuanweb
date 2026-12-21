import type { DocumentStatus, DocumentType, JournalEntry } from '@/types/erp'

export type ModuleKey = 'SALES' | 'PURCHASE'

export interface DocumentTypeMeta {
  type: DocumentType
  label: string
  /** 單別代碼（鼎新 ERP 單別概念） */
  prefix: string
  module: ModuleKey
  partnerLabel: '客戶' | '廠商'
  ownerLabel: '業務人員' | '採購人員' | '驗收人員'
  qtyLabel: string
  /** 可從哪些前置單據拋轉帶入 */
  sourceTypes: DocumentType[]
  /** 是否顯示驗收 / 驗退欄位 */
  showInspection: boolean
  /** 核准後的狀態（進貨單核准後進入「待驗收」） */
  approvedStatus: DocumentStatus
}

export const DOC_META: Record<DocumentType, DocumentTypeMeta> = {
  QUOTATION: {
    type: 'QUOTATION', label: '報價單', prefix: 'A211', module: 'SALES',
    partnerLabel: '客戶', ownerLabel: '業務人員', qtyLabel: '報價數量',
    sourceTypes: [], showInspection: false, approvedStatus: 'APPROVED',
  },
  CONTRACT_ORDER: {
    type: 'CONTRACT_ORDER', label: '合約訂單', prefix: 'A215', module: 'SALES',
    partnerLabel: '客戶', ownerLabel: '業務人員', qtyLabel: '合約數量',
    sourceTypes: ['QUOTATION'], showInspection: false, approvedStatus: 'APPROVED',
  },
  CUSTOMER_ORDER: {
    type: 'CUSTOMER_ORDER', label: '客戶訂單', prefix: 'C221', module: 'SALES',
    partnerLabel: '客戶', ownerLabel: '業務人員', qtyLabel: '訂單數量',
    sourceTypes: ['QUOTATION', 'CONTRACT_ORDER'], showInspection: false, approvedStatus: 'APPROVED',
  },
  REQUISITION: {
    type: 'REQUISITION', label: '請購單', prefix: 'P311', module: 'PURCHASE',
    partnerLabel: '廠商', ownerLabel: '採購人員', qtyLabel: '請購數量',
    sourceTypes: ['CUSTOMER_ORDER'], showInspection: false, approvedStatus: 'APPROVED',
  },
  PURCHASE_ORDER: {
    type: 'PURCHASE_ORDER', label: '採購單', prefix: 'P331', module: 'PURCHASE',
    partnerLabel: '廠商', ownerLabel: '採購人員', qtyLabel: '採購數量',
    sourceTypes: ['REQUISITION'], showInspection: false, approvedStatus: 'APPROVED',
  },
  RECEIVING_NOTE: {
    type: 'RECEIVING_NOTE', label: '進貨單', prefix: 'P341', module: 'PURCHASE',
    partnerLabel: '廠商', ownerLabel: '採購人員', qtyLabel: '進貨數量',
    sourceTypes: ['PURCHASE_ORDER'], showInspection: false, approvedStatus: 'PENDING_INSPECTION',
  },
  INSPECTION: {
    type: 'INSPECTION', label: '進貨驗收單', prefix: 'P345', module: 'PURCHASE',
    partnerLabel: '廠商', ownerLabel: '驗收人員', qtyLabel: '進貨數量',
    sourceTypes: ['RECEIVING_NOTE'], showInspection: true, approvedStatus: 'APPROVED',
  },
  RETURN_NOTE: {
    type: 'RETURN_NOTE', label: '退貨單 / 驗退單', prefix: 'P351', module: 'PURCHASE',
    partnerLabel: '廠商', ownerLabel: '採購人員', qtyLabel: '退貨數量',
    sourceTypes: ['INSPECTION'], showInspection: false, approvedStatus: 'APPROVED',
  },
}

export const MODULES: { key: ModuleKey; label: string; types: DocumentType[] }[] = [
  { key: 'SALES', label: '銷售管理', types: ['QUOTATION', 'CONTRACT_ORDER', 'CUSTOMER_ORDER'] },
  {
    key: 'PURCHASE',
    label: '採購 / 進貨管理',
    types: ['REQUISITION', 'PURCHASE_ORDER', 'RECEIVING_NOTE', 'INSPECTION', 'RETURN_NOTE'],
  },
]

/** 反查：此單據可再拋轉到哪些後續單據 */
export function getTargetTypes(source: DocumentType): DocumentType[] {
  return (Object.values(DOC_META) as DocumentTypeMeta[])
    .filter((m) => m.sourceTypes.includes(source))
    .map((m) => m.type)
}

export const STATUS_META: Record<DocumentStatus, { label: string; className: string }> = {
  DRAFT: { label: '未確認', className: 'bg-slate-100 text-slate-700 border-slate-300' },
  PENDING_INSPECTION: { label: '待驗收', className: 'bg-toward-cyan/15 text-toward-royal border-toward-cyan' },
  APPROVED: { label: '已確認', className: 'bg-toward-navy text-white border-toward-navy' },
  CLOSED: { label: '已結案', className: 'bg-toward-ink/80 text-white border-toward-ink' },
}

export const JOURNAL_META: Record<JournalEntry['actionType'], { label: string; dot: string; chip: string }> = {
  CREATE: { label: '建立', dot: 'bg-toward-blue', chip: 'text-toward-blue border-toward-blue/40 bg-toward-blue/5' },
  REVISION: { label: '變更', dot: 'bg-amber-500', chip: 'text-amber-700 border-amber-300 bg-amber-50' },
  TRANSFER: { label: '拋轉', dot: 'bg-toward-cyan', chip: 'text-toward-royal border-toward-cyan bg-toward-cyan/10' },
  APPROVE: { label: '確認', dot: 'bg-toward-navy', chip: 'text-toward-navy border-toward-navy/40 bg-toward-navy/5' },
  INSPECT: { label: '驗收', dot: 'bg-emerald-600', chip: 'text-emerald-700 border-emerald-300 bg-emerald-50' },
}

/** 單身欄位中文名稱（日記簿差異比對用） */
export const FIELD_LABELS: Record<string, string> = {
  docDate: '單據日期',
  partnerName: '客戶/廠商',
  owner: '人員',
  sourceDocNo: '來源單號',
  itemNo: '品號',
  itemName: '品名規格',
  unit: '單位',
  qty: '數量',
  inspectPassedQty: '驗收數量',
  inspectRejectedQty: '驗退數量',
  unitPrice: '單價',
  discountRate: '折扣率',
  subtotal: '小計',
  deliveryDate: '預交日期',
  isClosed: '結案',
  remarks: '備註',
}

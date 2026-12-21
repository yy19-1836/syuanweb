import { calcSubtotal } from '@/lib/documentLogic'
import type { DocumentHeader, DocumentItem, JournalEntry } from '@/types/erp'

/* ──────────────────────────── 基本資料（開窗用） ──────────────────────────── */

export const CUSTOMERS = ['標桿公司', '宏遠科技', '晶創電子', '北辰自動化']
export const VENDORS = ['日生公司', '精測元件', '遠揚半導體', '聯鑫光電']
export const USERS = ['陳志偉（業務）', '林雅婷（業務）', '黃建宏（採購）', '吳佩珊（品管）']

export interface CatalogItem {
  itemNo: string
  itemName: string
  unit: string
  unitPrice: number
}

/** 品號主檔：含拓緯主力產品線（Opto-MOSFET、SiC Relay、Reed Relay、RF MEMS Switch） */
export const ITEM_CATALOG: CatalogItem[] = [
  { itemNo: '91001', itemName: '無人機 TW-X8 巡檢機', unit: '台', unitPrice: 38000 },
  { itemNo: '61002', itemName: '相機 4K 工業視覺模組', unit: '台', unitPrice: 12500 },
  { itemNo: '31005', itemName: 'Opto-MOSFET 光耦合繼電器 60V/1A', unit: 'PCS', unitPrice: 42 },
  { itemNo: '31012', itemName: 'SiC Relay 碳化矽繼電器 1200V', unit: 'PCS', unitPrice: 380 },
  { itemNo: '32008', itemName: 'Reed Relay 簧片繼電器 5V SIP', unit: 'PCS', unitPrice: 65 },
  { itemNo: '33001', itemName: 'RF MEMS Switch 射頻開關 DC-6GHz', unit: 'PCS', unitPrice: 1250 },
  { itemNo: '41020', itemName: '繼電器測試治具 64CH', unit: '組', unitPrice: 56000 },
]

export const findCatalogItem = (itemNo: string) => ITEM_CATALOG.find((c) => c.itemNo === itemNo.trim())

/* ──────────────────────────── 範例單據流程 ──────────────────────────── */

let seq = 0
const mkItem = (
  itemNo: string,
  qty: number,
  opts: Partial<DocumentItem> = {},
): DocumentItem => {
  const c = findCatalogItem(itemNo)!
  const it: DocumentItem = {
    id: `seed_it_${++seq}`,
    seqNo: 0,
    itemNo,
    itemName: c.itemName,
    unit: c.unit,
    qty,
    inspectPassedQty: 0,
    inspectRejectedQty: 0,
    unitPrice: c.unitPrice,
    discountRate: 100,
    subtotal: 0,
    deliveryDate: '2026-05-15',
    isClosed: false,
    remarks: '',
    ...opts,
  }
  return it
}

const finalize = (items: DocumentItem[]) =>
  items.map((it, i) => ({ ...it, seqNo: i + 1, subtotal: calcSubtotal(it) }))

const ts = (d: string, t = '09:30') => new Date(`${d}T${t}:00+08:00`).toISOString()

export function buildSeed(): { documents: DocumentHeader[]; journals: JournalEntry[] } {
  seq = 0
  const documents: DocumentHeader[] = [
    {
      id: 'doc_qt1', documentNo: 'A211-20260410001', documentType: 'QUOTATION', version: 'V1',
      docDate: '2026-04-10', partnerName: '標桿公司', owner: '陳志偉（業務）', status: 'CLOSED',
      items: finalize([
        mkItem('91001', 10, { discountRate: 95, isClosed: true }),
        mkItem('61002', 20, { discountRate: 90, isClosed: true }),
      ]),
      createdAt: ts('2026-04-10'), updatedAt: ts('2026-04-17', '10:05'),
    },
    {
      id: 'doc_co1', documentNo: 'C221-20260417001', documentType: 'CUSTOMER_ORDER', version: 'V2',
      docDate: '2026-04-17', partnerName: '標桿公司', owner: '陳志偉（業務）',
      sourceDocNo: 'A211-20260410001', sourceDocType: 'QUOTATION', status: 'CLOSED',
      items: finalize([
        mkItem('91001', 12, { discountRate: 95, isClosed: true, remarks: '來源 A211-20260410001-0001' }),
        mkItem('61002', 20, { discountRate: 90, isClosed: true, remarks: '來源 A211-20260410001-0002' }),
      ]),
      createdAt: ts('2026-04-17', '10:05'), updatedAt: ts('2026-04-18', '08:50'),
    },
    {
      id: 'doc_rq1', documentNo: 'P311-20260418001', documentType: 'REQUISITION', version: 'V1',
      docDate: '2026-04-18', partnerName: '日生公司', owner: '黃建宏（採購）',
      sourceDocNo: 'C221-20260417001', sourceDocType: 'CUSTOMER_ORDER', status: 'CLOSED',
      items: finalize([
        mkItem('91001', 12, { unitPrice: 26000, isClosed: true }),
        mkItem('61002', 20, { unitPrice: 8200, isClosed: true }),
      ]),
      createdAt: ts('2026-04-18', '09:00'), updatedAt: ts('2026-04-20', '11:00'),
    },
    {
      id: 'doc_po1', documentNo: 'P331-20260420001', documentType: 'PURCHASE_ORDER', version: 'V1',
      docDate: '2026-04-20', partnerName: '日生公司', owner: '黃建宏（採購）',
      sourceDocNo: 'P311-20260418001', sourceDocType: 'REQUISITION', status: 'CLOSED',
      items: finalize([
        mkItem('91001', 12, { unitPrice: 26000, discountRate: 98, isClosed: true }),
        mkItem('61002', 20, { unitPrice: 8200, isClosed: true }),
      ]),
      createdAt: ts('2026-04-20', '11:00'), updatedAt: ts('2026-04-25', '14:20'),
    },
    {
      id: 'doc_rn1', documentNo: 'P341-20260425001', documentType: 'RECEIVING_NOTE', version: 'V1',
      docDate: '2026-04-25', partnerName: '日生公司', owner: '黃建宏（採購）',
      sourceDocNo: 'P331-20260420001', sourceDocType: 'PURCHASE_ORDER', status: 'PENDING_INSPECTION',
      items: finalize([
        mkItem('91001', 12, { unitPrice: 26000, discountRate: 98 }),
        mkItem('61002', 20, { unitPrice: 8200 }),
      ]),
      createdAt: ts('2026-04-25', '14:20'), updatedAt: ts('2026-04-25', '15:00'),
    },
    // 第二條流程：拓緯繼電器產品
    {
      id: 'doc_qt2', documentNo: 'A211-20261201001', documentType: 'QUOTATION', version: 'V1',
      docDate: '2026-12-01', partnerName: '晶創電子', owner: '林雅婷（業務）', status: 'APPROVED',
      items: finalize([
        mkItem('31005', 5000, { deliveryDate: '2027-01-10' }),
        mkItem('31012', 800, { discountRate: 92, deliveryDate: '2027-01-15' }),
        mkItem('33001', 120, { deliveryDate: '2027-01-20' }),
      ]),
      createdAt: ts('2026-12-01'), updatedAt: ts('2026-12-02', '16:10'),
    },
    {
      id: 'doc_qt3', documentNo: 'A211-20261218001', documentType: 'QUOTATION', version: 'V1',
      docDate: '2026-12-18', partnerName: '北辰自動化', owner: '陳志偉（業務）', status: 'DRAFT',
      items: finalize([mkItem('32008', 2000, { deliveryDate: '2027-02-01' }), mkItem('41020', 2, { deliveryDate: '2027-02-15' })]),
      createdAt: ts('2026-12-18', '13:40'), updatedAt: ts('2026-12-18', '13:40'),
    },
    {
      id: 'doc_ct1', documentNo: 'A215-20261205001', documentType: 'CONTRACT_ORDER', version: 'V1',
      docDate: '2026-12-05', partnerName: '宏遠科技', owner: '林雅婷（業務）', status: 'APPROVED',
      items: finalize([mkItem('31012', 3000, { discountRate: 88, deliveryDate: '2027-03-31', remarks: '年度合約，分批交貨' })]),
      createdAt: ts('2026-12-05', '10:00'), updatedAt: ts('2026-12-06', '09:12'),
    },
  ]

  const j = (
    id: string, documentId: string, timestamp: string, actionType: JournalEntry['actionType'],
    operator: string, title: string, description: string, extra: Partial<JournalEntry> = {},
  ): JournalEntry => ({ id, documentId, timestamp, actionType, operator, title, description, ...extra })

  const journals: JournalEntry[] = [
    j('j1', 'doc_qt1', ts('2026-04-10'), 'CREATE', '陳志偉（業務）', '建立報價單', '新增報價單 A211-20260410001，共 2 項明細。'),
    j('j2', 'doc_qt1', ts('2026-04-10', '15:20'), 'APPROVE', '陳志偉（業務）', '報價單確認', '單據已確認，可供後續拋轉。'),
    j('j3', 'doc_qt1', ts('2026-04-17', '10:05'), 'TRANSFER', '陳志偉（業務）', '拋轉至客戶訂單', '明細全數拋轉，報價單自動結案。', { relatedDocNo: 'C221-20260417001' }),
    j('j4', 'doc_co1', ts('2026-04-17', '10:05'), 'CREATE', '陳志偉（業務）', '由報價單拋轉建立', '自前置單據 A211-20260410001 帶入 2 項明細。', { relatedDocNo: 'A211-20260410001' }),
    j('j5', 'doc_co1', ts('2026-04-17', '11:30'), 'APPROVE', '陳志偉（業務）', '客戶訂單確認', '版本 V1 已確認。'),
    j('j6', 'doc_co1', ts('2026-04-17', '17:45'), 'REVISION', '陳志偉（業務）', '訂單變更 V1 → V2', '客戶追加無人機數量。', {
      changes: [
        { field: '版本', oldVal: 'V1', newVal: 'V2' },
        { field: '項次 0001 數量', oldVal: '10', newVal: '12' },
        { field: '項次 0001 小計', oldVal: '361000', newVal: '433200' },
      ],
    }),
    j('j7', 'doc_co1', ts('2026-04-18', '08:50'), 'TRANSFER', '黃建宏（採購）', '拋轉至請購單', '明細全數拋轉，訂單自動結案。', { relatedDocNo: 'P311-20260418001' }),
    j('j8', 'doc_rq1', ts('2026-04-18', '09:00'), 'CREATE', '黃建宏（採購）', '由客戶訂單拋轉建立', '自前置單據 C221-20260417001 帶入 2 項明細。', { relatedDocNo: 'C221-20260417001' }),
    j('j9', 'doc_rq1', ts('2026-04-18', '13:00'), 'APPROVE', '黃建宏（採購）', '請購單確認', '單據已確認。'),
    j('j10', 'doc_rq1', ts('2026-04-20', '11:00'), 'TRANSFER', '黃建宏（採購）', '拋轉至採購單', '明細全數拋轉，請購單自動結案。', { relatedDocNo: 'P331-20260420001' }),
    j('j11', 'doc_po1', ts('2026-04-20', '11:00'), 'CREATE', '黃建宏（採購）', '由請購單拋轉建立', '自前置單據 P311-20260418001 帶入 2 項明細。', { relatedDocNo: 'P311-20260418001' }),
    j('j12', 'doc_po1', ts('2026-04-20', '15:10'), 'APPROVE', '黃建宏（採購）', '採購單確認', '已傳送日生公司。'),
    j('j13', 'doc_po1', ts('2026-04-25', '14:20'), 'TRANSFER', '黃建宏（採購）', '拋轉至進貨單', '明細全數拋轉，採購單自動結案。', { relatedDocNo: 'P341-20260425001' }),
    j('j14', 'doc_rn1', ts('2026-04-25', '14:20'), 'CREATE', '黃建宏（採購）', '由採購單拋轉建立', '自前置單據 P331-20260420001 帶入 2 項明細。', { relatedDocNo: 'P331-20260420001' }),
    j('j15', 'doc_rn1', ts('2026-04-25', '15:00'), 'APPROVE', '黃建宏（採購）', '進貨單確認', '貨品已入待驗區，狀態轉為「待驗收」。'),
    j('j16', 'doc_qt2', ts('2026-12-01'), 'CREATE', '林雅婷（業務）', '建立報價單', '新增報價單 A211-20261201001，共 3 項明細。'),
    j('j17', 'doc_qt2', ts('2026-12-02', '16:10'), 'APPROVE', '林雅婷（業務）', '報價單確認', '單據已確認，可供後續拋轉。'),
    j('j18', 'doc_qt3', ts('2026-12-18', '13:40'), 'CREATE', '陳志偉（業務）', '建立報價單', '新增報價單 A211-20261218001，共 2 項明細。'),
    j('j19', 'doc_ct1', ts('2026-12-05', '10:00'), 'CREATE', '林雅婷（業務）', '建立合約訂單', '新增年度合約 A215-20261205001。'),
    j('j20', 'doc_ct1', ts('2026-12-06', '09:12'), 'APPROVE', '林雅婷（業務）', '合約訂單確認', '單據已確認。'),
  ]
  return { documents, journals }
}

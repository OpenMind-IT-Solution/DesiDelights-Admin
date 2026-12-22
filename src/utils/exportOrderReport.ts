import * as XLSX from 'xlsx'

import type { OrderType } from '@/types/apps/orderTypes'

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100
const pad2 = (value: number): string => String(value).padStart(2, '0')

export const formatDateTime = (raw?: string | null): string => {
  if (!raw) return ''
  const date = new Date(raw)

  if (isNaN(date.getTime())) return ''

  return `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}/${date.getFullYear()} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`
}

export const formatFileStamp = (date = new Date()): string =>
  `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}-${pad2(date.getHours())}${pad2(date.getMinutes())}`

// Coupon codes are explicitly shown as "null" when the order has none.
const couponValue = (value?: string | null): string =>
  value == null || !String(value).trim() ? 'null' : String(value)

const textValue = (value?: string | null, fallback = '-'): string =>
  value == null || !String(value).trim() ? fallback : String(value)

const moneyValue = (value?: number | string | null): number => {
  if (value == null || value === '') return 0
  const parsed = Number(value)

  return Number.isFinite(parsed) ? round2(parsed) : 0
}

type DetailColumn = {
  header: string
  width: number
  money?: boolean
}

const DETAIL_COLUMNS: DetailColumn[] = [
  { header: 'Order ID', width: 10 },
  { header: 'Date', width: 18 },
  { header: 'Customer', width: 22 },
  { header: 'Status', width: 16 },
  { header: 'Payment Status', width: 16 },
  { header: 'Order Type', width: 14 },
  { header: 'Payment Method', width: 16 },
  { header: 'Coupon Code', width: 16 },
  { header: 'Items', width: 8 },
  { header: 'Item Details', width: 40 },
  { header: 'Subtotal', width: 12, money: true },
  { header: 'Discount', width: 12, money: true },
  { header: 'VAT', width: 12, money: true },
  { header: 'Delivery', width: 12, money: true },
  { header: 'Total (TVAC)', width: 14, money: true },
  { header: 'Currency', width: 10 },
  { header: 'Delivery Address', width: 36 }
]

const orderItems = (order: OrderType): any[] => {
  const items = (order as any).orderItems ?? (order as any).items

  return Array.isArray(items) ? items : []
}

const itemDetails = (order: OrderType): string => {
  const details = orderItems(order)
    .map((item: any) => {
      const name = item.menuItemName || item.name || `Item ${item.menuItemId ?? ''}`.trim()
      const quantity = Number(item.quantity || 0)

      return quantity > 0 ? `${name} x${quantity}` : name
    })
    .filter(Boolean)

  return details.length > 0 ? details.join(', ') : '-'
}

const detailRow = (order: OrderType): (string | number)[] => [
  order.id,
  formatDateTime(order.createdAt),
  textValue(order.customerName),
  textValue(order.status),
  textValue(order.paymentStatus),
  textValue(order.orderType),
  textValue(order.paymentMethod, 'cash'),
  couponValue(order.couponCode),
  orderItems(order).length,
  itemDetails(order),
  moneyValue(order.subtotal),
  moneyValue(order.discountAmount),
  moneyValue(order.taxAmount),
  moneyValue(order.deliveryCharge),
  moneyValue(order.totalAmount),
  textValue(order.currency, 'eur').toUpperCase(),
  textValue(order.deliveryAddress)
]

/**
 * Builds a clean, formatted worksheet with one row per order. Used by both
 * "Export Selected" and the monthly report's detail sheet.
 */
export const buildOrderDetailSheet = (orders: OrderType[], title: string): XLSX.WorkSheet => {
  const headerRow = DETAIL_COLUMNS.map(column => column.header)
  const dataRows = orders.map(detailRow)

  // Title row, blank spacer, then the header row so the sheet reads like a report.
  const aoa: (string | number)[][] = [[title], [], headerRow, ...dataRows]
  const worksheet = XLSX.utils.aoa_to_sheet(aoa)

  const lastColumn = DETAIL_COLUMNS.length - 1
  const headerRowIndex = 2
  const firstDataRow = headerRowIndex + 1

  worksheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: lastColumn } }]
  worksheet['!cols'] = DETAIL_COLUMNS.map(column => ({ wch: column.width }))

  if (orders.length > 0) {
    worksheet['!autofilter'] = {
      ref: XLSX.utils.encode_range({
        s: { r: headerRowIndex, c: 0 },
        e: { r: firstDataRow + orders.length - 1, c: lastColumn }
      })
    }
  }

  DETAIL_COLUMNS.forEach((column, columnIndex) => {
    if (!column.money) return

    for (let rowIndex = firstDataRow; rowIndex < firstDataRow + orders.length; rowIndex += 1) {
      const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })
      const cell = worksheet[address]

      if (cell) cell.z = '#,##0.00'
    }
  })

  return worksheet
}

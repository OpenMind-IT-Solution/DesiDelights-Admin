'use client'

// React Imports
import { useMemo, useState } from 'react'

// MUI Imports
import Button from '@mui/material/Button'
import Dialog from '@mui/material/Dialog'
import DialogActions from '@mui/material/DialogActions'
import DialogContent from '@mui/material/DialogContent'
import DialogTitle from '@mui/material/DialogTitle'
import Typography from '@mui/material/Typography'
import { DatePicker } from '@mui/x-date-pickers/DatePicker'
import dayjs, { type Dayjs } from 'dayjs'
import { toast } from 'react-toastify'
import * as XLSX from 'xlsx'

// Type Imports
import type { OrderType } from '@/types/apps/orderTypes'
import { buildOrderDetailSheet, formatDateTime } from '@/utils/exportOrderReport'

type Props = {
  open: boolean
  onClose: () => void
  orders: OrderType[]
}

const VAT_RATES = [21, 12, 6]

const round2 = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100

const formatDateKey = (raw?: string): string => {
  if (!raw) return ''
  const d = new Date(raw)

  if (isNaN(d.getTime())) return ''

  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

const inSelectedMonth = (raw?: string, month?: string): boolean => {
  if (!raw || !month) return false
  const d = new Date(raw)

  if (isNaN(d.getTime())) return false

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` === month
}

const currentMonth = (): string => {
  const d = new Date()

  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

const ExportMonthlyDialog = ({ open, onClose, orders }: Props) => {
  // States
  const [month, setMonth] = useState<string>(currentMonth())
  const [monthValue, setMonthValue] = useState<Dayjs | null>(dayjs(currentMonth()))
  const [exporting, setExporting] = useState(false)

  const reportOrders = useMemo(() => {
    return (orders || []).filter(
      order => inSelectedMonth(order.createdAt, month) && order.status !== 'cancelled' && order.status !== 'deleted'
    )
  }, [orders, month])

  const handleMonthChange = (value: Dayjs | null) => {
    setMonthValue(value)

    if (value) setMonth(value.format('YYYY-MM'))
  }

  const handleExport = () => {
    if (reportOrders.length === 0) {
      toast.info('No orders to export for the selected month.')

      return
    }

    setExporting(true)

    try {
      const byDay = new Map<string, OrderType[]>()

      reportOrders.forEach(order => {
        const key = formatDateKey(order.createdAt)

        if (!key) return
        if (!byDay.has(key)) byDay.set(key, [])

        byDay.get(key)!.push(order)
      })

      const sortedDays = Array.from(byDay.keys()).sort((a, b) => {
        const [da, ma, ya] = a.split('/').map(Number)
        const [db, mb, yb] = b.split('/').map(Number)

        return new Date(ya, ma - 1, da).getTime() - new Date(yb, mb - 1, db).getTime()
      })

      const number = (v: number | undefined | null): number => (v == null ? 0 : round2(Number(v)))

      const rows = sortedDays.map(day => {
        const dayOrders = byDay.get(day)!

        const totalTVAC = round2(dayOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0))

        const bracketSums: Record<number, { htva: number; tva: number }> = {}

        VAT_RATES.forEach(rate => {
          bracketSums[rate] = { htva: 0, tva: 0 }
        })

        dayOrders.forEach(order => {
          ;(order.orderItems || order.items || []).forEach((item: any) => {
            const qty = Number(item.quantity || 0)
            const netPrice = Number(item.price || 0)
            let rate = item.vatRate != null ? Number(item.vatRate) : null

            if (rate == null || isNaN(rate)) rate = 12

            const bucket = bracketSums[rate] || bracketSums[12]
            const htva = netPrice * qty

            bucket.htva += htva
            bucket.tva += (htva * rate) / 100
          })
        })

        const byPayment = (matcher: (method?: string) => boolean): number =>
          round2(dayOrders.filter(o => matcher(o.paymentMethod)).reduce((sum, o) => sum + Number(o.totalAmount || 0), 0))

        return [
          day,
          dayOrders.length,
          number(totalTVAC),
          ...VAT_RATES.map(rate => number(round2(bracketSums[rate].htva))),
          ...VAT_RATES.map(rate => number(round2(bracketSums[rate].tva))),
          number(byPayment(m => m === 'cash')),
          number(byPayment(m => m !== 'cash' && m !== 'card')),
          number(byPayment(m => m === 'card'))
        ]
      })

      const headerRow1 = ['Date', 'Numéro', 'CA TVAC', 'CA HTVA', 'CA HTVA', 'CA HTVA', 'TVA', 'TVA', 'TVA', 'CA TVAC', 'CA TVAC', 'CA TVAC']
      const headerRow2 = ['', '', 'Total', '21%', '12%', '6%', '21%', '12%', '6%', 'Espèce', 'Virement', 'Carte bancaire']

      const totalsRow = headerRow1.map((_, index) => {
        if (index === 0) return 'TOTAL'
        if (index === 1) return rows.length

        return number(rows.reduce((sum, row) => sum + Number(row[index] || 0), 0))
      })

      const lastColumn = headerRow1.length - 1
      const firstDataRow = 4
      const totalsRowIndex = firstDataRow + rows.length

      const aoa = [
        [`Daily Sales Report - ${month}`],
        [`Generated: ${formatDateTime(new Date().toISOString())}`],
        headerRow1,
        headerRow2,
        ...rows,
        totalsRow
      ]

      const ws = XLSX.utils.aoa_to_sheet(aoa)

      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: lastColumn } },
        { s: { r: 1, c: 0 }, e: { r: 1, c: lastColumn } },
        { s: { r: 2, c: 0 }, e: { r: 3, c: 0 } },
        { s: { r: 2, c: 1 }, e: { r: 3, c: 1 } },
        { s: { r: 2, c: 2 }, e: { r: 3, c: 2 } },
        { s: { r: 2, c: 3 }, e: { r: 2, c: 5 } },
        { s: { r: 2, c: 6 }, e: { r: 2, c: 8 } },
        { s: { r: 2, c: 9 }, e: { r: 2, c: lastColumn } }
      ]

      ws['!cols'] = [
        { wch: 12 },
        { wch: 8 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 12 },
        { wch: 14 }
      ]

      if (rows.length > 0) {
        ws['!autofilter'] = {
          ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: 3 + rows.length, c: lastColumn } })
        }
      }

      for (let columnIndex = 2; columnIndex <= lastColumn; columnIndex += 1) {
        for (let rowIndex = firstDataRow; rowIndex <= totalsRowIndex; rowIndex += 1) {
          const address = XLSX.utils.encode_cell({ r: rowIndex, c: columnIndex })
          const cell = ws[address]

          if (cell && typeof cell.v === 'number') cell.z = '#,##0.00'
        }
      }

      const wb = XLSX.utils.book_new()

      XLSX.utils.book_append_sheet(wb, ws, 'Daily Summary')
      XLSX.utils.book_append_sheet(
        wb,
        buildOrderDetailSheet(reportOrders, `Orders - ${month}`),
        `Orders ${month}`
      )
      XLSX.writeFile(wb, `Orders_Report_${month}.xlsx`)
      toast.success(`Exported ${month}: daily summary + ${reportOrders.length} order(s).`)
    } catch (err) {
      console.error('Export failed:', err)
      toast.error('Failed to export orders.')
    } finally {
      setExporting(false)
      onClose()
    }
  }

  return (
    <Dialog open={open} onClose={exporting ? undefined : onClose} maxWidth='xs' fullWidth>
      <DialogTitle className='flex items-center gap-2'>
        <i className='tabler-calendar-event text-textSecondary' />
        Export Daily Report
      </DialogTitle>
      <DialogContent>
        <Typography variant='body2' className='mb-4'>
          Select a month. The Excel file contains a daily summary (CA TVAC, CA HTVA, TVA and payment methods) plus an
          order-detail sheet with coupon codes, item details and amounts (shown as &quot;null&quot; when no coupon was used).
        </Typography>
        <DatePicker
          views={['month', 'year']}
          label='Month'
          value={monthValue}
          onChange={handleMonthChange}
          disabled={exporting}
          maxDate={dayjs(currentMonth())}
          slotProps={{
            textField: { fullWidth: true, variant: 'outlined' }
          }}
        />
      </DialogContent>
      <DialogActions>
        <Button variant='tonal' color='secondary' onClick={onClose} disabled={exporting}>
          Cancel
        </Button>
        <Button
          variant='contained'
          startIcon={exporting ? <i className='tabler-loader animate-spin' /> : <i className='tabler-download' />}
          onClick={handleExport}
          disabled={exporting}
        >
          {exporting ? 'Exporting…' : 'Download'}
        </Button>
      </DialogActions>
    </Dialog>
  )
}

export default ExportMonthlyDialog

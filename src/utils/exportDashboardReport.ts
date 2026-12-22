import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'

type DashboardReportData = {
  salesSummary?: any
  dailySales?: any[]
  hourlySales?: any[]
  paymentMethods?: any[]
  topProducts?: any[]
  categoryPerformance?: any[]
  categorySales?: any[]
  taxes?: any
  discounts?: any
}

type DashboardReportMeta = {
  periodLabel: string
  restaurantLabel: string
}

const MARGIN = 14
const BRAND: [number, number, number] = [115, 103, 240]
const DARK: [number, number, number] = [47, 43, 94]
const MUTED: [number, number, number] = [110, 119, 140]

const num = (value: unknown): number => {
  const parsed = Number(value)

  return Number.isFinite(parsed) ? parsed : 0
}

const money = (value: unknown): string =>
  `€ ${num(value).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const count = (value: unknown): string => Math.round(num(value)).toLocaleString('en-GB')

const dateLabel = (value: unknown): string => {
  if (!value) return '-'
  const date = new Date(value as string)

  if (isNaN(date.getTime())) return String(value)

  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

const fileStamp = (date = new Date()): string => {
  const pad = (value: number) => String(value).padStart(2, '0')

  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
}

// ---- Chart primitives (plain jsPDF drawing, no canvas needed) ----

type Rgb = [number, number, number]

const GRID: Rgb = [226, 232, 240]
const AXIS: Rgb = [180, 186, 200]
const TRACK: Rgb = [238, 238, 245]

const PALETTE: Rgb[] = [
  [115, 103, 240],
  [0, 207, 232],
  [255, 181, 71],
  [255, 76, 81],
  [86, 202, 251],
  [115, 216, 183],
  [229, 116, 154],
  [155, 89, 182]
]

const hexToRgb = (hex: string): Rgb => {
  const value = hex.replace('#', '')

  return [
    parseInt(value.slice(0, 2), 16),
    parseInt(value.slice(2, 4), 16),
    parseInt(value.slice(4, 6), 16)
  ]
}

const lighten = (color: Rgb, ratio = 0.85): Rgb =>
  color.map(channel => Math.round(255 - (255 - channel) * ratio)) as Rgb

const niceNumber = (value: number): number => {
  if (value <= 0) return 1

  const exponent = Math.floor(Math.log10(value))
  const base = Math.pow(10, exponent)
  const fraction = value / base
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10

  return nice * base
}

const formatAxis = (value: number, moneyAxis?: boolean): string => {
  if (!moneyAxis) return Math.round(value).toLocaleString('en-GB')

  if (Math.abs(value) >= 1000) return `${(value / 1000).toFixed(Math.abs(value) >= 10000 ? 0 : 1)}k`

  return String(Math.round(value))
}

const ellipsize = (doc: jsPDF, text: string, width: number): string => {
  const parts = doc.splitTextToSize(text, width) as string[]

  if (parts.length <= 1) return text

  return `${parts[0].slice(0, -1)}…`
}

/** Vertical bar chart with value labels and a light grid. */
const drawVerticalBars = (
  doc: jsPDF,
  options: {
    x: number
    y: number
    width: number
    height: number
    labels: string[]
    values: number[]
    color?: Rgb
    moneyAxis?: boolean
  }
): void => {
  const { x, y, width, height, labels, values } = options
  const color = options.color || BRAND
  const top = niceNumber(Math.max(...values, 0) || 1)
  const axisWidth = 18
  const bottomHeight = 9
  const plotX = x + axisWidth
  const plotW = width - axisWidth
  const plotH = height - bottomHeight

  for (let i = 0; i <= 4; i += 1) {
    const ratio = i / 4
    const gridY = y + plotH - ratio * plotH

    doc.setDrawColor(...GRID)
    doc.setLineWidth(0.2)
    doc.line(plotX, gridY, plotX + plotW, gridY)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...MUTED)
    doc.text(formatAxis(top * ratio, options.moneyAxis), plotX - 2, gridY + 1.2, { align: 'right' })
  }

  const total = Math.max(values.length, 1)
  const slot = plotW / total
  const barWidth = Math.max(1.2, Math.min(slot * 0.6, 12))
  const showValues = values.length <= 14

  values.forEach((value, index) => {
    const barHeight = (value / top) * plotH
    const barX = plotX + index * slot + (slot - barWidth) / 2
    const barY = y + plotH - barHeight

    if (value > 0) {
      doc.setFillColor(...color)
      doc.rect(barX, barY, barWidth, Math.max(barHeight, 0.5), 'F')
    }

    if (showValues && value > 0) {
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(6)
      doc.setTextColor(...DARK)
      doc.text(formatAxis(value, options.moneyAxis), barX + barWidth / 2, barY - 1.5, { align: 'center' })
    }
  })

  doc.setDrawColor(...AXIS)
  doc.setLineWidth(0.3)
  doc.line(plotX, y + plotH, plotX + plotW, y + plotH)

  const every = values.length > 14 ? Math.ceil(values.length / 8) : 1

  labels.forEach((label, index) => {
    if (index % every !== 0 && index !== labels.length - 1) return

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...MUTED)
    doc.text(
      ellipsize(doc, label, slot),
      plotX + index * slot + slot / 2,
      y + plotH + 4,
      { align: 'center' }
    )
  })
}

/** Line chart with a soft filled area underneath. */
const drawLineArea = (
  doc: jsPDF,
  options: {
    x: number
    y: number
    width: number
    height: number
    labels: string[]
    values: number[]
    color?: Rgb
    moneyAxis?: boolean
  }
): void => {
  const { x, y, width, height, labels, values } = options
  const color = options.color || BRAND

  if (values.length === 0) return

  const top = niceNumber(Math.max(...values, 0) || 1)
  const axisWidth = 18
  const bottomHeight = 9
  const plotX = x + axisWidth
  const plotW = width - axisWidth
  const plotH = height - bottomHeight

  for (let i = 0; i <= 4; i += 1) {
    const ratio = i / 4
    const gridY = y + plotH - ratio * plotH

    doc.setDrawColor(...GRID)
    doc.setLineWidth(0.2)
    doc.line(plotX, gridY, plotX + plotW, gridY)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...MUTED)
    doc.text(formatAxis(top * ratio, options.moneyAxis), plotX - 2, gridY + 1.2, { align: 'right' })
  }

  const step = values.length > 1 ? plotW / (values.length - 1) : 0
  const baseline = y + plotH

  const points: Array<[number, number]> = values.map((value, index) => [
    plotX + index * step,
    baseline - (value / top) * plotH
  ])

  const first = points[0]
  const last = points[points.length - 1]
  const lineDeltas: number[][] = []

  points.forEach((point, index) => {
    if (index === 0) return
    lineDeltas.push([point[0] - points[index - 1][0], point[1] - points[index - 1][1]])
  })

  if (lineDeltas.length > 0) {
    doc.setFillColor(...lighten(color, 0.88))
    doc.lines(
      [...lineDeltas, [0, baseline - last[1]], [first[0] - last[0], 0]],
      first[0],
      first[1],
      [1, 1],
      'F',
      true
    )
    doc.setDrawColor(...color)
    doc.setLineWidth(0.6)
    doc.setLineCap('round')
    doc.lines(lineDeltas, first[0], first[1], [1, 1], 'S', false)
    doc.setLineCap('butt')
  } else {
    doc.setFillColor(...color)
    doc.circle(first[0], first[1], 1.2, 'F')
  }

  doc.setDrawColor(...AXIS)
  doc.setLineWidth(0.3)
  doc.line(plotX, baseline, plotX + plotW, baseline)

  const labelIndexes = new Set<number>([0, values.length - 1])

  if (values.length > 4) {
    labelIndexes.add(Math.floor((values.length - 1) / 2))
  }

  labelIndexes.forEach(index => {
    if (!labels[index]) return

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.5)
    doc.setTextColor(...MUTED)
    doc.text(labels[index], points[index][0], baseline + 4, {
      align: index === 0 ? 'left' : index === values.length - 1 ? 'right' : 'center'
    })
  })
}

/** Donut chart with a legend beside it. */
const drawDonut = (
  doc: jsPDF,
  options: {
    cx: number
    cy: number
    radius: number
    thickness: number
    segments: Array<{ label: string; value: number; color?: Rgb }>
    centerTop?: string
    centerBottom?: string
    legendX: number
    legendY: number
    legendWidth: number
    formatValue?: (value: number) => string
  }
): void => {
  const segments = options.segments.filter(segment => segment.value > 0)
  const total = segments.reduce((sum, segment) => sum + segment.value, 0)

  if (total <= 0) return

  const strokeArc = (startDeg: number, endDeg: number, color: Rgb) => {
    if (endDeg - startDeg <= 0.2) return

    const steps = Math.max(2, Math.ceil((endDeg - startDeg) / 3))
    const points: Array<[number, number]> = []

    for (let i = 0; i <= steps; i += 1) {
      const angle = ((startDeg + ((endDeg - startDeg) * i) / steps) * Math.PI) / 180

      points.push([options.cx + options.radius * Math.cos(angle), options.cy + options.radius * Math.sin(angle)])
    }

    const deltas: number[][] = []

    points.forEach((point, index) => {
      if (index === 0) return
      deltas.push([point[0] - points[index - 1][0], point[1] - points[index - 1][1]])
    })

    doc.setDrawColor(...color)
    doc.setLineWidth(options.thickness)
    doc.setLineCap('round')
    doc.lines(deltas, points[0][0], points[0][1], [1, 1], 'S', false)
    doc.setLineCap('butt')
  }

  let angle = -90

  segments.forEach((segment, index) => {
    const sweep = (segment.value / total) * 360
    const gap = sweep > 8 ? 2 : 0

    strokeArc(angle + gap / 2, angle + sweep - gap / 2, segment.color || PALETTE[index % PALETTE.length])
    angle += sweep
  })

  if (options.centerTop) {
    const topText = options.centerTop

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(topText.length > 8 ? 9.5 : 13)
    doc.setTextColor(...DARK)
    doc.text(topText, options.cx, options.cy + 1, { align: 'center' })
  }

  if (options.centerBottom) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...MUTED)
    doc.text(options.centerBottom, options.cx, options.cy + 6, { align: 'center' })
  }

  const rowHeight = 4.6
  const format = options.formatValue || (value => String(value))

  segments.forEach((segment, index) => {
    const rowY = options.legendY + index * rowHeight
    const color = segment.color || PALETTE[index % PALETTE.length]

    doc.setFillColor(...color)
    doc.circle(options.legendX + 1.4, rowY, 1.4, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(55, 65, 81)
    doc.text(ellipsize(doc, segment.label, options.legendWidth - 30), options.legendX + 5, rowY + 1.4)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(8)
    doc.setTextColor(...DARK)
    doc.text(format(segment.value), options.legendX + options.legendWidth - 16, rowY + 1.4, { align: 'right' })
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(
      `${((segment.value / total) * 100).toFixed(1)}%`,
      options.legendX + options.legendWidth,
      rowY + 1.4,
      { align: 'right' }
    )
  })
}

/** Horizontal bar list (ranked items / categories). */
const drawHorizontalBars = (
  doc: jsPDF,
  options: {
    x: number
    y: number
    width: number
    rowHeight: number
    items: Array<{ label: string; value: number; display: string }>
    color?: Rgb
  }
): number => {
  const { x, y, width, rowHeight, items } = options
  const color = options.color || BRAND
  const max = Math.max(...items.map(item => item.value), 0) || 1
  const labelWidth = Math.min(62, width * 0.34)
  const valueWidth = 32
  const trackX = x + labelWidth
  const trackWidth = width - labelWidth - valueWidth

  items.forEach((item, index) => {
    const rowY = y + index * rowHeight

    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8)
    doc.setTextColor(55, 65, 81)
    doc.text(ellipsize(doc, item.label, labelWidth - 4), x, rowY + 4.4)

    doc.setFillColor(...TRACK)
    doc.rect(trackX, rowY + 1.6, trackWidth, 3.6, 'F')

    const barWidth = (item.value / max) * trackWidth

    if (barWidth > 0) {
      doc.setFillColor(...color)
      doc.rect(trackX, rowY + 1.6, barWidth, 3.6, 'F')
    }

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(...DARK)
    doc.text(item.display, x + width, rowY + 4.4, { align: 'right' })
  })

  return y + items.length * rowHeight
}

type WeekRow = {
  label: string
  days: number
  orders: number
  revenue: number
  vat: number
  net: number
  discounts: number
}

const buildWeeklyRows = (dailySales?: any[]): WeekRow[] => {
  const days = (Array.isArray(dailySales) ? dailySales : [])
    .filter((day: any) => day && day.date)
    .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())

  const weeks = new Map<string, WeekRow>()

  days.forEach((day: any) => {
    const date = new Date(day.date)

    if (isNaN(date.getTime())) return

    const weekStart = new Date(date)

    weekStart.setDate(date.getDate() - date.getDay())
    weekStart.setHours(0, 0, 0, 0)

    const key = weekStart.toISOString().slice(0, 10)
    const revenue = num(day.revenue)
    const vat = num(day.tax ?? day.vat)
    const discounts = num(day.discounts)

    if (!weeks.has(key)) {
      const weekEnd = new Date(weekStart)

      weekEnd.setDate(weekStart.getDate() + 6)

      weeks.set(key, {
        label: `${dateLabel(weekStart)} - ${dateLabel(weekEnd)}`,
        days: 0,
        orders: 0,
        revenue: 0,
        vat: 0,
        net: 0,
        discounts: 0
      })
    }

    const week = weeks.get(key)!

    week.days += 1
    week.orders += num(day.orderCount ?? day.orders)
    week.revenue += revenue
    week.vat += vat
    week.discounts += discounts
    week.net += revenue - vat
  })

  return [...weeks.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, week], index) => ({ ...week, label: `Week ${index + 1}\n${week.label}` }))
}

/**
 * Creates a formatted, multi-section PDF report from the data already loaded
 * by the dashboard. No extra API calls are made; report endpoints already
 * exclude deleted orders.
 */
export const exportDashboardReportPdf = (data: DashboardReportData, meta: DashboardReportMeta): void => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const contentWidth = pageWidth - MARGIN * 2

  const generated = new Date().toLocaleString('en-GB', {
    timeZone: 'Europe/Brussels',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  })

  const summary = data.salesSummary || {}
  const totalSales = num(summary.totalRevenue)
  const vatCollection = num(summary.totalTax ?? data.taxes?.totalTaxCollected)
  const netCollection = totalSales - vatCollection
  const totalOrders = num(summary.totalOrders)
  const discounts = num(summary.totalDiscounts ?? data.discounts?.totalDiscountAmount)
  const averageOrder = num(summary.averageOrderValue)

  let cursorY = MARGIN

  const ensureSpace = (needed: number) => {
    if (cursorY + needed <= pageHeight - MARGIN) return

    doc.addPage()
    cursorY = MARGIN
  }

  const addSection = (title: string, subtitle?: string) => {
    ensureSpace(subtitle ? 20 : 14)

    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...DARK)
    doc.text(title, MARGIN, cursorY)

    cursorY += 5

    if (subtitle) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8)
      doc.setTextColor(...MUTED)
      doc.text(subtitle, MARGIN, cursorY)
      cursorY += 5
    }

    cursorY += 2
  }

  const addTable = (head: string[][], body: (string | number)[][], widths?: number[]) => {
    autoTable(doc, {
      head,
      body,
      startY: cursorY,
      margin: { left: MARGIN, right: MARGIN },
      theme: 'grid',
      styles: { font: 'helvetica', fontSize: 8, cellPadding: 2, valign: 'middle', overflow: 'linebreak' },
      headStyles: { fillColor: BRAND, textColor: 255, fontStyle: 'bold', fontSize: 8 },
      bodyStyles: { textColor: [55, 65, 81] },
      alternateRowStyles: { fillColor: [245, 244, 255] },
      tableWidth: contentWidth,
      ...(widths ? { columnStyles: Object.fromEntries(widths.map((width, i) => [i, { cellWidth: width }])) } : {})
    })

    cursorY = (doc as any).lastAutoTable.finalY + 9
  }

  // ---- Report header ----
  doc.setFillColor(...DARK)
  doc.rect(0, 0, pageWidth, 34, 'F')
  doc.setTextColor(255, 255, 255)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.text('Dashboard Sales Report', MARGIN, 15)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  doc.text(`${meta.restaurantLabel}  |  ${meta.periodLabel}`, MARGIN, 22)
  doc.text(`Generated ${generated} (Brussels Time)`, MARGIN, 28)

  cursorY = 43

  // ---- KPI cards ----
  addSection('Key Figures', 'All figures are based on non-deleted orders in the selected period.')

  const kpis: Array<{ label: string; value: string }> = [
    { label: 'Total Sales', value: money(totalSales) },
    { label: 'Net Collection', value: money(netCollection) },
    { label: 'VAT Collection', value: money(vatCollection) },
    { label: 'Total Orders', value: count(totalOrders) }
  ]

  const cardGap = 3
  const cardWidth = (contentWidth - cardGap * (kpis.length - 1)) / kpis.length

  kpis.forEach((kpi, index) => {
    const x = MARGIN + index * (cardWidth + cardGap)

    doc.setFillColor(245, 244, 255)
    doc.setDrawColor(...BRAND)
    doc.roundedRect(x, cursorY, cardWidth, 20, 2, 2, 'FD')
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(kpi.label.toUpperCase(), x + 3, cursorY + 6)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(11)
    doc.setTextColor(...DARK)
    doc.text(kpi.value, x + 3, cursorY + 14)
  })

  cursorY += 26

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...MUTED)
  doc.text(
    `Discounts: ${money(discounts)}    |    Average Order Value: ${money(averageOrder)}`,
    MARGIN,
    cursorY
  )
  cursorY += 10

  // ---- Daily sales trend chart ----
  const dailyTrend = (Array.isArray(data.dailySales) ? data.dailySales : [])
    .filter((day: any) => day && day.date)
    .sort((a: any, b: any) => new Date(a.date).getTime() - new Date(b.date).getTime())

  if (dailyTrend.length > 0) {
    ensureSpace(58)

    addSection('Sales Trend', `Daily revenue across ${dailyTrend.length} day(s) in the selected period.`)

    drawLineArea(doc, {
      x: MARGIN,
      y: cursorY,
      width: contentWidth,
      height: 42,
      labels: dailyTrend.map((day: any) =>
        new Date(day.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
      ),
      values: dailyTrend.map((day: any) => num(day.revenue)),
      color: BRAND,
      moneyAxis: true
    })

    cursorY += 54
  }

  // ---- Weekly sales report ----
  const weeklyRows = buildWeeklyRows(data.dailySales)

  ensureSpace(weeklyRows.length > 0 ? 92 : 30)

  addSection('Sales Analytics - Weekly Report', 'Grouped by week starting Sunday, from daily sales in the selected period.')

  if (weeklyRows.length > 0) {
    drawVerticalBars(doc, {
      x: MARGIN,
      y: cursorY,
      width: contentWidth,
      height: 44,
      labels: weeklyRows.map((_, index) => `W${index + 1}`),
      values: weeklyRows.map(week => week.revenue),
      color: BRAND,
      moneyAxis: true
    })

    cursorY += 54

    const weeklyBody = weeklyRows.map(week => [
      week.label,
      count(week.days),
      count(week.orders),
      money(week.revenue),
      money(week.vat),
      money(week.net),
      money(week.discounts)
    ])

    weeklyBody.push([
      'TOTAL',
      count(weeklyRows.reduce((sum, w) => sum + w.days, 0)),
      count(weeklyRows.reduce((sum, w) => sum + w.orders, 0)),
      money(weeklyRows.reduce((sum, w) => sum + w.revenue, 0)),
      money(weeklyRows.reduce((sum, w) => sum + w.vat, 0)),
      money(weeklyRows.reduce((sum, w) => sum + w.net, 0)),
      money(weeklyRows.reduce((sum, w) => sum + w.discounts, 0))
    ])

    addTable(
      [['Week', 'Days', 'Orders', 'Sales', 'VAT', 'Net Collection', 'Discounts']],
      weeklyBody,
      [36, 12, 16, 30, 28, 32, 28]
    )
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text('No daily sales data available for this period.', MARGIN, cursorY)
    cursorY += 10
  }

  // ---- Peak hours ----
  const hourly = (Array.isArray(data.hourlySales) ? data.hourlySales : [])
    .filter((hour: any) => num(hour?.orderCount) > 0)
    .sort((a: any, b: any) => num(b.orderCount) - num(a.orderCount))

  const hourlyTotal = hourly.reduce((sum, hour: any) => sum + num(hour.orderCount), 0)
  const hourlyChronological = [...hourly].sort((a: any, b: any) => num(a.hour) - num(b.hour))

  ensureSpace(hourly.length > 0 ? 92 : 30)

  addSection(
    'Peak Hours Details',
    hourly.length > 0 ? `${count(hourlyTotal)} orders across ${hourly.length} active hours (busiest first).` : undefined
  )

  if (hourly.length > 0) {
    drawDonut(doc, {
      cx: MARGIN + 26,
      cy: cursorY + 25,
      radius: 19,
      thickness: 7,
      segments: hourlyChronological.map((hour: any, index: number) => ({
        label: `${String(num(hour.hour)).padStart(2, '0')}:00`,
        value: num(hour.orderCount),
        color: PALETTE[index % PALETTE.length]
      })),
      centerTop: count(hourlyTotal),
      centerBottom: 'orders',
      legendX: MARGIN + 62,
      legendY: cursorY + 3,
      legendWidth: contentWidth - 62,
      formatValue: value => `${count(value)} orders`
    })

    cursorY += 56

    addTable(
      [['Hour', 'Orders', 'Revenue', 'Share of Orders']],
      hourly.map((hour: any) => [
        `${String(num(hour.hour)).padStart(2, '0')}:00`,
        count(hour.orderCount),
        money(hour.revenue),
        `${hourlyTotal > 0 ? ((num(hour.orderCount) / hourlyTotal) * 100).toFixed(1) : '0.0'}%`
      ]),
      [30, 30, 45, 77]
    )
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text('No hourly order data available for this period.', MARGIN, cursorY)
    cursorY += 10
  }

  // ---- Payment methods ----
  const payments = (Array.isArray(data.paymentMethods) ? data.paymentMethods : [])
    .map((method: any) => ({
      label: String(method.method || method.paymentMethod || 'Unknown'),
      count: num(method.count),
      total: num(method.total ?? method.amount)
    }))
    .sort((a, b) => b.total - a.total)

  const paymentTotal = payments.reduce((sum, method) => sum + method.total, 0)

  ensureSpace(payments.length > 0 ? 86 : 30)

  addSection('Payment Methods')

  if (payments.length > 0) {
    drawDonut(doc, {
      cx: MARGIN + 22,
      cy: cursorY + 19,
      radius: 16,
      thickness: 6,
      segments: payments.map((method, index) => ({
        label: method.label.charAt(0).toUpperCase() + method.label.slice(1),
        value: method.total,
        color: PALETTE[index % PALETTE.length]
      })),
      centerTop: money(paymentTotal),
      centerBottom: 'collected',
      legendX: MARGIN + 54,
      legendY: cursorY + 6,
      legendWidth: contentWidth - 54,
      formatValue: value => money(value)
    })

    cursorY += 46

    addTable(
      [['Method', 'Orders', 'Collected', 'Share']],
      payments.map(method => [
        method.label.charAt(0).toUpperCase() + method.label.slice(1),
        count(method.count),
        money(method.total),
        `${paymentTotal > 0 ? ((method.total / paymentTotal) * 100).toFixed(1) : '0.0'}%`
      ]),
      [60, 30, 50, 42]
    )
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text('No payment data available for this period.', MARGIN, cursorY)
    cursorY += 10
  }

  // ---- Top 10 selling items ----
  const topItems = (Array.isArray(data.topProducts) ? data.topProducts : []).slice(0, 10)
  const topItemsRowHeight = 5.6

  ensureSpace(topItems.length > 0 ? 16 + topItems.length * topItemsRowHeight + 24 : 30)

  addSection('Top 10 Selling Items')

  if (topItems.length > 0) {
    cursorY = drawHorizontalBars(doc, {
      x: MARGIN,
      y: cursorY,
      width: contentWidth,
      rowHeight: topItemsRowHeight,
      items: topItems.map((item: any) => ({
        label: item.name || 'Unknown Item',
        value: num(item.totalRevenue),
        display: money(item.totalRevenue)
      })),
      color: BRAND
    })

    cursorY += 10

    addTable(
      [['#', 'Item', 'Category', 'Qty Sold', 'Revenue']],
      topItems.map((item: any, index: number) => [
        String(index + 1),
        item.name || 'Unknown Item',
        item.category || '-',
        count(item.totalQuantity),
        money(item.totalRevenue)
      ]),
      [10, 70, 45, 25, 32]
    )
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text('No item sales data available for this period.', MARGIN, cursorY)
    cursorY += 10
  }

  // ---- Category performance ----
  const categorySource = data.categoryPerformance?.length ? data.categoryPerformance : data.categorySales

  const categories = (Array.isArray(categorySource) ? categorySource : [])
    .map((category: any) => ({
      name: category.categoryName || category.name || 'Unknown',
      quantity: num(category.totalQuantity),
      revenue: num(category.totalRevenue)
    }))
    .sort((a, b) => b.revenue - a.revenue)

  const categoryTotal = categories.reduce((sum, category) => sum + category.revenue, 0)
  const categoryRowHeight = 5.2

  ensureSpace(categories.length > 0 ? 16 + categories.length * categoryRowHeight + 24 : 30)

  addSection('Category Performance')

  if (categories.length > 0) {
    cursorY = drawHorizontalBars(doc, {
      x: MARGIN,
      y: cursorY,
      width: contentWidth,
      rowHeight: categoryRowHeight,
      items: categories.map(category => ({
        label: category.name,
        value: category.revenue,
        display: money(category.revenue)
      })),
      color: hexToRgb('#00CFE8')
    })

    cursorY += 10

    addTable(
      [['Category', 'Qty Sold', 'Revenue', 'Share']],
      categories.map(category => [
        category.name,
        count(category.quantity),
        money(category.revenue),
        `${categoryTotal > 0 ? ((category.revenue / categoryTotal) * 100).toFixed(1) : '0.0'}%`
      ]),
      [70, 30, 50, 32]
    )
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...MUTED)
    doc.text('No category data available for this period.', MARGIN, cursorY)
  }

  // ---- Footers ----
  const totalPages = doc.getNumberOfPages()

  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...MUTED)
    doc.text(`Source: dashboard reports - deleted orders excluded`, MARGIN, pageHeight - 8)
    doc.text(`Page ${page} of ${totalPages}`, pageWidth - MARGIN, pageHeight - 8, { align: 'right' })
  }

  doc.save(`Dashboard_Report_${fileStamp()}.pdf`)
}

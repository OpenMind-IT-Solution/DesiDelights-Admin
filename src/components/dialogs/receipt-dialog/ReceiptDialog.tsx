'use client'

import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'

import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  IconButton,
  TextField,
  Typography
} from '@mui/material'
import { Cash, Close, CreditCard, Printer, Receipt } from 'mdi-material-ui'

import { formatMoney } from '@/utils/formatMoney'

export interface ReceiptItem {
  name: string
  quantity: number
  total: number
  vatRate?: number
  addons?: { name: string; price: number }[]
}

export interface ReceiptRestaurant {
  name?: string
  tagline?: string
  address?: string
  city?: string
  phoneNumber?: string
  website?: string
  vatNumber?: string
  posId?: string
  rel?: string
  terminal?: string
  pluHash?: string
  ticketTeller?: string
  ticketSignature?: string
  controlModuleId?: string
  vatCardId?: string
}

export interface ReceiptDialogHandle {
  captureReceiptImage: () => Promise<string | null>
}

interface ReceiptDialogProps {
  open: boolean
  onClose: () => void
  orderNumber: number | string | null
  items: ReceiptItem[]
  subtotal: number
  vatByRate?: Record<string, number>
  vatTotal?: number
  total: number
  grandTotal?: number
  discountAmount?: number
  discountType?: string
  discountValue?: number
  readOnly?: boolean
  showPlaceOrder?: boolean
  isPlacing?: boolean
  onPlaceOrder?: () => void
  onBeforePrint?: () => Promise<number | string | null | undefined | void>
  paymentMethod?: string
  onPaymentMethodChange?: (value: string) => void
  orderType?: string
  onOrderTypeChange?: (value: string) => void
  tableNumber?: string | number
  cashierName?: string
  cashReceived?: number | null
  onCashReceivedChange?: (value: number | null) => void
  transactionId?: string
  receiptNumber?: number | string
  terminalId?: number | string
  customerName?: string
  onCustomerNameChange?: (value: string) => void
  customerPhone?: string
  onCustomerPhoneChange?: (value: string) => void
  customerEmail?: string
  onCustomerEmailChange?: (value: string) => void
  customerNotes?: string
  onCustomerNotesChange?: (value: string) => void
  restaurant?: ReceiptRestaurant
  createdAt?: string | Date | null

  /** Currency the order was placed in (e.g. 'eur', 'usd') — defaults to EUR */
  currency?: string
}

type ReceiptTheme = 'screen' | 'print'

interface ReceiptRenderOptions {
  restaurant: ReceiptRestaurant
  orderNumber: number | string | null
  createdAt?: string | Date | null
  items: ReceiptItem[]
  subtotal: number
  vatByRate?: Record<string, number>
  vatTotal?: number
  total: number
  grandTotal?: number
  discountAmount?: number
  discountType?: string
  discountValue?: number
  paymentMethod?: string
  customerName?: string
  customerPhone?: string
  customerEmail?: string
  customerNotes?: string
  orderType?: string
  tableNumber?: string | number
  cashierName?: string
  cashReceived?: number | null
  transactionId?: string
  receiptNumber?: number | string
  terminalId?: number | string

  /** Currency the order was placed in (e.g. 'eur', 'usd') */
  currency?: string
}

const THEMES: Record<ReceiptTheme, { width: string; fontSize: number; small: number; qtyW: number; priceW: number; labelW: number; sep: number; star: number }> = {
  screen: { width: '320px', fontSize: 12, small: 10, qtyW: 26, priceW: 70, labelW: 96, sep: 6, star: 44 },
  print: { width: '72mm', fontSize: 11, small: 9, qtyW: 24, priceW: 62, labelW: 92, sep: 5, star: 40 }
}

// Fallbacks so the receipt always shows the store details + Belgian fiscal footer,
// even when the live database hasn't been seeded with these values.
const DEFAULT_RESTAURANT = {
  address: 'Rue de Genève 470D, 1030 Schaerbeek, Belgium',
  phoneNumber: '+32 456 86 34 96',
  vatNumber: 'BE 1027.187.240',
  posId: 'AQU00045903482',
  rel: 'QT240115BE',
  terminal: '1 - 70:4A:0E:E1:5B:14',
  pluHash: '8934247F',
  ticketTeller: '90411/90838 NS',
  ticketSignature: '5B16097DB3EED508244627831C7A909AAE4F2E99',
  controlModuleId: 'BMC05056482',
  vatCardId: '0889732894-001'
}

const esc = (value: unknown) =>
  String(value ?? '').replace(/[&<>"']/g, char => {
    const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

    return map[char] ?? char
  })

// Currency-aware money formatting (defaults to EUR when no currency is given)
const cap = (value: string) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : value)

const orderTypeLabel = (value?: string) => {
  if (!value) return ''
  const map: Record<string, string> = { 'dine-in': 'Dine-In', takeaway: 'Takeaway', delivery: 'Delivery', online: 'Online', pos: 'POS' }

  return map[value.toLowerCase()] || cap(value)
}

const buildReceiptHtml = (opts: ReceiptRenderOptions, theme: ReceiptTheme): string => {
  const T = THEMES[theme]

  // Currency-aware money formatting for the printed receipt
  const money = (value: number) => formatMoney(value, opts.currency ?? 'eur')

  const {
    restaurant,
    orderNumber,
    createdAt,
    items,
    subtotal,
    vatByRate,
    vatTotal,
    total,
    grandTotal,
    discountAmount,
    discountType,
    discountValue,
    paymentMethod,
    customerName,
    customerPhone,
    customerEmail,
    customerNotes,
    orderType,
    transactionId,
    receiptNumber,
    terminalId
  } = opts

  const payable = grandTotal ?? Math.max(0, total - (discountAmount ?? 0))
  const dateObj = createdAt ? new Date(createdAt) : new Date()

  // Merge restaurant data over the defaults, but only non-empty values win —
  // empty strings from an unseeded live DB must not hide the fallback details
  const source: Record<string, string | undefined> = {
    ...DEFAULT_RESTAURANT,
    ...Object.fromEntries(Object.entries(restaurant ?? {}).filter(([, v]) => v != null && String(v).trim() !== ''))
  }

  const restaurantName = esc((source.name ?? '').trim() || 'Desi Delights')
  const tagline = esc((source.tagline ?? '').trim() || 'Quick Bites, Happy Vibes')
  const phone = (source.phoneNumber ?? '').trim()
  const website = (source.website ?? '').trim()
  const vatNumber = (source.vatNumber ?? '').trim()

  // Split the address into street + city/postal lines like the reference receipt
  const rawAddress = (source.address ?? '').trim()
  let street = rawAddress
  let city = (source.city ?? '').trim()
  const lastComma = rawAddress.lastIndexOf(',')

  if (lastComma > 0) {
    street = rawAddress.slice(0, lastComma).trim()
    city = rawAddress.slice(lastComma + 1).trim()
  }

  // Belgian (Europe/Brussels) local time — matches the fiscal clock and the reference receipt
  const brussels = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Brussels',
    weekday: 'long',
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(dateObj)

  const bGet = (type: string) => brussels.find(part => part.type === type)?.value ?? ''
  const dateLine = `${bGet('weekday')} ${bGet('day')}-${bGet('month').replace(/^0/, '')}-${bGet('year')} ${bGet('hour')}:${bGet('minute')}:${bGet('second')}`

  const center = (content: string, size?: number) =>
    `<div style="text-align:center;${size ? `font-size:${size}px;` : ''}">${content}</div>`

  const starSep = () => `<div style="text-align:center;">${'*'.repeat(T.star)}</div>`

  const dashSep = () => `<div style="text-align:center;">${'-'.repeat(T.star)}</div>`

  const kv = (label: string, value: string) =>
    `<div style="display:flex;"><span style="width:${T.labelW}px;flex:none;">${label}</span><span style="flex:1;word-wrap:break-word;">${value}</span></div>`

  const totalRow = (label: string, value: string, bold = false) =>
    `<div style="display:flex;justify-content:space-between;${bold ? 'font-weight:bold;' : ''}"><span>${label}</span><span style="white-space:nowrap;">${value}</span></div>`

  const subRow = (label: string, value: string) =>
    `<div style="display:flex;justify-content:space-between;padding-left:${T.labelW}px;"><span>${label}</span><span style="white-space:nowrap;">${value}</span></div>`

  // 1. Restaurant header
  const header = [
    `<div style="text-align:center;font-weight:bold;font-size:${T.fontSize + 5}px;letter-spacing:1px;">${restaurantName}</div>`,
    center(tagline, T.small),
    ...(street ? [center(esc(street), T.small)] : []),
    ...(city ? [center(esc(city), T.small)] : []),
    ...(vatNumber ? [center(`BTW/VAT: ${esc(vatNumber)}`, T.small)] : []),
    ...(phone ? [center(`Tel: ${esc(phone)}`, T.small)] : []),
    ...(website ? [center(esc(website), T.small)] : [])
  ].join('')

  // 2. Order items (reference style: no column header, price with VAT-category suffix)
  const itemRows = items
    .map(item => {
      const row = `<div style="display:flex;padding:1px 0;">
        <span style="width:${T.qtyW}px;flex:none;">${item.quantity}</span>
        <span style="flex:1;padding-right:${T.small}px;word-wrap:break-word;">${esc(item.name)}</span>
        <span style="width:${T.priceW}px;flex:none;text-align:right;white-space:nowrap;">${money(item.total)} B</span>
      </div>`

      const addonLines = (item.addons ?? [])
        .map(
          addon => `<div style="display:flex;padding:0 0 1px ${T.qtyW}px;">
            <span style="flex:1;padding-right:${T.small}px;word-wrap:break-word;">+ ${esc(addon.name)}</span>
            <span style="width:${T.priceW}px;flex:none;text-align:right;white-space:nowrap;">${money(addon.price)}</span>
          </div>`
        )
        .join('')

      return row + addonLines
    })
    .join('')

  // 3. Totals (reference: "N Totaal" + "Belastbaar B-Middel" + rate lines)
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0)

  const vatRateRows =
    vatByRate && Object.keys(vatByRate).length > 0
      ? Object.entries(vatByRate)
          .sort(([a], [b]) => Number(a) - Number(b))
          .map(([rate, vat]) => subRow(`${rate}% B-Middel`, money(vat)))
          .join('')
      : (vatTotal ?? 0) > 0
        ? subRow('Btw', money(vatTotal ?? 0))
        : ''

  const discountLabel =
    discountType === 'percentage' && discountValue != null ? `Korting ${discountValue}%` : 'Korting'

  const totals = [
    totalRow(`${totalQty} Total`, money(payable), true),
    ...(subtotal > 0 ? [subRow('Belastbaar B-Middel', money(subtotal))] : []),
    vatRateRows,
    ...((discountAmount ?? 0) > 0 ? [subRow(discountLabel, `-${money(discountAmount ?? 0)}`)] : [])
  ].join('')

  // 4. Payment
  const payment = [
    totalRow(esc((paymentMethod || 'cash').toUpperCase()), money(payable)),
    ...(paymentMethod === 'card' && transactionId ? [totalRow('Transaction ID', esc(transactionId))] : [])
  ].join('')

  // 5. Date / receipt number (reference: shown after payment)
  const bottomInfo = [
    center(dateLine),
    ...(orderNumber != null ? [center(`#${String(orderNumber).padStart(6, '0')}`)] : []),
    ...(orderType ? [kv('Order Type:', orderTypeLabel(orderType))] : []),
    ...(customerName ? [kv('Customer:', esc(customerName))] : []),
    ...(customerPhone ? [kv('Phone:', esc(customerPhone))] : []),
    ...(customerEmail ? [kv('Email:', esc(customerEmail))] : []),
    ...(customerNotes ? [kv('Notes:', esc(customerNotes))] : []),
    ...(receiptNumber != null && orderNumber == null ? [kv('Receipt No:', esc(receiptNumber))] : []),
    ...(terminalId != null ? [kv('Terminal:', esc(terminalId))] : [])
  ].join('')

  const sidePadding = theme === 'screen' ? '0 12px' : '0 4mm'

  return `<div style="width:${T.width};box-sizing:border-box;padding:${sidePadding};margin:0 auto;background:#fff;color:#000;font-family:'Courier New',Courier,monospace;font-size:${T.fontSize}px;line-height:1.4;word-wrap:break-word;overflow-wrap:anywhere;">
    ${header}
    ${starSep()}
    ${itemRows}
    ${dashSep()}
    ${totals}
    ${payment}
    ${bottomInfo}
    ${starSep()}
    ${center('BEDANKT EN TOT ZIENS!')}
    ${starSep()}
  </div>`
}

// Prints the receipt as a raster image (matches the thermal-roll look)
const buildImagePrintDocument = (imageData: string, fileName: string): string => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Desi Delights - Receipt</title>
<style>
  @page { size: 80mm 297mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: #f4f4f4; }
  .dd-page { display: flex; flex-direction: column; align-items: center; }
  .dd-receipt-image { width: 80mm; max-width: 96vw; height: auto; display: block; box-shadow: 0 2px 10px rgba(0,0,0,0.15); }
  .dd-print-actions { display: flex; justify-content: center; gap: 10px; padding: 18px 0 28px; }
  .dd-print-actions button { padding: 10px 28px; border-radius: 6px; border: 1px solid #ccc; background: #fff; font-size: 14px; font-family: system-ui, -apple-system, sans-serif; cursor: pointer; }
  .dd-print-actions .primary { background: #1976d2; color: #fff; border-color: #1976d2; }
  @media print {
    body { background: #fff; }
    .dd-print-actions { display: none !important; }
    .dd-receipt-image { box-shadow: none; }
  }
</style>
</head>
<body>
  <div class="dd-page">
    <img id="dd-receipt-image" class="dd-receipt-image" src="${imageData}" />
    <div class="dd-print-actions">
      <button class="primary" type="button" onclick="window.print()">Print</button>
      <button type="button" onclick="ddDownload()">Download</button>
      <button type="button" onclick="window.close()">Close</button>
    </div>
  </div>
  <script>
    function ddDownload() {
      var img = document.getElementById('dd-receipt-image')
      if (!img) return
      var a = document.createElement('a')
      a.href = img.src
      a.download = '${fileName}'
      document.body.appendChild(a)
      a.click()
      a.remove()
    }
    // Fit the page height to the receipt image so Print produces one page
    window.addEventListener('load', function () {
      var img = document.getElementById('dd-receipt-image')
      if (!img || !img.naturalWidth) return
      var heightMm = Math.ceil((img.naturalHeight / img.naturalWidth) * 80 + 1)
      var style = document.createElement('style')
      style.innerHTML = '@page { size: 80mm ' + heightMm + 'mm; margin: 0; }'
      document.head.appendChild(style)
    })
  </script>
</body>
</html>`

// Fallback when image capture fails: print the receipt as styled HTML
const buildPrintDocument = (receiptHtml: string): string => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Desi Delights - Receipt</title>
<style>
  @page { size: 80mm 297mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { background: #f4f4f4; }
  .dd-page { display: flex; flex-direction: column; align-items: center; }
  .dd-receipt { background: #fff; width: 80mm; max-width: 96vw; padding: 2mm 4mm; }
  .dd-print-actions { display: flex; justify-content: center; gap: 10px; padding: 18px 0 28px; }
  .dd-print-actions button { padding: 10px 28px; border-radius: 6px; border: 1px solid #ccc; background: #fff; font-size: 14px; font-family: system-ui, -apple-system, sans-serif; cursor: pointer; }
  .dd-print-actions .primary { background: #1976d2; color: #fff; border-color: #1976d2; }
  @media print {
    body { background: #fff; }
    .dd-print-actions { display: none !important; }
  }
</style>
</head>
<body>
  <div class="dd-page">
    <div id="dd-receipt" class="dd-receipt">${receiptHtml}</div>
    <div class="dd-print-actions">
      <button class="primary" type="button" onclick="window.print()">Print</button>
      <button type="button" onclick="window.close()">Close</button>
    </div>
  </div>
  <script>
    // Fit the page height to the receipt so Print produces one page
    window.addEventListener('load', function () {
      var el = document.getElementById('dd-receipt')
      if (!el) return
      var heightMm = Math.ceil((el.getBoundingClientRect().height / 96) * 25.4 + 1)
      var style = document.createElement('style')
      style.innerHTML = '@page { size: 80mm ' + heightMm + 'mm; margin: 0; }'
      document.head.appendChild(style)
    })
  </script>
</body>
</html>`

// Shown instantly in the new tab while the order is created and the receipt image is generated
const ReceiptDialog = forwardRef<ReceiptDialogHandle, ReceiptDialogProps>(
  (
    {
      open,
      onClose,
      orderNumber,
      items,
      subtotal,
      vatByRate,
      vatTotal,
      total,
      grandTotal,
      discountAmount,
      discountType,
      discountValue,
      readOnly = false,
      showPlaceOrder = false,
      isPlacing = false,
      onPlaceOrder,
      onBeforePrint,
      paymentMethod = 'cash',
      onPaymentMethodChange,
      orderType,
      onOrderTypeChange,
      tableNumber,
      cashierName,
      cashReceived,
      onCashReceivedChange,
      transactionId,
      receiptNumber,
      terminalId,
      customerName = '',
      onCustomerNameChange,
      customerPhone = '',
      onCustomerPhoneChange,
      customerEmail = '',
      onCustomerEmailChange,
      customerNotes = '',
      onCustomerNotesChange,
      restaurant = {},
      createdAt,
      currency = 'eur'
    },
    ref
  ) => {
    const receiptPreviewRef = useRef<HTMLDivElement>(null)
    const receiptCaptureRef = useRef<HTMLDivElement>(null)
    const [printing, setPrinting] = useState(false)
    const [fallbackReceipt, setFallbackReceipt] = useState<string | null>(null)

    // Preload html2canvas while the user is looking at the preview so first print is instant
    useEffect(() => {
      import('html2canvas').catch(() => {
        // ignored
      })
    }, [])

    const payable = grandTotal ?? Math.max(0, total - (discountAmount ?? 0))
    const change = cashReceived != null ? Math.max(0, cashReceived - payable) : null

    // Currency-aware money formatting for the on-screen receipt
    const money = (value: number) => formatMoney(value, currency)

    const renderOptions = useMemo<ReceiptRenderOptions>(
      () => ({
        restaurant,
        orderNumber,
        createdAt,
        currency,
        items,
        subtotal,
        vatByRate,
        vatTotal,
        total,
        grandTotal,
        discountAmount,
        discountType,
        discountValue,
        paymentMethod,
        customerName,
        customerPhone,
        customerEmail,
        customerNotes,
        orderType,
        tableNumber,
        cashierName,
        cashReceived,
        transactionId,
        receiptNumber,
        terminalId
      }),
      [
        restaurant,
        orderNumber,
        createdAt,
        currency,
        items,
        subtotal,
        vatByRate,
        vatTotal,
        total,
        grandTotal,
        discountAmount,
        discountType,
        discountValue,
        paymentMethod,
        customerName,
        customerPhone,
        customerEmail,
        customerNotes,
        orderType,
        tableNumber,
        cashierName,
        cashReceived,
        transactionId,
        receiptNumber,
        terminalId
      ]
    )

    const receiptHtml = useMemo(() => buildReceiptHtml(renderOptions, 'screen'), [renderOptions])

    const captureReceiptImage = async (): Promise<string | null> => {
      // Use the hidden full-height template so tall receipts are never clipped by the
      // dialog's scrollable viewport (which used to cut off the address and footer);
      // fall back to the visible preview if the template isn't mounted.
      const el = receiptCaptureRef.current ?? receiptPreviewRef.current

      if (!el) return null

      let origLeft: string | null = null
      let origShadow: string | null = null

      try {
        // Let the layout settle (short timer — also works if this tab is ever backgrounded)
        await new Promise(r => setTimeout(r, 50))

        if (receiptCaptureRef.current) {
          origLeft = el.style.left
          el.style.left = '0'
          await new Promise(r => setTimeout(r, 30))
        } else {
          origShadow = el.style.boxShadow
          el.style.boxShadow = 'none'
          await new Promise(r => setTimeout(r, 30))
        }

        const mod = await import('html2canvas')
        const html2canvas: any = (mod as any).default ?? mod

        // Explicit window/canvas dimensions ensure the FULL receipt is rendered,
        // not just the part visible inside the dialog
        const canvas = await html2canvas(el, {
          scale: 2,
          useCORS: true,
          allowTaint: true,
          logging: false,
          backgroundColor: '#ffffff',
          scrollY: 0,
          windowWidth: el.scrollWidth,
          windowHeight: el.scrollHeight,
          width: el.scrollWidth,
          height: el.scrollHeight
        })

        return canvas.toDataURL('image/png')
      } catch (error) {
        console.error('Receipt image capture failed:', error)

        return null
      } finally {
        if (origLeft !== null && el.style) el.style.left = origLeft
        if (origShadow !== null && el.style) el.style.boxShadow = origShadow
      }
    }

    useImperativeHandle(ref, () => ({
      captureReceiptImage
    }))

    const handlePrint = async () => {
      setPrinting(true)
      setFallbackReceipt(null)

      try {
        let resolvedOrderNumber = orderNumber

        if (onBeforePrint) {
          const returned = await onBeforePrint()

          if (returned != null) resolvedOrderNumber = returned
        }

        // Capture the rendered receipt as an image (same look as the preview/thermal roll).
        // This runs BEFORE opening the tab so this page stays foregrounded the whole time —
        // a background tab would freeze the capture and make the receipt "buffer".
        const imageData = await captureReceiptImage()

        const documentHtml = imageData
          ? buildImagePrintDocument(imageData, `receipt-${resolvedOrderNumber ?? Date.now()}.png`)
          : buildPrintDocument(buildReceiptHtml({ ...renderOptions, orderNumber: resolvedOrderNumber }, 'print'))

        // Open the tab only once the receipt is ready — it appears fully rendered, never buffering
        const printWindow = window.open('', '_blank')

        if (printWindow) {
          printWindow.document.open()
          printWindow.document.write(documentHtml)
          printWindow.document.close()

          try {
            printWindow.focus()
          } catch {
            // ignored
          }
        } else {
          // Popup blocked: show the same print document in an in-page iframe instead
          setFallbackReceipt(documentHtml)
        }
      } finally {
        setPrinting(false)
        onClose()
      }
    }

    const handleOrderTypeChange = (value: string) => {
      onOrderTypeChange?.(value)
    }

    const handleCashReceivedChange = (value: string) => {
      onCashReceivedChange?.(value === '' ? null : Number(value))
    }

    const summaryLine = (label: string, value: string, bold = false) => (
      <Box key={label} sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
        <Typography variant='body2' color={bold ? 'text.primary' : 'text.secondary'}>{label}</Typography>
        <Typography variant='body2' fontWeight={bold ? 700 : 400}>{value}</Typography>
      </Box>
    )

    return (
      <>
        <Dialog
          open={open}
          onClose={onClose}
          maxWidth='lg'
          fullWidth
          scroll='paper'
          PaperProps={{ sx: { borderRadius: 3, maxHeight: '92vh' } }}
        >
          <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1.5, p: 2.5 }}>
            <Box
              sx={{
                width: 40,
                height: 40,
                borderRadius: 2,
                display: 'grid',
                placeItems: 'center',
                bgcolor: 'primary.light',
                color: 'primary.main'
              }}
            >
              <Receipt />
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant='h6' fontWeight={600} noWrap>
                {orderNumber ? `Receipt #${String(orderNumber).padStart(6, '0')}` : 'New Order Receipt'}
              </Typography>
              <Typography variant='caption' color='text.secondary'>
                Review the order, print the receipt, or place the order.
              </Typography>
            </Box>
            <IconButton onClick={onClose} size='small' aria-label='Close'>
              <Close fontSize='small' />
            </IconButton>
          </DialogTitle>
          <Divider />
          <DialogContent sx={{ p: 0 }}>
            <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, height: '100%' }}>
              {/* ── Order form ─────────────────────────────────────────────── */}
              <Box
                sx={{
                  p: 3,
                  width: { md: 380 },
                  flexShrink: 0,
                  borderRight: { md: '1px solid' },
                  borderColor: 'divider',
                  overflowY: 'auto'
                }}
              >
                {/* Payment method */}
                <Box sx={{ mb: 2.5 }}>
                  <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 1 }}>
                    Payment Method <Box component='span' color='error.main'>*</Box>
                  </Typography>
                  {readOnly ? (
                    <Typography variant='body1' fontWeight={600} textTransform='capitalize'>
                      {paymentMethod}
                    </Typography>
                  ) : (
                    <Box sx={{ display: 'flex', gap: 1.5 }}>
                      <Chip
                        icon={<Cash />}
                        label='Cash'
                        clickable
                        onClick={() => onPaymentMethodChange?.('cash')}
                        variant={paymentMethod === 'cash' ? 'filled' : 'outlined'}
                        color={paymentMethod === 'cash' ? 'primary' : 'default'}
                      />
                      <Chip
                        icon={<CreditCard />}
                        label='Card'
                        clickable
                        onClick={() => onPaymentMethodChange?.('card')}
                        variant={paymentMethod === 'card' ? 'filled' : 'outlined'}
                        color={paymentMethod === 'card' ? 'primary' : 'default'}
                      />
                    </Box>
                  )}
                </Box>

                {/* Order type */}
                {!readOnly && (
                  <Box sx={{ mb: 2.5 }}>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 1 }}>
                      Order Type
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap' }}>
                      {[['dine-in', 'Dine-In'], ['takeaway', 'Takeaway'], ['delivery', 'Delivery']].map(([value, label]) => (
                        <Chip
                          key={value}
                          label={label}
                          clickable
                          onClick={() => handleOrderTypeChange(value)}
                          variant={(orderType || 'dine-in') === value ? 'filled' : 'outlined'}
                          color={(orderType || 'dine-in') === value ? 'primary' : 'default'}
                        />
                      ))}
                    </Box>
                  </Box>
                )}

                {/* Cash received */}
                {!readOnly && paymentMethod === 'cash' && (
                  <Box sx={{ mb: 2.5 }}>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 1 }}>
                      Cash Received
                    </Typography>
                    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start', mb: 1 }}>
                      <TextField
                        type='number'
                        size='small'
                        value={cashReceived ?? ''}
                        onChange={e => handleCashReceivedChange(e.target.value)}
                        placeholder={payable.toFixed(2)}
                        sx={{ width: 130 }}
                      />
                      <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
                        {[null, 5, 10, 20].map(extra => (
                          <Chip
                            key={extra ?? 'exact'}
                            label={extra == null ? 'Exact' : `+${money(extra)}`}
                            size='small'
                            clickable
                            onClick={() => onCashReceivedChange?.(extra == null ? payable : payable + extra)}
                          />
                        ))}
                      </Box>
                    </Box>
                    <Box
                      sx={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        bgcolor: 'action.hover',
                        borderRadius: 1,
                        px: 1.5,
                        py: 1
                      }}
                    >
                      <Typography variant='body2' color='text.secondary'>Change</Typography>
                      <Typography
                        variant='body2'
                        fontWeight={700}
                        color={(change ?? 0) > 0 ? 'success.main' : 'text.secondary'}
                      >
                        {money(change ?? 0)}
                      </Typography>
                    </Box>
                  </Box>
                )}

                {/* Customer details */}
                {!readOnly && (
                  <Box sx={{ mb: 2.5 }}>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 1.5 }}>
                      Customer Details (Optional)
                    </Typography>
                    <Box sx={{ display: 'grid', gap: 1.5, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                      <TextField
                        label='Customer Name'
                        value={customerName}
                        onChange={e => onCustomerNameChange?.(e.target.value)}
                        size='small'
                      />
                      <TextField
                        label='Phone Number'
                        value={customerPhone}
                        onChange={e => onCustomerPhoneChange?.(e.target.value)}
                        size='small'
                      />
                      <TextField
                        type='email'
                        label='Email Address'
                        value={customerEmail}
                        onChange={e => onCustomerEmailChange?.(e.target.value)}
                        helperText='Receipt will be emailed here'
                        size='small'
                        sx={{ gridColumn: { sm: '1 / -1' } }}
                      />
                      <TextField
                        label='Notes'
                        value={customerNotes}
                        onChange={e => onCustomerNotesChange?.(e.target.value)}
                        size='small'
                        multiline
                        minRows={2}
                        sx={{ gridColumn: { sm: '1 / -1' } }}
                      />
                    </Box>
                  </Box>
                )}

                {readOnly && (customerName || customerPhone || customerEmail || customerNotes) && (
                  <Box sx={{ mb: 2.5 }}>
                    <Typography variant='caption' color='text.secondary' sx={{ display: 'block', mb: 1 }}>
                      Customer
                    </Typography>
                    <Box sx={{ display: 'grid', gap: 0.5 }}>
                      {customerName && <Typography variant='body2'>{customerName}</Typography>}
                      {customerPhone && (
                        <Typography variant='body2' color='text.secondary'>{customerPhone}</Typography>
                      )}
                      {customerEmail && (
                        <Typography variant='body2' color='text.secondary'>{customerEmail}</Typography>
                      )}
                      {customerNotes && (
                        <Typography variant='body2' color='text.secondary'>Notes: {customerNotes}</Typography>
                      )}
                    </Box>
                  </Box>
                )}

                {/* Summary */}
                <Box sx={{ bgcolor: 'action.hover', border: '1px solid', borderColor: 'divider', borderRadius: 2, p: 2 }}>
                  <Typography variant='caption' color='text.secondary'>Order Summary</Typography>
                  <Box sx={{ mt: 1 }}>
                    {summaryLine('Items', String(items.reduce((sum, item) => sum + Number(item.quantity || 0), 0)))}
                    {summaryLine('Subtotal', money(subtotal))}
                    {(discountAmount ?? 0) > 0 && summaryLine('Discount', `- ${money(discountAmount ?? 0)}`)}
                    {summaryLine('VAT', money(vatTotal ?? 0))}
                    <Divider sx={{ my: 1 }} />
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <Typography fontWeight={700}>Total</Typography>
                      <Typography variant='h6' fontWeight={700} color='primary.main'>
                        {money(payable)}
                      </Typography>
                    </Box>
                  </Box>
                </Box>
              </Box>

              {/* ── Receipt preview ────────────────────────────────────────── */}
              <Box
                sx={{
                  flex: 1,
                  minWidth: 0,
                  p: 3,
                  bgcolor: 'background.default',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  overflowY: 'auto'
                }}
              >
                <Box sx={{ width: '100%', maxWidth: 360 }}>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant='caption' color='text.secondary'>Thermal preview (80 mm)</Typography>
                    <Typography variant='caption' color='text.secondary'>
                      #{orderNumber ?? '-'}
                    </Typography>
                  </Box>
                  <div
                    ref={receiptPreviewRef}
                    style={{ boxShadow: '0 4px 18px rgba(0, 0, 0, 0.15)', background: '#fff', borderRadius: 4, overflow: 'hidden' }}
                    dangerouslySetInnerHTML={{ __html: receiptHtml }}
                  />
                </Box>
              </Box>
            </Box>
          </DialogContent>
          <Divider />
          <DialogActions sx={{ p: 2.5, justifyContent: 'space-between', gap: 1.5 }}>
            <Button onClick={onClose} color='inherit'>Close</Button>
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <Button variant='outlined' startIcon={<Printer />} onClick={handlePrint} disabled={printing}>
                {printing ? 'Printing...' : 'Print Receipt'}
              </Button>
              {showPlaceOrder && (
                <Button variant='contained' onClick={onPlaceOrder} disabled={isPlacing}>
                  {isPlacing ? 'Placing...' : 'Place Order'}
                </Button>
              )}
            </Box>
          </DialogActions>
        </Dialog>

        {/* Hidden receipt template for image capture (kept for receipt image saved to the backend) */}
        <div
          ref={receiptCaptureRef}
          style={{ position: 'fixed', left: -9999, top: 0, background: '#fff', color: '#000', zIndex: -1 }}
          dangerouslySetInnerHTML={{ __html: receiptHtml }}
        />

        {/* Fallback when the browser blocks the print tab (rare): show the same document in-page */}
        {fallbackReceipt && (
          <Box
            sx={{
              position: 'fixed',
              inset: 0,
              zIndex: 2100,
              bgcolor: 'rgba(0, 0, 0, 0.55)',
              display: 'flex',
              flexDirection: 'column',
              p: 2,
              gap: 2
            }}
          >
            <iframe title='Receipt' srcDoc={fallbackReceipt} style={{ flex: 1, width: '100%', border: 0, background: '#fff' }} />
            <Box sx={{ display: 'flex', justifyContent: 'center', gap: 2 }}>
              <Button
                variant='contained'
                startIcon={<Printer />}
                onClick={() => {
                  const iframe = document.querySelector<HTMLIFrameElement>('iframe[title="Receipt"]')

                  iframe?.contentWindow?.print()
                }}
              >
                Print
              </Button>
              <Button variant='tonal' onClick={() => setFallbackReceipt(null)}>
                Close
              </Button>
            </Box>
          </Box>
        )}
      </>
    )
  }
)

ReceiptDialog.displayName = 'ReceiptDialog'

export default ReceiptDialog

'use client'

import { useEffect, useState, forwardRef } from 'react'

import Box from '@mui/material/Box'
import Typography from '@mui/material/Typography'
import Card from '@mui/material/Card'
import CardContent from '@mui/material/CardContent'
import Divider from '@mui/material/Divider'
import MenuItem from '@mui/material/MenuItem'
import Select from '@mui/material/Select'
import FormControl from '@mui/material/FormControl'
import Button from '@mui/material/Button'
import { useSession } from 'next-auth/react'
import { toast } from 'react-toastify'

import { post } from '@/services/apiService'
import { restaurantEndpoints } from '@/services/endpoints/restaurant'
import AppReactDatepicker from '@/libs/styles/AppReactDatepicker'

import { useDashboardContext, type DateRangePreset } from './DashboardContext'

const DATE_PRESETS: { value: DateRangePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: 'last7', label: 'Last 7 Days' },
  { value: 'last30', label: 'Last 30 Days' },
  { value: 'thisMonth', label: 'This Month' },
  { value: 'lastMonth', label: 'Last Month' },
  { value: 'custom', label: 'Custom Range' }
]

const formatDay = (value: string): string =>
  new Date(value).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })

const presetButtonSx = (active: boolean) => ({
  borderRadius: '20px',
  textTransform: 'none' as const,
  fontSize: '0.78rem',
  fontWeight: active ? 600 : 500,
  minWidth: 'auto',
  px: 2,
  py: 0.7,
  borderColor: active ? 'primary.main' : 'divider',
  color: active ? 'primary.contrastText' : 'text.secondary',
  whiteSpace: 'nowrap' as const,
  '&:hover': active ? {} : { borderColor: 'primary.main', color: 'primary.main' }
})

const actionButtonSx = {
  borderRadius: '8px',
  textTransform: 'none' as const,
  fontSize: '0.8rem',
  fontWeight: 500,
  whiteSpace: 'nowrap' as const,
  px: 1.75
}

// ---- Custom range picker field ----

const parseIsoDate = (value: string): Date | null => {
  if (!value) return null

  const [year, month, day] = value.split('-').map(Number)

  if (!year || !month || !day) return null

  return new Date(year, month - 1, day)
}

// Local date parts (not toISOString) so late-evening picks never shift a day back
const toIsoDate = (date: Date): string => {
  const pad = (value: number) => String(value).padStart(2, '0')

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

const rangeFieldSx = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: 1,
  px: 1.5,
  py: 0.75,
  borderRadius: '20px',
  border: '1px solid',
  borderColor: 'divider',
  bgcolor: 'background.paper',
  minWidth: 260,
  transition: 'border-color 0.2s ease, box-shadow 0.2s ease',
  '&:hover': { borderColor: 'primary.main' },
  '&:focus-within': {
    borderColor: 'primary.main',
    boxShadow: '0 0 0 3px rgb(var(--mui-palette-primary-mainChannel) / 0.15)'
  }
}

type RangeFieldInputProps = {
  value?: string
  placeholder?: string
} & Record<string, any>

/** Input rendered by the range picker: shows "start - end", or a hint while the end date is pending. */
const RangeFieldInput = forwardRef<HTMLInputElement, RangeFieldInputProps>((props, ref) => {
  const { value = '', placeholder, ...rest } = props

  // react-datepicker formats an unfinished range as "22 Dec 2026 - "
  const awaitingEndDate = value.trim().endsWith('-')

  return (
    <input
      ref={ref}
      value={awaitingEndDate ? '' : value}
      placeholder={awaitingEndDate ? 'Pick end date...' : placeholder}
      style={{
        border: 'none',
        background: 'transparent',
        outline: 'none',
        color: 'var(--mui-palette-text-primary)',
        fontFamily: 'inherit',
        fontSize: '0.78rem',
        fontWeight: 600,
        width: '100%',
        minWidth: 185,
        padding: 0,
        cursor: 'text'
      }}
      {...rest}
    />
  )
})

type DashboardHeaderProps = {
  data?: any
  loading?: boolean
}

const DashboardHeader = ({ data, loading = false }: DashboardHeaderProps) => {
  const { data: session } = useSession()

  const {
    dateRangePreset,
    setDateRangePreset,
    customStartDate,
    customEndDate,
    setCustomStartDate,
    setCustomEndDate,
    dateRange,
    refresh,
    selectedRestaurantId,
    setSelectedRestaurantId,
    restaurants,
    setRestaurants
  } = useDashboardContext()

  const [belgiumTime, setBelgiumTime] = useState('')
  const [rangeDraft, setRangeDraft] = useState<[Date | null, Date | null]>([null, null])

  useEffect(() => {
    const update = () => {
      setBelgiumTime(
        new Date().toLocaleString('en-GB', {
          timeZone: 'Europe/Brussels',
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit'
        })
      )
    }

    update()
    const interval = setInterval(update, 1000)

    return () => clearInterval(interval)
  }, [])

  // A half-picked range only matters while the Custom Range preset is active
  useEffect(() => {
    if (dateRangePreset !== 'custom') {
      setRangeDraft([null, null])
    }
  }, [dateRangePreset])

  useEffect(() => {
    const fetchRestaurants = async () => {
      try {
        const result = await post(restaurantEndpoints.getRestaurant, { page: 1, limit: 100 })

        if (result?.data?.restaurants) {
          const list = result.data.restaurants.map((r: any) => ({ id: r.id, name: r.name }))

          setRestaurants(list)

          const userRestIds = (session?.user as any)?.restaurantId

          if (Array.isArray(userRestIds) && userRestIds.length === 1) {
            setSelectedRestaurantId(userRestIds[0])
          } else if (list.length === 1) {
            setSelectedRestaurantId(list[0].id)
          }
        }
      } catch {
        // silent
      }
    }

    fetchRestaurants()
  }, [session, setRestaurants, setSelectedRestaurantId])

  const contextStart = parseIsoDate(customStartDate)
  const contextEnd = parseIsoDate(customEndDate)
  const pickerStart = rangeDraft[0] ?? contextStart
  const pickerEnd = rangeDraft[0] ? null : contextEnd

  const handleRangeChange = (dates: [Date | null, Date | null]) => {
    const [start, end] = dates

    if (start && end) {
      // Commit both dates together so the dashboard only refetches once the range is complete
      setCustomStartDate(toIsoDate(start))
      setCustomEndDate(toIsoDate(end))
      setRangeDraft([null, null])
    } else {
      setRangeDraft([start, null])
    }
  }

  const handleCalendarClose = () => {
    setRangeDraft([null, null])
  }

  const handleExportPdf = async () => {
    try {
      const { exportDashboardReportPdf } = await import('@/utils/exportDashboardReport')
      const periodLabel = DATE_PRESETS.find(p => p.value === dateRangePreset)?.label || 'Custom Range'

      const restaurantLabel = selectedRestaurantId
        ? restaurants.find(r => r.id === selectedRestaurantId)?.name || `Restaurant #${selectedRestaurantId}`
        : 'All Restaurants'

      exportDashboardReportPdf(data || {}, {
        periodLabel: `${periodLabel}: ${new Date(dateRange.startDate).toLocaleDateString('en-GB')} - ${new Date(dateRange.endDate).toLocaleDateString('en-GB')}`,
        restaurantLabel
      })
      toast.success('Dashboard PDF exported successfully.')
    } catch (err) {
      console.error('Failed to export dashboard PDF', err)
      toast.error('Failed to export dashboard PDF.')
    }
  }

  return (
    <Card sx={{ mb: 4 }}>
      <CardContent sx={{ p: '20px !important' }}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', md: 'row' },
            alignItems: { xs: 'flex-start', md: 'center' },
            justifyContent: 'space-between',
            gap: 2
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant='h4' sx={{ fontWeight: 700, mb: 0.5 }}>
              Dashboard
            </Typography>
            <Typography variant='body2' color='text.disabled'>
              {`Welcome back, ${session?.user?.name || 'Admin'}! Here\u2019s what\u2019s happening today.`}
            </Typography>
            <Typography variant='caption' color='primary' sx={{ mt: 0.5, display: 'block' }}>
              {belgiumTime} (Brussels Time)
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap', flexShrink: 0 }}>
            {restaurants.length > 1 && (
              <FormControl size='small' sx={{ minWidth: 190 }}>
                <Select
                  value={selectedRestaurantId ?? ''}
                  onChange={e => setSelectedRestaurantId(Number(e.target.value) || null)}
                  displayEmpty
                >
                  <MenuItem value=''>
                    <em>All Restaurants</em>
                  </MenuItem>
                  {restaurants.map(r => (
                    <MenuItem key={r.id} value={r.id}>
                      {r.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            )}

            <Button
              size='small'
              variant='outlined'
              onClick={refresh}
              startIcon={<i className='tabler-refresh' />}
              sx={actionButtonSx}
            >
              Refresh
            </Button>

            <Button
              size='small'
              variant='contained'
              onClick={handleExportPdf}
              disabled={loading || !data?.salesSummary}
              startIcon={<i className='tabler-file-type-pdf' />}
              sx={{ ...actionButtonSx, px: 2 }}
            >
              Export PDF
            </Button>
          </Box>
        </Box>

        <Divider sx={{ my: 2.5 }} />

        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
            <i className='tabler-calendar text-base' style={{ color: 'var(--mui-palette-primary-main)' }} />
            <Typography
              variant='caption'
              color='text.secondary'
              sx={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.6 }}
            >
              Period
            </Typography>
          </Box>

          <Box sx={{ display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
            {DATE_PRESETS.map(p => (
              <Button
                key={p.value}
                size='small'
                variant={dateRangePreset === p.value ? 'contained' : 'outlined'}
                color={dateRangePreset === p.value ? 'primary' : 'inherit'}
                onClick={() => setDateRangePreset(p.value)}
                sx={presetButtonSx(dateRangePreset === p.value)}
              >
                {p.label}
              </Button>
            ))}
          </Box>

          {dateRangePreset === 'custom' && (
            <Box sx={rangeFieldSx}>
              <i className='tabler-calendar text-base' style={{ color: 'var(--mui-palette-text-secondary)' }} />
              <AppReactDatepicker
                selectsRange
                startDate={pickerStart ?? undefined}
                endDate={pickerEnd ?? undefined}
                selected={pickerStart}
                onChange={handleRangeChange}
                onCalendarClose={handleCalendarClose}
                dateFormat='dd MMM yyyy'
                placeholderText='Select date range'
                todayButton='Today'
                customInput={<RangeFieldInput />}
                boxProps={{ sx: { flex: 1, minWidth: 185 } }}
              />
            </Box>
          )}

          <Box sx={{ ml: { xs: 0, md: 'auto' }, display: 'flex', alignItems: 'center', gap: 1, flexShrink: 0 }}>
            <Typography variant='caption' color='text.disabled'>
              Showing
            </Typography>
            <Typography variant='caption' color='text.primary' sx={{ fontWeight: 600 }}>
              {`${formatDay(dateRange.startDate)} - ${formatDay(dateRange.endDate)}`}
            </Typography>
          </Box>
        </Box>
      </CardContent>
    </Card>
  )
}

export default DashboardHeader

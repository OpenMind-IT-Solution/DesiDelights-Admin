/**
 * Currency-aware money formatting (multi-currency support).
 * Falls back to EUR formatting when the currency is missing/unknown.
 */
export const formatMoney = (value: number, currency?: string | null): string => {
  const amount = Number(value) || 0
  const code = (currency || 'eur').toUpperCase()

  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(amount)
  } catch {
    // Unknown currency code — keep a readable fallback
    return `${code} ${amount.toFixed(2)}`
  }
}

export default formatMoney

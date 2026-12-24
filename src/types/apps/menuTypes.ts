export type MenuItems = {
  id: number
  name: string
  description: string
  price: number
  menuImages: string[]
  status: boolean
  tag?: string
  offer?: string
  vatRate?: number
  priority?: number
  categories?: {
    id: number
    name: string
  }[]
  categoryId?: number[]

  /** Translated names keyed by locale, e.g. { en: 'Paneer Tikka', nl: '...' } */
  nameTranslations?: Record<string, string> | null

  /** Translated descriptions keyed by locale */
  descriptionTranslations?: Record<string, string> | null

  /** Explicit per-currency prices, e.g. { eur: 8.93, usd: 9.64 } */
  prices?: Record<string, number> | null
}

export type Menu = {
  menuItems: MenuItems[]
}

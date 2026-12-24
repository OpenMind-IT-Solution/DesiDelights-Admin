export type Category = {
  id: number
  description: string
  name: string
  status: string
  vatRate?: number

  /** Translated names keyed by locale, e.g. { en: 'Appetizers', nl: 'Voorgerechten' } */
  nameTranslations?: Record<string, string> | null

  /** Translated descriptions keyed by locale */
  descriptionTranslations?: Record<string, string> | null
}

export type CategoryTypes = {
  categories: Category[]
}
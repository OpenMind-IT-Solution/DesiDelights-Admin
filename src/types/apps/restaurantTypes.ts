export type RestaurantTypes = {
  id: number
  name: string
  address: string
  phoneNumber: string
  email: string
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
  description: string
  status: string

  /** Restaurant-locked language ('en' | 'nl') — null = not locked yet */
  language?: string | null

  /** Restaurant-locked currency ('eur' | 'usd') — null = not locked yet */
  currency?: string | null
}

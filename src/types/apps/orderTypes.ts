export type OrderItemType = {
  id: number
  name: string
  quantity: number
  price: number
}

export type OrderType = {
  id: number
  status: 'pending' | 'placed' | 'confirmed' | 'out_for_delivery' | 'completed' | 'cancelled' | 'deleted'
  totalAmount: number
  paymentStatus: 'paid' | 'unpaid' | 'refunded'
  orderType: 'delivery' | 'pickup'
  deliveryAddress: string

  /** Currency the order was placed in (e.g. 'eur', 'usd') */
  currency?: string

  /** Locale the order was placed in (e.g. 'en', 'nl') */
  locale?: string
  orderItems?: OrderItemType[]
  items?: OrderItemType[]
  subtotal?: number
  taxAmount?: number
  discountAmount?: number
  couponCode?: string | null
  deliveryCharge?: number
  paymentMethod?: string
  receiptImage?: string
  createdAt?: string
  customerName?: string
  notes?: string
  deliveryTime?: string
}

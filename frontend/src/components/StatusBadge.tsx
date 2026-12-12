import { Badge } from './ui/Badge'
import {
  EXCHANGE_STATUS_META,
  PRODUCT_STATUS_META,
  REQUEST_STATUS_META,
} from '../lib/constants'
import type { ExchangeRequestStatus, ExchangeStatus, ProductStatus } from '../types'

export function ProductStatusBadge({ status }: { status: ProductStatus }) {
  const meta = PRODUCT_STATUS_META[status]
  return <Badge className={meta.className}>{meta.label}</Badge>
}

export function RequestStatusBadge({ status }: { status: ExchangeRequestStatus }) {
  const meta = REQUEST_STATUS_META[status]
  return <Badge className={meta.className}>{meta.label}</Badge>
}

export function ExchangeStatusBadge({ status }: { status: ExchangeStatus }) {
  const meta = EXCHANGE_STATUS_META[status]
  return <Badge className={meta.className}>{meta.label}</Badge>
}

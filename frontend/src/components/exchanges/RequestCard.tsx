import { Link } from 'react-router-dom'
import { ArrowRight, Check, MessageCircle, Repeat2, X, Undo2 } from 'lucide-react'
import type { ExchangeRequestItem } from '../../types'
import { formatRelative } from '../../lib/format'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { RequestStatusBadge } from '../StatusBadge'

interface ProductSideProps {
  label: string
  title: string
  thumbnail: string | null
  city: string
  locality: string
  to: string
}

function ProductSide({ label, title, thumbnail, city, locality, to }: ProductSideProps) {
  return (
    <Link to={to} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 transition hover:bg-cream/70">
      <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-parchment">
        {thumbnail ? (
          <img src={thumbnail} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-muted/50">
            <Repeat2 className="size-5" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <p className="truncate text-sm font-semibold text-ink">{title}</p>
        <p className="truncate text-[11px] text-muted">{locality}, {city}</p>
      </div>
    </Link>
  )
}

interface RequestCardProps {
  request: ExchangeRequestItem
  mode: 'incoming' | 'outgoing'
  onAccept?: (request: ExchangeRequestItem) => void
  onDecline?: (request: ExchangeRequestItem) => void
  onWithdraw?: (request: ExchangeRequestItem) => void
  busy?: boolean
}

export function RequestCard({
  request,
  mode,
  onAccept,
  onDecline,
  onWithdraw,
  busy,
}: RequestCardProps) {
  const counterpart = mode === 'incoming' ? request.requester : request.owner
  const exchangeId = request.exchange_id

  return (
    <article className="surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={counterpart.full_name} src={counterpart.avatar_url} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">
              {mode === 'incoming' ? `${counterpart.full_name} sent you a request` : `Your request to ${counterpart.full_name}`}
            </p>
            <p className="text-xs text-muted">{formatRelative(request.created_at)}</p>
          </div>
        </div>
        <RequestStatusBadge status={request.status} />
      </div>

      <div className="flex items-center gap-1 px-2 py-2 sm:px-3">
        <ProductSide
          label="They offer" 
          title={request.offered_product.title}
          thumbnail={request.offered_product.thumbnail_url}
          city={request.offered_product.city}
          locality={request.offered_product.locality}
          to={`/products/${request.offered_product.id}`}
        />
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
          <ArrowRight className="size-4" />
        </span>
        <ProductSide
          label="They want"
          title={request.requested_product.title}
          thumbnail={request.requested_product.thumbnail_url}
          city={request.requested_product.city}
          locality={request.requested_product.locality}
          to={`/products/${request.requested_product.id}`}
        />
      </div>

      {request.message && (
        <p className="mx-4 mb-3 rounded-xl bg-cream/80 px-3.5 py-2.5 text-sm leading-relaxed text-muted sm:mx-5">
          “{request.message}”
        </p>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sand bg-cream/40 px-4 py-3 sm:px-5">
        {request.conversation_id && (
          <Link to={`/chat/${request.conversation_id}`}>
            <Button variant="ghost" size="sm">
              <MessageCircle className="size-4" />
              Chat
            </Button>
          </Link>
        )}
        {mode === 'incoming' && request.status === 'pending' && (
          <>
            <Button variant="outline" size="sm" onClick={() => onDecline?.(request)} disabled={busy}>
              <X className="size-4" />
              Decline
            </Button>
            <Button size="sm" onClick={() => onAccept?.(request)} loading={busy}>
              <Check className="size-4" />
              Accept exchange
            </Button>
          </>
        )}
        {mode === 'outgoing' && request.status === 'pending' && (
          <Button variant="outline" size="sm" onClick={() => onWithdraw?.(request)} disabled={busy}>
            <Undo2 className="size-4" />
            Withdraw
          </Button>
        )}
        {exchangeId && (
          <Link to={`/exchanges/${exchangeId}`}>
            <Button size="sm" variant={request.status === 'accepted' ? 'primary' : 'outline'}>
              <Repeat2 className="size-4" />
              View exchange
            </Button>
          </Link>
        )}
      </div>
    </article>
  )
}

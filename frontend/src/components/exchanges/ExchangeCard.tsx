import { Link } from 'react-router-dom'
import {
  CalendarCheck2,
  Check,
  CheckCircle2,
  MessageCircle,
  Repeat2,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react'
import type { ExchangeItem } from '../../types'
import { formatRelative } from '../../lib/format'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'
import { ExchangeStatusBadge } from '../StatusBadge'

function ProductMini({
  title,
  thumbnail,
  owner,
  productId,
}: {
  title: string
  thumbnail: string | null
  owner: string
  productId: string
}) {
  return (
    <Link
      to={`/products/${productId}`}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl p-2 transition hover:bg-cream/70"
    >
      <div className="size-14 shrink-0 overflow-hidden rounded-lg bg-parchment">
        {thumbnail ? (
          <img src={thumbnail} alt="" className="size-full object-cover" />
        ) : (
          <div className="grid size-full place-items-center text-muted/40">
            <Repeat2 className="size-5" />
          </div>
        )}
      </div>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-ink">{title}</p>
        <p className="truncate text-[11px] text-muted">from {owner}</p>
      </div>
    </Link>
  )
}

interface ExchangeCardProps {
  exchange: ExchangeItem
  currentUserId: string
  onConfirm: (exchange: ExchangeItem) => void
  onCancel: (exchange: ExchangeItem) => void
  onDispute: (exchange: ExchangeItem) => void
  onReview: (exchange: ExchangeItem) => void
  busy?: boolean
}

export function ExchangeCard({
  exchange,
  currentUserId,
  onConfirm,
  onCancel,
  onDispute,
  onReview,
  busy,
}: ExchangeCardProps) {
  const isOwner = exchange.owner.id === currentUserId
  const myConfirmation = isOwner ? exchange.owner_confirmed_at : exchange.requester_confirmed_at
  const otherConfirmation = isOwner ? exchange.requester_confirmed_at : exchange.owner_confirmed_at
  const other = isOwner ? exchange.requester : exchange.owner

  return (
    <article className="surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sand px-4 py-3 sm:px-5">
        <div className="flex min-w-0 items-center gap-2.5">
          <Avatar name={other.full_name} src={other.avatar_url} size="sm" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink">
              Swap with {other.full_name}
            </p>
            <p className="inline-flex items-center gap-1 text-xs text-muted">
              <CalendarCheck2 className="size-3.5" />
              {formatRelative(exchange.created_at)}
            </p>
          </div>
        </div>
        <ExchangeStatusBadge status={exchange.status} />
      </div>

      <div className="flex items-center gap-1 px-2 py-2 sm:px-3">
        <ProductMini title={exchange.product_a.title} thumbnail={exchange.product_a.thumbnail_url} owner={exchange.owner.full_name} productId={exchange.product_a.id} />
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700">
          <Repeat2 className="size-4" />
        </span>
        <ProductMini title={exchange.product_b.title} thumbnail={exchange.product_b.thumbnail_url} owner={exchange.requester.full_name} productId={exchange.product_b.id} />
      </div>

      {exchange.status === 'in_progress' && (
        <div className="mx-4 mb-3 rounded-xl bg-cream/70 px-3.5 py-3 text-xs text-muted sm:mx-5">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
            <span className="inline-flex items-center gap-1.5">
              <span className={`grid size-4 place-items-center rounded-full ${exchange.owner_confirmed_at ? 'bg-brand-600 text-white' : 'border border-sand bg-white'}`}>
                {exchange.owner_confirmed_at && <Check className="size-2.5" />}
              </span>
              {exchange.owner.full_name.split(' ')[0]} confirmed
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className={`grid size-4 place-items-center rounded-full ${exchange.requester_confirmed_at ? 'bg-brand-600 text-white' : 'border border-sand bg-white'}`}>
                {exchange.requester_confirmed_at && <Check className="size-2.5" />}
              </span>
              {exchange.requester.full_name.split(' ')[0]} confirmed
            </span>
          </div>
        </div>
      )}

      {exchange.status === 'disputed' && exchange.dispute_reason && (
        <div className="mx-4 mb-3 flex items-start gap-2 rounded-xl bg-rose-50 px-3.5 py-3 text-xs text-rose-900 sm:mx-5">
          <ShieldAlert className="mt-0.5 size-4 shrink-0" />
          <span>{exchange.dispute_reason}</span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-sand bg-cream/40 px-4 py-3 sm:px-5">
        {exchange.conversation_id && (
          <Link to={`/chat/${exchange.conversation_id}`}>
            <Button variant="ghost" size="sm">
              <MessageCircle className="size-4" />
              Chat
            </Button>
          </Link>
        )}
        <Link to={`/exchanges/${exchange.id}`}>
          <Button variant="outline" size="sm">Details</Button>
        </Link>
        {exchange.status === 'in_progress' && (
          <>
            <Button variant="ghost" size="sm" onClick={() => onDispute(exchange)} disabled={busy}>
              <ShieldAlert className="size-4" />
              Report issue
            </Button>
            <Button variant="ghost" size="sm" onClick={() => onCancel(exchange)} disabled={busy}>
              <X className="size-4" />
              Cancel
            </Button>
            {myConfirmation ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
                <CheckCircle2 className="size-4" />
                {otherConfirmation ? 'Completing…' : 'Waiting for the other person'}
              </span>
            ) : (
              <Button size="sm" onClick={() => onConfirm(exchange)} loading={busy}>
                <Check className="size-4" />
                Confirm handover
              </Button>
            )}
          </>
        )}
        {exchange.status === 'completed' && (
          exchange.my_review_submitted ? (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-brand-50 px-3 py-2 text-xs font-medium text-brand-800">
              <CheckCircle2 className="size-4" />
              Review submitted
            </span>
          ) : (
            <Button size="sm" onClick={() => onReview(exchange)}>
              <Star className="size-4" />
              Leave a review
            </Button>
          )
        )}
      </div>
    </article>
  )
}

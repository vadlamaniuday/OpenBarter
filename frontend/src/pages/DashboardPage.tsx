import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CheckCircle2,
  Inbox,
  MessageCircle,
  Package,
  Plus,
  Repeat2,
  Send,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import type {
  DashboardSummary,
  ExchangeItem,
  ExchangeRequestItem,
  Page,
} from '../types'
import { formatRelative } from '../lib/format'
import { Button } from '../components/ui/Button'
import { EmptyState, PageLoader } from '../components/ui/Feedback'
import { Avatar } from '../components/ui/Avatar'
import { RequestStatusBadge, ExchangeStatusBadge } from '../components/StatusBadge'

const CARDS = [
  { key: 'active_listings', label: 'Active listings', icon: Package, to: '/dashboard/listings', tone: 'bg-brand-50 text-brand-700' },
  { key: 'incoming_pending', label: 'Incoming requests', icon: Inbox, to: '/dashboard/requests/incoming', tone: 'bg-amber-50 text-amber-700' },
  { key: 'outgoing_pending', label: 'Outgoing requests', icon: Send, to: '/dashboard/requests/outgoing', tone: 'bg-sky-50 text-sky-700' },
  { key: 'active', label: 'Active exchanges', icon: Repeat2, to: '/dashboard/exchanges/active', tone: 'bg-violet-50 text-violet-700' },
  { key: 'completed', label: 'Completed swaps', icon: CheckCircle2, to: '/dashboard/exchanges/completed', tone: 'bg-brand-50 text-brand-700' },
  { key: 'unread_messages', label: 'Unread messages', icon: MessageCircle, to: '/chat', tone: 'bg-rose-50 text-rose-700' },
] as const

export function DashboardPage() {
  const { user } = useAuth()

  const { data: summary } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: async () => (await api.get<DashboardSummary>('/dashboard/summary')).data,
  })

  const { data: incoming } = useQuery({
    queryKey: ['requests', 'incoming', 'dashboard'],
    queryFn: async () =>
      (await api.get<Page<ExchangeRequestItem>>('/exchange-requests/incoming', { params: { page_size: 3 } })).data,
  })

  const { data: active } = useQuery({
    queryKey: ['exchanges', 'active', 'dashboard'],
    queryFn: async () =>
      (await api.get<Page<ExchangeItem>>('/exchanges', { params: { status: 'active', page_size: 3 } })).data,
  })

  if (!summary) return <PageLoader label="Loading your dashboard…" />

  return (
    <div className="page-shell py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Dashboard</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
            Hello, {user?.full_name.split(' ')[0]}.
          </h1>
          <p className="mt-2 text-sm text-muted">
            Here is what is happening with your listings and exchanges.
          </p>
        </div>
        <Link to="/listings/new">
          <Button>
            <Plus className="size-4" />
            List an item
          </Button>
        </Link>
      </div>

      <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {CARDS.map((card) => (
          <Link
            key={card.key}
            to={card.to}
            className="group rounded-2xl border border-sand bg-white p-4 shadow-soft transition hover:-translate-y-0.5 hover:shadow-lift"
          >
            <span className={`grid size-9 place-items-center rounded-xl ${card.tone}`}>
              <card.icon className="size-5" />
            </span>
            <p className="mt-3 font-display text-2xl font-extrabold text-ink">
              {summary[card.key]}
            </p>
            <p className="text-xs leading-snug text-muted">{card.label}</p>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-sand px-5 py-4">
            <h2 className="font-display text-base font-bold text-ink">Recent incoming requests</h2>
            <Link to="/dashboard/requests/incoming" className="text-xs font-semibold text-brand-700 hover:underline">
              View all
            </Link>
          </div>
          {incoming && incoming.items.length > 0 ? (
            <div className="divide-y divide-sand">
              {incoming.items.map((request) => (
                <Link
                  key={request.id}
                  to="/dashboard/requests/incoming"
                  className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-cream/60"
                >
                  <Avatar name={request.requester.full_name} src={request.requester.avatar_url} size="sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {request.requester.full_name} wants “{request.requested_product.title}”
                    </p>
                    <p className="truncate text-xs text-muted">
                      Offering “{request.offered_product.title}” · {formatRelative(request.created_at)}
                    </p>
                  </div>
                  <RequestStatusBadge status={request.status} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-6">
              <EmptyState icon={Inbox} title="No incoming requests" description="When someone offers a swap for your listing, it will show up here." className="border-0 bg-transparent py-6" />
            </div>
          )}
        </section>

        <section className="surface overflow-hidden">
          <div className="flex items-center justify-between border-b border-sand px-5 py-4">
            <h2 className="font-display text-base font-bold text-ink">Active exchanges</h2>
            <Link to="/dashboard/exchanges/active" className="text-xs font-semibold text-brand-700 hover:underline">
              View all
            </Link>
          </div>
          {active && active.items.length > 0 ? (
            <div className="divide-y divide-sand">
              {active.items.map((exchange) => (
                <Link
                  key={exchange.id}
                  to={`/exchanges/${exchange.id}`}
                  className="flex items-center gap-3 px-5 py-3.5 transition hover:bg-cream/60"
                >
                  <span className="grid size-9 place-items-center rounded-xl bg-violet-50 text-violet-700">
                    <Repeat2 className="size-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink">
                      {exchange.product_a.title} ↔ {exchange.product_b.title}
                    </p>
                    <p className="text-xs text-muted">
                      {exchange.owner_confirmed_at && exchange.requester_confirmed_at
                        ? 'Both sides confirmed'
                        : exchange.owner_confirmed_at || exchange.requester_confirmed_at
                          ? 'One side confirmed'
                          : 'Awaiting handover confirmation'}
                    </p>
                  </div>
                  <ExchangeStatusBadge status={exchange.status} />
                </Link>
              ))}
            </div>
          ) : (
            <div className="p-6">
              <EmptyState icon={Repeat2} title="No active exchanges" description="Accepted requests become active exchanges here." className="border-0 bg-transparent py-6" />
            </div>
          )}
        </section>
      </div>

      <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { to: '/dashboard/listings', label: 'My listings', icon: Package },
          { to: '/dashboard/requests/incoming', label: 'Exchange requests', icon: Inbox },
          { to: '/chat', label: 'Chat inbox', icon: MessageCircle },
          { to: '/settings/profile', label: 'Profile settings', icon: ArrowRight },
        ].map((link) => (
          <Link
            key={link.to}
            to={link.to}
            className="flex items-center justify-between rounded-xl border border-sand bg-white px-4 py-3 text-sm font-semibold text-ink transition hover:border-brand-200 hover:bg-brand-50/40"
          >
            <span className="flex items-center gap-2">
              <link.icon className="size-4 text-brand-700" />
              {link.label}
            </span>
            <ArrowRight className="size-4 text-muted" />
          </Link>
        ))}
      </div>
    </div>
  )
}

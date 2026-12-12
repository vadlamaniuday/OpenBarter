import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Inbox, Send } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useToast } from '../hooks/useToast'
import type { ExchangeItem, ExchangeRequestItem, Page } from '../types'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/Feedback'
import { Pagination } from '../components/ui/Pagination'
import { Tabs } from '../components/ui/Tabs'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { RequestCard } from '../components/exchanges/RequestCard'

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'pending', label: 'Pending' },
  { value: 'accepted', label: 'Accepted' },
  { value: 'rejected', label: 'Declined' },
  { value: 'withdrawn', label: 'Withdrawn' },
  { value: 'expired', label: 'Expired' },
]

type PendingAction = { type: 'accept' | 'reject' | 'withdraw'; request: ExchangeRequestItem } | null

export function RequestsPage({ mode }: { mode: 'incoming' | 'outgoing' }) {
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('all')
  const [page, setPage] = useState(1)
  const [action, setAction] = useState<PendingAction>(null)

  const endpoint = mode === 'incoming' ? '/exchange-requests/incoming' : '/exchange-requests/outgoing'
  const { data, isLoading } = useQuery({
    queryKey: ['requests', mode, tab, page],
    queryFn: async () => {
      const params: Record<string, string | number> = { page, page_size: 10 }
      if (tab !== 'all') params.status = tab
      return (await api.get<Page<ExchangeRequestItem>>(endpoint, { params })).data
    },
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['requests'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    queryClient.invalidateQueries({ queryKey: ['exchanges'] })
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
  }

  const accept = useMutation({
    mutationFn: async (request: ExchangeRequestItem) =>
      (await api.post<ExchangeItem>(`/exchange-requests/${request.id}/accept`)).data,
    onSuccess: (exchange) => {
      toast.success('Exchange accepted — both listings are now reserved')
      setAction(null)
      invalidate()
      navigate(`/exchanges/${exchange.id}`)
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, 'Could not accept the request'))
      setAction(null)
      invalidate()
    },
  })

  const reject = useMutation({
    mutationFn: async (request: ExchangeRequestItem) =>
      api.post(`/exchange-requests/${request.id}/reject`),
    onSuccess: () => {
      toast.success('Request declined')
      setAction(null)
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not decline the request')),
  })

  const withdraw = useMutation({
    mutationFn: async (request: ExchangeRequestItem) =>
      api.post(`/exchange-requests/${request.id}/withdraw`),
    onSuccess: () => {
      toast.success('Request withdrawn')
      setAction(null)
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not withdraw the request')),
  })

  const confirmAction = () => {
    if (!action) return
    if (action.type === 'accept') accept.mutate(action.request)
    if (action.type === 'reject') reject.mutate(action.request)
    if (action.type === 'withdraw') withdraw.mutate(action.request)
  }

  const copy =
    mode === 'incoming'
      ? {
          eyebrow: 'Exchange requests',
          title: 'Incoming requests',
          description: 'People offering a swap for one of your listings. Accepting reserves both products.',
          emptyTitle: 'No incoming requests yet',
          emptyBody: 'When someone offers an exchange for your listing, it will appear here.',
          emptyIcon: Inbox,
        }
      : {
          eyebrow: 'Exchange requests',
          title: 'Outgoing requests',
          description: 'Requests you have sent to other members. You can withdraw while they are pending.',
          emptyTitle: 'You have not sent any requests',
          emptyBody: 'Find something you want in the marketplace and offer one of your listings.',
          emptyIcon: Send,
        }

  return (
    <div className="page-shell py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">{copy.eyebrow}</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">{copy.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">{copy.description}</p>
        </div>
        <Button variant="outline" onClick={() => navigate('/explore')}>
          Browse marketplace
        </Button>
      </div>

      <Tabs
        items={STATUS_TABS}
        value={tab}
        onChange={(value) => {
          setTab(value)
          setPage(1)
        }}
        className="mt-6"
      />

      <div className="mt-6 space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted">Loading requests…</p>
        ) : data && data.items.length > 0 ? (
          <>
            {data.items.map((request) => (
              <RequestCard
                key={request.id}
                request={request}
                mode={mode}
                busy={accept.isPending || reject.isPending || withdraw.isPending}
                onAccept={(item) => setAction({ type: 'accept', request: item })}
                onDecline={(item) => setAction({ type: 'reject', request: item })}
                onWithdraw={(item) => setAction({ type: 'withdraw', request: item })}
              />
            ))}
            <Pagination page={data.page} pages={data.pages} onChange={setPage} className="mt-7" />
          </>
        ) : (
          <EmptyState
            icon={copy.emptyIcon}
            title={copy.emptyTitle}
            description={copy.emptyBody}
            action={<Button onClick={() => navigate('/explore')}>Explore listings</Button>}
          />
        )}
      </div>

      <ConfirmDialog
        open={Boolean(action)}
        onClose={() => setAction(null)}
        title={
          action?.type === 'accept'
            ? 'Accept this exchange?'
            : action?.type === 'reject'
              ? 'Decline this request?'
              : 'Withdraw this request?'
        }
        description={
          action?.type === 'accept'
            ? 'Both products will be reserved and other pending requests involving them will expire. You can coordinate the handover in chat.'
            : action?.type === 'reject'
              ? 'The other person will be notified. Your listing stays available.'
              : 'The owner will be notified and your request will be closed. Your listing stays available.'
        }
        confirmLabel={action?.type === 'accept' ? 'Accept exchange' : action?.type === 'reject' ? 'Decline' : 'Withdraw'}
        variant={action?.type === 'accept' ? 'primary' : 'danger'}
        loading={accept.isPending || reject.isPending || withdraw.isPending}
        onConfirm={confirmAction}
      >
        {action?.type === 'accept' && (
          <div className="rounded-xl bg-brand-50 p-4 text-sm text-brand-900">
            <p className="font-semibold">{action.request.offered_product.title}</p>
            <p className="text-center text-xs text-brand-700">will be exchanged for</p>
            <p className="font-semibold">{action.request.requested_product.title}</p>
          </div>
        )}
      </ConfirmDialog>
    </div>
  )
}

export function IncomingRequestsPage() {
  return <RequestsPage mode="incoming" />
}

export function OutgoingRequestsPage() {
  return <RequestsPage mode="outgoing" />
}

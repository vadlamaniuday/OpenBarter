import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Circle,
  MessageCircle,
  Repeat2,
  ShieldAlert,
  Star,
  X,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import type { ExchangeItem } from '../types'
import { formatCurrency, formatDateTime } from '../lib/format'
import { Avatar } from '../components/ui/Avatar'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState, PageLoader } from '../components/ui/Feedback'
import { Modal } from '../components/ui/Modal'
import { Field, Textarea } from '../components/ui/Form'
import { ExchangeStatusBadge } from '../components/StatusBadge'
import { ReviewModal } from '../components/exchanges/ReviewModal'

export function ExchangeDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [disputeOpen, setDisputeOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reason, setReason] = useState('')

  const { data: exchange, isLoading } = useQuery({
    queryKey: ['exchange', id],
    queryFn: async () => (await api.get<ExchangeItem>(`/exchanges/${id}`)).data,
    enabled: Boolean(id),
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['exchange', id] })
    queryClient.invalidateQueries({ queryKey: ['exchanges'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const confirm = useMutation({
    mutationFn: async () => (await api.post<ExchangeItem>(`/exchanges/${id}/confirm`)).data,
    onSuccess: (result) => {
      setConfirmOpen(false)
      toast.success(result.status === 'completed' ? 'Exchange completed!' : 'Handover confirmed')
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not confirm the handover')),
  })

  const cancel = useMutation({
    mutationFn: async () => api.post(`/exchanges/${id}/cancel`),
    onSuccess: () => {
      setCancelOpen(false)
      toast.success('Exchange cancelled')
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not cancel the exchange')),
  })

  const dispute = useMutation({
    mutationFn: async () => api.post(`/exchanges/${id}/dispute`, { reason }),
    onSuccess: () => {
      setDisputeOpen(false)
      setReason('')
      toast.success('Issue reported for review')
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not report the issue')),
  })

  if (isLoading) return <PageLoader label="Loading exchange…" />
  if (!exchange || !user) {
    return (
      <div className="page-shell py-16">
        <EmptyState icon={Repeat2} title="Exchange not found" description="It may not exist or you may not be a participant." action={<Link to="/dashboard"><Button>Dashboard</Button></Link>} />
      </div>
    )
  }

  const isOwner = exchange.owner.id === user.id
  const myConfirmation = isOwner ? exchange.owner_confirmed_at : exchange.requester_confirmed_at
  const other = isOwner ? exchange.requester : exchange.owner
  const inProgress = exchange.status === 'in_progress'
  const timeline = [
    { label: 'Exchange created', at: exchange.created_at, done: true },
    { label: 'Handover confirmed by you', at: myConfirmation, done: Boolean(myConfirmation) },
    {
      label: `Handover confirmed by ${other.full_name.split(' ')[0]}`,
      at: isOwner ? exchange.requester_confirmed_at : exchange.owner_confirmed_at,
      done: Boolean(isOwner ? exchange.requester_confirmed_at : exchange.owner_confirmed_at),
    },
    {
      label:
        exchange.status === 'completed'
          ? 'Exchange completed'
          : exchange.status === 'cancelled'
            ? 'Exchange cancelled'
            : exchange.status === 'disputed'
              ? 'Issue reported'
              : 'Awaiting both confirmations',
      at: exchange.completed_at ?? exchange.cancelled_at ?? null,
      done: exchange.status === 'completed' || exchange.status === 'cancelled' || exchange.status === 'disputed',
    },
  ]

  return (
    <div className="page-shell max-w-5xl py-8 sm:py-10">
      <Link to="/dashboard/exchanges/active" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand-700">
        <ArrowLeft className="size-4" />
        Back to exchanges
      </Link>

      <div className="mt-5 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Exchange</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
            {exchange.product_a.title} <span className="text-muted">↔</span> {exchange.product_b.title}
          </h1>
          <p className="mt-2 text-sm text-muted">
            Started {formatDateTime(exchange.created_at)} · with {other.full_name}
          </p>
        </div>
        <ExchangeStatusBadge status={exchange.status} />
      </div>

      {exchange.status === 'disputed' && (
        <Alert variant="error" className="mt-5" title="This exchange has an open issue">
          {exchange.dispute_reason ?? 'An administrator is reviewing the details.'}
        </Alert>
      )}

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2">
            {[
              { product: exchange.product_a, owner: exchange.owner, label: isOwner ? 'Your product' : `${exchange.owner.full_name}'s product` },
              { product: exchange.product_b, owner: exchange.requester, label: isOwner ? `${exchange.requester.full_name}'s product` : 'Your product' },
            ].map(({ product, owner, label }) => (
              <div key={product.id} className="surface overflow-hidden">
                <Link to={`/products/${product.id}`} className="block">
                  <div className="aspect-[4/3] bg-parchment">
                    {product.thumbnail_url ? (
                      <img src={product.thumbnail_url} alt={product.title} className="size-full object-cover" />
                    ) : (
                      <div className="grid size-full place-items-center text-muted/40"><Repeat2 className="size-8" /></div>
                    )}
                  </div>
                </Link>
                <div className="p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{label}</p>
                  <Link to={`/products/${product.id}`} className="mt-1 block font-display text-base font-bold text-ink hover:text-brand-700">
                    {product.title}
                  </Link>
                  <div className="mt-2 flex items-center gap-2 text-xs text-muted">
                    <Avatar name={owner.full_name} src={owner.avatar_url} size="xs" />
                    {owner.full_name} · {product.locality}
                  </div>
                  <p className="mt-2 text-xs text-brand-800">
                    Ref. {formatCurrency(product.reference_value)}
                  </p>
                </div>
              </div>
            ))}
          </section>

          <section className="surface p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-ink">Handover progress</h2>
            <ol className="mt-4 space-y-4">
              {timeline.map((step, index) => (
                <li key={index} className="flex gap-3">
                  <span className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full ${step.done ? 'bg-brand-600 text-white' : 'bg-parchment text-muted'}`}>
                    {step.done ? <Check className="size-3.5" /> : <Circle className="size-3" />}
                  </span>
                  <div>
                    <p className={`text-sm ${step.done ? 'font-semibold text-ink' : 'text-muted'}`}>{step.label}</p>
                    {step.at && <p className="text-xs text-muted">{formatDateTime(step.at)}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>

          {exchange.status === 'completed' && (
            <section className="rounded-2xl border border-brand-200 bg-brand-50/70 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="flex items-center gap-2 font-display text-lg font-bold text-brand-950">
                    <CheckCircle2 className="size-5" />
                    Swap complete
                  </h2>
                  <p className="mt-1 text-sm text-brand-900/70">
                    {exchange.my_review_submitted
                      ? 'Thanks for leaving a review. Both products are now marked as exchanged.'
                      : 'Both products are marked as exchanged. Share your experience with the community.'}
                  </p>
                </div>
                {!exchange.my_review_submitted && (
                  <Button onClick={() => setReviewOpen(true)}>
                    <Star className="size-4" />
                    Leave a review
                  </Button>
                )}
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-4">
          <div className="surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Exchange partner</p>
            <Link to={`/users/${other.id}`} className="mt-3 flex items-center gap-3">
              <Avatar name={other.full_name} src={other.avatar_url} size="md" />
              <div className="min-w-0">
                <p className="truncate font-semibold text-ink">{other.full_name}</p>
                <p className="text-xs text-muted">{other.locality}, {other.city}</p>
              </div>
            </Link>
            {exchange.conversation_id && (
              <Link to={`/chat/${exchange.conversation_id}`} className="mt-4 block">
                <Button fullWidth>
                  <MessageCircle className="size-4" />
                  Open conversation
                </Button>
              </Link>
            )}
          </div>

          {inProgress && (
            <div className="surface space-y-2 p-5">
              <h2 className="font-display text-sm font-bold text-ink">Actions</h2>
              {myConfirmation ? (
                <Alert variant="info">You confirmed the handover. Waiting for {other.full_name.split(' ')[0]}.</Alert>
              ) : (
                <Button fullWidth onClick={() => setConfirmOpen(true)}>
                  <Check className="size-4" />
                  Confirm handover
                </Button>
              )}
              <Button fullWidth variant="outline" onClick={() => setDisputeOpen(true)}>
                <ShieldAlert className="size-4" />
                Report an issue
              </Button>
              <Button fullWidth variant="ghost" onClick={() => setCancelOpen(true)}>
                <X className="size-4" />
                Cancel exchange
              </Button>
            </div>
          )}

          <Alert variant="info" title="Meet safely">
            Choose a public place, inspect the items together, and only confirm once both of
            you are satisfied.
          </Alert>
        </aside>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title="Confirm the handover?"
        description="Only confirm once you have the other product in hand. The exchange completes when both sides confirm."
        confirmLabel="Yes, I received it"
        loading={confirm.isPending}
        onConfirm={() => confirm.mutate()}
      />
      <ConfirmDialog
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this exchange?"
        description="Both listings become available again and the other person is notified."
        confirmLabel="Cancel exchange"
        variant="danger"
        loading={cancel.isPending}
        onConfirm={() => cancel.mutate()}
      />
      <Modal
        open={disputeOpen}
        onClose={() => setDisputeOpen(false)}
        title="Report an issue"
        description="Explain what went wrong. An administrator will review this exchange."
        footer={
          <>
            <Button variant="outline" onClick={() => setDisputeOpen(false)}>Cancel</Button>
            <Button variant="danger" loading={dispute.isPending} disabled={reason.trim().length < 5} onClick={() => dispute.mutate()}>
              Submit report
            </Button>
          </>
        }
      >
        <Field label="What happened?" htmlFor="reason">
          <Textarea id="reason" rows={5} value={reason} onChange={(event) => setReason(event.target.value)} />
        </Field>
      </Modal>
      <ReviewModal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        exchangeId={exchange.id}
        revieweeName={other.full_name}
      />
    </div>
  )
}

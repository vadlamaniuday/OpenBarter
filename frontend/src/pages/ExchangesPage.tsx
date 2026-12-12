import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Repeat2 } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import type { ExchangeItem, Page } from '../types'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/Feedback'
import { Pagination } from '../components/ui/Pagination'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { Modal } from '../components/ui/Modal'
import { Field, Textarea } from '../components/ui/Form'
import { ExchangeCard } from '../components/exchanges/ExchangeCard'
import { ReviewModal } from '../components/exchanges/ReviewModal'

type CancelTarget = ExchangeItem | null
type DisputeTarget = ExchangeItem | null
type ReviewTarget = ExchangeItem | null

export function ExchangesPage({ variant }: { variant: 'active' | 'completed' }) {
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [page, setPage] = useState(1)
  const [confirmTarget, setConfirmTarget] = useState<ExchangeItem | null>(null)
  const [cancelTarget, setCancelTarget] = useState<CancelTarget>(null)
  const [disputeTarget, setDisputeTarget] = useState<DisputeTarget>(null)
  const [reviewTarget, setReviewTarget] = useState<ReviewTarget>(null)
  const [disputeReason, setDisputeReason] = useState('')

  const status = variant === 'active' ? 'active' : 'completed'
  const { data, isLoading } = useQuery({
    queryKey: ['exchanges', status, page],
    queryFn: async () =>
      (await api.get<Page<ExchangeItem>>('/exchanges', { params: { status, page, page_size: 8 } })).data,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['exchanges'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
    queryClient.invalidateQueries({ queryKey: ['products'] })
  }

  const confirm = useMutation({
    mutationFn: async (exchange: ExchangeItem) =>
      (await api.post<ExchangeItem>(`/exchanges/${exchange.id}/confirm`)).data,
    onSuccess: (exchange) => {
      setConfirmTarget(null)
      toast.success(
        exchange.status === 'completed'
          ? 'Exchange completed. You can now leave a review.'
          : 'Handover confirmed. Waiting for the other person.',
      )
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not confirm the handover')),
  })

  const cancel = useMutation({
    mutationFn: async (exchange: ExchangeItem) =>
      api.post(`/exchanges/${exchange.id}/cancel`),
    onSuccess: () => {
      setCancelTarget(null)
      toast.success('Exchange cancelled — both listings are available again')
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not cancel the exchange')),
  })

  const dispute = useMutation({
    mutationFn: async () => {
      if (!disputeTarget) return
      return api.post(`/exchanges/${disputeTarget.id}/dispute`, { reason: disputeReason })
    },
    onSuccess: () => {
      setDisputeTarget(null)
      setDisputeReason('')
      toast.success('Issue reported. An administrator will review it.')
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not report the issue')),
  })

  const copy =
    variant === 'active'
      ? {
          title: 'Active exchanges',
          description: 'Accepted swaps waiting for the physical handover. Both people must confirm.',
          emptyTitle: 'No active exchanges',
          emptyBody: 'Accept an incoming request to start an exchange, or wait for someone to accept yours.',
        }
      : {
          title: 'Completed exchanges',
          description: 'Successful swaps. Leave a review if you have not already.',
          emptyTitle: 'No completed exchanges yet',
          emptyBody: 'Once both people confirm a handover, the exchange appears here.',
        }

  return (
    <div className="page-shell py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Exchanges</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">{copy.title}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">{copy.description}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/dashboard/exchanges/active">
            <Button variant={variant === 'active' ? 'primary' : 'outline'} size="sm">Active</Button>
          </Link>
          <Link to="/dashboard/exchanges/completed">
            <Button variant={variant === 'completed' ? 'primary' : 'outline'} size="sm">Completed</Button>
          </Link>
        </div>
      </div>

      <div className="mt-6 space-y-4">
        {isLoading ? (
          <p className="text-sm text-muted">Loading exchanges…</p>
        ) : data && data.items.length > 0 && user ? (
          <>
            {data.items.map((exchange) => (
              <ExchangeCard
                key={exchange.id}
                exchange={exchange}
                currentUserId={user.id}
                busy={confirm.isPending}
                onConfirm={setConfirmTarget}
                onCancel={setCancelTarget}
                onDispute={setDisputeTarget}
                onReview={setReviewTarget}
              />
            ))}
            <Pagination page={data.page} pages={data.pages} onChange={setPage} className="mt-7" />
          </>
        ) : (
          <EmptyState
            icon={variant === 'active' ? Repeat2 : CheckCircle2}
            title={copy.emptyTitle}
            description={copy.emptyBody}
            action={<Link to="/dashboard/requests/incoming"><Button>View incoming requests</Button></Link>}
          />
        )}
      </div>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onClose={() => setConfirmTarget(null)}
        title="Confirm the handover?"
        description="Only confirm once you have received the other product. The exchange completes when both people confirm."
        confirmLabel="Yes, I received it"
        loading={confirm.isPending}
        onConfirm={() => confirmTarget && confirm.mutate(confirmTarget)}
      />

      <ConfirmDialog
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel this exchange?"
        description="Both listings become available again. The other person will be notified. This cannot be undone."
        confirmLabel="Cancel exchange"
        variant="danger"
        loading={cancel.isPending}
        onConfirm={() => cancelTarget && cancel.mutate(cancelTarget)}
      />

      <Modal
        open={Boolean(disputeTarget)}
        onClose={() => setDisputeTarget(null)}
        title="Report an issue"
        description="Tell us what went wrong. An administrator will review the exchange."
        footer={
          <>
            <Button variant="outline" onClick={() => setDisputeTarget(null)}>Cancel</Button>
            <Button
              variant="danger"
              loading={dispute.isPending}
              disabled={disputeReason.trim().length < 5}
              onClick={() => dispute.mutate()}
            >
              Submit report
            </Button>
          </>
        }
      >
        <Field label="What happened?" htmlFor="dispute-reason" hint="At least 5 characters. Be specific and factual.">
          <Textarea
            id="dispute-reason"
            rows={5}
            value={disputeReason}
            onChange={(event) => setDisputeReason(event.target.value)}
            placeholder="The item was not as described…"
          />
        </Field>
      </Modal>

      <ReviewModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        exchangeId={reviewTarget?.id ?? ''}
        revieweeName={
          reviewTarget
            ? reviewTarget.owner.id === user?.id
              ? reviewTarget.requester.full_name
              : reviewTarget.owner.full_name
            : ''
        }
      />
    </div>
  )
}

export function ActiveExchangesPage() {
  return <ExchangesPage variant="active" />
}

export function CompletedExchangesPage() {
  return <ExchangesPage variant="completed" />
}

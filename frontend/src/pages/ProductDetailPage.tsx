import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Eye,
  Flag,
  MapPin,
  MessageSquareText,
  Pencil,
  Repeat2,
  ShieldCheck,
  Star,
  Trash2,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { CONDITION_LABELS } from '../lib/constants'
import { formatCurrency, formatDate, formatRelative } from '../lib/format'
import type { ProductDetailResponse, PublicUser } from '../types'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Alert } from '../components/ui/Alert'
import { EmptyState, PageLoader } from '../components/ui/Feedback'
import { ProductStatusBadge } from '../components/StatusBadge'
import { ImageGallery } from '../components/products/ImageGallery'
import { ProductCard } from '../components/products/ProductCard'
import { ExchangeRequestModal } from '../components/exchanges/ExchangeRequestModal'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [requestOpen, setRequestOpen] = useState(false)
  const [archiveOpen, setArchiveOpen] = useState(false)

  const { data, isLoading, isError } = useQuery({
    queryKey: ['product', id],
    queryFn: async () =>
      (await api.get<ProductDetailResponse>(`/products/${id}`)).data,
    enabled: Boolean(id),
  })

  const { data: ownerProfile } = useQuery({
    queryKey: ['profile', data?.product.owner.id],
    queryFn: async () =>
      (await api.get<PublicUser>(`/users/${data?.product.owner.id}`)).data,
    enabled: Boolean(data?.product.owner.id),
  })

  const archive = useMutation({
    mutationFn: async () => api.delete(`/products/${id}`),
    onSuccess: () => {
      toast.success('Listing archived')
      queryClient.invalidateQueries({ queryKey: ['products'] })
      queryClient.invalidateQueries({ queryKey: ['my-listings'] })
      navigate('/dashboard/listings')
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not archive the listing')),
  })

  if (isLoading) return <PageLoader label="Loading listing…" />
  if (isError || !data) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          icon={Repeat2}
          title="This listing is not available"
          description="It may have been removed, archived, or exchanged already."
          action={
            <Link to="/explore">
              <Button>Back to the marketplace</Button>
            </Link>
          }
        />
      </div>
    )
  }

  const product = data.product
  const isOwner = user?.id === product.owner.id
  const canRequest = !isOwner && product.status === 'available'

  return (
    <div className="page-shell py-8 sm:py-10">
      <nav className="flex flex-wrap items-center gap-1.5 text-sm text-muted" aria-label="Breadcrumb">
        <Link to="/explore" className="hover:text-brand-700">Explore</Link>
        <span aria-hidden="true">/</span>
        <Link to={`/explore?category=${product.category.id}`} className="hover:text-brand-700">
          {product.category.name}
        </Link>
        <span aria-hidden="true">/</span>
        <span className="truncate text-ink">{product.title}</span>
      </nav>

      <div className="mt-5 grid gap-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div>
          <ImageGallery images={product.images} title={product.title} />
        </div>

        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge className="bg-brand-50 text-brand-800 ring-brand-200">
              {product.category.name}
            </Badge>
            <Badge className="bg-white text-ink ring-sand">{CONDITION_LABELS[product.condition]}</Badge>
            <ProductStatusBadge status={product.status} />
          </div>
          <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight tracking-tight text-ink sm:text-4xl">
            {product.title}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="size-4" />
              {product.locality}, {product.city}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="size-4" />
              Listed {formatRelative(product.created_at)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Eye className="size-4" />
              {product.views_count} view{product.views_count === 1 ? '' : 's'}
            </span>
          </div>

          <div className="mt-5 rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-brand-700">
                  Indicative reference value
                </p>
                <p className="mt-0.5 font-display text-2xl font-extrabold text-brand-950">
                  {formatCurrency(product.reference_value)}
                </p>
              </div>
              <Repeat2 className="size-7 text-brand-600" />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-brand-900/70">
              For comparison only. This listing is exchanged for another product — no money
              is involved.
            </p>
          </div>

          <div className="mt-5 space-y-3">
            {canRequest ? (
              <Button size="lg" fullWidth onClick={() => setRequestOpen(true)}>
                <Repeat2 className="size-5" />
                Send exchange request
              </Button>
            ) : isOwner ? (
              <div className="grid gap-2 sm:grid-cols-2">
                <Link to={`/listings/${product.id}/edit`}>
                  <Button variant="outline" fullWidth>
                    <Pencil className="size-4" />
                    Edit listing
                  </Button>
                </Link>
                <Button variant="outline" fullWidth onClick={() => setArchiveOpen(true)}>
                  <Trash2 className="size-4" />
                  Archive
                </Button>
              </div>
            ) : (
              <Alert variant="warning" title="Not available right now">
                {product.status === 'reserved'
                  ? 'This item is reserved in another exchange.'
                  : product.status === 'exchanged'
                    ? 'This item has already been exchanged.'
                    : 'This listing is not accepting requests.'}
              </Alert>
            )}
            {!user ? (
              <Link to="/login">
                <Button size="lg" fullWidth>
                  Sign in to request an exchange
                </Button>
              </Link>
            ) : null}
            <div className="flex items-center justify-between text-xs text-muted">
              <Link
                to={`/report?type=product&id=${product.id}`}
                className="inline-flex items-center gap-1.5 transition hover:text-rose-600"
              >
                <Flag className="size-3.5" />
                Report this listing
              </Link>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" />
                Meet in a public place
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="mt-10 grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <section className="surface p-6">
            <h2 className="font-display text-lg font-bold text-ink">About this item</h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-muted">
              {product.description}
            </p>
          </section>
          <section className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6">
            <h2 className="flex items-center gap-2 font-display text-lg font-bold text-amber-950">
              <MessageSquareText className="size-5" />
              What the owner wants in exchange
            </h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-amber-900">
              {product.looking_for}
            </p>
          </section>
        </div>

        <aside className="space-y-4">
          <div className="surface p-5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Listed by</p>
            <Link to={`/users/${product.owner.id}`} className="mt-3 flex items-center gap-3">
              <Avatar name={product.owner.full_name} src={product.owner.avatar_url} size="lg" />
              <div className="min-w-0">
                <p className="truncate font-display text-base font-bold text-ink">
                  {product.owner.full_name}
                </p>
                <p className="text-xs text-muted">
                  {product.owner.locality}, {product.owner.city}
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-700">
                  <Star className="size-3.5 fill-amber-400 text-amber-400" />
                  {ownerProfile?.average_rating
                    ? `${ownerProfile.average_rating.toFixed(1)} · ${ownerProfile.review_count} review${ownerProfile.review_count === 1 ? '' : 's'}`
                    : 'No reviews yet'}
                </p>
              </div>
            </Link>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t border-sand pt-4 text-center">
              <div>
                <p className="font-display text-lg font-bold text-ink">
                  {ownerProfile?.completed_exchanges ?? 0}
                </p>
                <p className="text-[11px] text-muted">Completed swaps</p>
              </div>
              <div>
                <p className="font-display text-lg font-bold text-ink">
                  {formatDate(ownerProfile?.created_at ?? product.created_at)}
                </p>
                <p className="text-[11px] text-muted">Joined</p>
              </div>
            </div>
            <Link to={`/users/${product.owner.id}`} className="mt-4 block">
              <Button variant="outline" size="sm" fullWidth>
                View profile
              </Button>
            </Link>
          </div>
          <div className="surface p-5 text-sm">
            <h3 className="font-display text-sm font-bold text-ink">A safe exchange</h3>
            <ul className="mt-3 space-y-2 text-muted">
              {[
                'Talk through the condition and details in chat first.',
                'Agree on a public place and a sensible time.',
                'Confirm the handover in OpenBarter when you are both done.',
              ].map((tip) => (
                <li key={tip} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-brand-600" />
                  <span className="text-xs leading-relaxed">{tip}</span>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>

      {data.related.length > 0 && (
        <section className="mt-14">
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="eyebrow">Keep exploring</p>
              <h2 className="section-heading mt-1">Similar listings nearby</h2>
            </div>
            <Link to={`/explore?category=${product.category.id}`} className="text-sm font-semibold text-brand-700 hover:text-brand-900">
              More in {product.category.name}
            </Link>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {data.related.map((item) => (
              <ProductCard key={item.id} product={item} />
            ))}
          </div>
        </section>
      )}

      <Link
        to="/explore"
        className="mt-10 inline-flex items-center gap-1.5 text-sm font-semibold text-muted hover:text-brand-700"
      >
        <ArrowLeft className="size-4" />
        Back to all listings
      </Link>

      <ExchangeRequestModal
        open={requestOpen}
        onClose={() => setRequestOpen(false)}
        productId={product.id}
        productTitle={product.title}
      />
      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        title="Archive this listing?"
        description="Archived listings disappear from the marketplace. You can edit it and make it available again later."
        confirmLabel="Archive listing"
        variant="danger"
        loading={archive.isPending}
        onConfirm={() => archive.mutate()}
      />
    </div>
  )
}

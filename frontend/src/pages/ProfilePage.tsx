import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  CalendarDays,
  Flag,
  MapPin,
  PackageOpen,
  Pencil,
  Star,
  UserRound,
} from 'lucide-react'
import { api } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import type { Page, ProductListItem, PublicUser, Review, RatingSummary } from '../types'
import { formatDate, formatRelative } from '../lib/format'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { EmptyState, PageLoader } from '../components/ui/Feedback'
import { Pagination } from '../components/ui/Pagination'
import { Tabs } from '../components/ui/Tabs'
import { ProductCard } from '../components/products/ProductCard'

export function StarRating({ value, size = 'size-4' }: { value: number; size?: string }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`${size} ${star <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-sand'}`}
        />
      ))}
    </span>
  )
}

function ReviewCard({ review }: { review: Review }) {
  return (
    <article className="border-b border-sand py-5 last:border-0">
      <div className="flex items-start gap-3">
        <Avatar name={review.reviewer.full_name} src={review.reviewer.avatar_url} size="md" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p className="font-semibold text-ink">{review.reviewer.full_name}</p>
            <StarRating value={review.rating} size="size-3.5" />
            <span className="text-xs text-muted">{formatRelative(review.created_at)}</span>
          </div>
          {review.comment && (
            <p className="mt-2 text-sm leading-relaxed text-muted">{review.comment}</p>
          )}
        </div>
      </div>
    </article>
  )
}

export function ProfilePage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const [tab, setTab] = useState('listings')
  const [page, setPage] = useState(1)
  const [reviewPage, setReviewPage] = useState(1)

  const { data: profile, isLoading } = useQuery({
    queryKey: ['profile', id],
    queryFn: async () => (await api.get<PublicUser>(`/users/${id}`)).data,
    enabled: Boolean(id),
  })

  const { data: products } = useQuery({
    queryKey: ['profile-products', id, page],
    queryFn: async () =>
      (await api.get<Page<ProductListItem>>(`/users/${id}/products`, { params: { page, page_size: 8 } })).data,
    enabled: Boolean(id) && tab === 'listings',
  })

  const { data: reviews } = useQuery({
    queryKey: ['reviews', id, reviewPage],
    queryFn: async () =>
      (await api.get<Page<Review>>(`/users/${id}/reviews`, { params: { page: reviewPage, page_size: 10 } })).data,
    enabled: Boolean(id) && tab === 'reviews',
  })

  const { data: summary } = useQuery({
    queryKey: ['review-summary', id],
    queryFn: async () => (await api.get<RatingSummary>(`/users/${id}/reviews/summary`)).data,
    enabled: Boolean(id) && tab === 'reviews',
  })

  if (isLoading) return <PageLoader label="Loading profile…" />

  if (!profile) {
    return (
      <div className="page-shell py-16">
        <EmptyState icon={UserRound} title="Profile not found" description="This account may be unavailable." />
      </div>
    )
  }

  const isSelf = user?.id === profile.id

  return (
    <div>
      <section className="border-b border-sand bg-white/70">
        <div className="page-shell py-10">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            <Avatar name={profile.full_name} src={profile.avatar_url} size="xl" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-ink">
                  {profile.full_name}
                </h1>
                {isSelf && (
                  <span className="rounded-full bg-brand-50 px-2.5 py-1 text-xs font-semibold text-brand-800">
                    You
                  </span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted">
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="size-4" />
                  {profile.locality}, {profile.city}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CalendarDays className="size-4" />
                  Joined {formatDate(profile.created_at)}
                </span>
              </div>
              {profile.bio && (
                <p className="mt-3 max-w-2xl text-sm leading-relaxed text-muted">{profile.bio}</p>
              )}
              <div className="mt-5 flex flex-wrap gap-6">
                <div>
                  <p className="font-display text-2xl font-extrabold text-ink">{profile.completed_exchanges}</p>
                  <p className="text-xs text-muted">Completed exchanges</p>
                </div>
                <div>
                  <div className="flex items-center gap-1.5">
                    <p className="font-display text-2xl font-extrabold text-ink">
                      {profile.average_rating ? profile.average_rating.toFixed(1) : '—'}
                    </p>
                    <Star className="size-4 fill-amber-400 text-amber-400" />
                  </div>
                  <p className="text-xs text-muted">
                    {profile.review_count} review{profile.review_count === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {isSelf ? (
                <Link to="/settings/profile">
                  <Button variant="outline">
                    <Pencil className="size-4" />
                    Edit profile
                  </Button>
                </Link>
              ) : (
                <>
                  <Link to={`/report?type=user&id=${profile.id}`}>
                    <Button variant="outline">
                      <Flag className="size-4" />
                      Report user
                    </Button>
                  </Link>
                  <Link to="/explore">
                    <Button>Browse listings</Button>
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      <div className="page-shell py-8">
        <Tabs
          items={[
            { value: 'listings', label: 'Listings' },
            { value: 'reviews', label: `Reviews${profile.review_count ? ` (${profile.review_count})` : ''}` },
          ]}
          value={tab}
          onChange={setTab}
          className="mb-6"
        />

        {tab === 'listings' ? (
          products && products.items.length > 0 ? (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {products.items.map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
              <Pagination page={products.page} pages={products.pages} onChange={setPage} className="mt-7" />
            </>
          ) : (
            <EmptyState
              icon={PackageOpen}
              title={isSelf ? 'You have no available listings' : 'No available listings yet'}
              description={isSelf ? 'List something you no longer need to start exchanging.' : 'This member has no products in the marketplace right now.'}
              action={isSelf ? <Link to="/listings/new"><Button>Create a listing</Button></Link> : undefined}
            />
          )
        ) : (
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="surface p-5 sm:p-6">
              {reviews && reviews.items.length > 0 ? (
                <>
                  {reviews.items.map((review) => <ReviewCard key={review.id} review={review} />)}
                  <Pagination page={reviews.page} pages={reviews.pages} onChange={setReviewPage} className="mt-5" />
                </>
              ) : (
                <EmptyState
                  icon={Star}
                  title="No reviews yet"
                  description="Reviews appear after a completed exchange."
                />
              )}
            </div>
            <aside className="surface h-fit p-5 sm:p-6">
              <h2 className="font-display text-base font-bold text-ink">Rating breakdown</h2>
              <div className="mt-4 flex items-center gap-4">
                <p className="font-display text-4xl font-extrabold text-ink">
                  {summary?.average_rating ? summary.average_rating.toFixed(1) : '—'}
                </p>
                <div>
                  <StarRating value={summary?.average_rating ?? 0} />
                  <p className="mt-1 text-xs text-muted">
                    {summary?.review_count ?? 0} review{(summary?.review_count ?? 0) === 1 ? '' : 's'}
                  </p>
                </div>
              </div>
              <div className="mt-5 space-y-2">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = summary?.distribution?.[String(star)] ?? 0
                  const total = summary?.review_count || 1
                  return (
                    <div key={star} className="flex items-center gap-2 text-xs">
                      <span className="w-3 text-muted">{star}</span>
                      <Star className="size-3 fill-amber-400 text-amber-400" />
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-parchment">
                        <div
                          className="h-full rounded-full bg-amber-400"
                          style={{ width: `${(count / total) * 100}%` }}
                        />
                      </div>
                      <span className="w-5 text-right text-muted">{count}</span>
                    </div>
                  )
                })}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}

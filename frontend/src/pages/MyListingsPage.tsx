import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Archive, Eye, Pencil, Plus, PackageOpen } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useToast } from '../hooks/useToast'
import type { Page, ProductListItem } from '../types'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/Feedback'
import { Pagination } from '../components/ui/Pagination'
import { Tabs } from '../components/ui/Tabs'
import { ProductCard } from '../components/products/ProductCard'

const TABS = [
  { value: 'all', label: 'All' },
  { value: 'available', label: 'Available' },
  { value: 'reserved', label: 'Reserved' },
  { value: 'exchanged', label: 'Exchanged' },
  { value: 'draft', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
]

export function MyListingsPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('all')
  const [page, setPage] = useState(1)
  const [archiveTarget, setArchiveTarget] = useState<ProductListItem | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['my-listings', tab, page],
    queryFn: async () => {
      const params: Record<string, string | number | boolean> = {
        mine: true,
        page,
        page_size: 12,
      }
      if (tab !== 'all') params.status = tab
      return (await api.get<Page<ProductListItem>>('/products', { params })).data
    },
  })

  const archive = useMutation({
    mutationFn: async (id: string) => api.delete(`/products/${id}`),
    onSuccess: () => {
      toast.success('Listing archived')
      setArchiveTarget(null)
      queryClient.invalidateQueries({ queryKey: ['my-listings'] })
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not archive the listing')),
  })

  return (
    <div className="page-shell py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Your shelf</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">My listings</h1>
          <p className="mt-2 text-sm text-muted">Manage what you have listed and what is currently in a swap.</p>
        </div>
        <Link to="/listings/new">
          <Button>
            <Plus className="size-4" />
            New listing
          </Button>
        </Link>
      </div>

      <Tabs
        items={TABS}
        value={tab}
        onChange={(value) => {
          setTab(value)
          setPage(1)
        }}
        className="mt-6"
      />

      <div className="mt-6">
        {isLoading ? (
          <p className="text-sm text-muted">Loading your listings…</p>
        ) : data && data.items.length > 0 ? (
          <>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {data.items.map((product) => (
                <div key={product.id} className="flex flex-col">
                  <ProductCard product={product} showStatus className="flex-1" />
                  <div className="mt-2 grid grid-cols-3 gap-1.5">
                    <Link to={`/products/${product.id}`}>
                      <Button variant="outline" size="sm" fullWidth>
                        <Eye className="size-3.5" />
                        View
                      </Button>
                    </Link>
                    <Link to={`/listings/${product.id}/edit`}>
                      <Button variant="outline" size="sm" fullWidth>
                        <Pencil className="size-3.5" />
                        Edit
                      </Button>
                    </Link>
                    <Button
                      variant="outline"
                      size="sm"
                      fullWidth
                      disabled={['reserved', 'exchanged', 'archived', 'removed'].includes(product.status)}
                      onClick={() => setArchiveTarget(product)}
                    >
                      <Archive className="size-3.5" />
                      Archive
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <Pagination page={data.page} pages={data.pages} onChange={setPage} className="mt-8" />
          </>
        ) : (
          <EmptyState
            icon={PackageOpen}
            title={tab === 'all' ? 'You have not listed anything yet' : 'Nothing in this status'}
            description={
              tab === 'all'
                ? 'List an unused product and tell people what you would like in return.'
                : 'Try another tab or list something new.'
            }
            action={
              <Link to="/listings/new">
                <Button>
                  <Plus className="size-4" />
                  Create a listing
                </Button>
              </Link>
            }
          />
        )}
      </div>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        title="Archive this listing?"
        description={`“${archiveTarget?.title ?? ''}” will disappear from the marketplace. You can restore it later from the Archived tab.`}
        confirmLabel="Archive"
        variant="danger"
        loading={archive.isPending}
        onConfirm={() => archiveTarget && archive.mutate(archiveTarget.id)}
      />
    </div>
  )
}

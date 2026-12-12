import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  Flag,
  Package,
  Pencil,
  Plus,
  Repeat2,
  Search,
  ShieldCheck,
  Tags,
  Trash2,
  Users,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useToast } from '../hooks/useToast'
import { useDebounce } from '../hooks/useDebounce'
import type {
  AdminProduct,
  AdminStats,
  AdminUser,
  Category,
  ExchangeItem,
  Page,
  ProductStatus,
  ReportItem,
  ReportStatus,
  UserRole,
} from '../types'
import { REPORT_REASON_LABELS } from '../lib/constants'
import { formatDate, formatRelative } from '../lib/format'
import { cn } from '../lib/cn'
import { Avatar } from '../components/ui/Avatar'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Card } from '../components/ui/Card'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EmptyState } from '../components/ui/Feedback'
import { Field, Input, Select, Textarea } from '../components/ui/Form'
import { Modal } from '../components/ui/Modal'
import { Pagination } from '../components/ui/Pagination'
import { Tabs } from '../components/ui/Tabs'
import { ExchangeStatusBadge, ProductStatusBadge } from '../components/StatusBadge'

const REPORT_STATUS_META: Record<ReportStatus, string> = {
  open: 'bg-rose-50 text-rose-700 ring-rose-200',
  under_review: 'bg-amber-50 text-amber-700 ring-amber-200',
  resolved: 'bg-brand-50 text-brand-700 ring-brand-200',
  dismissed: 'bg-stone-100 text-stone-600 ring-stone-200',
}

function StatCard({ label, value, icon: Icon, tone }: { label: string; value: number; icon: typeof Users; tone: string }) {
  return (
    <div className="rounded-2xl border border-sand bg-white p-4 shadow-soft">
      <span className={cn('grid size-8 place-items-center rounded-lg', tone)}>
        <Icon className="size-4" />
      </span>
      <p className="mt-3 font-display text-2xl font-extrabold text-ink">{value}</p>
      <p className="text-xs text-muted">{label}</p>
    </div>
  )
}

interface CategoryFormState {
  id?: string
  name: string
  icon: string
  description: string
  sort_order: string
  is_active: boolean
}

const EMPTY_CATEGORY: CategoryFormState = {
  name: '',
  icon: 'package',
  description: '',
  sort_order: '0',
  is_active: true,
}

export function AdminPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('overview')

  const [reportStatus, setReportStatus] = useState('open')
  const [reportPage, setReportPage] = useState(1)
  const [reportTarget, setReportTarget] = useState<ReportItem | null>(null)
  const [reviewStatus, setReviewStatus] = useState<ReportStatus>('resolved')
  const [reviewNotes, setReviewNotes] = useState('')
  const [removeListing, setRemoveListing] = useState(false)
  const [suspendUser, setSuspendUser] = useState(false)

  const [userQuery, setUserQuery] = useState('')
  const debouncedUserQuery = useDebounce(userQuery, 350)
  const [userPage, setUserPage] = useState(1)
  const [suspendTarget, setSuspendTarget] = useState<AdminUser | null>(null)

  const [listingQuery, setListingQuery] = useState('')
  const debouncedListingQuery = useDebounce(listingQuery, 350)
  const [listingStatus, setListingStatus] = useState('')
  const [listingPage, setListingPage] = useState(1)
  const [removeProductTarget, setRemoveProductTarget] = useState<AdminProduct | null>(null)

  const [categoryModal, setCategoryModal] = useState<CategoryFormState | null>(null)
  const [deleteCategoryTarget, setDeleteCategoryTarget] = useState<Category | null>(null)

  const [exchangeStatus, setExchangeStatus] = useState('')
  const [exchangePage, setExchangePage] = useState(1)
  const [exchangeAction, setExchangeAction] = useState<{
    exchange: ExchangeItem
    action: 'complete' | 'cancel'
  } | null>(null)

  const invalidateAdmin = () => {
    queryClient.invalidateQueries({ queryKey: ['admin'] })
  }

  const { data: stats } = useQuery({
    queryKey: ['admin', 'stats'],
    queryFn: async () => (await api.get<AdminStats>('/admin/stats')).data,
  })

  const { data: reports } = useQuery({
    queryKey: ['admin', 'reports', reportStatus, reportPage],
    queryFn: async () =>
      (await api.get<Page<ReportItem>>('/admin/reports', {
        params: { page: reportPage, page_size: 10, ...(reportStatus ? { status: reportStatus } : {}) },
      })).data,
    enabled: tab === 'reports',
  })

  const { data: users } = useQuery({
    queryKey: ['admin', 'users', debouncedUserQuery, userPage],
    queryFn: async () =>
      (await api.get<Page<AdminUser>>('/admin/users', {
        params: { page: userPage, page_size: 12, ...(debouncedUserQuery ? { q: debouncedUserQuery } : {}) },
      })).data,
    enabled: tab === 'users',
  })

  const { data: products } = useQuery({
    queryKey: ['admin', 'products', debouncedListingQuery, listingStatus, listingPage],
    queryFn: async () =>
      (await api.get<Page<AdminProduct>>('/admin/products', {
        params: {
          page: listingPage,
          page_size: 12,
          ...(debouncedListingQuery ? { q: debouncedListingQuery } : {}),
          ...(listingStatus ? { status: listingStatus } : {}),
        },
      })).data,
    enabled: tab === 'listings',
  })

  const { data: categories } = useQuery({
    queryKey: ['admin', 'categories'],
    queryFn: async () => (await api.get<Category[]>('/admin/categories')).data,
    enabled: tab === 'categories',
  })

  const { data: exchanges } = useQuery({
    queryKey: ['admin', 'exchanges', exchangeStatus, exchangePage],
    queryFn: async () =>
      (await api.get<Page<ExchangeItem>>('/admin/exchanges', {
        params: {
          page: exchangePage,
          page_size: 10,
          ...(exchangeStatus ? { status: exchangeStatus } : {}),
        },
      })).data,
    enabled: tab === 'exchanges',
  })

  useEffect(() => {
    if (reportTarget) {
      setReviewStatus(reportTarget.status === 'open' ? 'resolved' : reportTarget.status)
      setReviewNotes(reportTarget.admin_notes ?? '')
      setRemoveListing(false)
      setSuspendUser(false)
    }
  }, [reportTarget])

  const updateReport = useMutation({
    mutationFn: async () =>
      api.patch(`/admin/reports/${reportTarget?.id}`, {
        status: reviewStatus,
        admin_notes: reviewNotes || null,
        remove_listing: removeListing,
        suspend_reported_user: suspendUser,
      }),
    onSuccess: () => {
      toast.success('Report updated')
      setReportTarget(null)
      invalidateAdmin()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not update the report')),
  })

  const updateUser = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: { is_active?: boolean; role?: UserRole } }) =>
      api.patch(`/admin/users/${id}`, payload),
    onSuccess: () => {
      toast.success('Member updated')
      setSuspendTarget(null)
      invalidateAdmin()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not update the member')),
  })

  const updateProduct = useMutation({
    mutationFn: async ({ id, status, reason }: { id: string; status: ProductStatus; reason?: string }) =>
      api.patch(`/admin/products/${id}`, { status, reason }),
    onSuccess: () => {
      toast.success('Listing updated')
      setRemoveProductTarget(null)
      invalidateAdmin()
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not update the listing')),
  })

  const saveCategory = useMutation({
    mutationFn: async () => {
      if (!categoryModal) return
      const payload = {
        name: categoryModal.name,
        icon: categoryModal.icon || null,
        description: categoryModal.description || null,
        sort_order: Number(categoryModal.sort_order) || 0,
        is_active: categoryModal.is_active,
      }
      return categoryModal.id
        ? api.patch(`/admin/categories/${categoryModal.id}`, payload)
        : api.post('/admin/categories', payload)
    },
    onSuccess: () => {
      toast.success('Category saved')
      setCategoryModal(null)
      queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] })
      queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not save the category')),
  })

  const deleteCategory = useMutation({
    mutationFn: async (category: Category) => api.delete(`/admin/categories/${category.id}`),
    onSuccess: () => {
      toast.success('Category deleted')
      setDeleteCategoryTarget(null)
      queryClient.invalidateQueries({ queryKey: ['admin', 'categories'] })
      queryClient.invalidateQueries({ queryKey: ['categories'] })
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not delete the category')),
  })

  const resolveExchange = useMutation({
    mutationFn: async () => {
      if (!exchangeAction) return
      return api.patch(`/admin/exchanges/${exchangeAction.exchange.id}`, {
        action: exchangeAction.action,
      })
    },
    onSuccess: () => {
      toast.success(
        exchangeAction?.action === 'complete' ? 'Exchange marked completed' : 'Exchange cancelled',
      )
      setExchangeAction(null)
      invalidateAdmin()
      queryClient.invalidateQueries({ queryKey: ['exchanges'] })
      queryClient.invalidateQueries({ queryKey: ['products'] })
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not resolve the exchange')),
  })

  return (
    <div className="page-shell py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Administration</p>
          <h1 className="mt-1 flex items-center gap-2 font-display text-3xl font-extrabold tracking-tight text-ink">
            <ShieldCheck className="size-7 text-brand-700" />
            Admin console
          </h1>
          <p className="mt-2 text-sm text-muted">
            Moderate listings, review reports, manage members and monitor exchanges.
          </p>
        </div>
      </div>

      <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
        <StatCard label="Members" value={stats?.users_total ?? 0} icon={Users} tone="bg-sky-50 text-sky-700" />
        <StatCard label="Active members" value={stats?.users_active ?? 0} icon={CheckCircle2} tone="bg-brand-50 text-brand-700" />
        <StatCard label="Listings" value={stats?.listings_total ?? 0} icon={Package} tone="bg-violet-50 text-violet-700" />
        <StatCard label="Available" value={stats?.listings_available ?? 0} icon={Package} tone="bg-brand-50 text-brand-700" />
        <StatCard label="Pending requests" value={stats?.pending_requests ?? 0} icon={Flag} tone="bg-amber-50 text-amber-700" />
        <StatCard label="Active swaps" value={stats?.active_exchanges ?? 0} icon={Repeat2} tone="bg-violet-50 text-violet-700" />
        <StatCard label="Completed" value={stats?.completed_exchanges ?? 0} icon={CheckCircle2} tone="bg-brand-50 text-brand-700" />
        <StatCard label="Open reports" value={stats?.open_reports ?? 0} icon={AlertTriangle} tone="bg-rose-50 text-rose-700" />
      </div>

      <Tabs
        items={[
          { value: 'overview', label: 'Overview' },
          { value: 'reports', label: 'Reports', count: stats?.open_reports },
          { value: 'users', label: 'Members' },
          { value: 'listings', label: 'Listings' },
          { value: 'categories', label: 'Categories' },
          { value: 'exchanges', label: 'Exchanges' },
        ]}
        value={tab}
        onChange={setTab}
        className="mt-7"
      />

      {tab === 'overview' && (
        <div className="mt-6 grid gap-5 lg:grid-cols-2">
          <Card>
            <div className="border-b border-sand px-5 py-4">
              <h2 className="font-display text-base font-bold text-ink">Platform overview</h2>
            </div>
            <div className="space-y-3 p-5 text-sm">
              {[
                ['Total members', stats?.users_total ?? 0],
                ['Active members', stats?.users_active ?? 0],
                ['Messages exchanged', stats?.messages_total ?? 0],
                ['Open moderation reports', stats?.open_reports ?? 0],
              ].map(([label, value]) => (
                <div key={String(label)} className="flex items-center justify-between border-b border-sand/70 pb-2 last:border-0">
                  <span className="text-muted">{label}</span>
                  <span className="font-semibold text-ink">{value}</span>
                </div>
              ))}
            </div>
          </Card>
          <Card>
            <div className="border-b border-sand px-5 py-4">
              <h2 className="font-display text-base font-bold text-ink">Moderation queue</h2>
            </div>
            <div className="p-5">
              {(stats?.open_reports ?? 0) > 0 ? (
                <div className="space-y-3">
                  <p className="text-sm text-muted">
                    {stats?.open_reports} report{(stats?.open_reports ?? 0) === 1 ? '' : 's'} waiting for review.
                  </p>
                  <Button onClick={() => { setReportStatus('open'); setTab('reports') }}>
                    Open report queue
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-muted">No open reports. The community is behaving well.</p>
              )}
            </div>
          </Card>
        </div>
      )}

      {tab === 'reports' && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Select value={reportStatus} onChange={(event) => { setReportStatus(event.target.value); setReportPage(1) }} className="w-48">
              <option value="">All statuses</option>
              <option value="open">Open</option>
              <option value="under_review">Under review</option>
              <option value="resolved">Resolved</option>
              <option value="dismissed">Dismissed</option>
            </Select>
            <p className="text-xs text-muted">{reports?.total ?? 0} report(s)</p>
          </div>
          <div className="mt-4 space-y-3">
            {reports && reports.items.length > 0 ? (
              reports.items.map((report) => (
                <Card key={report.id} className="p-4 sm:p-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge className={REPORT_STATUS_META[report.status]}>{report.status.replace('_', ' ')}</Badge>
                        <Badge className="bg-stone-100 text-stone-700 ring-stone-200 capitalize">{report.target_type}</Badge>
                        <span className="text-xs text-muted">{formatRelative(report.created_at)}</span>
                      </div>
                      <p className="mt-2 font-display text-base font-bold text-ink">{report.target_label}</p>
                      <p className="text-xs text-muted">
                        {REPORT_REASON_LABELS[report.reason]} · reported by {report.reporter.full_name}
                        {report.reported_user ? ` · against ${report.reported_user.full_name}` : ''}
                      </p>
                      {report.description && <p className="mt-2 text-sm text-muted">“{report.description}”</p>}
                      {report.admin_notes && (
                        <p className="mt-2 rounded-lg bg-cream px-3 py-2 text-xs text-muted">Admin note: {report.admin_notes}</p>
                      )}
                    </div>
                    <div className="flex gap-2">
                      {report.product && (
                        <a href={`/products/${report.product.id}`} target="_blank" rel="noreferrer">
                          <Button variant="outline" size="sm">View listing</Button>
                        </a>
                      )}
                      <Button size="sm" onClick={() => setReportTarget(report)}>Review</Button>
                    </div>
                  </div>
                </Card>
              ))
            ) : (
              <EmptyState icon={ShieldCheck} title="No reports here" description="Nothing matches this filter." />
            )}
          </div>
          {reports && <Pagination page={reports.page} pages={reports.pages} onChange={setReportPage} className="mt-6" />}
        </div>
      )}

      {tab === 'users' && (
        <div className="mt-6">
          <div className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input value={userQuery} onChange={(event) => { setUserQuery(event.target.value); setUserPage(1) }} placeholder="Search members by name or email…" className="pl-11" />
          </div>
          <div className="mt-4 space-y-2">
            {users && users.items.length > 0 ? (
              users.items.map((member) => (
                <Card key={member.id} className="flex flex-wrap items-center gap-4 p-4">
                  <Avatar name={member.full_name} src={member.avatar_url} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink">{member.full_name}</p>
                      {member.role === 'admin' && <Badge className="bg-brand-50 text-brand-800 ring-brand-200">Admin</Badge>}
                      <Badge className={member.is_active ? 'bg-brand-50 text-brand-700 ring-brand-200' : 'bg-rose-50 text-rose-700 ring-rose-200'}>
                        {member.is_active ? 'Active' : 'Suspended'}
                      </Badge>
                    </div>
                    <p className="truncate text-xs text-muted">{member.email} · {member.locality}, {member.city}</p>
                    <p className="text-xs text-muted">
                      {member.product_count} listing(s) · {member.exchange_count} exchange(s) · joined {formatDate(member.created_at)}
                    </p>
                  </div>
                  <Select
                    value={member.role}
                    onChange={(event) => updateUser.mutate({ id: member.id, payload: { role: event.target.value as UserRole } })}
                    className="w-32"
                    aria-label={`Role for ${member.full_name}`}
                  >
                    <option value="user">User</option>
                    <option value="admin">Admin</option>
                  </Select>
                  {member.is_active ? (
                    <Button variant="outline" size="sm" onClick={() => setSuspendTarget(member)}>
                      <Ban className="size-4" />
                      Suspend
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => updateUser.mutate({ id: member.id, payload: { is_active: true } })}>
                      <CheckCircle2 className="size-4" />
                      Restore
                    </Button>
                  )}
                </Card>
              ))
            ) : (
              <EmptyState icon={Users} title="No members found" />
            )}
          </div>
          {users && <Pagination page={users.page} pages={users.pages} onChange={setUserPage} className="mt-6" />}
        </div>
      )}

      {tab === 'listings' && (
        <div className="mt-6">
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input value={listingQuery} onChange={(event) => { setListingQuery(event.target.value); setListingPage(1) }} placeholder="Search listings…" className="pl-11" />
            </div>
            <Select value={listingStatus} onChange={(event) => { setListingStatus(event.target.value); setListingPage(1) }} className="w-44">
              <option value="">All statuses</option>
              <option value="available">Available</option>
              <option value="reserved">Reserved</option>
              <option value="exchanged">Exchanged</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
              <option value="removed">Removed</option>
            </Select>
          </div>
          <div className="mt-4 space-y-2">
            {products && products.items.length > 0 ? (
              products.items.map((product) => (
                <Card key={product.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <a href={`/products/${product.id}`} target="_blank" rel="noreferrer" className="truncate font-semibold text-ink hover:text-brand-700">
                        {product.title}
                      </a>
                      <ProductStatusBadge status={product.status as ProductStatus} />
                      {product.report_count > 0 && (
                        <Badge className="bg-rose-50 text-rose-700 ring-rose-200">{product.report_count} report(s)</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted">
                      {product.owner.full_name} · {product.category_name} · {product.locality}, {product.city} · {formatDate(product.created_at)}
                    </p>
                  </div>
                  {product.status === 'removed' ? (
                    <Button variant="outline" size="sm" onClick={() => updateProduct.mutate({ id: product.id, status: 'available' })}>
                      Restore
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setRemoveProductTarget(product)}>
                      <Trash2 className="size-4" />
                      Remove
                    </Button>
                  )}
                </Card>
              ))
            ) : (
              <EmptyState icon={Package} title="No listings found" />
            )}
          </div>
          {products && <Pagination page={products.page} pages={products.pages} onChange={setListingPage} className="mt-6" />}
        </div>
      )}

      {tab === 'categories' && (
        <div className="mt-6">
          <div className="flex justify-end">
            <Button onClick={() => setCategoryModal(EMPTY_CATEGORY)}>
              <Plus className="size-4" />
              New category
            </Button>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {(categories ?? []).map((category) => (
              <Card key={category.id} className="flex items-center gap-3 p-4">
                <span className="grid size-10 place-items-center rounded-xl bg-brand-50 text-brand-700">
                  <Tags className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{category.name}</p>
                  <p className="text-xs text-muted">
                    {category.product_count} available · {category.is_active ? 'Active' : 'Inactive'} · order {category.sort_order}
                  </p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    setCategoryModal({
                      id: category.id,
                      name: category.name,
                      icon: category.icon ?? 'package',
                      description: category.description ?? '',
                      sort_order: String(category.sort_order),
                      is_active: category.is_active,
                    })
                  }
                  aria-label={`Edit ${category.name}`}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => setDeleteCategoryTarget(category)} aria-label={`Delete ${category.name}`}>
                  <Trash2 className="size-4 text-rose-600" />
                </Button>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'exchanges' && (
        <div className="mt-6">
          <div className="flex items-center justify-between">
            <Select value={exchangeStatus} onChange={(event) => { setExchangeStatus(event.target.value); setExchangePage(1) }} className="w-48">
              <option value="">All statuses</option>
              <option value="in_progress">In progress</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
              <option value="disputed">Disputed</option>
            </Select>
            <p className="text-xs text-muted">{exchanges?.total ?? 0} exchange(s)</p>
          </div>
          <div className="mt-4 space-y-2">
            {exchanges && exchanges.items.length > 0 ? (
              exchanges.items.map((exchange) => (
                <Card key={exchange.id} className="flex flex-wrap items-center gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">
                      {exchange.product_a.title} ↔ {exchange.product_b.title}
                    </p>
                    <p className="text-xs text-muted">
                      {exchange.owner.full_name} &amp; {exchange.requester.full_name} · started {formatRelative(exchange.created_at)}
                    </p>
                  </div>
                  <ExchangeStatusBadge status={exchange.status} />
                  {['in_progress', 'disputed'].includes(exchange.status) && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setExchangeAction({ exchange, action: 'cancel' })}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => setExchangeAction({ exchange, action: 'complete' })}
                      >
                        Complete
                      </Button>
                    </>
                  )}
                  <a href={`/exchanges/${exchange.id}`} target="_blank" rel="noreferrer">
                    <Button variant="outline" size="sm">View</Button>
                  </a>
                </Card>
              ))
            ) : (
              <EmptyState icon={Repeat2} title="No exchanges found" />
            )}
          </div>
          {exchanges && <Pagination page={exchanges.page} pages={exchanges.pages} onChange={setExchangePage} className="mt-6" />}
        </div>
      )}

      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title="Review report"
        description={reportTarget?.target_label}
        footer={
          <>
            <Button variant="outline" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button loading={updateReport.isPending} onClick={() => updateReport.mutate()}>Save decision</Button>
          </>
        }
      >
        {reportTarget && (
          <div className="space-y-4">
            <div className="rounded-xl bg-cream px-4 py-3 text-sm">
              <p className="text-xs text-muted">Reason</p>
              <p className="font-medium text-ink">{REPORT_REASON_LABELS[reportTarget.reason]}</p>
              {reportTarget.description && <p className="mt-1 text-muted">“{reportTarget.description}”</p>}
              <p className="mt-2 text-xs text-muted">
                Reported by {reportTarget.reporter.full_name}
                {reportTarget.reported_user ? ` against ${reportTarget.reported_user.full_name}` : ''}
              </p>
            </div>
            <Field label="Decision" htmlFor="review-status">
              <Select id="review-status" value={reviewStatus} onChange={(event) => setReviewStatus(event.target.value as ReportStatus)}>
                <option value="open">Open</option>
                <option value="under_review">Under review</option>
                <option value="resolved">Resolved</option>
                <option value="dismissed">Dismissed</option>
              </Select>
            </Field>
            <Field label="Admin notes" htmlFor="admin-notes">
              <Textarea id="admin-notes" rows={3} value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} />
            </Field>
            {reportTarget.product && (
              <label className="flex items-start gap-2.5 rounded-xl border border-sand px-3.5 py-3 text-sm">
                <input type="checkbox" checked={removeListing} onChange={(event) => setRemoveListing(event.target.checked)} className="mt-0.5 size-4 accent-brand-700" />
                <span>
                  <span className="font-medium text-ink">Remove the reported listing</span>
                  <span className="block text-xs text-muted">The owner is notified. Reserved listings cannot be removed mid-exchange.</span>
                </span>
              </label>
            )}
            {reportTarget.reported_user && (
              <label className="flex items-start gap-2.5 rounded-xl border border-sand px-3.5 py-3 text-sm">
                <input type="checkbox" checked={suspendUser} onChange={(event) => setSuspendUser(event.target.checked)} className="mt-0.5 size-4 accent-brand-700" />
                <span>
                  <span className="font-medium text-ink">Suspend the reported member</span>
                  <span className="block text-xs text-muted">Their sessions are revoked immediately.</span>
                </span>
              </label>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(suspendTarget)}
        onClose={() => setSuspendTarget(null)}
        title={`Suspend ${suspendTarget?.full_name ?? ''}?`}
        description="They will be signed out and unable to sign in until restored. Their listings remain in the database."
        confirmLabel="Suspend member"
        variant="danger"
        loading={updateUser.isPending}
        onConfirm={() => suspendTarget && updateUser.mutate({ id: suspendTarget.id, payload: { is_active: false } })}
      />

      <ConfirmDialog
        open={Boolean(removeProductTarget)}
        onClose={() => setRemoveProductTarget(null)}
        title="Remove this listing?"
        description={`“${removeProductTarget?.title ?? ''}” will be removed from the marketplace and the owner will be notified.`}
        confirmLabel="Remove listing"
        variant="danger"
        loading={updateProduct.isPending}
        onConfirm={() => removeProductTarget && updateProduct.mutate({ id: removeProductTarget.id, status: 'removed', reason: 'Moderation action' })}
      />

      <Modal
        open={Boolean(categoryModal)}
        onClose={() => setCategoryModal(null)}
        title={categoryModal?.id ? 'Edit category' : 'New category'}
        footer={
          <>
            <Button variant="outline" onClick={() => setCategoryModal(null)}>Cancel</Button>
            <Button loading={saveCategory.isPending} onClick={() => saveCategory.mutate()}>Save category</Button>
          </>
        }
      >
        {categoryModal && (
          <div className="space-y-4">
            <Field label="Name" htmlFor="category-name" required>
              <Input id="category-name" value={categoryModal.name} onChange={(event) => setCategoryModal({ ...categoryModal, name: event.target.value })} />
            </Field>
            <Field label="Lucide icon name" htmlFor="category-icon" hint="For example: smartphone, book-open, package">
              <Input id="category-icon" value={categoryModal.icon} onChange={(event) => setCategoryModal({ ...categoryModal, icon: event.target.value })} />
            </Field>
            <Field label="Description" htmlFor="category-description">
              <Textarea id="category-description" rows={2} value={categoryModal.description} onChange={(event) => setCategoryModal({ ...categoryModal, description: event.target.value })} />
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Sort order" htmlFor="category-order">
                <Input id="category-order" type="number" value={categoryModal.sort_order} onChange={(event) => setCategoryModal({ ...categoryModal, sort_order: event.target.value })} />
              </Field>
              <label className="flex items-end gap-2 pb-2 text-sm">
                <input type="checkbox" checked={categoryModal.is_active} onChange={(event) => setCategoryModal({ ...categoryModal, is_active: event.target.checked })} className="size-4 accent-brand-700" />
                Active
              </label>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteCategoryTarget)}
        onClose={() => setDeleteCategoryTarget(null)}
        title={`Delete ${deleteCategoryTarget?.name ?? ''}?`}
        description="Categories with listings cannot be deleted. Deactivate them instead."
        confirmLabel="Delete category"
        variant="danger"
        loading={deleteCategory.isPending}
        onConfirm={() => deleteCategoryTarget && deleteCategory.mutate(deleteCategoryTarget)}
      />

      <ConfirmDialog
        open={Boolean(exchangeAction)}
        onClose={() => setExchangeAction(null)}
        title={
          exchangeAction?.action === 'complete'
            ? 'Mark this exchange completed?'
            : 'Cancel this exchange?'
        }
        description={
          exchangeAction?.action === 'complete'
            ? 'Both products will be marked exchanged and both participants notified. Use this only after reviewing the incident.'
            : 'Both products will be released back to the marketplace and the participants notified.'
        }
        confirmLabel={exchangeAction?.action === 'complete' ? 'Mark completed' : 'Cancel exchange'}
        variant={exchangeAction?.action === 'cancel' ? 'danger' : 'primary'}
        loading={resolveExchange.isPending}
        onConfirm={() => resolveExchange.mutate()}
      />
    </div>
  )
}

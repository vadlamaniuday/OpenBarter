import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ban,
  Bell,
  CheckCheck,
  CheckCircle2,
  Flag,
  Inbox,
  MessageCircle,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Undo2,
  UserX,
  XCircle,
  type LucideIcon,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useToast } from '../hooks/useToast'
import type { AppNotification, NotificationType, Page } from '../types'
import { formatRelative } from '../lib/format'
import { cn } from '../lib/cn'
import { Button } from '../components/ui/Button'
import { EmptyState } from '../components/ui/Feedback'
import { Pagination } from '../components/ui/Pagination'
import { Tabs } from '../components/ui/Tabs'

const ICONS: Record<NotificationType, { icon: LucideIcon; className: string }> = {
  exchange_request_new: { icon: Inbox, className: 'bg-amber-50 text-amber-700' },
  exchange_request_accepted: { icon: CheckCircle2, className: 'bg-brand-50 text-brand-700' },
  exchange_request_rejected: { icon: XCircle, className: 'bg-rose-50 text-rose-700' },
  exchange_request_withdrawn: { icon: Undo2, className: 'bg-stone-100 text-stone-600' },
  new_chat_message: { icon: MessageCircle, className: 'bg-sky-50 text-sky-700' },
  exchange_cancelled: { icon: Ban, className: 'bg-stone-100 text-stone-600' },
  exchange_completed: { icon: CheckCircle2, className: 'bg-brand-50 text-brand-700' },
  exchange_disputed: { icon: ShieldAlert, className: 'bg-rose-50 text-rose-700' },
  new_review: { icon: Star, className: 'bg-amber-50 text-amber-700' },
  listing_reported: { icon: Flag, className: 'bg-rose-50 text-rose-700' },
  report_resolved: { icon: ShieldCheck, className: 'bg-brand-50 text-brand-700' },
  listing_removed: { icon: Trash2, className: 'bg-rose-50 text-rose-700' },
  account_suspended: { icon: UserX, className: 'bg-rose-50 text-rose-700' },
}

export function NotificationsPage() {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [tab, setTab] = useState('all')
  const [page, setPage] = useState(1)

  const { data, isLoading } = useQuery({
    queryKey: ['notifications', tab, page],
    queryFn: async () =>
      (await api.get<Page<AppNotification>>('/notifications', {
        params: { page, page_size: 20, unread_only: tab === 'unread' },
      })).data,
  })

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['notifications'] })
    queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
  }

  const markRead = useMutation({
    mutationFn: async (notification: AppNotification) =>
      api.patch(`/notifications/${notification.id}/read`),
    onSuccess: invalidate,
  })

  const markAll = useMutation({
    mutationFn: async () => api.post('/notifications/read-all'),
    onSuccess: () => {
      toast.success('All notifications marked as read')
      invalidate()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not update notifications')),
  })

  const handleClick = (notification: AppNotification) => {
    if (!notification.is_read) markRead.mutate(notification)
  }

  return (
    <div className="page-shell max-w-4xl py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Notifications</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">Your updates</h1>
          <p className="mt-2 text-sm text-muted">Requests, messages, exchanges and moderation updates.</p>
        </div>
        <Button variant="outline" onClick={() => markAll.mutate()} loading={markAll.isPending}>
          <CheckCheck className="size-4" />
          Mark all as read
        </Button>
      </div>

      <Tabs
        items={[
          { value: 'all', label: 'All' },
          { value: 'unread', label: 'Unread' },
        ]}
        value={tab}
        onChange={(value) => {
          setTab(value)
          setPage(1)
        }}
        className="mt-6"
      />

      <div className="mt-6 overflow-hidden rounded-2xl border border-sand bg-white shadow-soft">
        {isLoading ? (
          <p className="p-6 text-sm text-muted">Loading notifications…</p>
        ) : data && data.items.length > 0 ? (
          <>
            <ul className="divide-y divide-sand">
              {data.items.map((notification) => {
                const meta = ICONS[notification.type] ?? ICONS.exchange_request_new
                const Icon = meta.icon
                const content = (
                  <div className={cn('flex items-start gap-3.5 px-4 py-4 transition sm:px-5', !notification.is_read && 'bg-brand-50/40', notification.link && 'hover:bg-cream/70')}>
                    <span className={cn('grid size-9 shrink-0 place-items-center rounded-xl', meta.className)}>
                      <Icon className="size-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className={cn('text-sm', notification.is_read ? 'font-medium text-ink' : 'font-bold text-ink')}>
                          {notification.title}
                        </p>
                        <span className="shrink-0 text-[11px] text-muted">{formatRelative(notification.created_at)}</span>
                      </div>
                      {notification.body && <p className="mt-0.5 text-sm leading-relaxed text-muted">{notification.body}</p>}
                    </div>
                    {!notification.is_read && <span className="mt-2 size-2 shrink-0 rounded-full bg-brand-600" aria-label="Unread" />}
                  </div>
                )
                return (
                  <li key={notification.id}>
                    {notification.link ? (
                      <Link to={notification.link} onClick={() => handleClick(notification)}>{content}</Link>
                    ) : (
                      <button type="button" className="w-full text-left" onClick={() => handleClick(notification)}>{content}</button>
                    )}
                  </li>
                )
              })}
            </ul>
            <div className="border-t border-sand p-4">
              <Pagination page={data.page} pages={data.pages} onChange={setPage} />
            </div>
          </>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={Bell}
              title={tab === 'unread' ? 'You are all caught up' : 'No notifications yet'}
              description={tab === 'unread' ? 'New activity will appear here.' : 'Requests, messages and exchange updates will show up here.'}
              className="border-0 bg-transparent"
            />
          </div>
        )}
      </div>
    </div>
  )
}

import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { MessageCircle, Search } from 'lucide-react'
import { api } from '../lib/api'
import type { Conversation, Page } from '../types'
import { formatRelative } from '../lib/format'
import { cn } from '../lib/cn'
import { Avatar } from '../components/ui/Avatar'
import { EmptyState } from '../components/ui/Feedback'
import { RequestStatusBadge } from '../components/StatusBadge'

export function ChatInboxPage() {
  const [search, setSearch] = useState('')

  const { data, isLoading } = useQuery({
    queryKey: ['conversations', 'inbox'],
    queryFn: async () =>
      (await api.get<Page<Conversation>>('/conversations', { params: { page: 1, page_size: 100 } })).data,
    refetchInterval: 30_000,
  })

  const conversations = useMemo(() => {
    const items = data?.items ?? []
    if (!search.trim()) return items
    const query = search.toLowerCase()
    return items.filter(
      (conversation) =>
        conversation.other_user.full_name.toLowerCase().includes(query) ||
        conversation.requested_product.title.toLowerCase().includes(query) ||
        conversation.offered_product.title.toLowerCase().includes(query),
    )
  }, [data, search])

  const totalUnread = data?.items.reduce((sum, item) => sum + item.unread_count, 0) ?? 0

  return (
    <div className="page-shell max-w-4xl py-8 sm:py-10">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Messages</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">Chat inbox</h1>
          <p className="mt-2 text-sm text-muted">
            {totalUnread > 0
              ? `${totalUnread} unread message${totalUnread === 1 ? '' : 's'} waiting for you.`
              : 'Conversations about your exchange requests appear here.'}
          </p>
        </div>
        <Link to="/dashboard/requests/incoming" className="text-sm font-semibold text-brand-700 hover:underline">
          Exchange requests
        </Link>
      </div>

      <div className="relative mt-6">
        <Search className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-muted" />
        <input
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search by person or product…"
          aria-label="Search conversations"
          className="h-11 w-full rounded-xl border border-sand bg-white pl-11 pr-4 text-sm shadow-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
        />
      </div>

      <div className="mt-5 overflow-hidden rounded-2xl border border-sand bg-white shadow-soft">
        {isLoading ? (
          <p className="p-6 text-sm text-muted">Loading conversations…</p>
        ) : conversations.length > 0 ? (
          <ul className="divide-y divide-sand">
            {conversations.map((conversation) => (
              <li key={conversation.id}>
                <Link
                  to={`/chat/${conversation.id}`}
                  className={cn(
                    'flex items-center gap-3.5 px-4 py-4 transition hover:bg-cream/70 sm:px-5',
                    conversation.unread_count > 0 && 'bg-brand-50/40',
                  )}
                >
                  <Avatar
                    name={conversation.other_user.full_name}
                    src={conversation.other_user.avatar_url}
                    online={conversation.other_user_online}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className={cn('truncate text-sm', conversation.unread_count > 0 ? 'font-bold text-ink' : 'font-semibold text-ink')}>
                        {conversation.other_user.full_name}
                      </p>
                      <span className="shrink-0 text-[11px] text-muted">
                        {formatRelative(conversation.last_message?.created_at ?? conversation.updated_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      <span className="font-medium text-brand-800">{conversation.requested_product.title}</span>
                      {' · '}
                      {conversation.offered_product.title}
                    </p>
                    <p className={cn('mt-0.5 truncate text-sm', conversation.unread_count > 0 ? 'font-medium text-ink' : 'text-muted')}>
                      {conversation.last_message
                        ? `${conversation.last_message.sender_id === conversation.other_user.id ? '' : 'You: '}${conversation.last_message.content}`
                        : 'No messages yet — say hello.'}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1.5">
                    {conversation.unread_count > 0 && (
                      <span className="grid min-w-5 place-items-center rounded-full bg-brand-700 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {conversation.unread_count}
                      </span>
                    )}
                    <RequestStatusBadge status={conversation.request_status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <div className="p-6">
            <EmptyState
              icon={MessageCircle}
              title={search ? 'No conversations match that search' : 'No conversations yet'}
              description={search ? 'Try a different name or product.' : 'Submit an exchange request to start a conversation with another member.'}
              className="border-0 bg-transparent"
            />
          </div>
        )}
      </div>
    </div>
  )
}

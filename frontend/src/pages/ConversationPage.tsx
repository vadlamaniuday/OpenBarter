import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Flag,
  Loader2,
  MessageCircle,
  Send,
  ShieldCheck,
  WifiOff,
} from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { useChatSocket, type ChatSocketEvent } from '../hooks/useChatSocket'
import type { ConversationDetail, Message, Page } from '../types'
import { DISPLAY_TIME_ZONE, formatTime } from '../lib/format'
import { cn } from '../lib/cn'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { EmptyState, PageLoader } from '../components/ui/Feedback'
import { RequestStatusBadge } from '../components/StatusBadge'

function dayLabel(iso: string): string {
  const date = new Date(iso)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return 'Today'
  if (date.toDateString() === yesterday.toDateString()) return 'Yesterday'
  return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeZone: DISPLAY_TIME_ZONE }).format(date)
}

function mergeMessages(current: Message[], incoming: Message[]): Message[] {
  const map = new Map<string, Message>()
  for (const message of [...current, ...incoming]) map.set(message.id, message)
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  )
}

export function ConversationPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const toast = useToast()
  const queryClient = useQueryClient()
  const [messages, setMessages] = useState<Message[]>([])
  const [historyPage, setHistoryPage] = useState(1)
  const [total, setTotal] = useState(0)
  const [draft, setDraft] = useState('')
  const [typingName, setTypingName] = useState<string | null>(null)
  const [otherOnline, setOtherOnline] = useState(false)
  const [otherReadAt, setOtherReadAt] = useState<string | null>(null)
  const [loadingHistory, setLoadingHistory] = useState(false)
  const scrollRef = useRef<HTMLDivElement>(null)
  const typingTimer = useRef<number | undefined>(undefined)
  const typingSent = useRef(false)
  const typingClear = useRef<number | undefined>(undefined)
  const autoScroll = useRef(true)
  const lastReadCall = useRef(0)

  const { data: conversation, isLoading } = useQuery({
    queryKey: ['conversation', id],
    queryFn: async () => (await api.get<ConversationDetail>(`/conversations/${id}`)).data,
    enabled: Boolean(id),
    refetchInterval: 60_000,
  })

  const { data: messagePage, isFetching } = useQuery({
    queryKey: ['messages', id, historyPage],
    queryFn: async () =>
      (await api.get<Page<Message>>(`/conversations/${id}/messages`, {
        params: { page: historyPage, page_size: 50 },
      })).data,
    enabled: Boolean(id),
  })

  useEffect(() => {
    if (!messagePage) return
    setMessages((current) => mergeMessages(current, messagePage.items))
    setTotal(messagePage.total)
    setLoadingHistory(false)
  }, [messagePage])

  useEffect(() => {
    if (conversation) {
      setOtherOnline(conversation.other_user_online)
      setOtherReadAt(conversation.other_last_read_at)
    }
  }, [conversation])

  useEffect(() => {
    setMessages([])
    setHistoryPage(1)
    setTotal(0)
    setOtherReadAt(null)
  }, [id])

  const scrollToBottom = useCallback((smooth = true) => {
    const container = scrollRef.current
    if (!container) return
    container.scrollTo({
      top: container.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    })
  }, [])

  useEffect(() => {
    if (autoScroll.current && messages.length > 0) {
      scrollToBottom(messages.length <= 50 ? false : true)
    }
  }, [messages, scrollToBottom])

  const markRead = useCallback(async () => {
    const now = Date.now()
    if (now - lastReadCall.current < 4000) return
    lastReadCall.current = now
    try {
      await api.post(`/conversations/${id}/read`)
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
      queryClient.invalidateQueries({ queryKey: ['chat-unread'] })
      queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
    } catch {
      // A failed read receipt is non-critical; the UI still shows messages.
    }
  }, [id, queryClient])

  useEffect(() => {
    if (!conversation) return
    markRead()
  }, [conversation, markRead])

  const handleEvent = useCallback(
    (event: ChatSocketEvent) => {
      if (event.type === 'message' && event.message && typeof event.message === 'object') {
        const message = event.message
        autoScroll.current = true
        setMessages((current) => mergeMessages(current, [message]))
        setTotal((current) => current + 1)
        queryClient.invalidateQueries({ queryKey: ['conversations'] })
        if (message.sender_id !== user?.id) {
          setTypingName(null)
          lastReadCall.current = 0
          if (document.visibilityState === 'visible') markRead()
        }
        return
      }
      if (event.type === 'message_read') {
        if (event.user_id !== user?.id) {
          setOtherReadAt(event.last_read_at ?? new Date().toISOString())
        }
        return
      }
      if (event.type === 'typing_start' && event.user_id !== user?.id) {
        setTypingName(event.user_name ?? 'Someone')
        window.clearTimeout(typingClear.current)
        typingClear.current = window.setTimeout(() => setTypingName(null), 4000)
        return
      }
      if (event.type === 'typing_stop') {
        setTypingName(null)
        return
      }
      if (event.type === 'user_online') {
        setOtherOnline(true)
        return
      }
      if (event.type === 'user_offline') {
        setOtherOnline(false)
        return
      }
      if (event.type === 'error') {
        toast.error(typeof event.message === 'string' ? event.message : 'Message could not be sent')
      }
    },
    [markRead, queryClient, toast, user?.id],
  )

  const { status, sendMessage, sendTyping, sendRead } = useChatSocket(id, handleEvent)

  useEffect(() => {
    if (status === 'open') {
      sendRead()
      markRead()
    }
  }, [status, sendRead, markRead])

  const other = conversation?.other_user

  const lastOwnMessage = useMemo(
    () => [...messages].reverse().find((message) => message.sender_id === user?.id),
    [messages, user?.id],
  )

  const send = async () => {
    const content = draft.trim()
    if (!content) return
    setDraft('')
    sendTyping(false)
    typingSent.current = false
    window.clearTimeout(typingTimer.current)
    autoScroll.current = true
    const delivered = sendMessage(content)
    if (!delivered) {
      try {
        const { data } = await api.post<Message>(`/conversations/${id}/messages`, { content })
        setMessages((current) => mergeMessages(current, [data]))
        setTotal((current) => current + 1)
        queryClient.invalidateQueries({ queryKey: ['conversations'] })
      } catch (error) {
        toast.error(getErrorMessage(error, 'Could not send the message'))
        setDraft(content)
      }
    }
  }

  const onDraftChange = (value: string) => {
    setDraft(value)
    autoScroll.current = true
    if (!typingSent.current && value.trim()) {
      sendTyping(true)
      typingSent.current = true
    }
    window.clearTimeout(typingTimer.current)
    typingTimer.current = window.setTimeout(() => {
      if (typingSent.current) {
        sendTyping(false)
        typingSent.current = false
      }
    }, 1400)
  }

  const loadOlder = () => {
    if (messages.length >= total) return
    autoScroll.current = false
    setLoadingHistory(true)
    setHistoryPage((page) => page + 1)
  }

  if (isLoading) return <PageLoader label="Opening conversation…" />

  if (!conversation || !other || !user) {
    return (
      <div className="page-shell py-16">
        <EmptyState
          icon={MessageCircle}
          title="Conversation not found"
          description="Only the two exchange participants can access this conversation."
          action={<Link to="/chat"><Button>Back to inbox</Button></Link>}
        />
      </div>
    )
  }

  return (
    <div className="page-shell max-w-5xl py-6 sm:py-8">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link to="/chat" className="inline-flex items-center gap-1.5 text-sm font-medium text-muted hover:text-brand-700">
          <ArrowLeft className="size-4" />
          Inbox
        </Link>
        <RequestStatusBadge status={conversation.request_status} />
      </div>

      <div className="surface flex h-[calc(100dvh-15rem)] min-h-[30rem] flex-col overflow-hidden">
        <header className="flex items-center gap-3 border-b border-sand px-4 py-3 sm:px-5">
          <Avatar name={other.full_name} src={other.avatar_url} online={otherOnline} />
          <div className="min-w-0 flex-1">
            <Link to={`/users/${other.id}`} className="truncate font-display text-base font-bold text-ink hover:text-brand-700">
              {other.full_name}
            </Link>
            <p className="truncate text-xs text-muted">
              {typingName
                ? `${typingName} is typing…`
                : status === 'open'
                  ? otherOnline
                    ? 'Online now'
                    : 'Offline · messages are saved'
                  : status === 'connecting'
                    ? 'Connecting…'
                    : 'Reconnecting…'}
            </p>
          </div>
          {status !== 'open' && <WifiOff className="size-4 text-amber-600" />}
        </header>

        <div className="border-b border-sand bg-cream/60 px-4 py-2.5 sm:px-5">
          <p className="text-[11px] text-muted">Exchange conversation about</p>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <Link to={`/products/${conversation.requested_product.id}`} className="font-semibold text-brand-800 hover:underline">
              {conversation.requested_product.title}
            </Link>
            <span className="text-muted">↔</span>
            <Link to={`/products/${conversation.offered_product.id}`} className="font-semibold text-brand-800 hover:underline">
              {conversation.offered_product.title}
            </Link>
          </div>
        </div>

        <div ref={scrollRef} className="scrollbar-thin flex-1 overflow-y-auto bg-cream/30 px-3 py-4 sm:px-5">
          {messages.length < total && (
            <div className="mb-4 text-center">
              <Button variant="outline" size="sm" onClick={loadOlder} loading={loadingHistory || isFetching}>
                Load earlier messages
              </Button>
            </div>
          )}
          {messages.length === 0 ? (
            <div className="grid h-full place-items-center">
              <div className="text-center">
                <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                  <MessageCircle className="size-6" />
                </span>
                <p className="mt-3 font-display text-base font-bold text-ink">Start the conversation</p>
                <p className="mt-1 max-w-xs text-sm text-muted">
                  Ask about condition, agree on a public handover spot, and keep it friendly.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-1">
              {messages.map((message, index) => {
                const mine = message.sender_id === user.id
                const previous = messages[index - 1]
                const showDay =
                  !previous ||
                  new Date(previous.created_at).toDateString() !==
                    new Date(message.created_at).toDateString()
                const isLastOwn = lastOwnMessage?.id === message.id
                const seen =
                  isLastOwn &&
                  otherReadAt !== null &&
                  new Date(otherReadAt).getTime() >= new Date(message.created_at).getTime()
                return (
                  <div key={message.id}>
                    {showDay && (
                      <div className="my-4 flex items-center gap-3">
                        <span className="h-px flex-1 bg-sand" />
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                          {dayLabel(message.created_at)}
                        </span>
                        <span className="h-px flex-1 bg-sand" />
                      </div>
                    )}
                    <div className={cn('group flex items-end gap-1.5', mine ? 'justify-end' : 'justify-start')}>
                      <div
                        className={cn(
                          'max-w-[85%] rounded-2xl px-3.5 py-2.5 text-sm shadow-sm sm:max-w-[70%]',
                          mine
                            ? 'rounded-br-md bg-brand-700 text-white'
                            : 'rounded-bl-md border border-sand bg-white text-ink',
                        )}
                      >
                        <p className="whitespace-pre-wrap break-words leading-relaxed">{message.content}</p>
                        <div className={cn('mt-1 flex items-center justify-end gap-1 text-[10px]', mine ? 'text-brand-100/80' : 'text-muted')}>
                          <span>{formatTime(message.created_at)}</span>
                          {seen && <span className="font-semibold">· Seen</span>}
                        </div>
                      </div>
                      {!mine && (
                        <Link
                          to={`/report?type=message&id=${message.id}`}
                          className="mb-1 rounded-full p-1 text-muted opacity-0 transition hover:bg-rose-50 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100"
                          aria-label="Report this message"
                          title="Report this message"
                        >
                          <Flag className="size-3.5" />
                        </Link>
                      )}
                    </div>
                  </div>
                )
              })}
              {typingName && (
                <div className="flex items-center gap-1.5 pt-2 text-xs text-muted">
                  <span className="flex gap-0.5">
                    <span className="size-1.5 animate-blink rounded-full bg-muted" />
                    <span className="size-1.5 animate-blink rounded-full bg-muted [animation-delay:150ms]" />
                    <span className="size-1.5 animate-blink rounded-full bg-muted [animation-delay:300ms]" />
                  </span>
                  {typingName} is typing…
                </div>
              )}
              <div />
            </div>
          )}
        </div>

        <div className="border-t border-sand bg-white p-3 sm:p-4">
          <div className="flex items-end gap-2">
            <textarea
              value={draft}
              onChange={(event) => onDraftChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey) {
                  event.preventDefault()
                  send()
                }
              }}
              rows={1}
              maxLength={2000}
              placeholder="Write a message…  (Enter to send, Shift+Enter for a new line)"
              aria-label="Message"
              className="scrollbar-thin max-h-32 min-h-[2.75rem] flex-1 resize-none rounded-xl border border-sand bg-cream/40 px-3.5 py-3 text-sm leading-relaxed focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
            />
            <Button
              size="md"
              onClick={send}
              disabled={!draft.trim()}
              aria-label="Send message"
            >
              {status === 'open' ? <Send className="size-4" /> : <Loader2 className="size-4 animate-spin" />}
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[10px] text-muted">
            <ShieldCheck className="size-3" />
            Never share OTPs, bank details or payment information. OpenBarter exchanges involve no money.
          </p>
        </div>
      </div>
    </div>
  )
}

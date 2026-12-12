import { useCallback, useEffect, useRef, useState } from 'react'
import { getAccessToken, refreshSession, websocketUrl } from '../lib/api'
import type { Message } from '../types'

export interface ChatSocketEvent {
  type: string
  message?: Message | string
  user_id?: string
  user_name?: string
  last_read_at?: string
  code?: string
}

export type SocketStatus = 'connecting' | 'open' | 'closed'

export function useChatSocket(
  conversationId: string | undefined,
  onEvent: (event: ChatSocketEvent) => void,
) {
  const [status, setStatus] = useState<SocketStatus>('connecting')
  const socketRef = useRef<WebSocket | null>(null)
  const onEventRef = useRef(onEvent)
  const typingRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    onEventRef.current = onEvent
  }, [onEvent])

  useEffect(() => {
    if (!conversationId) return
    let closed = false
    let reconnectTimer: number | undefined
    let heartbeat: number | undefined
    let attempts = 0

    const connect = () => {
      const token = getAccessToken()
      if (!token) {
        setStatus('closed')
        return
      }
      setStatus('connecting')
      const socket = new WebSocket(
        websocketUrl(
          `/ws/chat/${conversationId}?token=${encodeURIComponent(token)}`,
        ),
      )
      socketRef.current = socket
      socket.onopen = () => {
        attempts = 0
        setStatus('open')
        heartbeat = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: 'ping' }))
          }
        }, 25000)
      }
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as ChatSocketEvent
          onEventRef.current(payload)
        } catch {
          // Ignore malformed frames.
        }
      }
      socket.onclose = async (event) => {
        window.clearInterval(heartbeat)
        if (closed) return
        setStatus('closed')
        if (event.code === 4401) {
          const session = await refreshSession()
          if (!session) return
        }
        if (event.code === 4403) return
        attempts += 1
        const delay = Math.min(20000, 800 * 2 ** Math.min(attempts, 5))
        reconnectTimer = window.setTimeout(connect, delay)
      }
      socket.onerror = () => setStatus('closed')
    }

    connect()
    return () => {
      closed = true
      window.clearInterval(heartbeat)
      window.clearTimeout(reconnectTimer)
      window.clearTimeout(typingRef.current)
      socketRef.current?.close()
      socketRef.current = null
    }
  }, [conversationId])

  const sendMessage = useCallback((content: string) => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) return false
    socket.send(JSON.stringify({ type: 'message', content }))
    return true
  }, [])

  const sendTyping = useCallback((isTyping: boolean) => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) return
    socket.send(JSON.stringify({ type: isTyping ? 'typing_start' : 'typing_stop' }))
  }, [])

  const sendRead = useCallback(() => {
    const socket = socketRef.current
    if (!socket || socket.readyState !== WebSocket.OPEN) return
    socket.send(JSON.stringify({ type: 'message_read' }))
  }, [])

  return { status, sendMessage, sendTyping, sendRead }
}

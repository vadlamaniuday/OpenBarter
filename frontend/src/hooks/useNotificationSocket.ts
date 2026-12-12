import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { getAccessToken, refreshSession, websocketUrl } from '../lib/api'
import { useToast } from './useToast'
import type { AppNotification } from '../types'

interface SocketPayload {
  type: string
  notification?: AppNotification
}

export function useNotificationSocket(enabled: boolean) {
  const queryClient = useQueryClient()
  const toast = useToast()

  useEffect(() => {
    if (!enabled) return
    let socket: WebSocket | null = null
    let heartbeat: number | undefined
    let reconnectTimer: number | undefined
    let closed = false
    let attempts = 0

    const connect = () => {
      const token = getAccessToken()
      if (!token) return
      socket = new WebSocket(
        websocketUrl(`/ws/notifications?token=${encodeURIComponent(token)}`),
      )
      socket.onopen = () => {
        attempts = 0
        heartbeat = window.setInterval(() => {
          if (socket?.readyState === WebSocket.OPEN) socket.send('ping')
        }, 25000)
      }
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as SocketPayload
          if (payload.type === 'notification' && payload.notification) {
            queryClient.invalidateQueries({ queryKey: ['notifications'] })
            queryClient.invalidateQueries({ queryKey: ['notifications-unread'] })
            queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
            queryClient.invalidateQueries({ queryKey: ['chat-unread'] })
            toast.info(payload.notification.title)
          }
        } catch {
          // Ignore malformed frames.
        }
      }
      socket.onclose = async (event) => {
        window.clearInterval(heartbeat)
        if (closed) return
        if (event.code === 4401) {
          const session = await refreshSession()
          if (!session) return
        }
        attempts += 1
        const delay = Math.min(30000, 1000 * 2 ** Math.min(attempts, 5))
        reconnectTimer = window.setTimeout(connect, delay)
      }
    }

    connect()
    return () => {
      closed = true
      window.clearInterval(heartbeat)
      window.clearTimeout(reconnectTimer)
      socket?.close()
    }
  }, [enabled, queryClient, toast])
}

import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import type { AuthResponse } from '../types'

export const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1'

let accessToken: string | null = null
let refreshPromise: Promise<string | null> | null = null
let sessionPromise: Promise<AuthResponse | null> | null = null

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function getAccessToken() {
  return accessToken
}

export const api = axios.create({
  baseURL: API_BASE,
  withCredentials: true,
  headers: { 'Content-Type': 'application/json' },
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessToken) {
    config.headers.Authorization = `Bearer ${accessToken}`
  }
  return config
})

export async function refreshSession(): Promise<AuthResponse | null> {
  if (sessionPromise) return sessionPromise
  sessionPromise = axios
    .post<AuthResponse>(`${API_BASE}/auth/refresh`, {}, { withCredentials: true })
    .then((response) => {
      accessToken = response.data.access_token
      return response.data
    })
    .catch(() => {
      accessToken = null
      return null
    })
    .finally(() => {
      sessionPromise = null
    })
  return sessionPromise
}

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = refreshSession()
      .then((session) => session?.access_token ?? null)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const config = error.config as RetryableConfig | undefined
    const status = error.response?.status
    const url = config?.url ?? ''
    const isAuthPath = url.includes('/auth/refresh') || url.includes('/auth/login')

    if (status === 401 && config && !config._retried && !isAuthPath) {
      config._retried = true
      const token = await refreshAccessToken()
      if (token) {
        config.headers.Authorization = `Bearer ${token}`
        return api(config)
      }
      setAccessToken(null)
      window.dispatchEvent(new Event('openbarter:signed-out'))
    }
    return Promise.reject(error)
  },
)

interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: unknown }
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong'): string {
  if (axios.isAxiosError(error)) {
    const body = error.response?.data as ApiErrorBody | undefined
    if (body?.error?.message) return body.error.message
    if (error.code === 'ERR_NETWORK') {
      return 'Cannot reach the server. Is the API running?'
    }
    return error.message || fallback
  }
  if (error instanceof Error) return error.message
  return fallback
}

export function getFieldErrors(error: unknown): Record<string, string> {
  if (!axios.isAxiosError(error)) return {}
  const body = error.response?.data as ApiErrorBody | undefined
  const details = body?.error?.details
  if (!Array.isArray(details)) return {}
  const result: Record<string, string> = {}
  for (const item of details) {
    if (
      item &&
      typeof item === 'object' &&
      'field' in item &&
      'message' in item &&
      typeof item.field === 'string' &&
      typeof item.message === 'string'
    ) {
      result[item.field] = item.message
    }
  }
  return result
}

export function mediaUrl(url: string | null | undefined): string | null {
  if (!url) return null
  return url
}

export function websocketUrl(path: string): string {
  const configured = import.meta.env.VITE_WS_URL as string | undefined
  if (configured) return `${configured.replace(/\/$/, '')}${path}`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}${path}`
}

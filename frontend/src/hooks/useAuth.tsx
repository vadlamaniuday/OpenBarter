import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { api, refreshSession, setAccessToken } from '../lib/api'
import type { AuthResponse, Me } from '../types'

interface RegisterPayload {
  email: string
  password: string
  full_name: string
  city: string
  locality: string
  phone?: string | null
}

interface AuthContextValue {
  user: Me | null
  loading: boolean
  login: (email: string, password: string) => Promise<Me>
  register: (payload: RegisterPayload) => Promise<{ user: Me; verificationToken?: string | null }>
  logout: () => Promise<void>
  setUser: (user: Me | null) => void
  refreshUser: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUserState] = useState<Me | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    refreshSession()
      .then((session) => {
        if (!cancelled && session) setUserState(session.user)
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    const onSignedOut = () => {
      queryClient.clear()
      setUserState(null)
    }
    window.addEventListener('openbarter:signed-out', onSignedOut)
    return () => {
      cancelled = true
      window.removeEventListener('openbarter:signed-out', onSignedOut)
    }
  }, [queryClient])

  const login = useCallback(
    async (email: string, password: string) => {
      const { data } = await api.post<AuthResponse>('/auth/login', { email, password })
      queryClient.clear()
      setAccessToken(data.access_token)
      setUserState(data.user)
      return data.user
    },
    [queryClient],
  )

  const register = useCallback(
    async (payload: RegisterPayload) => {
      const { data } = await api.post<AuthResponse>('/auth/register', payload)
      queryClient.clear()
      setAccessToken(data.access_token)
      setUserState(data.user)
      return { user: data.user, verificationToken: data.verification_token }
    },
    [queryClient],
  )

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      queryClient.clear()
      setAccessToken(null)
      setUserState(null)
    }
  }, [queryClient])

  const refreshUser = useCallback(async () => {
    const { data } = await api.get<Me>('/users/me')
    setUserState(data)
  }, [])

  const setUser = useCallback(
    (next: Me | null) => {
      if (!next) {
        queryClient.clear()
        setAccessToken(null)
      }
      setUserState(next)
    },
    [queryClient],
  )

  const value = useMemo(
    () => ({ user, loading, login, register, logout, setUser, refreshUser }),
    [user, loading, login, register, logout, setUser, refreshUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}

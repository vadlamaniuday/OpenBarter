import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowLeftRight,
  Bell,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useAuth } from '../../hooks/useAuth'
import { api } from '../../lib/api'
import { cn } from '../../lib/cn'
import { Avatar } from '../ui/Avatar'
import { Button } from '../ui/Button'

function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5" aria-label="OpenBarter home">
      <span className="grid size-9 place-items-center rounded-xl bg-brand-700 text-cream shadow-sm">
        <ArrowLeftRight className="size-5" />
      </span>
      <span className="font-display text-xl font-extrabold tracking-tight text-ink">
        Open<span className="text-brand-700">Barter</span>
      </span>
    </Link>
  )
}

function NotificationLink({ count }: { count: number }) {
  return (
    <Link
      to="/notifications"
      className="relative grid size-10 place-items-center rounded-full border border-sand bg-white text-ink transition hover:bg-parchment"
      aria-label={count > 0 ? `${count} unread notifications` : 'Notifications'}
    >
      <Bell className="size-5" />
      {count > 0 && (
        <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white ring-2 ring-cream">
          {count > 9 ? '9+' : count}
        </span>
      )}
    </Link>
  )
}

function UserMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    if (!open) return
    const close = () => setOpen(false)
    window.addEventListener('click', close)
    return () => window.removeEventListener('click', close)
  }, [open])

  if (!user) return null

  return (
    <div className="relative" onClick={(event) => event.stopPropagation()}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-2 rounded-full border border-sand bg-white py-1 pl-1 pr-2.5 transition hover:bg-parchment"
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <Avatar name={user.full_name} src={user.avatar_url} size="sm" />
        <span className="hidden max-w-28 truncate text-sm font-semibold text-ink sm:block">
          {user.full_name.split(' ')[0]}
        </span>
        <ChevronDown className={cn('size-4 text-muted transition', open && 'rotate-180')} />
      </button>
      {open && (
        <div
          className="absolute right-0 z-40 mt-2 w-60 overflow-hidden rounded-2xl border border-sand bg-white py-1.5 shadow-lift animate-slide-in"
          role="menu"
        >
          <div className="border-b border-sand px-4 py-3">
            <p className="truncate text-sm font-semibold text-ink">{user.full_name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>
          {[
            { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
            { to: '/dashboard/listings', label: 'My listings', icon: Package },
            { to: '/chat', label: 'Messages', icon: MessageCircle },
            { to: `/users/${user.id}`, label: 'Public profile', icon: UserIcon },
            { to: '/settings/profile', label: 'Profile settings', icon: Settings },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm text-ink transition hover:bg-parchment"
              role="menuitem"
            >
              <item.icon className="size-4 text-muted" />
              {item.label}
            </Link>
          ))}
          {user.role === 'admin' && (
            <Link
              to="/admin"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-4 py-2 text-sm font-medium text-brand-800 transition hover:bg-brand-50"
              role="menuitem"
            >
              <ShieldCheck className="size-4" />
              Admin console
            </Link>
          )}
          <button
            type="button"
            onClick={async () => {
              setOpen(false)
              await logout()
              navigate('/')
            }}
            className="mt-1 flex w-full items-center gap-2.5 border-t border-sand px-4 py-2.5 text-sm text-rose-600 transition hover:bg-rose-50"
            role="menuitem"
          >
            <LogOut className="size-4" />
            Sign out
          </button>
        </div>
      )}
    </div>
  )
}

export function Header() {
  const { user } = useAuth()
  const [mobileOpen, setMobileOpen] = useState(false)
  const location = useLocation()

  useEffect(() => {
    setMobileOpen(false)
  }, [location.pathname])

  const { data: unread } = useQuery({
    queryKey: ['notifications-unread'],
    queryFn: async () => (await api.get<{ unread_count: number }>('/notifications/unread-count')).data,
    enabled: Boolean(user),
    refetchInterval: 60_000,
  })

  const { data: chatUnread } = useQuery({
    queryKey: ['chat-unread'],
    queryFn: async () => (await api.get<{ unread_count: number }>('/conversations/unread-count')).data,
    enabled: Boolean(user),
    refetchInterval: 60_000,
  })

  const navLinks = [
    { to: '/explore', label: 'Explore' },
    { to: '/#how-it-works', label: 'How it works' },
    { to: '/#benefits', label: 'Why barter' },
  ]

  return (
    <header className="sticky top-0 z-30 border-b border-sand/80 bg-cream/90 backdrop-blur">
      <div className="page-shell flex h-16 items-center justify-between gap-4">
        <div className="flex items-center gap-8">
          <Logo />
          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {navLinks.map((link) =>
              link.to.startsWith('/#') ? (
                <a
                  key={link.to}
                  href={link.to}
                  className="rounded-lg px-3 py-2 text-sm font-medium text-muted transition hover:bg-parchment hover:text-ink"
                >
                  {link.label}
                </a>
              ) : (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className={({ isActive }) =>
                    cn(
                      'rounded-lg px-3 py-2 text-sm font-medium transition',
                      isActive
                        ? 'bg-brand-50 text-brand-800'
                        : 'text-muted hover:bg-parchment hover:text-ink',
                    )
                  }
                >
                  {link.label}
                </NavLink>
              ),
            )}
          </nav>
        </div>

        <div className="hidden items-center gap-2.5 lg:flex">
          {user ? (
            <>
              <Link
                to="/chat"
                className="relative grid size-10 place-items-center rounded-full border border-sand bg-white text-ink transition hover:bg-parchment"
                aria-label="Messages"
              >
                <MessageCircle className="size-5" />
                {(chatUnread?.unread_count ?? 0) > 0 && (
                  <span className="absolute -right-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-cream">
                    {(chatUnread?.unread_count ?? 0) > 9 ? '9+' : chatUnread?.unread_count}
                  </span>
                )}
              </Link>
              <NotificationLink count={unread?.unread_count ?? 0} />
              <Link to="/listings/new">
                <Button size="sm">
                  <Plus className="size-4" />
                  List an item
                </Button>
              </Link>
              <UserMenu />
            </>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-lg px-3 py-2 text-sm font-semibold text-ink transition hover:bg-parchment"
              >
                Log in
              </Link>
              <Link to="/register">
                <Button size="sm">
                  <Plus className="size-4" />
                  Join OpenBarter
                </Button>
              </Link>
            </>
          )}
        </div>

        <button
          type="button"
          className="grid size-10 place-items-center rounded-xl border border-sand bg-white text-ink lg:hidden"
          onClick={() => setMobileOpen((value) => !value)}
          aria-expanded={mobileOpen}
          aria-label="Toggle navigation"
        >
          {mobileOpen ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="border-t border-sand bg-cream lg:hidden">
          <div className="page-shell space-y-1 py-4">
            {navLinks.map((link) =>
              link.to.startsWith('/#') ? (
                <a
                  key={link.to}
                  href={link.to}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-parchment"
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.to}
                  to={link.to}
                  className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-parchment"
                >
                  {link.label}
                </Link>
              ),
            )}
            {user ? (
              <div className="space-y-1 border-t border-sand pt-3">
                <Link to="/dashboard" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-parchment">
                  Dashboard
                </Link>
                <Link to="/dashboard/listings" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-parchment">
                  My listings
                </Link>
                <Link to="/notifications" className="flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-parchment">
                  Notifications
                  {(unread?.unread_count ?? 0) > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                      {unread?.unread_count}
                    </span>
                  )}
                </Link>
                <Link to="/settings/profile" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-ink hover:bg-parchment">
                  Profile settings
                </Link>
                {user.role === 'admin' && (
                  <Link to="/admin" className="block rounded-lg px-3 py-2.5 text-sm font-medium text-brand-800 hover:bg-brand-50">
                    Admin console
                  </Link>
                )}
                <Link to="/listings/new">
                  <Button className="mt-2" fullWidth>
                    <Plus className="size-4" />
                    List an item
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="flex gap-2 border-t border-sand pt-3">
                <Link to="/login" className="flex-1">
                  <Button variant="outline" fullWidth>
                    Log in
                  </Button>
                </Link>
                <Link to="/register" className="flex-1">
                  <Button fullWidth>Join</Button>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Camera, CheckCircle2, KeyRound, Loader2, ShieldCheck, UserRound } from 'lucide-react'
import { api, getErrorMessage, getFieldErrors } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import { formatDate } from '../lib/format'
import { Avatar } from '../components/ui/Avatar'
import { Button } from '../components/ui/Button'
import { Alert } from '../components/ui/Alert'
import { Field, Input, Textarea } from '../components/ui/Form'
import { Card } from '../components/ui/Card'

const schema = z.object({
  full_name: z.string().min(2, 'Enter your full name').max(120),
  phone: z
    .string()
    .max(30)
    .optional()
    .refine(
      (value) => !value || /^[0-9+\- ]+$/.test(value),
      'Use digits, spaces, + or - only',
    ),
  city: z.string().min(2, 'Enter your city').max(100),
  locality: z.string().min(1, 'Enter your locality').max(120),
  bio: z.string().max(1000, 'Keep your bio under 1000 characters').optional(),
})

type FormValues = z.infer<typeof schema>

export function SettingsPage() {
  const { user, refreshUser } = useAuth()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      full_name: user?.full_name ?? '',
      phone: user?.phone ?? '',
      city: user?.city ?? '',
      locality: user?.locality ?? '',
      bio: user?.bio ?? '',
    },
  })

  if (!user) return null

  const onSubmit = async (values: FormValues) => {
    setServerError(null)
    try {
      await api.patch('/users/me', {
        ...values,
        phone: values.phone || null,
        bio: values.bio || null,
      })
      await refreshUser()
      toast.success('Profile updated')
    } catch (error) {
      const fieldErrors = getFieldErrors(error)
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field in schema.shape) setError(field as keyof FormValues, { message })
      }
      const message = getErrorMessage(error, 'Could not update your profile')
      setServerError(message)
      toast.error(message)
    }
  }

  const uploadAvatar = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Image must be smaller than 8 MB')
      return
    }
    setUploadingAvatar(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      await api.post('/users/me/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      await refreshUser()
      toast.success('Profile photo updated')
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not upload the photo'))
    } finally {
      setUploadingAvatar(false)
    }
  }

  return (
    <div className="page-shell max-w-4xl py-8 sm:py-10">
      <div>
        <p className="eyebrow">Account</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
          Profile settings
        </h1>
        <p className="mt-2 text-sm text-muted">
          Your email, phone number and exact address are never shown publicly.
        </p>
      </div>

      <div className="mt-7 grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="space-y-6">
          <Card>
            <div className="border-b border-sand px-5 py-4 sm:px-6">
              <h2 className="font-display text-base font-bold text-ink">Public profile</h2>
            </div>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-5 p-5 sm:p-6" noValidate>
              {serverError && <Alert variant="error">{serverError}</Alert>}
              <Field label="Full name" htmlFor="full_name" error={errors.full_name?.message} required>
                <Input id="full_name" {...register('full_name')} />
              </Field>
              <div className="grid gap-5 sm:grid-cols-2">
                <Field label="City" htmlFor="city" error={errors.city?.message} required>
                  <Input id="city" {...register('city')} />
                </Field>
                <Field label="Locality" htmlFor="locality" error={errors.locality?.message} required>
                  <Input id="locality" {...register('locality')} />
                </Field>
              </div>
              <Field
                label="Phone number (private)"
                htmlFor="phone"
                error={errors.phone?.message}
                hint="Optional. Only visible to you and site support."
              >
                <Input id="phone" type="tel" {...register('phone')} />
              </Field>
              <Field
                label="Bio"
                htmlFor="bio"
                error={errors.bio?.message}
                hint="Tell the community a little about what you like to swap."
              >
                <Textarea id="bio" rows={4} {...register('bio')} />
              </Field>
              <div className="flex justify-end">
                <Button type="submit" loading={isSubmitting}>Save changes</Button>
              </div>
            </form>
          </Card>

          <Card>
            <div className="border-b border-sand px-5 py-4 sm:px-6">
              <h2 className="font-display text-base font-bold text-ink">Sign-in & security</h2>
            </div>
            <div className="space-y-4 p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4 rounded-xl border border-sand bg-cream/50 px-4 py-3">
                <div>
                  <p className="text-xs font-medium text-muted">Email address</p>
                  <p className="text-sm font-semibold text-ink">{user.email}</p>
                </div>
                {user.is_email_verified ? (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700">
                    <CheckCircle2 className="size-4" /> Verified
                  </span>
                ) : (
                  <span className="text-xs font-medium text-amber-700">Not verified</span>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted">
                  Reset your password through a secure email link.
                </p>
                <Link to="/forgot-password">
                  <Button variant="outline" size="sm">
                    <KeyRound className="size-4" />
                    Reset password
                  </Button>
                </Link>
              </div>
              <div className="flex items-start gap-2.5 rounded-xl bg-brand-50/60 px-4 py-3 text-xs text-brand-900">
                <ShieldCheck className="mt-0.5 size-4 shrink-0" />
                Access tokens are short-lived and sessions are rotated automatically.
              </div>
            </div>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <div className="p-5 text-center">
              <div className="relative mx-auto w-fit">
                <Avatar name={user.full_name} src={user.avatar_url} size="xl" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full border border-sand bg-white text-ink shadow transition hover:bg-parchment"
                  aria-label="Change profile photo"
                  disabled={uploadingAvatar}
                >
                  {uploadingAvatar ? <Loader2 className="size-4 animate-spin" /> : <Camera className="size-4" />}
                </button>
              </div>
              <p className="mt-4 font-display text-lg font-bold text-ink">{user.full_name}</p>
              <p className="text-xs text-muted">{user.locality}, {user.city}</p>
              <p className="mt-1 text-xs text-muted">Member since {formatDate(user.created_at)}</p>
              <div className="mt-4 grid grid-cols-2 gap-2 border-t border-sand pt-4">
                <div>
                  <p className="font-display text-lg font-bold text-ink">{user.completed_exchanges}</p>
                  <p className="text-[11px] text-muted">Completed swaps</p>
                </div>
                <div>
                  <p className="font-display text-lg font-bold text-ink">
                    {user.average_rating ? user.average_rating.toFixed(1) : '—'}
                  </p>
                  <p className="text-[11px] text-muted">Average rating</p>
                </div>
              </div>
              <Link to={`/users/${user.id}`} className="mt-4 block">
                <Button variant="outline" size="sm" fullWidth>
                  <UserRound className="size-4" />
                  View public profile
                </Button>
              </Link>
            </div>
          </Card>
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) uploadAvatar(file)
              event.target.value = ''
            }}
          />
        </aside>
      </div>
    </div>
  )
}

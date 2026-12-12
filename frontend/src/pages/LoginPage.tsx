import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { LogIn } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { AuthShell } from '../components/layout/AuthShell'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Form'
import { Alert } from '../components/ui/Alert'
import { getErrorMessage } from '../lib/api'

const schema = z.object({
  email: z.string().min(1, 'Enter your email').email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})

type FormValues = z.infer<typeof schema>

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [error, setError] = useState<string | null>(null)
  const state = location.state as { from?: string; message?: string } | null

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  const onSubmit = async (values: FormValues) => {
    setError(null)
    try {
      await login(values.email, values.password)
      navigate(state?.from ?? '/dashboard', { replace: true })
    } catch (err) {
      setError(getErrorMessage(err, 'Could not sign in. Check your details.'))
    }
  }

  const fillDemo = (email: string, password: string) => {
    setValue('email', email)
    setValue('password', password)
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to manage your listings, requests and conversations."
      footer={
        <p>
          New to OpenBarter?{' '}
          <Link to="/register" className="font-semibold text-brand-700 hover:underline">
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        {state?.message && <Alert variant="success">{state.message}</Alert>}
        {error && <Alert variant="error">{error}</Alert>}
        <Field label="Email address" htmlFor="email" error={errors.email?.message} required>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...register('email')}
          />
        </Field>
        <Field label="Password" htmlFor="password" error={errors.password?.message} required>
          <Input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Your password"
            {...register('password')}
          />
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-semibold text-brand-700 hover:underline">
            Forgot your password?
          </Link>
        </div>
        <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
          <LogIn className="size-4" />
          Sign in
        </Button>
      </form>

      {import.meta.env.DEV && (
        <div className="mt-6 rounded-xl border border-dashed border-sand bg-parchment/50 p-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">
            Local demo accounts
          </p>
          <div className="mt-2 space-y-1 text-xs text-muted">
            <button
              type="button"
              onClick={() => fillDemo('aarav@demo.openbarter.dev', 'Demo@12345')}
              className="block hover:text-brand-700"
            >
              User: aarav@demo.openbarter.dev / Demo@12345
            </button>
            <button
              type="button"
              onClick={() => fillDemo('admin@openbarter.dev', 'Admin@OpenBarter123')}
              className="block hover:text-brand-700"
            >
              Admin: admin@openbarter.dev / Admin@OpenBarter123
            </button>
          </div>
        </div>
      )}
    </AuthShell>
  )
}

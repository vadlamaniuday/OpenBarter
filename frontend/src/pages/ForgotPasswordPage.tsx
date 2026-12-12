import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { KeyRound, MailQuestion } from 'lucide-react'
import { AuthShell } from '../components/layout/AuthShell'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Form'
import { Alert } from '../components/ui/Alert'
import { api, getErrorMessage } from '../lib/api'

const emailSchema = z.object({
  email: z.string().min(1, 'Enter your email').email('Enter a valid email address'),
})

const resetSchema = z
  .object({
    password: z
      .string()
      .min(8, 'Use at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/\d/, 'Include at least one number'),
    confirm: z.string(),
  })
  .refine((values) => values.password === values.confirm, {
    message: 'Passwords do not match',
    path: ['confirm'],
  })

type EmailValues = z.infer<typeof emailSchema>
type ResetValues = z.infer<typeof resetSchema>

export function ForgotPasswordPage() {
  const [searchParams] = useSearchParams()
  const [token, setToken] = useState(searchParams.get('token') ?? '')
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  const emailForm = useForm<EmailValues>({ resolver: zodResolver(emailSchema) })
  const resetForm = useForm<ResetValues>({ resolver: zodResolver(resetSchema) })

  const requestReset = async (values: EmailValues) => {
    setError(null)
    setMessage(null)
    try {
      const { data } = await api.post<{ message: string; reset_token: string | null }>(
        '/auth/forgot-password',
        values,
      )
      setMessage(data.message)
      if (data.reset_token) setToken(data.reset_token)
    } catch (err) {
      setError(getErrorMessage(err, 'Could not start the password reset.'))
    }
  }

  const submitReset = async (values: ResetValues) => {
    setError(null)
    try {
      await api.post('/auth/reset-password', { token, password: values.password })
      setDone(true)
    } catch (err) {
      setError(getErrorMessage(err, 'Could not reset the password.'))
    }
  }

  return (
    <AuthShell
      title={token ? 'Choose a new password' : 'Reset your password'}
      subtitle={
        token
          ? 'Enter a new password for your account. You will be signed out of other devices.'
          : 'Tell us the email on your account and we will start the reset process.'
      }
      footer={
        <p>
          Remembered it?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Back to sign in
          </Link>
        </p>
      }
    >
      {done ? (
        <div className="space-y-4">
          <Alert variant="success" title="Password updated">
            Your password has been changed. Sign in with your new password.
          </Alert>
          <Link to="/login">
            <Button fullWidth>Go to sign in</Button>
          </Link>
        </div>
      ) : token ? (
        <form onSubmit={resetForm.handleSubmit(submitReset)} className="space-y-4" noValidate>
          {error && <Alert variant="error">{error}</Alert>}
          {import.meta.env.DEV && (
            <Alert variant="info" title="Development reset token">
              <span className="break-all font-mono text-xs">{token}</span>
            </Alert>
          )}
          <Field
            label="New password"
            htmlFor="password"
            error={resetForm.formState.errors.password?.message}
            required
          >
            <Input id="password" type="password" autoComplete="new-password" {...resetForm.register('password')} />
          </Field>
          <Field
            label="Confirm new password"
            htmlFor="confirm"
            error={resetForm.formState.errors.confirm?.message}
            required
          >
            <Input id="confirm" type="password" autoComplete="new-password" {...resetForm.register('confirm')} />
          </Field>
          <Button type="submit" fullWidth size="lg" loading={resetForm.formState.isSubmitting}>
            <KeyRound className="size-4" />
            Reset password
          </Button>
          <Button type="button" variant="ghost" fullWidth onClick={() => setToken('')}>
            Use a different email
          </Button>
        </form>
      ) : (
        <form onSubmit={emailForm.handleSubmit(requestReset)} className="space-y-4" noValidate>
          {error && <Alert variant="error">{error}</Alert>}
          {message && (
            <Alert variant="info" title="Check your inbox">
              {message}
              {!token && import.meta.env.DEV && (
                <p className="mt-1 text-xs">
                  No email provider is configured locally. The reset token will appear here.
                </p>
              )}
            </Alert>
          )}
          <Field label="Email address" htmlFor="email" error={emailForm.formState.errors.email?.message} required>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...emailForm.register('email')} />
          </Field>
          <Button type="submit" fullWidth size="lg" loading={emailForm.formState.isSubmitting}>
            <MailQuestion className="size-4" />
            Send reset instructions
          </Button>
        </form>
      )}
    </AuthShell>
  )
}

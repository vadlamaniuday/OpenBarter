import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { UserPlus } from 'lucide-react'
import { useAuth } from '../hooks/useAuth'
import { AuthShell } from '../components/layout/AuthShell'
import { Button } from '../components/ui/Button'
import { Field, Input } from '../components/ui/Form'
import { Alert } from '../components/ui/Alert'
import { api, getErrorMessage } from '../lib/api'

const schema = z
  .object({
    full_name: z.string().min(2, 'Enter your full name').max(120),
    email: z.string().min(1, 'Enter your email').email('Enter a valid email address'),
    password: z
      .string()
      .min(8, 'Use at least 8 characters')
      .regex(/[A-Za-z]/, 'Include at least one letter')
      .regex(/\d/, 'Include at least one number'),
    confirm: z.string(),
    city: z.string().min(2, 'Enter your city').max(100),
    locality: z.string().min(1, 'Enter your locality').max(120),
    phone: z.string().max(30).optional(),
  })
  .refine((values) => values.password === values.confirm, {
    message: 'Passwords do not match',
    path: ['confirm'],
  })

type FormValues = z.infer<typeof schema>

export function RegisterPage() {
  const { register: registerUser } = useAuth()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [verificationToken, setVerificationToken] = useState<string | null>(null)
  const [verified, setVerified] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      city: 'Bengaluru',
      locality: '',
      full_name: '',
      email: '',
      password: '',
      confirm: '',
      phone: '',
    },
  })

  const onSubmit = async (values: FormValues) => {
    setError(null)
    try {
      const result = await registerUser({
        email: values.email,
        password: values.password,
        full_name: values.full_name,
        city: values.city,
        locality: values.locality,
        phone: values.phone || null,
      })
      if (result.verificationToken) {
        setVerificationToken(result.verificationToken)
      } else {
        navigate('/dashboard', { replace: true })
      }
    } catch (err) {
      setError(getErrorMessage(err, 'Could not create the account.'))
    }
  }

  return (
    <AuthShell
      title="Join OpenBarter"
      subtitle="Create your account, list something you no longer need, and start swapping locally."
      footer={
        <p>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-brand-700 hover:underline">
            Sign in
          </Link>
        </p>
      }
    >
      {verificationToken && !verified ? (
        <div className="space-y-4">
          <Alert variant="success" title="Your account is ready">
            Welcome to OpenBarter! Email verification is optional in this environment.
          </Alert>
          <Button
            fullWidth
            onClick={async () => {
              try {
                await api.post('/auth/verify-email', { token: verificationToken })
                setVerified(true)
              } catch {
                setVerified(true)
              }
            }}
          >
            Verify my email now
          </Button>
          <Button variant="outline" fullWidth onClick={() => navigate('/dashboard', { replace: true })}>
            Continue to dashboard
          </Button>
        </div>
      ) : (
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          {error && <Alert variant="error">{error}</Alert>}
          <Field label="Full name" htmlFor="full_name" error={errors.full_name?.message} required>
            <Input id="full_name" autoComplete="name" placeholder="Aarav Sharma" {...register('full_name')} />
          </Field>
          <Field label="Email address" htmlFor="email" error={errors.email?.message} required>
            <Input id="email" type="email" autoComplete="email" placeholder="you@example.com" {...register('email')} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Password" htmlFor="password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number." required>
              <Input id="password" type="password" autoComplete="new-password" {...register('password')} />
            </Field>
            <Field label="Confirm password" htmlFor="confirm" error={errors.confirm?.message} required>
              <Input id="confirm" type="password" autoComplete="new-password" {...register('confirm')} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="City" htmlFor="city" error={errors.city?.message} required>
              <Input id="city" autoComplete="address-level2" {...register('city')} />
            </Field>
            <Field label="Locality" htmlFor="locality" error={errors.locality?.message} required>
              <Input id="locality" placeholder="Indiranagar" {...register('locality')} />
            </Field>
          </div>
          <Field label="Phone number (optional)" htmlFor="phone" error={errors.phone?.message} hint="Never shown publicly. Used only if support needs to reach you.">
            <Input id="phone" type="tel" autoComplete="tel" placeholder="+91 98…" {...register('phone')} />
          </Field>
          <Button type="submit" size="lg" fullWidth loading={isSubmitting}>
            <UserPlus className="size-4" />
            Create account
          </Button>
          <p className="text-center text-xs leading-relaxed text-muted">
            By joining you agree to our{' '}
            <Link to="/terms" className="underline hover:text-brand-700">terms of use</Link> and{' '}
            <Link to="/privacy" className="underline hover:text-brand-700">privacy policy</Link>.
          </p>
        </form>
      )}
    </AuthShell>
  )
}

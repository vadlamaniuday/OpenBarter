import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Flag, ShieldAlert } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useToast } from '../hooks/useToast'
import type { ProductDetailResponse, PublicUser, ReportItem } from '../types'
import { REPORT_REASONS } from '../lib/constants'
import { Button } from '../components/ui/Button'
import { Alert } from '../components/ui/Alert'
import { Field, Input, Select, Textarea } from '../components/ui/Form'
import { Card } from '../components/ui/Card'

export function ReportPage() {
  const [searchParams] = useSearchParams()
  const toast = useToast()
  const initialType = searchParams.get('type') ?? 'product'
  const initialId = searchParams.get('id') ?? ''
  const [targetType, setTargetType] = useState(initialType)
  const [targetId, setTargetId] = useState(initialId)
  const [reason, setReason] = useState('spam')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState<ReportItem | null>(null)

  const { data: product } = useQuery({
    queryKey: ['report-target-product', targetId],
    queryFn: async () => (await api.get<ProductDetailResponse>(`/products/${targetId}`)).data,
    enabled: targetType === 'product' && Boolean(targetId),
    retry: false,
  })

  const { data: user } = useQuery({
    queryKey: ['report-target-user', targetId],
    queryFn: async () => (await api.get<PublicUser>(`/users/${targetId}`)).data,
    enabled: targetType === 'user' && Boolean(targetId),
    retry: false,
  })

  const targetLabel =
    targetType === 'product'
      ? product?.product.title
      : targetType === 'user'
        ? user?.full_name
        : targetId
          ? `${targetType} ${targetId.slice(0, 8)}…`
          : null

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!targetId.trim()) {
      setError('A target is required. Open the report link from a listing or profile.')
      return
    }
    setSubmitting(true)
    try {
      const { data } = await api.post<ReportItem>('/reports', {
        target_type: targetType,
        target_id: targetId.trim(),
        reason,
        description: description.trim() || null,
      })
      setCreated(data)
      toast.success('Report submitted for review')
    } catch (err) {
      setError(getErrorMessage(err, 'Could not submit the report'))
    } finally {
      setSubmitting(false)
    }
  }

  if (created) {
    return (
      <div className="page-shell max-w-2xl py-16">
        <Card>
          <div className="p-8 text-center">
            <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-brand-50 text-brand-700">
              <ShieldAlert className="size-7" />
            </span>
            <h1 className="mt-4 font-display text-2xl font-extrabold text-ink">Report received</h1>
            <p className="mt-2 text-sm leading-relaxed text-muted">
              Thank you for helping keep OpenBarter safe. An administrator will review
              “{created.target_label}” and take action if needed.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Link to={created.product ? `/products/${created.product.id}` : '/explore'}>
                <Button variant="outline">Go back</Button>
              </Link>
              <Link to="/explore">
                <Button>Continue browsing</Button>
              </Link>
            </div>
          </div>
        </Card>
      </div>
    )
  }

  return (
    <div className="page-shell max-w-2xl py-8 sm:py-10">
      <div>
        <p className="eyebrow">Community safety</p>
        <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">Report a listing or member</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          Reports are private. Tell us what is wrong and an administrator will review it.
          False or abusive reports can affect your account.
        </p>
      </div>

      <Card className="mt-6">
        <form onSubmit={submit} className="space-y-5 p-5 sm:p-6">
          {error && <Alert variant="error">{error}</Alert>}

          {initialId ? (
            <div className="rounded-xl border border-sand bg-cream/60 px-4 py-3">
              <p className="text-xs font-medium uppercase tracking-wide text-muted">Reporting</p>
              <p className="mt-1 font-semibold text-ink">
                {targetLabel ?? 'Loading target…'}
              </p>
              <p className="text-xs capitalize text-muted">{targetType}</p>
            </div>
          ) : (
            <>
              <Field label="What are you reporting?" htmlFor="target_type" required>
                <Select
                  id="target_type"
                  value={targetType}
                  onChange={(event) => setTargetType(event.target.value)}
                >
                  <option value="product">A listing</option>
                  <option value="user">A member</option>
                </Select>
              </Field>
              <Field
                label="Target ID"
                htmlFor="target_id"
                hint="Open the report link from the listing or profile whenever possible."
                required
              >
                <Input
                  id="target_id"
                  value={targetId}
                  onChange={(event) => setTargetId(event.target.value)}
                  placeholder="UUID of the listing or member"
                />
              </Field>
            </>
          )}

          <Field label="Reason" htmlFor="reason" required>
            <Select id="reason" value={reason} onChange={(event) => setReason(event.target.value)}>
              {REPORT_REASONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </Field>
          <Field
            label="What happened?"
            htmlFor="description"
            hint="Add any details that help an administrator understand the problem."
          >
            <Textarea
              id="description"
              rows={5}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={2000}
              placeholder="Describe the issue…"
            />
          </Field>

          <div className="flex justify-end gap-2">
            <Link to="/explore">
              <Button type="button" variant="outline">Cancel</Button>
            </Link>
            <Button type="submit" loading={submitting}>
              <Flag className="size-4" />
              Submit report
            </Button>
          </div>
        </form>
      </Card>

      <p className="mt-4 text-xs leading-relaxed text-muted">
        For immediate safety concerns, contact local authorities first. OpenBarter cannot
        mediate emergencies.
      </p>
    </div>
  )
}

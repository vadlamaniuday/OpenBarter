import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { ImagePlus, Loader2, Trash2, X } from 'lucide-react'
import { api, getErrorMessage, getFieldErrors } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import type { Category, ProductDetail, ProductDetailResponse, ProductImage } from '../types'
import { CONDITIONS } from '../lib/constants'
import { formatDate } from '../lib/format'
import { Button } from '../components/ui/Button'
import { Alert } from '../components/ui/Alert'
import { Field, Input, Select, Textarea } from '../components/ui/Form'
import { Card } from '../components/ui/Card'
import { EmptyState, PageLoader } from '../components/ui/Feedback'
import { ProductStatusBadge } from '../components/StatusBadge'

const MAX_IMAGES = 5
const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

const schema = z.object({
  title: z.string().min(3, 'Give the listing a short title').max(140),
  description: z.string().min(10, 'Describe the item in at least 10 characters').max(5000),
  category_id: z.string().min(1, 'Choose a category'),
  condition: z.enum(['new', 'like_new', 'good', 'fair', 'worn']),
  reference_value: z
    .string()
    .optional()
    .refine(
      (value) => !value || (!Number.isNaN(Number(value)) && Number(value) >= 0),
      'Enter a valid non-negative amount',
    ),
  city: z.string().min(2, 'Enter the city').max(100),
  locality: z.string().min(1, 'Enter the locality').max(120),
  looking_for: z.string().min(3, 'Tell people what you want in return').max(2000),
  status: z.enum(['draft', 'available', 'archived']),
})

type FormValues = z.infer<typeof schema>

export function EditListingPage() {
  const { id } = useParams<{ id: string }>()
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const fileRef = useRef<HTMLInputElement>(null)
  const [images, setImages] = useState<ProductImage[]>([])
  const [uploading, setUploading] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const { data, isLoading } = useQuery({
    queryKey: ['product', id],
    queryFn: async () => (await api.get<ProductDetailResponse>(`/products/${id}`)).data,
    enabled: Boolean(id),
  })

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })

  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (!data) return
    const product = data.product
    setImages(product.images)
    reset({
      title: product.title,
      description: product.description,
      category_id: product.category.id,
      condition: product.condition,
      reference_value: product.reference_value ? String(product.reference_value) : '',
      city: product.city,
      locality: product.locality,
      looking_for: product.looking_for,
      status:
        product.status === 'draft' || product.status === 'archived'
          ? product.status
          : 'available',
    })
  }, [data, reset])

  if (isLoading) return <PageLoader label="Loading listing…" />

  if (!data) {
    return (
      <div className="page-shell py-16">
        <EmptyState icon={Trash2} title="Listing not found" description="It may have been removed." action={<Link to="/dashboard/listings"><Button>My listings</Button></Link>} />
      </div>
    )
  }

  const product = data.product
  const isOwner = user?.id === product.owner.id
  const locked = product.status === 'exchanged' || product.status === 'removed'

  if (!isOwner) {
    return (
      <div className="page-shell py-16">
        <EmptyState icon={Trash2} title="You cannot edit this listing" description="Only the owner can make changes." action={<Link to={`/products/${product.id}`}><Button>View listing</Button></Link>} />
      </div>
    )
  }

  const uploadFiles = async (files: FileList | File[]) => {
    const incoming = Array.from(files)
    if (images.length + incoming.length > MAX_IMAGES) {
      toast.error(`A listing can have up to ${MAX_IMAGES} photos`)
      return
    }
    for (const file of incoming) {
      if (!ALLOWED.includes(file.type)) {
        toast.error('Use JPEG, PNG, WebP or GIF images only')
        continue
      }
      if (file.size > MAX_BYTES) {
        toast.error('Each image must be smaller than 8 MB')
        continue
      }
      const key = `${file.name}-${Date.now()}`
      setUploading((current) => ({ ...current, [key]: 0 }))
      try {
        const formData = new FormData()
        formData.append('file', file)
        const { data: uploaded } = await api.post<{ image: ProductImage }>(
          `/products/${product.id}/images`,
          formData,
          {
            headers: { 'Content-Type': 'multipart/form-data' },
            onUploadProgress: (event) => {
              const total = event.total ?? file.size
              const percent = Math.round((event.loaded / total) * 100)
              setUploading((current) => ({ ...current, [key]: percent }))
            },
          },
        )
        setImages((current) => [...current, uploaded.image])
        toast.success('Photo added')
      } catch (error) {
        toast.error(getErrorMessage(error, 'Could not upload the photo'))
      } finally {
        setUploading((current) => {
          const next = { ...current }
          delete next[key]
          return next
        })
      }
    }
  }

  const removeImage = async (imageId: string) => {
    try {
      await api.delete(`/products/${product.id}/images/${imageId}`)
      setImages((current) => current.filter((image) => image.id !== imageId))
      toast.success('Photo removed')
    } catch (error) {
      toast.error(getErrorMessage(error, 'Could not remove the photo'))
    }
  }

  const onSubmit = async (values: FormValues) => {
    setServerError(null)
    if (images.length === 0) {
      setServerError('A listing needs at least one photo.')
      return
    }
    setSaving(true)
    try {
      await api.patch<ProductDetail>(`/products/${product.id}`, {
        title: values.title,
        description: values.description,
        category_id: values.category_id,
        condition: values.condition,
        reference_value: values.reference_value ? Number(values.reference_value) : null,
        city: values.city,
        locality: values.locality,
        looking_for: values.looking_for,
        status: values.status,
      })
      toast.success('Listing updated')
      navigate(`/products/${product.id}`)
    } catch (error) {
      const fieldErrors = getFieldErrors(error)
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field in schema.shape) setError(field as keyof FormValues, { message })
      }
      const message = getErrorMessage(error, 'Could not save the listing')
      setServerError(message)
      toast.error(message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page-shell max-w-4xl py-8 sm:py-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">Edit listing</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
            {product.title}
          </h1>
          <p className="mt-2 flex items-center gap-2 text-xs text-muted">
            <ProductStatusBadge status={product.status} />
            Listed {formatDate(product.created_at)} · {product.views_count} views
          </p>
        </div>
        <Link to={`/products/${product.id}`}>
          <Button variant="outline">View listing</Button>
        </Link>
      </div>

      {locked && (
        <Alert variant="warning" className="mt-5" title="This listing can no longer be edited">
          {product.status === 'exchanged'
            ? 'It was completed as part of an exchange. Its history is preserved.'
            : 'It was removed by moderation.'}
        </Alert>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-6" noValidate>
        {serverError && <Alert variant="error">{serverError}</Alert>}

        <Card>
          <div className="flex items-center justify-between border-b border-sand px-5 py-4 sm:px-6">
            <div>
              <h2 className="font-display text-base font-bold text-ink">Photos</h2>
              <p className="mt-0.5 text-xs text-muted">{images.length} of {MAX_IMAGES} used</p>
            </div>
            {images.length < MAX_IMAGES && !locked && (
              <Button type="button" size="sm" variant="outline" onClick={() => fileRef.current?.click()}>
                <ImagePlus className="size-4" />
                Add photo
              </Button>
            )}
          </div>
          <div className="p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {images.map((image, index) => (
                <div key={image.id} className="group relative aspect-square overflow-hidden rounded-xl border border-sand bg-parchment">
                  <img src={image.thumbnail_url ?? image.url} alt="" className="size-full object-cover" />
                  {index === 0 && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Cover
                    </span>
                  )}
                  {!locked && (
                    <button
                      type="button"
                      onClick={() => removeImage(image.id)}
                      className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-white/90 text-ink shadow transition hover:bg-rose-600 hover:text-white"
                      aria-label="Remove photo"
                    >
                      <X className="size-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {Object.entries(uploading).map(([key, percent]) => (
                <div key={key} className="grid aspect-square place-items-center rounded-xl border border-dashed border-brand-300 bg-brand-50">
                  <div className="text-center text-xs font-semibold text-brand-800">
                    <Loader2 className="mx-auto mb-1 size-5 animate-spin" />
                    {percent}%
                  </div>
                </div>
              ))}
              {images.length < MAX_IMAGES && !locked && (
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (event.dataTransfer.files) uploadFiles(event.dataTransfer.files)
                  }}
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-sand bg-cream/50 text-muted transition hover:border-brand-300 hover:text-brand-700"
                >
                  <ImagePlus className="size-6" />
                  <span className="px-2 text-center text-[11px] font-medium">Add photo</span>
                </button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept={ALLOWED.join(',')}
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) uploadFiles(event.target.files)
                event.target.value = ''
              }}
            />
          </div>
        </Card>

        <Card>
          <div className="space-y-5 p-5 sm:p-6">
            <Field label="Title" htmlFor="title" error={errors.title?.message} required>
              <Input id="title" disabled={locked} {...register('title')} />
            </Field>
            <Field label="Description" htmlFor="description" error={errors.description?.message} required>
              <Textarea id="description" rows={5} disabled={locked} {...register('description')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Category" htmlFor="category_id" error={errors.category_id?.message} required>
                <Select id="category_id" disabled={locked} {...register('category_id')}>
                  {(categories ?? []).map((category) => (
                    <option key={category.id} value={category.id}>{category.name}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Condition" htmlFor="condition" error={errors.condition?.message} required>
                <Select id="condition" disabled={locked} {...register('condition')}>
                  {CONDITIONS.map((condition) => (
                    <option key={condition.value} value={condition.value}>{condition.label}</option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field label="Indicative reference value (₹, optional)" htmlFor="reference_value" error={errors.reference_value?.message}>
              <Input id="reference_value" type="number" min={0} disabled={locked} {...register('reference_value')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="City" htmlFor="city" error={errors.city?.message} required>
                <Input id="city" disabled={locked} {...register('city')} />
              </Field>
              <Field label="Locality" htmlFor="locality" error={errors.locality?.message} required>
                <Input id="locality" disabled={locked} {...register('locality')} />
              </Field>
            </div>
            <Field label="What you are looking for" htmlFor="looking_for" error={errors.looking_for?.message} required>
              <Textarea id="looking_for" rows={3} disabled={locked} {...register('looking_for')} />
            </Field>
            {!locked && (
              <Field
                label="Listing visibility"
                htmlFor="status"
                error={errors.status?.message}
                hint="Reserved listings keep their status until the exchange is resolved."
                {...(product.status === 'reserved' ? { hint: 'This listing is reserved in an active exchange.' } : {})}
              >
                <Select id="status" disabled={product.status === 'reserved'} {...register('status')}>
                  <option value="available">Available in the marketplace</option>
                  <option value="draft">Private draft</option>
                  <option value="archived">Archived</option>
                </Select>
              </Field>
            )}
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Button type="button" variant="outline" onClick={() => navigate(`/products/${product.id}`)}>
            Cancel
          </Button>
          <Button type="submit" size="lg" loading={saving} disabled={locked}>
            Save changes
          </Button>
        </div>
      </form>
    </div>
  )
}

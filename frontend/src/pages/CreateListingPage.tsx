import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Camera, ImagePlus, Info, Loader2, X } from 'lucide-react'
import { api, getErrorMessage, getFieldErrors } from '../lib/api'
import { useAuth } from '../hooks/useAuth'
import { useToast } from '../hooks/useToast'
import type { Category, ProductDetail } from '../types'
import { CONDITIONS } from '../lib/constants'
import { Button } from '../components/ui/Button'
import { Alert } from '../components/ui/Alert'
import { Field, Input, Select, Textarea } from '../components/ui/Form'
import { Card } from '../components/ui/Card'

const MAX_IMAGES = 5
const MAX_BYTES = 8 * 1024 * 1024
const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']

const schema = z.object({
  title: z.string().min(3, 'Give the listing a short title').max(140, 'Keep the title under 140 characters'),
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
  city: z.string().min(2, 'Enter your city').max(100),
  locality: z.string().min(1, 'Enter your locality').max(120),
  looking_for: z.string().min(3, 'Tell people what you want in return').max(2000),
  status: z.enum(['available', 'draft']),
})

type FormValues = z.infer<typeof schema>

interface LocalImage {
  id: string
  file: File
  url: string
}

export function CreateListingPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const inputRef = useRef<HTMLInputElement>(null)
  const [images, setImages] = useState<LocalImage[]>([])
  const [uploadProgress, setUploadProgress] = useState<Record<string, number>>({})
  const [submitting, setSubmitting] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)

  const { data: categories } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await api.get<Category[]>('/categories')).data,
  })

  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: '',
      description: '',
      category_id: '',
      condition: 'good',
      reference_value: '',
      city: user?.city ?? 'Bengaluru',
      locality: user?.locality ?? '',
      looking_for: '',
      status: 'available',
    },
  })

  const addFiles = (files: FileList | File[]) => {
    const incoming = Array.from(files)
    const accepted: LocalImage[] = []
    for (const file of incoming) {
      if (images.length + accepted.length >= MAX_IMAGES) {
        toast.error(`You can add up to ${MAX_IMAGES} photos`)
        break
      }
      if (!ALLOWED.includes(file.type)) {
        toast.error('Use JPEG, PNG, WebP or GIF images only')
        continue
      }
      if (file.size > MAX_BYTES) {
        toast.error('Each image must be smaller than 8 MB')
        continue
      }
      accepted.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        url: URL.createObjectURL(file),
      })
    }
    setImages((current) => [...current, ...accepted])
  }

  const removeImage = (id: string) => {
    setImages((current) => current.filter((image) => image.id !== id))
    setUploadProgress((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  const onSubmit = async (values: FormValues) => {
    setServerError(null)
    if (images.length === 0) {
      setServerError('Add at least one photo of the item before publishing.')
      return
    }
    setSubmitting(true)
    let created: ProductDetail | null = null
    try {
      const payload = {
        title: values.title,
        description: values.description,
        category_id: values.category_id,
        condition: values.condition,
        reference_value: values.reference_value ? Number(values.reference_value) : null,
        city: values.city,
        locality: values.locality,
        looking_for: values.looking_for,
        status: values.status,
      }
      const response = await api.post<ProductDetail>('/products', payload)
      created = response.data

      for (const image of images) {
        const formData = new FormData()
        formData.append('file', image.file)
        await api.post(`/products/${created.id}/images`, formData, {
          headers: { 'Content-Type': 'multipart/form-data' },
          onUploadProgress: (event) => {
            const total = event.total ?? image.file.size
            const percent = Math.round((event.loaded / total) * 100)
            setUploadProgress((current) => ({ ...current, [image.id]: percent }))
          },
        })
      }
      toast.success('Listing published')
      navigate(`/products/${created.id}`)
    } catch (error) {
      const fieldErrors = getFieldErrors(error)
      for (const [field, message] of Object.entries(fieldErrors)) {
        if (field in schema.shape) {
          setError(field as keyof FormValues, { message })
        }
      }
      const message = getErrorMessage(error, 'Could not publish the listing')
      setServerError(message)
      toast.error(message)
      if (created) {
        toast.info('Your listing was created. You can retry adding photos from the edit page.')
        navigate(`/listings/${created.id}/edit`)
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="page-shell max-w-4xl py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="eyebrow">New listing</p>
          <h1 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-ink">
            What are you swapping?
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">
            Good photos and an honest description help someone say yes. The reference value
            is for comparison only — it is never a price.
          </p>
        </div>
        <Link to="/dashboard/listings">
          <Button variant="outline">My listings</Button>
        </Link>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="mt-7 space-y-6" noValidate>
        {serverError && <Alert variant="error">{serverError}</Alert>}

        <Card>
          <div className="border-b border-sand px-5 py-4 sm:px-6">
            <h2 className="font-display text-base font-bold text-ink">Photos</h2>
            <p className="mt-1 text-xs text-muted">Add 1 to 5 clear photos. The first one becomes the cover.</p>
          </div>
          <div className="p-5 sm:p-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {images.map((image, index) => (
                <div key={image.id} className="group relative aspect-square overflow-hidden rounded-xl border border-sand bg-parchment">
                  <img src={image.url} alt="" className="size-full object-cover" />
                  {index === 0 && (
                    <span className="absolute left-1.5 top-1.5 rounded-full bg-ink/75 px-2 py-0.5 text-[10px] font-semibold text-white">
                      Cover
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => removeImage(image.id)}
                    className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-white/90 text-ink shadow transition hover:bg-rose-600 hover:text-white"
                    aria-label="Remove photo"
                  >
                    <X className="size-3.5" />
                  </button>
                  {uploadProgress[image.id] !== undefined && uploadProgress[image.id] < 100 && (
                    <div className="absolute inset-0 grid place-items-center bg-ink/50">
                      <div className="text-center text-xs font-semibold text-white">
                        <Loader2 className="mx-auto mb-1 size-5 animate-spin" />
                        {uploadProgress[image.id]}%
                      </div>
                    </div>
                  )}
                </div>
              ))}
              {images.length < MAX_IMAGES && (
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault()
                    if (event.dataTransfer.files) addFiles(event.dataTransfer.files)
                  }}
                  className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-sand bg-cream/50 text-muted transition hover:border-brand-300 hover:bg-brand-50/40 hover:text-brand-700"
                >
                  <ImagePlus className="size-6" />
                  <span className="px-2 text-center text-[11px] font-medium">Add photo</span>
                </button>
              )}
            </div>
            <input
              ref={inputRef}
              type="file"
              accept={ALLOWED.join(',')}
              multiple
              className="hidden"
              onChange={(event) => {
                if (event.target.files) addFiles(event.target.files)
                event.target.value = ''
              }}
            />
            <p className="mt-3 flex items-center gap-1.5 text-xs text-muted">
              <Camera className="size-3.5" />
              JPEG, PNG, WebP or GIF · up to 8 MB each
            </p>
          </div>
        </Card>

        <Card>
          <div className="border-b border-sand px-5 py-4 sm:px-6">
            <h2 className="font-display text-base font-bold text-ink">Item details</h2>
          </div>
          <div className="space-y-5 p-5 sm:p-6">
            <Field label="Title" htmlFor="title" error={errors.title?.message} required>
              <Input id="title" placeholder="e.g. AAA batteries, unopened pack of 10" {...register('title')} />
            </Field>
            <Field
              label="Description"
              htmlFor="description"
              error={errors.description?.message}
              hint="Condition, age, what is included, and anything a buyer would want to know."
              required
            >
              <Textarea id="description" rows={5} placeholder="Be specific and honest about wear, missing parts or quirks." {...register('description')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Category" htmlFor="category_id" error={errors.category_id?.message} required>
                <Select id="category_id" {...register('category_id')}>
                  <option value="">Choose a category</option>
                  {(categories ?? []).map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Condition" htmlFor="condition" error={errors.condition?.message} required>
                <Select id="condition" {...register('condition')}>
                  {CONDITIONS.map((condition) => (
                    <option key={condition.value} value={condition.value}>
                      {condition.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <Field
              label="Indicative reference value (₹, optional)"
              htmlFor="reference_value"
              error={errors.reference_value?.message}
              hint="Helps people compare fairly. It is not a selling price."
            >
              <Input id="reference_value" type="number" min={0} step="1" placeholder="80" {...register('reference_value')} />
            </Field>
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="City" htmlFor="city" error={errors.city?.message} required>
                <Input id="city" {...register('city')} />
              </Field>
              <Field label="Locality" htmlFor="locality" error={errors.locality?.message} required>
                <Input id="locality" placeholder="Indiranagar" {...register('locality')} />
              </Field>
            </div>
            <Field
              label="What are you looking for in exchange?"
              htmlFor="looking_for"
              error={errors.looking_for?.message}
              hint="A specific ask gets better offers. Multiple options are fine too."
              required
            >
              <Textarea id="looking_for" rows={3} placeholder="e.g. AA batteries; a small desk lamp; any good paperback" {...register('looking_for')} />
            </Field>
            <Field label="Listing visibility" htmlFor="status" error={errors.status?.message}>
              <Select id="status" {...register('status')}>
                <option value="available">Publish to the marketplace</option>
                <option value="draft">Save as a private draft</option>
              </Select>
            </Field>
            <Alert variant="info">
              <span className="inline-flex items-start gap-1.5">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                Prohibited items such as weapons, drugs, stolen goods or counterfeits are not
                allowed. Listings can be moderated.
              </span>
            </Alert>
          </div>
        </Card>

        <div className="flex flex-wrap items-center justify-end gap-3">
          <Link to="/dashboard/listings">
            <Button type="button" variant="outline">Cancel</Button>
          </Link>
          <Button type="submit" size="lg" loading={submitting}>
            {submitting ? 'Publishing…' : 'Publish listing'}
          </Button>
        </div>
      </form>
    </div>
  )
}

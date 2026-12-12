import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { CheckCircle2, MessageCircle, PackagePlus } from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import { formatCurrency } from '../../lib/format'
import { useToast } from '../../hooks/useToast'
import type { ExchangeRequestItem, Page, ProductListItem } from '../../types'
import { Button } from '../ui/Button'
import { Field, Select, Textarea } from '../ui/Form'
import { Modal } from '../ui/Modal'
import { Alert } from '../ui/Alert'

const schema = z.object({
  offered_product_id: z.string().min(1, 'Choose one of your listings to offer'),
  message: z.string().max(1000, 'Keep the note under 1000 characters').optional(),
})

type FormValues = z.infer<typeof schema>

interface ExchangeRequestModalProps {
  open: boolean
  onClose: () => void
  productId: string
  productTitle: string
}

export function ExchangeRequestModal({
  open,
  onClose,
  productId,
  productTitle,
}: ExchangeRequestModalProps) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [created, setCreated] = useState<ExchangeRequestItem | null>(null)

  const { data: mine, isLoading } = useQuery({
    queryKey: ['my-available-products'],
    queryFn: async () =>
      (
        await api.get<Page<ProductListItem>>('/products', {
          params: { mine: true, status: 'available', page_size: 100 },
        })
      ).data,
    enabled: open,
  })

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { offered_product_id: '', message: '' },
  })

  const mutation = useMutation({
    mutationFn: async (values: FormValues) =>
      (
        await api.post<ExchangeRequestItem>('/exchange-requests', {
          requested_product_id: productId,
          offered_product_id: values.offered_product_id,
          message: values.message || null,
        })
      ).data,
    onSuccess: (request) => {
      setCreated(request)
      reset()
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
      queryClient.invalidateQueries({ queryKey: ['requests'] })
      queryClient.invalidateQueries({ queryKey: ['conversations'] })
      toast.success('Exchange request sent')
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not send the request')),
  })

  const close = () => {
    setCreated(null)
    reset()
    onClose()
  }

  const products = mine?.items ?? []

  return (
    <Modal
      open={open}
      onClose={close}
      title={created ? 'Request sent' : 'Send an exchange request'}
      description={
        created
          ? 'Your conversation is ready. Coordinate the details with the other person.'
          : `Offer one of your available listings in exchange for “${productTitle}”.`
      }
      footer={
        created ? (
          <>
            <Button variant="outline" onClick={close}>Keep browsing</Button>
            <Link to={`/chat/${created.conversation_id}`}>
              <Button>
                <MessageCircle className="size-4" />
                Open chat
              </Button>
            </Link>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={close}>Cancel</Button>
            <Button
              loading={mutation.isPending}
              disabled={products.length === 0}
              onClick={handleSubmit((values) => mutation.mutate(values))}
            >
              Send request
            </Button>
          </>
        )
      }
    >
      {created ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-xl bg-brand-50 p-4 text-brand-900">
            <CheckCircle2 className="mt-0.5 size-5" />
            <p className="text-sm leading-relaxed">
              The listing owner has been notified. You can chat right away while they decide.
            </p>
          </div>
        </div>
      ) : isLoading ? (
        <p className="text-sm text-muted">Loading your listings…</p>
      ) : products.length === 0 ? (
        <div className="space-y-4">
          <Alert variant="warning" title="You need an available listing first">
            An exchange always involves two products. Add something you are willing to part
            with, then come back to this listing.
          </Alert>
          <Link to="/listings/new">
            <Button>
              <PackagePlus className="size-4" />
              Create a listing
            </Button>
          </Link>
        </div>
      ) : (
        <form
          className="space-y-5"
          onSubmit={handleSubmit((values) => mutation.mutate(values))}
        >
          <Field
            label="Your listing to offer"
            htmlFor="offered_product_id"
            error={errors.offered_product_id?.message}
            required
          >
            <Select id="offered_product_id" {...register('offered_product_id')}>
              <option value="">Select one of your listings</option>
              {products.map((product) => (
                <option key={product.id} value={product.id}>
                  {product.title}
                  {product.reference_value
                    ? ` — ref. ${formatCurrency(product.reference_value)}`
                    : ''}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Note to the owner (optional)"
            htmlFor="message"
            error={errors.message?.message}
            hint="Mention anything about condition, handover or timing."
          >
            <Textarea
              id="message"
              {...register('message')}
              rows={4}
              placeholder="Hi! I have this in good condition. Would you be open to swapping this week?"
            />
          </Field>
        </form>
      )}
    </Modal>
  )
}

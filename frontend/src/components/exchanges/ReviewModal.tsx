import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Star } from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import { useToast } from '../../hooks/useToast'
import { cn } from '../../lib/cn'
import { Button } from '../ui/Button'
import { Field, Textarea } from '../ui/Form'
import { Modal } from '../ui/Modal'

interface ReviewModalProps {
  open: boolean
  onClose: () => void
  exchangeId: string
  revieweeName: string
}

export function ReviewModal({ open, onClose, exchangeId, revieweeName }: ReviewModalProps) {
  const toast = useToast()
  const queryClient = useQueryClient()
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState('')

  const mutation = useMutation({
    mutationFn: async () =>
      api.post(`/exchanges/${exchangeId}/reviews`, {
        rating,
        comment: comment.trim() || null,
      }),
    onSuccess: () => {
      toast.success('Review submitted — thank you!')
      queryClient.invalidateQueries({ queryKey: ['exchanges'] })
      queryClient.invalidateQueries({ queryKey: ['exchange', exchangeId] })
      queryClient.invalidateQueries({ queryKey: ['profile'] })
      queryClient.invalidateQueries({ queryKey: ['reviews'] })
      setComment('')
      setRating(5)
      onClose()
    },
    onError: (error) => toast.error(getErrorMessage(error, 'Could not submit the review')),
  })

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Leave a review"
      description={`How was your exchange with ${revieweeName}?`}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Not now</Button>
          <Button loading={mutation.isPending} onClick={() => mutation.mutate()}>
            Submit review
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div>
          <p className="label-base">Rating</p>
          <div className="flex gap-1.5">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setRating(value)}
                className="rounded-lg p-1 transition hover:scale-105"
                aria-label={`${value} star${value > 1 ? 's' : ''}`}
                aria-pressed={rating === value}
              >
                <Star
                  className={cn(
                    'size-8 transition',
                    value <= rating
                      ? 'fill-amber-400 text-amber-400'
                      : 'text-sand',
                  )}
                />
              </button>
            ))}
            <span className="self-center pl-2 text-sm font-medium text-muted">
              {rating}/5
            </span>
          </div>
        </div>
        <Field label="Comments (optional)" htmlFor="review-comment">
          <Textarea
            id="review-comment"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="Was the item as described? How was the handover?"
          />
        </Field>
      </div>
    </Modal>
  )
}

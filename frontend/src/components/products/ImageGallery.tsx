import { useState } from 'react'
import { ChevronLeft, ChevronRight, ImageOff } from 'lucide-react'
import type { ProductImage } from '../../types'
import { cn } from '../../lib/cn'

export function ImageGallery({ images, title }: { images: ProductImage[]; title: string }) {
  const [active, setActive] = useState(0)

  if (images.length === 0) {
    return (
      <div className="grid aspect-[4/3] w-full place-items-center rounded-2xl border border-sand bg-parchment text-muted/50">
        <div className="flex flex-col items-center gap-2">
          <ImageOff className="size-10" />
          <p className="text-sm">No photos added</p>
        </div>
      </div>
    )
  }

  const current = images[Math.min(active, images.length - 1)]

  return (
    <div>
      <div className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-sand bg-parchment">
        <img src={current.url} alt={title} className="size-full object-cover" />
        {images.length > 1 && (
          <>
            <button
              type="button"
              onClick={() => setActive((index) => (index - 1 + images.length) % images.length)}
              className="absolute left-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow-sm backdrop-blur transition hover:bg-white"
              aria-label="Previous image"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => setActive((index) => (index + 1) % images.length)}
              className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-ink shadow-sm backdrop-blur transition hover:bg-white"
              aria-label="Next image"
            >
              <ChevronRight className="size-5" />
            </button>
            <span className="absolute bottom-3 right-3 rounded-full bg-ink/70 px-2.5 py-1 text-xs font-medium text-white">
              {active + 1} / {images.length}
            </span>
          </>
        )}
      </div>
      {images.length > 1 && (
        <div className="mt-3 grid grid-cols-5 gap-2">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setActive(index)}
              className={cn(
                'aspect-square overflow-hidden rounded-lg border-2 bg-parchment transition',
                index === active ? 'border-brand-600' : 'border-transparent opacity-70 hover:opacity-100',
              )}
              aria-label={`View image ${index + 1}`}
            >
              <img
                src={image.thumbnail_url ?? image.url}
                alt=""
                className="size-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

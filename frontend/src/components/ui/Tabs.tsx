import { cn } from '../../lib/cn'

interface TabItem {
  value: string
  label: string
  count?: number
}

interface TabsProps {
  items: TabItem[]
  value: string
  onChange: (value: string) => void
  className?: string
}

export function Tabs({ items, value, onChange, className }: TabsProps) {
  return (
    <div className={cn('flex gap-1 overflow-x-auto border-b border-sand', className)} role="tablist">
      {items.map((item) => (
        <button
          key={item.value}
          type="button"
          role="tab"
          aria-selected={value === item.value}
          onClick={() => onChange(item.value)}
          className={cn(
            'relative whitespace-nowrap px-3.5 py-2.5 text-sm font-medium transition',
            value === item.value
              ? 'text-brand-800'
              : 'text-muted hover:text-ink',
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            {item.label}
            {item.count !== undefined && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold',
                  value === item.value
                    ? 'bg-brand-100 text-brand-800'
                    : 'bg-parchment text-muted',
                )}
              >
                {item.count}
              </span>
            )}
          </span>
          {value === item.value && (
            <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-brand-700" />
          )}
        </button>
      ))}
    </div>
  )
}

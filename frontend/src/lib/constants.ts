import type {
  ExchangeRequestStatus,
  ExchangeStatus,
  ProductCondition,
  ProductStatus,
  ReportReason,
} from '../types'

export const CONDITIONS: Array<{ value: ProductCondition; label: string }> = [
  { value: 'new', label: 'New' },
  { value: 'like_new', label: 'Like new' },
  { value: 'good', label: 'Good' },
  { value: 'fair', label: 'Fair' },
  { value: 'worn', label: 'Well used' },
]

export const CONDITION_LABELS: Record<ProductCondition, string> = {
  new: 'New',
  like_new: 'Like new',
  good: 'Good',
  fair: 'Fair',
  worn: 'Well used',
}

export const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'value_asc', label: 'Reference value: low to high' },
  { value: 'value_desc', label: 'Reference value: high to low' },
]

export const PRODUCT_STATUS_META: Record<
  ProductStatus,
  { label: string; className: string }
> = {
  draft: { label: 'Draft', className: 'bg-slate-100 text-slate-600 ring-slate-200' },
  available: {
    label: 'Available',
    className: 'bg-brand-50 text-brand-700 ring-brand-200',
  },
  reserved: { label: 'Reserved', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  exchanged: { label: 'Exchanged', className: 'bg-sky-50 text-sky-700 ring-sky-200' },
  archived: { label: 'Archived', className: 'bg-stone-100 text-stone-600 ring-stone-200' },
  removed: { label: 'Removed', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
}

export const REQUEST_STATUS_META: Record<
  ExchangeRequestStatus,
  { label: string; className: string }
> = {
  pending: { label: 'Pending', className: 'bg-amber-50 text-amber-700 ring-amber-200' },
  accepted: { label: 'Accepted', className: 'bg-brand-50 text-brand-700 ring-brand-200' },
  rejected: { label: 'Declined', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
  withdrawn: { label: 'Withdrawn', className: 'bg-stone-100 text-stone-600 ring-stone-200' },
  cancelled: { label: 'Cancelled', className: 'bg-stone-100 text-stone-600 ring-stone-200' },
  expired: { label: 'Expired', className: 'bg-stone-100 text-stone-600 ring-stone-200' },
}

export const EXCHANGE_STATUS_META: Record<
  ExchangeStatus,
  { label: string; className: string }
> = {
  in_progress: {
    label: 'In progress',
    className: 'bg-amber-50 text-amber-700 ring-amber-200',
  },
  completed: { label: 'Completed', className: 'bg-brand-50 text-brand-700 ring-brand-200' },
  cancelled: { label: 'Cancelled', className: 'bg-stone-100 text-stone-600 ring-stone-200' },
  disputed: { label: 'Disputed', className: 'bg-rose-50 text-rose-700 ring-rose-200' },
}

export const REPORT_REASONS: Array<{ value: ReportReason; label: string }> = [
  { value: 'spam', label: 'Spam or duplicate listing' },
  { value: 'misleading_description', label: 'Misleading description' },
  { value: 'prohibited_item', label: 'Prohibited item' },
  { value: 'fraud', label: 'Fraud or suspicious activity' },
  { value: 'harassment', label: 'Harassment or abusive behaviour' },
  { value: 'other', label: 'Something else' },
]

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  spam: 'Spam',
  misleading_description: 'Misleading description',
  prohibited_item: 'Prohibited item',
  fraud: 'Fraud or suspicious activity',
  harassment: 'Harassment',
  other: 'Other',
}

export const NAV_LINKS = [
  { to: '/explore', label: 'Explore' },
  { to: '/#how-it-works', label: 'How it works' },
  { to: '/#benefits', label: 'Why barter' },
]

export const HOW_IT_WORKS = [
  {
    title: 'List something you no longer need',
    body: 'Add a few photos, describe the condition honestly, and note the value for context. It is never a selling price.',
  },
  {
    title: 'Say what you are looking for',
    body: 'Tell the community what you actually want. A specific ask leads to better matches.',
  },
  {
    title: 'Find a local match and talk',
    body: 'Browse nearby listings or receive offers. Chat inside OpenBarter to agree on the details.',
  },
  {
    title: 'Meet, swap, and confirm',
    body: 'Hand over the items in person. Both sides confirm, then you can leave each other a review.',
  },
]

export const BENEFITS = [
  {
    title: 'No money changes hands',
    body: 'Trade directly, product for product. The reference value only helps people compare fairly.',
  },
  {
    title: 'Give unused things a second life',
    body: 'That charger, book or extra set of batteries someone needs might already be in a drawer at home.',
  },
  {
    title: 'Stay hyperlocal',
    body: 'Discover listings in your city and neighbourhood so the handover is a short walk or ride away.',
  },
  {
    title: 'Built for trust',
    body: 'Reviews after completed exchanges, reporting tools and moderation keep the community accountable.',
  },
]

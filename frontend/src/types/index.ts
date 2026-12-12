export type UserRole = 'user' | 'admin'

export interface UserSummary {
  id: string
  full_name: string
  avatar_url: string | null
  city: string
  locality: string
}

export interface PublicUser extends UserSummary {
  bio: string | null
  created_at: string
  completed_exchanges: number
  average_rating: number | null
  review_count: number
}

export interface Me extends PublicUser {
  email: string
  phone: string | null
  role: UserRole
  is_email_verified: boolean
}

export interface Category {
  id: string
  name: string
  slug: string
  description: string | null
  icon: string | null
  is_active: boolean
  sort_order: number
  product_count: number
}

export type ProductCondition = 'new' | 'like_new' | 'good' | 'fair' | 'worn'
export type ProductStatus =
  | 'draft'
  | 'available'
  | 'reserved'
  | 'exchanged'
  | 'archived'
  | 'removed'

export interface ProductImage {
  id: string
  url: string
  thumbnail_url: string | null
  position: number
}

export interface ProductListItem {
  id: string
  title: string
  description: string
  condition: ProductCondition
  reference_value: string | number | null
  city: string
  locality: string
  status: ProductStatus
  created_at: string
  owner: UserSummary
  category: Category
  thumbnail_url: string | null
  image_count: number
}

export interface ProductBrief {
  id: string
  title: string
  city: string
  locality: string
  status: ProductStatus
  reference_value: string | number | null
  thumbnail_url: string | null
}

export interface ProductDetail extends ProductBrief {
  description: string
  condition: ProductCondition
  looking_for: string
  views_count: number
  created_at: string
  updated_at: string
  owner: UserSummary
  category: Category
  images: ProductImage[]
}

export interface ProductDetailResponse {
  product: ProductDetail
  related: ProductListItem[]
}

export interface Page<T> {
  items: T[]
  total: number
  page: number
  page_size: number
  pages: number
}

export type ExchangeRequestStatus =
  | 'pending'
  | 'accepted'
  | 'rejected'
  | 'withdrawn'
  | 'cancelled'
  | 'expired'

export type ExchangeStatus = 'in_progress' | 'completed' | 'cancelled' | 'disputed'

export interface ExchangeRequestItem {
  id: string
  status: ExchangeRequestStatus
  message: string | null
  requester: UserSummary
  owner: UserSummary
  offered_product: ProductBrief
  requested_product: ProductBrief
  conversation_id: string | null
  exchange_id: string | null
  created_at: string
  responded_at: string | null
  expires_at: string | null
}

export interface ExchangeItem {
  id: string
  exchange_request_id: string
  status: ExchangeStatus
  owner: UserSummary
  requester: UserSummary
  product_a: ProductBrief
  product_b: ProductBrief
  conversation_id: string | null
  owner_confirmed_at: string | null
  requester_confirmed_at: string | null
  completed_at: string | null
  cancelled_at: string | null
  dispute_reason: string | null
  created_at: string
  my_review_submitted: boolean
}

export interface Message {
  id: string
  conversation_id: string
  sender_id: string
  content: string
  message_type: 'text' | 'image' | 'system'
  attachment_url: string | null
  attachment_metadata: Record<string, unknown> | null
  created_at: string
  edited_at: string | null
  deleted_at: string | null
}

export interface Conversation {
  id: string
  exchange_request_id: string
  request_status: ExchangeRequestStatus
  exchange_status: ExchangeStatus | null
  other_user: UserSummary
  requested_product: ProductBrief
  offered_product: ProductBrief
  last_message: Message | null
  unread_count: number
  other_user_online: boolean
  other_last_read_at: string | null
  created_at: string
  updated_at: string
}

export interface ConversationDetail extends Conversation {
  participants: UserSummary[]
}

export type NotificationType =
  | 'exchange_request_new'
  | 'exchange_request_accepted'
  | 'exchange_request_rejected'
  | 'exchange_request_withdrawn'
  | 'new_chat_message'
  | 'exchange_cancelled'
  | 'exchange_completed'
  | 'exchange_disputed'
  | 'new_review'
  | 'listing_reported'
  | 'report_resolved'
  | 'listing_removed'
  | 'account_suspended'

export interface AppNotification {
  id: string
  type: NotificationType
  title: string
  body: string | null
  link: string | null
  data: Record<string, unknown> | null
  is_read: boolean
  created_at: string
}

export interface Review {
  id: string
  exchange_id: string
  rating: number
  comment: string | null
  created_at: string
  reviewer: UserSummary
}

export interface RatingSummary {
  average_rating: number | null
  review_count: number
  distribution: Record<string, number>
}

export type ReportTargetType = 'product' | 'user' | 'message' | 'exchange'
export type ReportReason =
  | 'spam'
  | 'misleading_description'
  | 'prohibited_item'
  | 'fraud'
  | 'harassment'
  | 'other'
export type ReportStatus = 'open' | 'under_review' | 'resolved' | 'dismissed'

export interface ReportItem {
  id: string
  target_type: ReportTargetType
  reason: ReportReason
  description: string | null
  status: ReportStatus
  reporter: UserSummary
  reported_user: UserSummary | null
  product: ProductBrief | null
  target_label: string
  admin_notes: string | null
  resolved_at: string | null
  created_at: string
}

export interface DashboardSummary {
  incoming_pending: number
  outgoing_pending: number
  active: number
  completed: number
  unread_messages: number
  active_listings: number
}

export interface AdminStats {
  users_total: number
  users_active: number
  listings_total: number
  listings_available: number
  pending_requests: number
  active_exchanges: number
  completed_exchanges: number
  open_reports: number
  messages_total: number
}

export interface AdminUser {
  id: string
  email: string
  full_name: string
  role: UserRole
  is_active: boolean
  is_email_verified: boolean
  city: string
  locality: string
  avatar_url: string | null
  created_at: string
  product_count: number
  exchange_count: number
}

export interface AdminProduct {
  id: string
  title: string
  status: ProductStatus
  city: string
  locality: string
  created_at: string
  owner: UserSummary
  category_name: string
  report_count: number
}

export interface AuthResponse {
  access_token: string
  token_type: string
  expires_in: number
  user: Me
  verification_token?: string | null
}

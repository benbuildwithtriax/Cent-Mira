/** Shapes returned by the Cent Mira API. All money values are integer kobo. */
export interface ImageData {
  id?: number;
  url: string;
  sizes: Record<string, string>;
  alt?: string | null;
  color?: string | null;
  position?: number;
}

export interface Swatch {
  name: string;
  hex: string;
}

export interface Rating {
  average: number | null;
  count: number;
}

export interface ProductCardData {
  id: number;
  name: string;
  slug: string;
  subtitle: string | null;
  price: number;
  compare_at_price: number | null;
  on_sale: boolean;
  is_featured: boolean;
  is_new: boolean;
  category: { name: string; slug: string } | null;
  image: ImageData | null;
  hover_image: ImageData | null;
  colors: Swatch[];
  sizes: string[];
  quick_variants: { id: number; size: string; available: number }[];
  in_stock: boolean;
  total_available: number;
  rating: Rating;
}

export interface Variant {
  id: number;
  sku: string;
  size: string;
  color: string;
  color_hex: string;
  price: number;
  available: number;
  position: number;
  // admin only
  price_override?: number | null;
  stock_on_hand?: number;
  stock_reserved?: number;
  is_active?: boolean;
}

export interface ProductDetail extends ProductCardData {
  description: string | null;
  details: { label: string; value: string }[];
  care: string | null;
  size_guide: string;
  images: ImageData[];
  variants: Variant[];
  collections: { id: number; name: string; slug: string }[];
  created_at: string;
  related: ProductCardData[];
  in_wishlist: boolean;
  my_review: { status: string; rating: number } | null;
  can_review: boolean;
}

export interface Review {
  id: number;
  rating: number;
  title: string | null;
  body: string | null;
  is_verified: boolean;
  author: string;
  created_at: string;
  product?: { name: string; slug: string };
}

export interface Category {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  position: number;
  is_active: boolean;
  product_count?: number;
}

export interface Collection extends Category {
  tagline: string | null;
  is_featured: boolean;
}

export interface Facets {
  sizes: string[];
  colors: Swatch[];
  price: { min: number; max: number };
  total: number;
}

export interface PageMeta {
  page: number;
  per_page: number;
  total: number;
  pages: number;
  [key: string]: unknown;
}

export interface CartLine {
  id: number;
  variant_id: number;
  product_id: number;
  name: string;
  slug: string;
  size: string;
  color: string;
  color_hex: string;
  sku: string;
  image: ImageData | null;
  unit_price: number;
  compare_at_price: number | null;
  quantity: number;
  line_total: number;
  available: number;
  issue: string | null;
}

export interface Cart {
  items: CartLine[];
  item_count: number;
  subtotal: number;
  discount_total: number;
  shipping_total: number | null;
  total: number;
  coupon: { code: string; type: string; description: string | null } | null;
  coupon_code?: string | null;
  coupon_error: string | null;
  has_issues: boolean;
  free_shipping_threshold: number;
  free_shipping_remaining: number;
  currency: string;
}

export interface ShippingMethod {
  id: number;
  name: string;
  description: string | null;
  eta: string | null;
  price: number;
  states: string[];
  free_shipping_eligible: boolean;
  is_pickup: boolean;
  is_active: boolean;
  position: number;
}

export interface User {
  id: number;
  email: string;
  name: string;
  phone: string | null;
  role: "customer" | "admin";
  preferences: {
    top_size?: string;
    bottom_size?: string;
    favourite_categories?: string[];
    newsletter?: boolean;
    order_updates?: boolean;
  };
  created_at: string;
}

export interface Address {
  id: number;
  label: string;
  full_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  city: string;
  state: string;
  country: string;
  is_default: boolean;
}

export type OrderStatus = "pending" | "confirmed" | "on_hold" | "completed" | "cancelled";
export type PaymentStatus = "pending" | "paid" | "failed" | "refund_pending" | "refunded";
export type FulfilmentStatus = "unfulfilled" | "packed" | "shipped" | "delivered";

export interface OrderSummary {
  number: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  fulfilment_status: FulfilmentStatus;
  payment_method: "online" | "pay_on_delivery";
  total: number;
  currency: string;
  item_count: number;
  preview_images: string[];
  customer_name: string;
  email: string;
  created_at: string;
}

export interface OrderItem {
  id: number;
  product_id: number | null;
  variant_id: number | null;
  product_name: string;
  product_slug: string | null;
  sku: string | null;
  size: string | null;
  color: string | null;
  image_url: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface OrderEvent {
  type: string;
  message: string;
  created_at: string;
  actor?: string;
  is_public?: boolean;
}

export interface Order extends OrderSummary {
  phone: string;
  subtotal: number;
  discount_total: number;
  shipping_total: number;
  coupon_code: string | null;
  items: OrderItem[];
  shipping_address: {
    full_name: string;
    phone: string;
    line1: string;
    line2: string | null;
    city: string;
    state: string;
    country: string;
  };
  shipping_method: { name: string; eta: string | null };
  carrier: string | null;
  tracking_number: string | null;
  customer_note: string | null;
  cancel_reason: string | null;
  refund_amount: number;
  can_cancel: boolean;
  can_pay: boolean;
  reserved_until: string | null;
  paid_at: string | null;
  shipped_at: string | null;
  delivered_at: string | null;
  cancelled_at: string | null;
  refunded_at: string | null;
  events: OrderEvent[];
}

export interface StoreSettings {
  name: string;
  support_email: string;
  support_phone: string;
  instagram: string;
  free_shipping_threshold: number;
  pay_on_delivery_enabled: boolean;
  pay_on_delivery_states: string[];
}

export interface SiteData {
  store: StoreSettings;
  announcement: { enabled: boolean; messages: string[] };
  categories: Category[];
  collections: Collection[];
  states: string[];
  payment_provider: string;
  /** False until outgoing email is configured: no order or password emails are sent. */
  email_enabled?: boolean;
  currency: string;
}

export interface HeroContent {
  eyebrow: string;
  headline: string;
  subheadline: string;
  cta_label: string;
  cta_href: string;
  secondary_label: string;
  secondary_href: string;
  image_url: string;
  image_alt: string;
}

export interface CampaignContent {
  enabled: boolean;
  eyebrow: string;
  headline: string;
  body: string;
  cta_label: string;
  cta_href: string;
  coupon_code: string;
  image_url: string;
}

export interface StoryContent {
  eyebrow: string;
  headline: string;
  body: string;
  image_url: string;
  points: { title: string; text: string }[];
}

export interface HomeData {
  hero: HeroContent;
  campaign: CampaignContent;
  story: StoryContent;
  new_arrivals: ProductCardData[];
  best_sellers: ProductCardData[];
  featured: ProductCardData[];
  trending: ProductCardData[];
  collections: Collection[];
  reviews: Review[];
}

/* ---- checkout, payments and account (shopping pages) ---- */
export interface PaymentStart {
  reference: string;
  authorization_url: string | null;
  provider: string;
}

export interface CheckoutResult {
  order: Order;
  order_token: string;
  payment: PaymentStart | null;
}

export interface PaymentVerification {
  payment_status: "initialized" | "success" | "failed" | "abandoned";
  order: { number: string; status: OrderStatus; payment_status: PaymentStatus; total: number; token: string };
}

export interface SandboxPayment {
  reference: string;
  amount: number;
  currency: string;
  status: "initialized" | "success" | "failed" | "abandoned";
  order_number: string;
  email: string;
}

export interface ShippingOptions {
  methods: ShippingMethod[];
  pay_on_delivery: boolean;
}

export interface AccountOverview {
  order_count: number;
  open_order_count: number;
  total_spent: number;
  wishlist_count: number;
  recent_orders: OrderSummary[];
  default_address: Address | null;
}

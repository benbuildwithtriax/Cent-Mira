/** Shapes returned by the back-office API (`/api/v1/admin/*`). Money is integer kobo. */
import type {
  Address,
  CampaignContent,
  HeroContent,
  ImageData,
  Order,
  OrderSummary,
  ProductCardData,
  StoreSettings,
  StoryContent,
  User,
  Variant,
} from "../lib/types";

export type ProductStatus = "draft" | "active" | "archived";

export interface AdminVariant extends Variant {
  price_override: number | null;
  stock_on_hand: number;
  stock_reserved: number;
  is_active: boolean;
}

export interface AdminProductCard extends ProductCardData {
  status: ProductStatus;
  sold_count: number;
  variant_count: number;
  stock_on_hand: number;
}

export interface AdminProduct extends ProductCardData {
  description: string | null;
  details: { label: string; value: string }[];
  care: string | null;
  size_guide: string;
  images: ImageData[];
  variants: AdminVariant[];
  collections: { id: number; name: string; slug: string }[];
  created_at: string;
  updated_at: string;
  status: ProductStatus;
  category_id: number | null;
  sold_count: number;
}

export interface InventoryRow extends AdminVariant {
  product: { id: number; name: string; slug: string; status: ProductStatus; image: ImageData | null };
}

export interface InventorySummary {
  units_on_hand: number;
  retail_value: number;
  reserved: number;
  low_stock: number;
  out_of_stock: number;
}

export interface InventoryTransaction {
  id: number;
  type: string;
  on_hand_delta: number;
  reserved_delta: number;
  on_hand_after: number;
  reserved_after: number;
  order_number: string | null;
  actor: string;
  note: string | null;
  created_at: string;
  variant: { id: number; sku: string; label: string; product_name: string };
}

export interface DashboardData {
  range_days: number;
  period: {
    revenue: number;
    revenue_change: number | null;
    orders: number;
    orders_change: number | null;
    paid_orders: number;
    average_order_value: number;
    average_order_change: number | null;
    new_customers: number;
  };
  totals: {
    revenue: number;
    orders: number;
    awaiting_payment: number;
    to_fulfil: number;
    in_transit: number;
    completed: number;
    cancelled: number;
    refunds_due: number;
    customers: number;
    repeat_customers: number;
    products: number;
    active_products: number;
    low_stock: number;
  };
  series: { date: string; revenue: number; orders: number }[];
  best_sellers: { product_id: number | null; name: string; units: number; revenue: number }[];
  revenue_by_category: { category: string; revenue: number }[];
  orders_by_status: Record<string, number>;
  recent_orders: OrderSummary[];
  low_stock: InventoryRow[];
  low_stock_threshold: number;
}

export interface AdminPayment {
  reference: string;
  provider: string;
  amount: number;
  currency: string;
  status: string;
  channel: string | null;
  gateway_response: string | null;
  created_at: string;
  verified_at: string | null;
}

export interface AdminOrder extends Order {
  id: number;
  user_id: number | null;
  admin_note: string | null;
  stock_state: string;
  payments: AdminPayment[];
  customer?: { id: number; order_count: number } | null;
}

export interface CustomerRow extends User {
  is_active: boolean;
  order_count: number;
  total_spent: number;
  last_order_at: string | null;
  is_repeat: boolean;
  last_login_at: string | null;
}

export interface CustomerDetail extends CustomerRow {
  addresses: Address[];
  orders: OrderSummary[];
}

export interface Coupon {
  id: number;
  code: string;
  description: string | null;
  type: "percent" | "fixed" | "free_shipping";
  value: number;
  min_subtotal: number;
  max_discount: number | null;
  usage_limit: number | null;
  used_count: number;
  once_per_customer: boolean;
  starts_at: string | null;
  ends_at: string | null;
  is_active: boolean;
}

export interface AdminReview {
  id: number;
  rating: number;
  title: string | null;
  body: string | null;
  is_verified: boolean;
  author: string;
  created_at: string;
  status: "pending" | "approved" | "rejected";
  product: { id: number; name: string; slug: string };
  user: { id: number; name: string; email: string };
}

export interface AllSettings {
  store: StoreSettings;
  announcement: { enabled: boolean; messages: string[] };
  hero: HeroContent;
  campaign: CampaignContent;
  story: StoryContent;
}

export interface Subscriber {
  id: number;
  email: string;
  source: string | null;
  created_at: string;
}

export interface UploadResult {
  url: string;
  sizes: Record<string, string>;
}

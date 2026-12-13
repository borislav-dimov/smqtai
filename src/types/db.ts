// Row shapes used by the client (subset of supabase/migrations schema).
export type ThemePref = 'system' | 'light' | 'dark';

export type Profile = {
  user_id: string;
  display_name: string | null;
  country: string | null;
  city: string | null;
};

export type UserSettings = {
  user_id: string;
  language: 'en' | 'bg';
  currency: string;
  theme: ThemePref;
  monthly_budget_minor: number | null;
  setup_completed: boolean;
};

export type ReceiptStatus = 'pending' | 'processed' | 'failed' | 'duplicate';

export type ReceiptRow = {
  id: string;
  purchased_at: string;
  currency: string;
  total_minor: number;
  status: ReceiptStatus;
  merchant: { name: string } | null;
};

export type ReceiptItem = {
  id: string;
  name_original: string;
  name_normalized: string | null;
  quantity: number;
  unit_price_minor: number;
  total_price_minor: number;
  category: { name: string } | null;
};

export type ReceiptDetail = ReceiptRow & {
  created_at: string;
  scan_started_at: string | null;
  subtotal_minor: number | null;
  tax_minor: number | null;
  discount_minor: number | null;
  items: ReceiptItem[];
};

/** An item with the receipt it came from, for the per-category list. */
export type CategoryItem = ReceiptItem & { receipt: { id: string; purchased_at: string; currency: string; merchant: { name: string } | null } };

export type RecurringItem = { item_key: string; purchases: number; last_unit_price_minor: number; currency: string; last_bought_at: string };

export type PackUnit = 'g' | 'kg' | 'ml' | 'l' | 'pc';
/** Package price and size; unit_price_minor is the price per 1 `base` (kg, l or piece). */
export type Offer = {
  store: string;
  location: string;
  price_minor: number;
  currency: string;
  amount: number;
  unit: PackUnit;
  base: 'kg' | 'l' | 'pc';
  unit_price_minor: number;
  same_product: boolean;
  url: string;
};
export type OffersResult = {
  offers: Offer[];
  sources: { uri: string; title: string }[];
  reference: { amount: number; unit: PackUnit; base: 'kg' | 'l' | 'pc'; unit_price_minor: number } | null;
  checked_at: string;
};

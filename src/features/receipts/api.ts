import { FunctionsFetchError } from '@supabase/supabase-js';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { CategoryKey } from '@/config/categories';
import { useAuth } from '@/features/auth/AuthProvider';
import { approxLocation } from '@/features/permissions/PermissionPrimer';
import { localDay } from '@/lib/dates';
import { likePattern } from '@/lib/search';
import { supabase } from '@/lib/supabase';
import type { CategoryItem, OffersResult, ReceiptDetail, ReceiptItem, ReceiptRow, RecurringItem } from '@/types/db';
import { productsOf, type Bought } from './products';

const columns = 'id, purchased_at, currency, total_minor, status, merchant:merchants(name)';
const itemColumns = 'id, name_original, name_normalized, quantity, unit_price_minor, total_price_minor, category:categories(name)';
const itemReceipt = 'receipt:receipts!inner(id, purchased_at, currency, merchant:merchants(name))';

/** Local calendar month, `ago` months before the current one. */
function monthRange(ago = 0) {
  const now = new Date();
  return { start: new Date(now.getFullYear(), now.getMonth() - ago, 1).toISOString(), end: new Date(now.getFullYear(), now.getMonth() - ago + 1, 1).toISOString() };
}

// shortcut: unpaginated list, add cursor pagination when users have more.
export const RECEIPTS_LIMIT = 500;

export function useReceipts(limit?: number) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, limit ?? 'all'],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('receipts')
        .select(columns)
        .order('purchased_at', { ascending: false })
        .limit(limit ?? RECEIPTS_LIMIT);
      if (error) throw error;
      return data as unknown as ReceiptRow[];
    },
  });
}

export function useMonthReceiptTotals() {
  const { session } = useAuth();
  const { start, end } = monthRange();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'month', start],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('receipts')
        .select('total_minor, currency')
        .gte('purchased_at', start)
        .lt('purchased_at', end)
        .eq('status', 'processed');
      if (error) throw error;
      return data as { total_minor: number; currency: string }[];
    },
  });
}

export function useReceipt(id: string) {
  return useQuery({
    queryKey: ['receipts', 'detail', id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('receipts')
        .select(`${columns}, created_at, scan_started_at, subtotal_minor, tax_minor, discount_minor, items:receipt_items(${itemColumns})`)
        .eq('id', id)
        .order('created_at', { referencedTable: 'receipt_items' })
        .maybeSingle();
      if (error) throw error;
      return data as unknown as ReceiptDetail | null;
    },
    // Keep polling while the scanner is still working on it.
    refetchInterval: (q) => (q.state.data && isScanning(q.state.data) ? 3000 : false),
  });
}

// A scan finishes well within this; older pending receipts were interrupted (app closed, crash, lost connection).
const SCAN_TIMEOUT = 3 * 60_000;
export const isScanning = (r: { status: string; created_at: string; scan_started_at?: string | null }) =>
  r.status === 'pending' && Date.now() - Date.parse(r.scan_started_at ?? r.created_at) < SCAN_TIMEOUT;

/** Category keys the user has items in. */
export function useCategories() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'categories'],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('categories').select('name').order('name');
      if (error) throw error;
      return data.map((c) => c.name as string);
    },
  });
}

export function useCategoryItems(category: string | null) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'items', category],
    enabled: !!session && !!category,
    queryFn: async () => {
      // shortcut: newest 500 items only, paginate when categories grow beyond that.
      const { data, error } = await supabase
        .from('receipt_items')
        .select(`${itemColumns.replace('category:categories(name)', 'category:categories!inner(name)')}, ${itemReceipt}`)
        .eq('category.name', category!)
        .eq('receipt.status', 'processed')
        .order('created_at', { ascending: false })
        .limit(500);
      if (error) throw error;
      return data as unknown as CategoryItem[];
    },
  });
}

/** Receipts from shops, and products on any receipt, whose name contains `query` (2+ characters). */
export function useSearch(query: string) {
  const { session } = useAuth();
  const q = query.trim();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'search', q],
    enabled: !!session && q.length >= 2,
    placeholderData: keepPreviousData,
    queryFn: async () => {
      const p = likePattern(q);
      // shortcut: newest 50 receipts and 200 products per search, paginate if users hit that.
      const [shops, items] = await Promise.all([
        supabase
          .from('receipts')
          .select(columns.replace('merchants(name)', 'merchants!inner(name)'))
          .ilike('merchant.name', p)
          .order('purchased_at', { ascending: false })
          .limit(50),
        supabase
          .from('receipt_items')
          .select(`${itemColumns}, ${itemReceipt}`)
          .or(`name_original.ilike."${p}",name_normalized.ilike."${p}"`)
          .eq('receipt.status', 'processed')
          .order('created_at', { ascending: false })
          .limit(200),
      ]);
      if (shops.error) throw shops.error;
      if (items.error) throw items.error;
      return { receipts: shops.data as unknown as ReceiptRow[], items: items.data as unknown as CategoryItem[] };
    },
  });
}

/** Processed receipt totals with purchase dates in [start, end) (original currency, converted by the caller). */
export function useReceiptTotals(start: Date, end: Date) {
  const { session } = useAuth();
  const from = start.toISOString();
  const to = end.toISOString();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'totals', from, to],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('receipts')
        .select('total_minor, currency, purchased_at')
        .gte('purchased_at', from)
        .lt('purchased_at', to)
        .eq('status', 'processed');
      if (error) throw error;
      return data as { total_minor: number; currency: string; purchased_at: string }[];
    },
  });
}

/** Item totals per category for one month, `ago` months back (original receipt currency, converted by the caller). */
export function useMonthCategoryTotals(ago = 0) {
  const { session } = useAuth();
  const { start, end } = monthRange(ago);
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'month-categories', start],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('receipt_items')
        .select('total_price_minor, category:categories(name), receipt:receipts!inner(currency)')
        .gte('receipt.purchased_at', start)
        .lt('receipt.purchased_at', end)
        .eq('receipt.status', 'processed');
      if (error) throw error;
      return data as unknown as { total_price_minor: number; category: { name: string } | null; receipt: { currency: string } }[];
    },
  });
}

export function useRecurringItems() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'recurring'],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase.from('recurring_items').select('item_key, purchases, last_unit_price_minor, currency, last_bought_at').order('purchases', { ascending: false }).limit(5);
      if (error) throw error;
      return data as RecurringItem[];
    },
  });
}

const boughtColumns = `name_normalized, unit_price_minor, ${itemReceipt}`;

/** Products from the newest purchases, most often bought first. */
export function useProducts() {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'products'],
    enabled: !!session,
    queryFn: async () => {
      // shortcut: newest 1000 lines (the server's own limit), group in SQL when people need older ones.
      const { data, error } = await supabase
        .from('receipt_items')
        .select(boughtColumns)
        .not('name_normalized', 'is', null)
        .eq('receipt.status', 'processed')
        .order('created_at', { ascending: false })
        .limit(1000);
      if (error) throw error;
      return productsOf(data as unknown as Bought[]);
    },
  });
}

/** Every purchase of one product, oldest first. */
export function useProductPrices(key: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'prices', key],
    enabled: !!session,
    queryFn: async () => {
      // shortcut: newest 200 purchases of a product, paginate if someone gets there.
      const { data, error } = await supabase
        .from('receipt_items')
        .select(boughtColumns)
        .eq('name_normalized', key)
        .eq('receipt.status', 'processed')
        .gt('unit_price_minor', 0)
        .order('created_at', { ascending: false })
        .limit(200);
      if (error) throw error;
      return (data as unknown as Bought[]).sort((a, b) => Date.parse(a.receipt.purchased_at) - Date.parse(b.receipt.purchased_at));
    },
  });
}

/** Processed receipts from the shop with this name, newest first, with their known products. */
export function useShopReceipts(name: string) {
  const { session } = useAuth();
  return useQuery({
    queryKey: ['receipts', session?.user.id, 'shop', name],
    enabled: !!session,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('receipts')
        .select(`${columns.replace('merchants(name)', 'merchants!inner(name)')}, items:receipt_items(name_normalized, unit_price_minor)`)
        .eq('merchant.name', name)
        .eq('status', 'processed')
        .not('items.name_normalized', 'is', null)
        .order('purchased_at', { ascending: false })
        .limit(RECEIPTS_LIMIT);
      if (error) throw error;
      return data as unknown as (ReceiptRow & { items: Omit<Bought, 'receipt'>[] })[];
    },
  });
}

/** Cheaper nearby offers; the server caches each search for a week. */
export function useOffers(itemKey: string) {
  return useQuery({
    queryKey: ['offers', itemKey],
    staleTime: 6 * 3_600_000,
    retry: false,
    queryFn: async () => {
      const loc = await approxLocation().catch(() => null);
      const { data, error } = await supabase.functions.invoke('find-offers', { body: { item_key: itemKey, ...(loc && { lat: loc.lat, lng: loc.lng }) } });
      if (error) throw error;
      return data as OffersResult;
    },
  });
}

/** Function error code from a failed invoke (e.g. "not_receipt"), if the server sent one. */
export async function functionErrorCode(e: unknown): Promise<string | undefined> {
  const res = (e as { context?: Response }).context;
  if (!res || typeof res.json !== 'function') return undefined;
  return ((await res.json().catch(() => null)) as { error?: string } | null)?.error;
}

/**
 * Runs the scanner. The server marks the receipt failed itself when reading fails. Here it is marked failed only
 * when the server never handled it (function missing or crashed); after a lost connection the server may still
 * finish, so the receipt stays pending and the screen offers "Read again" once it is stale.
 */
async function scan(receiptId: string) {
  const res = await supabase.functions.invoke('scan-receipt', { body: { receipt_id: receiptId, tz_offset_minutes: new Date().getTimezoneOffset() } });
  if (res.error) {
    const status = (res.error as { context?: Response }).context?.status;
    if (__DEV__) console.warn('scan-receipt failed:', (await functionErrorCode(res.error)) ?? res.error.message);
    if (!(res.error instanceof FunctionsFetchError) && status !== 409)
      await supabase.from('receipts').update({ status: 'failed' }).eq('id', receiptId).eq('status', 'pending');
  }
  return res;
}

const MAX_BYTES = 10 * 1024 * 1024;
const badFile = () => Object.assign(new Error('File could not be read'), { code: 'bad_file' });

/** Plain JPEG, no larger than needed to read small print: smaller uploads and fewer image tokens for the model. */
async function toJpeg(uri: string): Promise<string> {
  try {
    const ref = await ImageManipulator.manipulate(uri, { maxWidth: 1280, maxHeight: 2560 }).renderAsync();
    return (await ref.saveAsync({ format: SaveFormat.JPEG, compress: 0.75 })).uri;
  } catch {
    throw badFile();
  }
}

export type ReceiptPhoto = { uri: string; pdf: boolean };

/** The photo or PDF a receipt was read from, as a short-lived private link; null for expenses typed in by hand. */
export function useReceiptPhoto(id: string) {
  return useQuery({
    queryKey: ['photo', id],
    // Links last an hour; a fresh one is made before that.
    staleTime: 50 * 60_000,
    queryFn: async (): Promise<ReceiptPhoto | null> => {
      const { data: file, error } = await supabase.from('receipt_files').select('storage_path, mime_type').eq('receipt_id', id).limit(1).maybeSingle();
      if (error) throw error;
      if (!file) return null;
      const { data, error: urlErr } = await supabase.storage.from('receipts').createSignedUrl(file.storage_path, 3600);
      if (urlErr) throw urlErr;
      return { uri: data.signedUrl, pdf: file.mime_type === 'application/pdf' };
    },
  });
}

/**
 * Uploads the photo or PDF privately and has the server read it. Idempotent for one `id`: retrying after a dropped
 * connection reuses the same receipt, file path and file row, so nothing is saved twice.
 */
export function useScanReceipt() {
  const qc = useQueryClient();
  const { session } = useAuth();
  return useMutation({
    mutationFn: async ({ id, uri, currency }: { id: string; uri: string; currency: string }) => {
      const userId = session!.user.id;
      const pdf = uri.endsWith('.pdf');
      const local = pdf ? uri : await toJpeg(uri);
      const mime = pdf ? 'application/pdf' : 'image/jpeg';
      const path = `${userId}/${id}/receipt.${pdf ? 'pdf' : 'jpg'}`;
      // RN fetch() can't reliably read local files (it returned a "File not found" body), so read via expo-file-system.
      const bytes = await new File(local).arrayBuffer();
      const head = new Uint8Array(bytes, 0, Math.min(3, bytes.byteLength));
      if (!pdf && (head[0] !== 0xff || head[1] !== 0xd8 || head[2] !== 0xff)) throw badFile();
      if (bytes.byteLength > MAX_BYTES) throw badFile();
      // The receipt screen shows this copy right away instead of downloading it.
      qc.setQueryData(['photo', id], { uri: local, pdf } satisfies ReceiptPhoto);

      // Photo first: if the connection drops here, nothing shows up in the app yet.
      const { error: upErr } = await supabase.storage.from('receipts').upload(path, bytes, { contentType: mime, upsert: true });
      if (upErr) throw upErr;
      const { error: rErr } = await supabase
        .from('receipts')
        .upsert({ id, purchased_at: new Date().toISOString(), currency, total_minor: 0, status: 'pending' }, { onConflict: 'id', ignoreDuplicates: true });
      if (rErr) throw rErr;
      const { error: fErr } = await supabase
        .from('receipt_files')
        .upsert({ receipt_id: id, storage_path: path, mime_type: mime, size_bytes: bytes.byteLength }, { onConflict: 'storage_path', ignoreDuplicates: true });
      if (fErr) throw fErr;
      // Don't wait for the read: the receipt screen opens now and shows "Reading…" until it's done.
      void scan(id).finally(() => qc.invalidateQueries({ queryKey: ['receipts'] }));
      return id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

export function useRescan() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error: pErr } = await supabase.from('receipts').update({ status: 'pending' }).eq('id', id);
      if (pErr) throw pErr;
      const { error } = await scan(id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

/**
 * Fixes or removes one misread line. When the receipt total was the sum of its items,
 * the total follows the correction; a total the user set separately is left alone.
 * A changed category is remembered for that product, so later scans use it.
 */
export function useEditItem(receipt: ReceiptDetail) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({
      item,
      patch,
      category,
    }: {
      item: ReceiptItem;
      patch: Pick<ReceiptItem, 'name_original' | 'quantity' | 'total_price_minor'> | null;
      category?: CategoryKey;
    }) => {
      const category_id = category && (await categoryId(category));
      // Remembered first: if the next step fails, saving again repeats both.
      if (category_id && item.name_normalized) {
        const { error: ruleErr } = await supabase.from('category_rules').upsert({ item_key: item.name_normalized, category_id }, { onConflict: 'owner_id,item_key' });
        if (ruleErr) throw ruleErr;
      }
      const { error } = patch
        ? await supabase
            .from('receipt_items')
            .update({
              ...patch,
              unit_price_minor: Math.round(patch.total_price_minor / patch.quantity),
              ...(category_id && { category_id }),
            })
            .eq('id', item.id)
        : await supabase.from('receipt_items').delete().eq('id', item.id);
      if (error) throw error;
      const sum = receipt.items.reduce((s, i) => s + i.total_price_minor, 0);
      if (receipt.total_minor === sum) {
        const next = sum - item.total_price_minor + (patch?.total_price_minor ?? 0);
        const { error: tErr } = await supabase.from('receipts').update({ total_minor: next }).eq('id', receipt.id);
        if (tErr) throw tErr;
      }
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

/** The user's category row for `key`, created on first use. */
async function categoryId(key: CategoryKey): Promise<string> {
  const { error } = await supabase.from('categories').upsert({ name: key }, { onConflict: 'owner_id,name', ignoreDuplicates: true });
  if (error) throw error;
  const { data, error: sErr } = await supabase.from('categories').select('id').eq('name', key).single();
  if (sErr) throw sErr;
  return data.id;
}

/** The user's merchant with this exact name, created on first use; null for a blank name. */
async function merchantId(name: string): Promise<string | null> {
  const n = name.trim().slice(0, 120);
  if (!n) return null;
  const { data: found, error } = await supabase.from('merchants').select('id').eq('name', n).limit(1).maybeSingle();
  if (error) throw error;
  if (found) return found.id;
  const { data: made, error: iErr } = await supabase.from('merchants').insert({ name: n }).select('id').single();
  if (iErr) throw iErr;
  return made.id;
}

/** Fixes a misread shop, date or currency. Amounts keep their numbers: the currency is corrected, not converted. */
export function useEditDetails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, merchant, purchasedAt, currency }: { id: string; merchant: string; purchasedAt: Date; currency: string }) => {
      const { error } = await supabase
        .from('receipts')
        .update({ merchant_id: await merchantId(merchant), purchased_at: purchasedAt.toISOString(), currency })
        .eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

/** The user confirmed that a receipt flagged as a duplicate is a separate purchase, so it counts in totals. */
export function useKeepDuplicate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('receipts').update({ status: 'processed' }).eq('id', id).eq('status', 'duplicate');
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

/** Saves an expense typed in by hand. Idempotent for one `id`, so retrying after a lost connection can't save it twice. */
export function useAddExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (e: { id: string; name: string; amount: number; currency: string; date: Date; category: CategoryKey; repeat: boolean }) => {
      const [p_merchant_id, p_category_id] = await Promise.all([merchantId(e.name), categoryId(e.category)]);
      const { error } = await supabase.rpc('add_expense', {
        p_id: e.id,
        p_name: e.name.trim().slice(0, 120),
        p_amount_minor: e.amount,
        p_currency: e.currency,
        p_purchased_at: e.date.toISOString(),
        p_merchant_id,
        p_category_id,
        ...(e.repeat && { p_repeat_from: localDay(e.date) }),
      });
      if (__DEV__ && error) console.warn('Add expense failed:', error.code, error.message);
      if (error) throw error;
      // Fills the months since a past date now. If it fails, the next app start does it.
      if (e.repeat) await supabase.rpc('add_due_expenses', { p_today: localDay(new Date()) });
      return e.id;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

export function useEditTotal() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, total }: { id: string; total: number }) => {
      const { error } = await supabase.from('receipts').update({ total_minor: total }).eq('id', id);
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['receipts'] }),
  });
}

/** `ready` delays taking the receipt off the lists, e.g. while a finger is still on its row. */
export function useDeleteReceipt(ready?: () => Promise<void>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data: files, error } = await supabase.from('receipt_files').select('storage_path').eq('receipt_id', id);
      if (error) throw error;
      if (files.length) {
        const { error: rmErr } = await supabase.storage.from('receipts').remove(files.map((f) => f.storage_path));
        if (rmErr) throw rmErr;
      }
      // Cascades to items and file rows.
      const { error: delErr } = await supabase.from('receipts').delete().eq('id', id);
      if (delErr) throw delErr;
    },
    onSuccess: async () => {
      await ready?.();
      await qc.invalidateQueries({ queryKey: ['receipts'] });
    },
  });
}

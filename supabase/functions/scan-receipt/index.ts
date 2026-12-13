// Reads an uploaded receipt photo with Gemini and stores merchant, totals and line items.
// The caller has already created the pending receipt and its receipt_files row.
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';
import { z } from 'npm:zod@4';
import { authed, CATEGORIES, gemini, HttpError, json, logError, serve, toMinor } from '../_shared/common.ts';
import { samePurchase } from '../_shared/duplicates.ts';
import { sniffMime } from '../_shared/files.ts';
import { receiptCurrency } from '../_shared/money.ts';

const Body = z.object({ receipt_id: z.uuid(), tz_offset_minutes: z.number().int().min(-840).max(840).default(0) });

const Amount = z.string().max(20).nullable();
const Result = z.object({
  is_receipt: z.boolean(),
  merchant_name: z.string().trim().min(1).max(120).nullable(),
  merchant_address: z.string().trim().max(300).nullable(),
  purchased_at: z.string().max(25).nullable(),
  currency: z.string().regex(/^[A-Z]{3}$/).nullable(),
  subtotal: Amount,
  tax: Amount,
  discount: Amount,
  total: Amount,
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(300),
        product: z.string().trim().min(1).max(300),
        quantity: z.string().max(12),
        unit_price: z.string().max(20),
        total_price: z.string().max(20),
        category: z.enum(CATEGORIES),
      }),
    )
    .max(300),
});

const nullable = (type: string) => ({ type: [type, 'null'] });
const SCHEMA = {
  type: 'object',
  properties: {
    is_receipt: { type: 'boolean', description: 'false if the image is not a purchase receipt or is unreadable' },
    merchant_name: { ...nullable('string'), description: 'store or chain name as printed' },
    merchant_address: nullable('string'),
    purchased_at: { ...nullable('string'), description: 'local date and time printed on the receipt, format YYYY-MM-DDTHH:mm' },
    currency: { ...nullable('string'), description: 'ISO 4217 code of the currency printed next to the amounts; null if none is printed. Never guess it from the country or language' },
    subtotal: nullable('string'),
    tax: nullable('string'),
    discount: { ...nullable('string'), description: 'total of all discounts, as a positive amount' },
    total: { ...nullable('string'), description: 'amount actually paid' },
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'line text exactly as printed' },
          product: {
            type: 'string',
            description:
              'canonical product name in lowercase, in the receipt language: brand, product and package size, no codes or abbreviations. Must be identical for the same product on every receipt.',
          },
          quantity: { type: 'string', description: 'count or weight, e.g. "2" or "0.532"' },
          unit_price: { type: 'string' },
          total_price: { type: 'string', description: 'line total after any line discount' },
          category: { type: 'string', enum: CATEGORIES },
        },
        required: ['name', 'product', 'quantity', 'unit_price', 'total_price', 'category'],
      },
    },
  },
  required: ['is_receipt', 'merchant_name', 'merchant_address', 'purchased_at', 'currency', 'subtotal', 'tax', 'discount', 'total', 'items'],
};

serve('scan-receipt', async (req) => {
  const { db, userId } = await authed(req);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, 'bad_request');
  const { receipt_id: receiptId, tz_offset_minutes: tz } = body.data;

  // Claim the receipt so a retried or double-tapped scan can't run alongside this one and insert items twice.
  // A claim older than the edge function's 150 s limit belongs to a run that died, so it may be taken over.
  const cutoff = new Date(Date.now() - 150_000).toISOString();
  const { data: claimed, error: claimErr } = await db
    .from('receipts')
    .update({ scan_started_at: new Date().toISOString(), status: 'pending' })
    .eq('id', receiptId)
    .in('status', ['pending', 'failed'])
    .or(`scan_started_at.is.null,scan_started_at.lt."${cutoff}"`)
    .select('id, created_at, currency');
  if (claimErr) throw claimErr;
  const receipt = claimed?.[0];
  if (!receipt) {
    // Not claimed: tell apart "gone", "already done" (a retry after a lost reply) and "still being read".
    const { data: other } = await db.from('receipts').select('status').eq('id', receiptId).maybeSingle();
    if (!other) throw new HttpError(404, 'not_found');
    if (other.status === 'processed' || other.status === 'duplicate') return json({ ok: true });
    throw new HttpError(409, 'busy');
  }

  const fail = async (code: string, status = 422) => {
    await db.from('receipts').update({ status: 'failed', scan_started_at: null }).eq('id', receiptId);
    throw new HttpError(status, code);
  };

  try {
    const { data: file } = await db.from('receipt_files').select('storage_path, mime_type').eq('receipt_id', receiptId).limit(1).maybeSingle();
    if (!file) return await fail('no_file');
    // Download the photo and load known product names at the same time.
    const [{ data: blob, error: dlErr }, { data: known }, { data: rules }] = await Promise.all([
      db.storage.from('receipts').download(file.storage_path),
      db.from('receipt_items').select('name_normalized').not('name_normalized', 'is', null).order('created_at', { ascending: false }).limit(400),
      db.from('category_rules').select('item_key, category:categories(name)'),
    ]);
    if (dlErr || !blob) return await fail('no_file');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    // Trust the file's own signature over the stored label (e.g. HEIC saved as image/jpeg).
    const mime = sniffMime(bytes);
    if (!mime) {
      console.error('scan-receipt: unsupported file', file.mime_type, bytes.byteLength, 'bytes, starts', [...bytes.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join(''));
      return await fail('not_receipt');
    }

    // Categories the user corrected by hand win over the model's choice.
    const corrected = new Map((rules ?? []).map((r) => [r.item_key as string, (r.category as unknown as { name: string }).name]));
    // Known product names let the model reuse the exact key, so repeat purchases and corrections match.
    const keys = [...new Set([...corrected.keys(), ...(known ?? []).map((k) => k.name_normalized as string)])].slice(0, 200);

    const prompt = [
      'Extract this shopping receipt. Amounts are strings exactly as printed (decimal point or comma).',
      'Skip lines that are not purchased products (payment, change, loyalty points, VAT summaries); fold line discounts into the product line total.',
      'Bulgaria has used the euro since 1 January 2026. If amounts are printed in both euro and leva, use only the euro ones.',
      keys.length ? `Products this user bought before; if a line is one of them, use exactly this text as "product":\n${keys.join('\n')}` : '',
    ].join('\n');

    const { data } = await gemini([{ inline_data: { mime_type: mime, data: encodeBase64(bytes) } }, { text: prompt }], SCHEMA, {
      // Lite models read receipts in seconds and as accurately as Flash; Flash is the last resort.
      models: ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash'],
      timeoutMs: 45_000,
    });
    const r = Result.safeParse(data);
    if (!r.success) console.error('scan-receipt: unexpected model output at', r.error.issues.slice(0, 5).map((i) => i.path.join('.')).join(', '));
    if (!r.success || !r.data.is_receipt) return await fail('not_receipt');
    const x = r.data;
    // Printed local time -> UTC using the phone's offset; implausible dates fall back to upload time.
    let purchasedAt = receipt.created_at as string;
    const m = x.purchased_at?.match(/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/);
    if (m) {
      const t = Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 12), +(m[5] ?? 0)) + tz * 60_000;
      if (t < Date.now() + 86_400_000 && t > Date.now() - 10 * 365 * 86_400_000) purchasedAt = new Date(t).toISOString();
    }

    const cur = receiptCurrency(x.currency, receipt.currency, purchasedAt);
    const money = (s: string | null) => (s === null ? null : toMinor(s, cur));

    const items = x.items
      .map((i) => ({ ...i, category: corrected.get(i.product.toLowerCase()) ?? i.category, qty: Number(i.quantity.replace(',', '.')) || 1, unit: money(i.unit_price), line: money(i.total_price) }))
      .filter((i) => i.qty > 0 && i.qty < 1e6 && i.unit !== null && i.unit >= 0 && i.line !== null);
    const total = money(x.total) ?? items.reduce((s, i) => s + i.line!, 0);
    if (total < 0) return await fail('not_receipt');

    // Merchant and categories don't depend on each other: resolve both at once.
    const findMerchant = async (): Promise<string | null> => {
      if (!x.merchant_name) return null;
      const { data: found } = await db.from('merchants').select('id').eq('name', x.merchant_name).limit(1).maybeSingle();
      if (found) return found.id;
      const { data: made, error } = await db.from('merchants').insert({ name: x.merchant_name, address: x.merchant_address }).select('id').single();
      if (error) throw error;
      return made.id;
    };
    const used = [...new Set(items.map((i) => i.category))];
    const findCategories = async () => {
      const { error } = await db.from('categories').upsert(used.map((name) => ({ name, owner_id: userId })), { onConflict: 'owner_id,name', ignoreDuplicates: true });
      if (error) throw error;
      const { data } = await db.from('categories').select('id, name').in('name', used);
      return new Map((data ?? []).map((c) => [c.name as string, c.id as string]));
    };
    const [merchantId, catId] = await Promise.all([findMerchant(), findCategories()]);

    // Re-scans replace earlier items for this receipt.
    await db.from('receipt_items').delete().eq('receipt_id', receiptId);
    if (items.length) {
      const { error } = await db.from('receipt_items').insert(
        items.map((i) => ({
          receipt_id: receiptId,
          name_original: i.name,
          name_normalized: i.product.toLowerCase(),
          quantity: i.qty,
          unit_price_minor: i.unit,
          total_price_minor: i.line,
          category_id: catId.get(i.category) ?? null,
        })),
      );
      if (error) throw error;
    }

    // Same total and currency around that time: if it looks like the same purchase, the user decides whether to keep both.
    const near = (days: number) => new Date(Date.parse(purchasedAt) + days * 86_400_000).toISOString();
    const { data: similar } = await db
      .from('receipts')
      .select('purchased_at, merchant_id')
      .eq('status', 'processed')
      .eq('currency', cur)
      .eq('total_minor', total)
      .neq('id', receiptId)
      .gte('purchased_at', near(-1))
      .lte('purchased_at', near(1));
    const duplicate = (similar ?? []).some((s) => samePurchase(s, { purchased_at: purchasedAt, merchant_id: merchantId }, tz));

    const positive = (v: number | null) => (v !== null && v >= 0 ? v : null);
    const discount = money(x.discount);
    const { error: upErr } = await db
      .from('receipts')
      .update({
        merchant_id: merchantId,
        purchased_at: purchasedAt,
        currency: cur,
        subtotal_minor: positive(money(x.subtotal)),
        tax_minor: positive(money(x.tax)),
        discount_minor: discount === null ? null : Math.abs(discount),
        total_minor: total,
        status: duplicate ? 'duplicate' : 'processed',
        scan_started_at: null,
      })
      .eq('id', receiptId);
    if (upErr) throw upErr;
    return json({ ok: true });
  } catch (e) {
    if (e instanceof HttpError) throw e;
    logError('scan-receipt', e);
    return await fail('scan_failed', 500);
  }
});

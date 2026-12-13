// Answers questions about the user's own spending (last 12 months) and about shops and prices where they live.
// Nothing is stored: the app sends the conversation with each question and forgets it when the screen closes.
import { z } from 'npm:zod@4';
import { assistantPrompt, dayIn, monthOutlook, spendingFacts, type Purchase } from '../_shared/assistant.ts';
import { authed, gemini, HttpError, json, logError, serve } from '../_shared/common.ts';
import { convertMinor, fromMinor } from '../_shared/money.ts';

const Body = z.object({
  language: z.enum(['en', 'bg']),
  time_zone: z.string().max(60).refine((timeZone) => {
    try {
      return !!new Intl.DateTimeFormat('en', { timeZone });
    } catch {
      return false;
    }
  }),
  // Units per 1 EUR, from the app's own rates, so the totals here match the ones on screen.
  rates: z.record(z.string().regex(/^[A-Z]{3}$/), z.number().positive().finite()),
  messages: z.array(z.object({ role: z.enum(['user', 'assistant']), text: z.string().trim().min(1).max(4000) })).min(1).max(12),
});
const Result = z.object({ answer: z.string().trim().min(1) });
const SCHEMA = { type: 'object', properties: { answer: { type: 'string', description: 'the answer, plain text' } }, required: ['answer'] };

serve('assistant', async (req) => {
  const { db } = await authed(req);
  const body = Body.safeParse(await req.json().catch(() => null));
  if (!body.success) throw new HttpError(400, 'bad_request');
  const { language, time_zone, rates, messages } = body.data;

  const now = new Date();
  const since = new Date(now.getFullYear(), now.getMonth() - 11, 1).toISOString();
  const [receipts, profile, settings, budgets, repeating] = await Promise.all([
    // shortcut: newest 1000 purchases (the API's row limit), page through them when people pass that in a year.
    db
      .from('receipts')
      .select(
        'purchased_at, currency, total_minor, merchant:merchants(name), items:receipt_items(name_original, name_normalized, quantity, unit_price_minor, total_price_minor, category:categories(name))',
      )
      .eq('status', 'processed')
      .gte('purchased_at', since)
      .order('purchased_at', { ascending: false })
      .limit(1000),
    db.from('profiles').select('city, country').maybeSingle(),
    db.from('user_settings').select('currency, monthly_budget_minor').maybeSingle(),
    db.from('categories').select('name, monthly_budget_minor, budget_currency').not('monthly_budget_minor', 'is', null),
    db.from('repeating_expenses').select('name, amount_minor, currency, next_on'),
  ]);
  for (const { error } of [receipts, profile, settings, budgets, repeating]) if (error) throw error;

  const currency = settings.data?.currency ?? 'EUR';
  const total: number | null = settings.data?.monthly_budget_minor ?? null;
  const today = dayIn(time_zone, now);
  const purchases = receipts.data as unknown as Purchase[];
  const inMain = (minor: number, c: string) => convertMinor(minor, c, currency, rates) ?? 0;
  const spent = purchases.filter((p) => dayIn(time_zone, p.purchased_at).startsWith(today.slice(0, 7))).reduce((s, p) => s + inMain(p.total_minor, p.currency), 0);
  const due = (repeating.data ?? []).filter((r) => r.next_on.startsWith(today.slice(0, 7))).reduce((s, r) => s + inMain(r.amount_minor, r.currency), 0);
  const money = (minor: number, c: string) => `${fromMinor(minor, c)} ${c}`;
  const facts = {
    this_month: monthOutlook(spent, due, total, currency),
    ...spendingFacts(purchases, currency, time_zone, rates),
    category_budgets: Object.fromEntries((budgets.data ?? []).map((b) => [b.name, money(b.monthly_budget_minor, b.budget_currency)])),
    repeating: (repeating.data ?? []).map((r) => ({ name: r.name, amount: money(r.amount_minor, r.currency), next: r.next_on })),
  };
  const region = [profile.data?.city, profile.data?.country].filter(Boolean).join(', ') || 'an unknown place';

  const ask = (search: boolean, models: string[]) =>
    gemini([{ text: assistantPrompt({ language, today, region, search, facts, messages }) }], SCHEMA, { search, models, thinking: 'medium', timeoutMs: 35_000 });
  // Web search has its own, much smaller quota; without it questions about the user's own spending still get answered.
  const { data, grounding } = await ask(true, ['gemini-3.1-flash-lite']).catch((e) => {
    logError('assistant search', e);
    return ask(false, ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite', 'gemini-3.8-flash']);
  });
  const r = Result.safeParse(data);
  if (!r.success) throw new Error('assistant: unexpected model output');
  const sources = (grounding.groundingChunks ?? [])
    .flatMap((c) => (c.web?.uri?.startsWith('https://') ? [{ uri: c.web.uri, title: c.web.title ?? '' }] : []))
    .slice(0, 3);
  // The model sometimes runs list items together on one line.
  return json({ answer: r.data.answer.replace(/\s*• /g, '\n• ').trim(), sources });
});

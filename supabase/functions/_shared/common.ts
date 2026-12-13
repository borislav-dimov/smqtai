// Shared by the scan-receipt and find-offers functions. Every query runs as the calling user,
// so row level security applies; no service role is used here.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

// Keep in sync with src/config/categories.ts.
export const CATEGORIES = [
  'produce', 'meat_fish', 'dairy_eggs', 'bakery', 'pantry', 'frozen', 'snacks_sweets', 'drinks', 'alcohol',
  'household', 'personal_care', 'baby', 'pets', 'health', 'eating_out', 'fuel',
  'transport', 'bills', 'other',
] as const;

export class HttpError extends Error {
  constructor(public status: number, public code: string) {
    super(code);
  }
}

export async function authed(req: Request): Promise<{ db: SupabaseClient; userId: string }> {
  const auth = req.headers.get('Authorization');
  if (!auth) throw new HttpError(401, 'unauthorized');
  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
    auth: { persistSession: false },
  });
  const { data, error } = await db.auth.getUser(auth.replace(/^Bearer\s+/i, ''));
  if (error || !data.user) throw new HttpError(401, 'unauthorized');
  return { db, userId: data.user.id };
}

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

/** Wraps a handler: POST only, and errors become { error } without logging user data. */
export function serve(name: string, handler: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      logError(name, e);
      return json({ error: 'failed' }, 500);
    }
  });
}

/** Logs why something failed: error message/code only, never receipt or user data. */
export function logError(name: string, e: unknown) {
  const err = e as { message?: string; code?: string };
  console.error(`${name} failed:`, err?.code ?? '', String(err?.message ?? e).slice(0, 400));
}

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };
export type Grounding = { groundingChunks?: { web?: { uri?: string; title?: string } }[] };

/**
 * One generateContent call that must answer JSON matching `schema`. Tries `models` in order and moves
 * to the next one when a model is busy (429/5xx) or slow, so one overloaded model can't stall a scan.
 */
export async function gemini(parts: Part[], schema: object, opts: { search?: boolean; models?: string[]; thinking?: 'medium'; timeoutMs?: number } = {}) {
  const key = Deno.env.get('GEMINI_API_KEY');
  if (!key) throw new Error('GEMINI_API_KEY missing');
  const models = opts.models ?? [Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.8-flash'];
  let last: unknown;
  for (const model of models) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        // All attempts together stay under the edge function's 150 s wall-clock limit.
        signal: AbortSignal.timeout(opts.timeoutMs ?? 120_000),
        body: JSON.stringify({
          contents: [{ parts }],
          ...(opts.search && { tools: [{ google_search: {} }] }),
          generationConfig: {
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
            temperature: 0,
            // Full Flash models think at "medium" by default, which is slow; Lite models are fast as they are.
            ...((opts.thinking || !model.includes('lite')) && { thinkingConfig: { thinkingLevel: opts.thinking ?? 'low' } }),
          },
        }),
      });
      // Google's error message names the problem (model, field); it never echoes the request content.
      if (!res.ok) {
        last = new Error(`gemini ${model} ${res.status}: ${((await res.json().catch(() => null))?.error?.message ?? '').slice(0, 300)}`);
        if (res.status === 429 || res.status >= 500) continue;
        throw last;
      }
      const out = await res.json();
      const cand = out.candidates?.[0];
      const text: string = (cand?.content?.parts ?? []).map((p: { text?: string }) => p.text ?? '').join('');
      return {
        data: JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as unknown,
        grounding: (cand?.groundingMetadata ?? {}) as Grounding,
      };
    } catch (e) {
      if ((e as Error)?.name !== 'TimeoutError') throw e;
      last = new Error(`gemini ${model} timed out`);
    }
  }
  throw last;
}

export { toMinor } from './money.ts';

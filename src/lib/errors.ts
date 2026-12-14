import type { TKey } from './i18n';

// Map backend errors to friendly copy; never surface raw messages.
export function errorKey(e: unknown): TKey {
  const err = e as { code?: string; message?: string; name?: string; status?: number } | null;
  const code = err?.code ?? '';
  if (code === 'invalid_credentials') return 'error.invalidCredentials';
  if (code === 'email_not_confirmed') return 'error.emailNotConfirmed';
  if (code === 'weak_password') return 'error.weakPassword';
  if (code === 'bad_file') return 'error.badFile';
  if (code === 'same_password') return 'error.samePassword';
  if (code.startsWith('over_') || err?.status === 429) return 'error.rateLimit';
  if (err?.name === 'AuthRetryableFetchError' || /network|fetch/i.test(err?.message ?? '')) return 'error.network';
  return 'error.generic';
}

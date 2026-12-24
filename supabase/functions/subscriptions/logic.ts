const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export interface Update { uid: string; p_store: string | null; p_product: string | null; p_expires: string | null; p_renew: boolean; p_event_at: string }

// Turns one RevenueCat event into rows to store. Students who bought without an account have no UUID and are skipped.
// deno-lint-ignore no-explicit-any
export function subscriptionUpdates(e: any): Update[] {
  if (!e || e.type === 'TEST' || !e.event_timestamp_ms) return [];
  const at = new Date(e.event_timestamp_ms).toISOString();
  const row = (uid: string, expires: string | null, renew: boolean): Update =>
    ({ uid, p_store: e.store ?? null, p_product: e.product_id ?? null, p_expires: expires, p_renew: renew, p_event_at: at });
  const ids = (xs: unknown[]) => [...new Set(xs.filter((x): x is string => typeof x === 'string' && UUID.test(x)))];
  // The subscription moved to another account. That account's own dates arrive with its next event.
  if (e.type === 'TRANSFER') return ids(e.transferred_from ?? []).map(u => row(u, at, false));
  if (!e.expiration_at_ms) return [];
  const uid = ids([e.app_user_id, e.original_app_user_id, ...(e.aliases ?? [])])[0];
  if (!uid) return [];
  const renew = !['CANCELLATION', 'EXPIRATION'].includes(e.type);
  return [row(uid, new Date(e.expiration_at_ms).toISOString(), renew)];
}

// RevenueCat calls this whenever a subscription starts, renews, is cancelled or ends,
// so the dashboard and the "still using this?" email know who is really paying.
// Set REVENUECAT_WEBHOOK_SECRET to the same value as the Authorization header in RevenueCat.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { subscriptionUpdates } from './logic.ts';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const secret = Deno.env.get('REVENUECAT_WEBHOOK_SECRET');

Deno.serve(async req => {
  if (!secret || req.headers.get('authorization') !== secret) return new Response('no', { status: 401 });
  const { event } = await req.json();
  for (const u of subscriptionUpdates(event)) {
    const { error } = await db.rpc('set_subscription', u);
    if (error) { console.error(error); return new Response('retry', { status: 500 }); } // RevenueCat sends it again
  }
  return new Response('ok');
});

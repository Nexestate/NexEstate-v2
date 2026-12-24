// HELD. Do not deploy without owner approval.
// Free-tier Edge Function. No paid scheduler. Idempotent batch activation.
// Requires persist + Stage 3 RPC. Uses Asia/Jerusalem inside the SQL function.

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ ok: false, error: 'method_not_allowed' }), { status: 405 });
  }
  const auth = req.headers.get('Authorization') ?? '';
  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const anon = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  if (!supabaseUrl || !anon || !auth) {
    return new Response(JSON.stringify({ ok: false, error: 'missing_auth' }), { status: 401 });
  }
  const client = createClient(supabaseUrl, anon, { global: { headers: { Authorization: auth } } });
  const { data: userData, error: userError } = await client.auth.getUser();
  if (userError || !userData.user) {
    return new Response(JSON.stringify({ ok: false, error: 'not_authenticated' }), { status: 401 });
  }
  const { data, error } = await client.rpc('activate_due_future_leases_batch', { p_approved: true });
  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 400 });
  }
  return new Response(JSON.stringify({ ok: true, result: data }), {
    headers: { 'Content-Type': 'application/json' },
  });
});

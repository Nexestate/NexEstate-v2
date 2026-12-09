SELECT to_regclass('public.tenant_message_batches') IS NOT NULL AS batches_ok,
       to_regclass('public.tenant_card_shares') IS NOT NULL AS shares_ok;
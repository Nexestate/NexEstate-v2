-- READ-ONLY — run in Supabase Dashboard SQL Editor (ynpdtbgmbunntckqmcaf) before production migrations.
-- Do not modify data.

SELECT version, name
FROM supabase_migrations.schema_migrations
ORDER BY version DESC
LIMIT 40;

SELECT count(*) AS signed_no_pdf
FROM signing_links
WHERE status = 'signed' AND coalesce(pdf_url, '') = '';

SELECT tgname
FROM pg_trigger t
JOIN pg_class c ON c.oid = t.tgrelid
WHERE c.relname = 'profiles' AND NOT t.tgisinternal;

-- If marketing_listings exists (post-#28):
-- SELECT count(*) FROM marketing_listings ml
-- JOIN properties p ON p.id = ml.property_id
-- WHERE ml.status = 'published' AND p.visibility IS DISTINCT FROM 'public';
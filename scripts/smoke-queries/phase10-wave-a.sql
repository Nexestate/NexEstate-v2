SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'marketing_listing_videos') AS has_videos;
SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'marketing_listing_events') AS has_events;
SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'broker_public_profiles') AS has_broker_profiles;
SELECT id, file_size_limit, public FROM storage.buckets WHERE id = 'marketing-listing-videos';
SELECT version FROM supabase_migrations.schema_migrations WHERE version IN ('20261220100000','20261220110000','20261220120000') ORDER BY version;
SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'record_marketing_listing_event') AS has_record_event;
SELECT EXISTS (SELECT 1 FROM pg_proc WHERE proname = 'marketing_listing_videos_enforce_quota') AS has_quota_trigger_fn;
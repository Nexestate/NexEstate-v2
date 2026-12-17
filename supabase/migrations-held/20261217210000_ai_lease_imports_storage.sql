INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('ai-lease-imports','ai-lease-imports',false,20971520,ARRAY['application/pdf','application/json','text/plain'])
ON CONFLICT (id) DO NOTHING;

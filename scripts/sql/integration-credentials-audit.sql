SELECT
  CASE
    WHEN credentials_encrypted IS NULL OR credentials_encrypted = '{}'::jsonb THEN 'empty'
    WHEN credentials_encrypted ? 'ciphertext' AND credentials_encrypted ? 'iv' THEN 'encrypted_v1'
    ELSE 'legacy_plaintext_risk'
  END AS format,
  count(*)::int AS cnt
FROM business_integration_connections
GROUP BY 1
ORDER BY 1;
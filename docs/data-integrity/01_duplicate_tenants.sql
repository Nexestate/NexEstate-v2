-- READ-ONLY — duplicate tenants by phone (no PII in reports: use counts/ids only)
SELECT lower(trim(phone)) AS phone_key, count(*) AS cnt
FROM tenants
WHERE phone IS NOT NULL AND trim(phone) <> ''
GROUP BY 1
HAVING count(*) > 1
ORDER BY cnt DESC
LIMIT 50;
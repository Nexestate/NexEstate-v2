-- READ-ONLY — duplicate properties per broker + address
SELECT broker_id, lower(trim(address)) AS addr_key, city, count(*) AS cnt
FROM properties
GROUP BY 1, 2, 3
HAVING count(*) > 1
ORDER BY cnt DESC
LIMIT 50;
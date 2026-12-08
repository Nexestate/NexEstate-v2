-- READ-ONLY — active leases past end_date
SELECT count(*) AS row_count
FROM leases
WHERE is_active = true AND end_date < current_date;
select column_name
from information_schema.columns
where table_schema = 'public'
  and table_name = 'marketing_listings'
  and column_name in ('attributes', 'marketing_region', 'marketing_neighborhood')
order by 1;
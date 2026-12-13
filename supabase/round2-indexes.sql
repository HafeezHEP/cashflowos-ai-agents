-- Round 2: database safety locks (run once in Supabase → SQL Editor). Safe to run again.
-- 1) One settings row per name (stops duplicate 'setting' rows, e.g. the Monday social nudge).
create unique index if not exists records_setting_title_uniq
  on records (title) where category = 'setting';
-- 2) One Cash In row per website order (duplicate-sale protection under retries).
create unique index if not exists records_website_order_uniq
  on records ((meta->>'website_id'), (meta->>'order_id'))
  where category = 'cash_in' and meta ? 'order_id' and meta ? 'website_id';
-- 3) One weekly numbers row per social account per week.
create unique index if not exists records_social_week_uniq
  on records ((meta->>'social_id'), due_date) where category = 'social_stat';

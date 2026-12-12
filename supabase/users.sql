-- ============================================================
-- HIGH END POINT — personal logins + per-tab permissions.
-- Paste into the Supabase SQL Editor and Run once. Safe to re-run.
-- No passwords live in this file: the first Admin ("admin") is created by the
-- app the first time you log in with your APP_PASSCODE as the password.
-- ============================================================

create table if not exists app_users (
  id                   bigint generated always as identity primary key,
  username             text        not null unique,          -- stored lowercase
  display_name         text        not null default '',
  password_hash        text        not null,                 -- scrypt$salt$hash (never the password)
  is_admin             boolean     not null default false,
  perms                jsonb       not null default '{}'::jsonb, -- {"cash-in":"view","tasks":"edit",...}
  must_change_password boolean     not null default true,
  disabled             boolean     not null default false,
  failed_logins        int         not null default 0,
  locked_until         timestamptz,
  last_login_at        timestamptz,
  created_at           timestamptz not null default now()
);

create table if not exists app_sessions (
  token_hash  text        primary key,                       -- sha256 of the cookie token
  user_id     bigint      not null references app_users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default (now() + interval '30 days')
);
create index if not exists app_sessions_user_idx on app_sessions(user_id);

-- Server-only: row security ON with no policies = only the service_role key can touch these.
alter table app_users    enable row level security;
alter table app_sessions enable row level security;
revoke all on app_users, app_sessions from anon, authenticated;

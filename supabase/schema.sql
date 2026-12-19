-- Run this whole file once in Supabase -> SQL Editor.
create extension if not exists pgcrypto;

-- ───────────── Tables ─────────────
create table if not exists products (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null default 'main',
  title text not null,
  tagline text not null default '',
  description text not null default '',
  features jsonb not null default '[]',
  includes jsonb not null default '[]',
  -- Price is locked to ₹99 (9900 paise) at the database level.
  price_paise integer not null default 9900 check (price_paise = 9900),
  pdf_path text,
  cover_path text,
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists payment_settings (
  id integer primary key default 1 check (id = 1),
  upi_id text not null default '',
  payee_name text not null default '',
  qr_path text,
  updated_at timestamptz not null default now()
);

create table if not exists admin_users (
  id uuid primary key default gen_random_uuid(),
  email text unique not null,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_code text unique not null,
  product_id uuid not null references products(id),
  email text not null check (length(email) <= 254),
  amount_paise integer not null default 9900 check (amount_paise = 9900),
  status text not null default 'CREATED'
    check (status in ('CREATED','PAYMENT_PENDING','PAYMENT_SUCCESSFUL','REJECTED')),
  access_token_hash text not null,
  customer_utr text,            -- optional reference typed by the customer (a hint only, never trusted)
  paid_clicked_at timestamptz,
  decided_at timestamptz,
  reject_reason text,
  created_at timestamptz not null default now()
);
create index if not exists orders_status_idx on orders(status);
create index if not exists orders_created_idx on orders(created_at desc);
create index if not exists orders_email_idx on orders(lower(email));

-- One payment row per order, and one order per transaction reference.
create table if not exists payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders(id),
  txn_reference text not null,
  amount_paise integer not null check (amount_paise = 9900),
  approved_by uuid references admin_users(id),
  created_at timestamptz not null default now()
);
create unique index if not exists payments_txn_unique on payments (upper(txn_reference));

create table if not exists download_permissions (
  order_id uuid primary key references orders(id),
  token_hash text not null,
  max_downloads integer not null default 10,
  download_count integer not null default 0,
  last_downloaded_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists email_deliveries (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id),
  kind text not null,
  status text not null default 'pending' check (status in ('pending','sending','sent','failed')),
  attempts integer not null default 0,
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, kind)       -- guarantees a single confirmation email per order
);

create table if not exists audit_logs (
  id bigint generated always as identity primary key,
  admin_id uuid,
  action text not null,
  order_id uuid,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);

create table if not exists rate_limits (
  key text not null,
  window_start timestamptz not null,
  hits integer not null default 0,
  primary key (key, window_start)
);

-- ───────────── Row Level Security ─────────────
-- RLS on with NO policies = the public anon/authenticated keys can read or write nothing.
-- Only the server (service role key, never sent to browsers) touches these tables.
alter table products enable row level security;
alter table payment_settings enable row level security;
alter table admin_users enable row level security;
alter table orders enable row level security;
alter table payments enable row level security;
alter table download_permissions enable row level security;
alter table email_deliveries enable row level security;
alter table audit_logs enable row level security;
alter table rate_limits enable row level security;

-- ───────────── Functions (callable only by the server) ─────────────
create or replace function rate_limit_hit(p_key text, p_window integer, p_max integer)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_w timestamptz := to_timestamp(floor(extract(epoch from now()) / p_window) * p_window);
        v_hits integer;
begin
  insert into rate_limits(key, window_start, hits) values (p_key, v_w, 1)
  on conflict (key, window_start) do update set hits = rate_limits.hits + 1
  returning hits into v_hits;
  if random() < 0.02 then delete from rate_limits where window_start < now() - interval '1 day'; end if;
  return v_hits <= p_max;
end $$;

-- Atomic approval: lock order, verify amount, reject duplicate references, unlock, audit.
create or replace function approve_order(p_order uuid, p_txn text, p_amount integer, p_admin uuid, p_token_hash text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders%rowtype; v_txn text := trim(p_txn);
begin
  if p_amount <> 9900 then return jsonb_build_object('ok', false, 'error', 'amount_mismatch'); end if;
  if length(v_txn) < 6 then return jsonb_build_object('ok', false, 'error', 'bad_reference'); end if;
  select * into o from orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if o.status <> 'PAYMENT_PENDING' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  if exists (select 1 from payments where upper(txn_reference) = upper(v_txn)) then
    return jsonb_build_object('ok', false, 'error', 'duplicate_reference');
  end if;
  insert into payments(order_id, txn_reference, amount_paise, approved_by) values (p_order, v_txn, p_amount, p_admin);
  update orders set status = 'PAYMENT_SUCCESSFUL', decided_at = now() where id = p_order;
  insert into download_permissions(order_id, token_hash) values (p_order, p_token_hash);
  insert into email_deliveries(order_id, kind, status) values (p_order, 'purchase_confirmation', 'pending')
    on conflict (order_id, kind) do nothing;
  insert into audit_logs(admin_id, action, order_id, details)
    values (p_admin, 'APPROVE', p_order, jsonb_build_object('txn_reference', v_txn, 'amount_paise', p_amount, 'email', o.email));
  return jsonb_build_object('ok', true);
exception when unique_violation then
  return jsonb_build_object('ok', false, 'error', 'duplicate_reference');
end $$;

create or replace function reject_order(p_order uuid, p_admin uuid, p_reason text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders%rowtype;
begin
  select * into o from orders where id = p_order for update;
  if not found then return jsonb_build_object('ok', false, 'error', 'not_found'); end if;
  if o.status <> 'PAYMENT_PENDING' then return jsonb_build_object('ok', false, 'error', 'not_pending'); end if;
  update orders set status = 'REJECTED', decided_at = now(), reject_reason = left(p_reason, 300) where id = p_order;
  insert into audit_logs(admin_id, action, order_id, details)
    values (p_admin, 'REJECT', p_order, jsonb_build_object('reason', left(p_reason, 300), 'email', o.email));
  return jsonb_build_object('ok', true);
end $$;

create or replace function consume_download(p_order uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_ok boolean;
begin
  update download_permissions
     set download_count = download_count + 1, last_downloaded_at = now()
   where order_id = p_order and download_count < max_downloads
  returning true into v_ok;
  return coalesce(v_ok, false);
end $$;

revoke all on function rate_limit_hit(text, integer, integer) from public, anon, authenticated;
revoke all on function approve_order(uuid, text, integer, uuid, text) from public, anon, authenticated;
revoke all on function reject_order(uuid, uuid, text) from public, anon, authenticated;
revoke all on function consume_download(uuid) from public, anon, authenticated;
grant execute on function rate_limit_hit(text, integer, integer) to service_role;
grant execute on function approve_order(uuid, text, integer, uuid, text) to service_role;
grant execute on function reject_order(uuid, uuid, text) to service_role;
grant execute on function consume_download(uuid) to service_role;

-- ───────────── Storage buckets ─────────────
-- private-pdfs: NOT public. Only reachable via short-lived signed URLs minted by the server.
-- public-assets: cover image + payment QR (meant to be displayed on the site).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('private-pdfs', 'private-pdfs', false, 52428800, array['application/pdf']),
  ('public-assets', 'public-assets', true, 5242880, array['image/png','image/jpeg','image/webp'])
on conflict (id) do update set public = excluded.public,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- SofizPay Flexy: بنية قاعدة البيانات (PostgreSQL / Lovable Cloud)
create type public.app_role as enum ('admin');

create table public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.app_role not null,
  unique (user_id, role)
);

create table public.api_settings (
  id uuid primary key default gen_random_uuid(),
  encrypted_secret_key text not null,          -- AES-GCM، لا يُقرأ من المتصفح
  last_test_at timestamptz, last_test_ok boolean, last_test_message text,
  min_amount numeric, max_amount numeric,
  requests_per_minute integer not null default 30,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index api_settings_singleton on public.api_settings ((true));

create table public.transactions (
  id uuid primary key default gen_random_uuid(),   -- المعرّف الداخلي
  idempotency_key text not null unique,            -- يمنع تكرار الشحن
  operation_id text, transaction_id text,
  phone text not null, operator text not null, amount numeric not null, offer text not null,
  status text not null default 'Created',          -- الحالة الفعلية لدى SofizPay
  local_status text not null default 'created',    -- ما سجّله الموقع
  status_message text,
  verification_count integer not null default 0,
  last_verified_at timestamptz,
  last_api_response jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index transactions_created_idx on public.transactions (created_at desc);
create index transactions_operation_idx on public.transactions (operation_id);

create table public.api_logs (
  id uuid primary key default gen_random_uuid(),
  transaction_id uuid, request_id text not null,
  endpoint text not null, method text not null,
  response_code integer, response_time integer,
  success boolean not null default false, error_message text,
  request_summary jsonb, response_summary jsonb,   -- بعد حذف المفتاح
  created_at timestamptz not null default now()
);
create index api_logs_created_idx on public.api_logs (created_at desc);
create index api_logs_tx_idx on public.api_logs (transaction_id);

create table public.request_limits (
  bucket text primary key, started_at timestamptz not null, request_count integer not null default 1
);

create function public.has_role(_user_id uuid, _role public.app_role) returns boolean
language sql stable security definer set search_path = public as
$$ select exists(select 1 from public.user_roles where user_id=_user_id and role=_role) $$;

create function public.consume_api_limit(_user_id uuid, _limit integer) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer; begin
  insert into public.request_limits(bucket,started_at,request_count) values(_user_id::text,date_trunc('minute',now()),1)
  on conflict(bucket) do update set started_at=date_trunc('minute',now()),
    request_count=case when request_limits.started_at=date_trunc('minute',now()) then request_limits.request_count+1 else 1 end
  returning request_count into n;
  return n <= _limit;
end $$;

-- المدير: البريد المحدد فقط، وبعد تأكيد البريد (غيّر البريد هنا عند الحاجة)
create function public.assign_designated_admin() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if lower(new.email) = 'ADMIN_EMAIL_LOWERCASE' and new.email_confirmed_at is not null then
    insert into public.user_roles(user_id, role) values (new.id,'admin') on conflict (user_id, role) do nothing;
  end if;
  return new;
end $$;
create trigger on_auth_user_created_assign_admin
  after insert or update of email_confirmed_at, email on auth.users
  for each row execute function public.assign_designated_admin();

-- الصلاحيات
revoke execute on function public.assign_designated_admin() from public, anon, authenticated;
revoke execute on function public.consume_api_limit(uuid, integer) from public, anon, authenticated;
grant execute on function public.consume_api_limit(uuid, integer) to service_role;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;
grant select on public.transactions, public.api_logs, public.user_roles to authenticated;
grant all on public.transactions, public.api_logs, public.user_roles, public.api_settings, public.request_limits to service_role;

alter table public.user_roles enable row level security;
alter table public.api_settings enable row level security;   -- بلا سياسات: الخادم فقط
alter table public.request_limits enable row level security; -- بلا سياسات: الخادم فقط
alter table public.transactions enable row level security;
alter table public.api_logs enable row level security;
create policy "Users read own roles" on public.user_roles for select to authenticated using (user_id = (select auth.uid()));
create policy "Admins read transactions" on public.transactions for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));
create policy "Admins read logs" on public.api_logs for select to authenticated using ((select public.has_role((select auth.uid()), 'admin')));

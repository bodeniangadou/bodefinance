-- MY FINANCE (version simple) : schéma complet. Application à un seul propriétaire.
create type pole_t as enum ('personal','business');

-- Le seul compte autorisé (rempli à la main, voir docs/DEMARRAGE.md).
create table app_owner (singleton boolean primary key default true check (singleton), user_id uuid not null references auth.users(id));
alter table app_owner enable row level security;
revoke all on app_owner from anon, authenticated;

create function is_owner() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.app_owner o where o.user_id = auth.uid()) $$;

create table accounts (
  id uuid primary key, name text not null check (length(trim(name)) > 0),
  type text not null check (type in ('cash','wave','orange','mobile','bank','custom')),
  pole pole_t not null default 'personal', initial_balance numeric(18,0) not null default 0, archived boolean not null default false,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now());

create table categories (
  id uuid primary key, name text not null check (length(trim(name)) > 0), kind text not null check (kind in ('income','expense')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), unique (name, kind));

create table transactions (
  id uuid primary key, kind text not null check (kind in ('income','expense','transfer')),
  amount numeric(18,0) not null check (amount > 0), date date not null,
  account_id uuid not null references accounts(id), to_account_id uuid references accounts(id),
  category text, note text, deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  check ((kind = 'transfer') = (to_account_id is not null)),
  check (to_account_id is distinct from account_id));
create index on transactions (date desc);
create index on transactions (account_id, date);
create index on transactions (to_account_id, date);

create function touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at = now(); return new; end $$;

do $$ declare t text; begin
  foreach t in array array['accounts','categories','transactions'] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update, delete on %I to authenticated', t);
    execute format('create policy owner_all on %I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
    execute format('create trigger touch before update on %I for each row execute function touch()', t);
  end loop;
end $$;
-- L'historique est conservé : une opération se « supprime » en la marquant (deleted_at), un compte s'archive.
revoke delete on transactions, accounts from authenticated;

-- Restauration atomique : tout réussit ou rien. Rien n'est effacé.
create function restore_backup(payload jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare t text; cols text;
begin
  if not public.is_owner() then raise exception 'non autorisé'; end if;
  insert into public.categories select * from jsonb_populate_recordset(null::public.categories, coalesce(payload -> 'categories', '[]'::jsonb)) on conflict do nothing;
  foreach t in array array['accounts','transactions'] loop
    select string_agg(format('%I = excluded.%I', column_name, column_name), ', ') into cols
      from information_schema.columns where table_schema = 'public' and table_name = t and column_name <> 'id';
    execute format('insert into public.%I select * from jsonb_populate_recordset(null::public.%I, $1) on conflict (id) do update set %s', t, t, cols)
      using coalesce(payload -> t, '[]'::jsonb);
  end loop;
end $$;
revoke all on function restore_backup(jsonb) from public, anon;
grant execute on function restore_backup(jsonb) to authenticated;
revoke all on function is_owner() from public, anon;
grant execute on function is_owner() to authenticated;

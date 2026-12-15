create table if not exists public.finance_members (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table if not exists public.lancamentos (
  id text primary key,
  descricao text not null check (char_length(btrim(descricao)) between 1 and 80),
  valor numeric(12, 2) not null check (valor > 0),
  tipo text not null check (tipo in ('receita', 'despesa')),
  categoria text not null default 'Outros',
  periodicidade text not null default 'variavel'
    check (periodicidade in ('fixo', 'variavel')),
  data date not null
);

alter table public.finance_members enable row level security;
alter table public.lancamentos enable row level security;

create or replace function public.is_finance_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.finance_members
    where user_id = auth.uid()
  );
$$;

revoke all on function public.is_finance_member() from public, anon;
grant execute on function public.is_finance_member() to authenticated;

revoke all on table public.finance_members, public.lancamentos from anon, authenticated;
grant select on table public.finance_members to authenticated;
grant select, insert, update, delete on table public.lancamentos to authenticated;

drop policy if exists "members can read own membership" on public.finance_members;
create policy "members can read own membership"
  on public.finance_members for select to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "authorized users can read shared transactions" on public.lancamentos;
create policy "authorized users can read shared transactions"
  on public.lancamentos for select to authenticated
  using ((select public.is_finance_member()));

drop policy if exists "authorized users can add shared transactions" on public.lancamentos;
create policy "authorized users can add shared transactions"
  on public.lancamentos for insert to authenticated
  with check ((select public.is_finance_member()));

drop policy if exists "authorized users can edit shared transactions" on public.lancamentos;
create policy "authorized users can edit shared transactions"
  on public.lancamentos for update to authenticated
  using ((select public.is_finance_member()))
  with check ((select public.is_finance_member()));

drop policy if exists "authorized users can delete shared transactions" on public.lancamentos;
create policy "authorized users can delete shared transactions"
  on public.lancamentos for delete to authenticated
  using ((select public.is_finance_member()));

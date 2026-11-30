-- Billing identifiers and balances are server-owned. RLS alone limited which
-- row a user could edit, but still allowed them to grant themselves credits.
begin;
alter table public.profiles enable row level security;
alter table public.subscriptions enable row level security;
alter table public.stagings enable row level security;
revoke insert, update, delete on public.profiles from public, anon, authenticated;
revoke insert, update, delete on public.subscriptions from public, anon, authenticated;
revoke insert, update, delete on public.stagings from public, anon, authenticated;
grant select on public.profiles, public.subscriptions, public.stagings to authenticated;
grant all on public.profiles, public.subscriptions, public.stagings to service_role;

-- Legacy v1 credit mutation must not remain a publicly callable definer RPC.
do $$ begin
  if to_regprocedure('public.decrement_credits(uuid)') is not null then
    revoke all on function public.decrement_credits(uuid) from public, anon, authenticated;
    grant execute on function public.decrement_credits(uuid) to service_role;
  end if;
end $$;
commit;

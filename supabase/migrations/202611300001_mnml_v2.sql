-- Apply before deploying the v2 application. Existing balances and histories
-- are preserved. All mutations below are callable only by the server role.
begin;

create table if not exists public.staging_jobs (
  id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  room_type text not null,
  style text not null,
  prompt text not null,
  image_hash text not null,
  input_path text not null,
  key_hash text not null,
  remote_id text,
  status text not null default 'pending' check (status in ('pending','processing','succeeded','failed')),
  after_url text,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists staging_jobs_user_created on public.staging_jobs(user_id, created_at desc);
alter table public.staging_jobs enable row level security;
revoke all on public.staging_jobs from anon, authenticated;
grant all on public.staging_jobs to service_role;

create or replace function public.reserve_staging_job(
  p_id uuid, p_user_id uuid, p_room_type text, p_style text, p_prompt text,
  p_image_hash text, p_input_path text, p_key_hash text
) returns public.staging_jobs language plpgsql security definer set search_path = public as $$
declare j public.staging_jobs;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select * into j from staging_jobs where id = p_id;
  if found then
    if j.user_id <> p_user_id or j.image_hash <> p_image_hash or j.room_type <> p_room_type or j.style <> p_style then
      raise exception 'REQUEST_CONFLICT';
    end if;
    return j;
  end if;
  if not exists(select 1 from subscriptions where user_id = p_user_id and status = 'active') then
    raise exception 'SUBSCRIPTION_REQUIRED';
  end if;
  update profiles set credits_remaining = credits_remaining - 1
    where id = p_user_id and credits_remaining > 0;
  if not found then raise exception 'NO_CREDITS'; end if;
  insert into staging_jobs(id,user_id,room_type,style,prompt,image_hash,input_path,key_hash)
    values(p_id,p_user_id,p_room_type,p_style,p_prompt,p_image_hash,p_input_path,p_key_hash)
    returning * into j;
  return j;
end $$;

create or replace function public.finish_staging_job(p_id uuid, p_user_id uuid, p_after_url text, p_error text)
returns public.staging_jobs language plpgsql security definer set search_path = public as $$
declare j public.staging_jobs;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  select * into j from staging_jobs where id = p_id and user_id = p_user_id for update;
  if not found then raise exception 'JOB_NOT_FOUND'; end if;
  if j.status in ('succeeded','failed') then return j; end if;
  if p_after_url is not null then
    insert into stagings(user_id,before_url,after_url,room_type,style)
      values(p_user_id, '/api/staging-image?path=' || j.input_path,p_after_url,j.room_type,j.style);
    update staging_jobs set status='succeeded',after_url=p_after_url where id=p_id returning * into j;
  else
    update profiles set credits_remaining=credits_remaining+1 where id=p_user_id;
    update staging_jobs set status='failed',error=p_error where id=p_id returning * into j;
  end if;
  return j;
end $$;

-- Unique billing period prevents webhook retries and checkout/invoice event
-- reordering from replenishing a balance twice after it has been spent.
create table if not exists public.subscription_credit_grants (
  subscription_id text not null,
  period_end timestamptz not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  credits integer not null check (credits > 0),
  pricing_version text not null,
  primary key(subscription_id, period_end)
);
alter table public.subscription_credit_grants enable row level security;
revoke all on public.subscription_credit_grants from anon, authenticated;
grant all on public.subscription_credit_grants to service_role;

-- Mark the current legacy period as already granted without changing balances.
-- This prevents a replayed pre-migration payment event from refilling credits.
insert into public.subscription_credit_grants(subscription_id,period_end,user_id,credits,pricing_version)
select stripe_subscription_id,current_period_end,user_id,
  case plan when 'base' then 25 when 'pro' then 75 when 'business' then 300 end,'legacy'
from public.subscriptions
where status='active' and current_period_end is not null and stripe_subscription_id is not null
  and plan in ('base','pro','business')
on conflict do nothing;

create or replace function public.grant_subscription_credits(
  p_user_id uuid, p_subscription_id text, p_customer_id text, p_plan text,
  p_credits integer, p_period_end timestamptz, p_version text
) returns void language plpgsql security definer set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 0));
  if p_credits <= 0 or p_period_end is null then raise exception 'INVALID_GRANT'; end if;
  -- A delayed old invoice must never replace a newer period's allowance.
  if exists(select 1 from subscription_credit_grants where subscription_id=p_subscription_id and period_end >= p_period_end) then return; end if;
  insert into subscription_credit_grants values(p_subscription_id,p_period_end,p_user_id,p_credits,p_version)
    on conflict do nothing;
  if not found then return; end if;
  insert into subscriptions(user_id,plan,billing,status,stripe_subscription_id,stripe_customer_id,current_period_end)
    values(p_user_id,p_plan,'monthly','active',p_subscription_id,p_customer_id,p_period_end)
    on conflict(stripe_subscription_id) do update set
      plan=excluded.plan,status=excluded.status,current_period_end=excluded.current_period_end;
  update profiles set credits_remaining=p_credits,stripe_customer_id=p_customer_id where id=p_user_id;
  if not found then raise exception 'PROFILE_NOT_FOUND'; end if;
end $$;

revoke all on function public.reserve_staging_job(uuid,uuid,text,text,text,text,text,text) from public, anon, authenticated;
revoke all on function public.finish_staging_job(uuid,uuid,text,text) from public, anon, authenticated;
revoke all on function public.grant_subscription_credits(uuid,text,text,text,integer,timestamptz,text) from public, anon, authenticated;
grant execute on function public.reserve_staging_job(uuid,uuid,text,text,text,text,text,text) to service_role;
grant execute on function public.finish_staging_job(uuid,uuid,text,text) to service_role;
grant execute on function public.grant_subscription_credits(uuid,text,text,text,integer,timestamptz,text) to service_role;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('staging-images','staging-images',false,41943040,array['image/jpeg','image/png','image/webp'])
 on conflict(id) do nothing;
commit;

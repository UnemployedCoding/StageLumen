import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';

test('migration protects credits, histories, webhook replays and private storage', async () => {
  const db=new PGlite();
  const user='11111111-1111-4111-8111-111111111111';
  const other='22222222-2222-4222-8222-222222222222';
  const job='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  const next='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  try {
    await db.exec(`create role anon; create role authenticated; create role service_role;
      create schema auth; create schema storage;
      create table auth.users(id uuid primary key);
      create table profiles(id uuid primary key,credits_remaining integer,stripe_customer_id text);
      create table subscriptions(id serial primary key,user_id uuid,plan text,billing text,status text,stripe_subscription_id text unique,stripe_customer_id text,current_period_end timestamptz);
      create table stagings(id serial primary key,user_id uuid,before_url text,after_url text,room_type text,style text);
      create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
      insert into auth.users values('${user}'),('${other}');
      insert into profiles values('${user}',1,'cus_1'),('${other}',0,null);
      insert into subscriptions(user_id,plan,billing,status,stripe_subscription_id,current_period_end)
        values('${user}','pro','monthly','active','sub_1','2026-12-01T00:00:00Z');`);
    const sql=await fs.readFile(new URL('../supabase/migrations/202611300001_mnml_v2.sql',import.meta.url),'utf8');
    await db.exec(sql);
    await db.exec(sql); // safe to reapply without changing existing balances
    const protections=await fs.readFile(new URL('../supabase/migrations/202611300002_protect_billing_balances.sql',import.meta.url),'utf8');
    await db.exec('grant all on profiles, subscriptions, stagings to authenticated, anon;');
    await db.exec(protections);
    await db.exec(protections);
    assert.equal((await db.query("select has_table_privilege('authenticated','public.profiles','UPDATE') allowed")).rows[0].allowed,false);
    assert.equal((await db.query("select has_table_privilege('authenticated','public.profiles','SELECT') allowed")).rows[0].allowed,true);
    assert.equal((await db.query("select has_table_privilege('authenticated','public.stagings','INSERT') allowed")).rows[0].allowed,false);
    const balance=async()=> (await db.query('select credits_remaining from profiles where id=$1',[user])).rows[0].credits_remaining;
    const reserve=id=>db.query('select * from reserve_staging_job($1,$2,$3,$4,$5,$6,$7,$8)',[id,user,'living_room','modern','brief','image-hash',`${user}/${id}/before.jpg`,'key-hash']);
    const complete=(id,url,error)=>db.query('select * from finish_staging_job($1,$2,$3,$4)',[id,user,url,error]);
    const grant=(period,credits=35)=>db.query('select grant_subscription_credits($1,$2,$3,$4,$5,$6,$7)',[user,'sub_1','cus_1','pro',credits,period,'2026-11-30']);
    assert.equal(await balance(),1);
    await grant('2026-12-01T00:00:00Z',75); // seeded old period: no reset
    assert.equal(await balance(),1);
    await Promise.all([reserve(job),reserve(job)]);
    assert.equal(await balance(),0);
    await assert.rejects(reserve(next),/NO_CREDITS/);
    await assert.rejects(db.query('select * from reserve_staging_job($1,$2,$3,$4,$5,$6,$7,$8)',[job,other,'living_room','modern','brief','image-hash','x','key']),/REQUEST_CONFLICT/);
    await complete(job,null,'provider failed');
    await complete(job,null,'duplicate failure');
    assert.equal(await balance(),1);
    await reserve(next);
    await Promise.all([complete(next,'/api/staging-image?path=stored',null),complete(next,'/api/staging-image?path=stored',null)]);
    assert.equal(await balance(),0);
    assert.equal((await db.query('select count(*)::integer n from stagings')).rows[0].n,1);
    await complete(next,null,'late error'); // terminal success cannot refund
    assert.equal(await balance(),0);
    await grant('2027-01-01T00:00:00Z');
    assert.equal(await balance(),35);
    await db.query('update profiles set credits_remaining=30 where id=$1',[user]);
    await grant('2027-01-01T00:00:00Z');
    await grant('2026-12-01T00:00:00Z',75);
    assert.equal(await balance(),30);
    assert.equal((await db.query("select public from storage.buckets where id='staging-images'")).rows[0].public,false);
    assert.equal((await db.query("select has_function_privilege('authenticated','public.finish_staging_job(uuid,uuid,text,text)','EXECUTE') allowed")).rows[0].allowed,false);
    assert.equal((await db.query("select has_function_privilege('authenticated','public.grant_subscription_credits(uuid,text,text,text,integer,timestamptz,text)','EXECUTE') allowed")).rows[0].allowed,false);
  } finally {await db.close();}
});

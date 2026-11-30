// Read-only checks. Never prints API keys, customer records or signed URLs.
import 'dotenv/config';
import dotenv from 'dotenv';
import {createClient} from '@supabase/supabase-js';
dotenv.config({path:'.env.local',quiet:true});
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false}});
let ready=true;
for(const table of ['staging_jobs','subscription_credit_grants']) {
 // GET exposes missing-table errors reliably; HEAD can suppress their bodies.
 const {error}=await db.from(table).select('*').limit(0);
 console.log(`${table}: ${error ? 'migration not available ('+(error.code||'connection error')+')' : 'available'}`);
 if(error)ready=false;
}
const {data:buckets,error:bucketError}=await db.storage.listBuckets();
const bucket=buckets?.find(b=>b.id==='staging-images');
console.log('private image bucket:',bucketError?'could not check':bucket ? (bucket.public?'INCORRECTLY PUBLIC':'ready'):'not created');
if(bucketError || !bucket || bucket.public)ready=false;
const keys=(process.env.MNML_API_KEYS||process.env.MNML_API_KEY||'').split(',').map(k=>k.trim()).filter(Boolean);
let accepted=0, funded=0, fastAvailable=0, rejected=0, unavailable=0;
for(const key of keys) {
 try {
  const response=await fetch('https://api.mnml.ai/v2/account',{headers:{Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(12000)});
  const json=await response.json();
  if(response.ok && json.success && json.data) {accepted++;if(Number(json.data.balance_usd)>=0.099)funded++;}
  else rejected++;
  if(response.ok){const engines=await fetch('https://api.mnml.ai/v2/engines',{headers:{Authorization:`Bearer ${key}`},signal:AbortSignal.timeout(12000)});const catalog=await engines.json();if(catalog.data?.engines?.some(e=>e.id==='v4.5-fast'&&e.available))fastAvailable++;}
 } catch {unavailable++;}
}
console.log('MNML v2 account checks:',{configured:keys.length,accepted,fundedForOneRender:funded,fastAvailable,rejected,unavailable});
if(!keys.length || funded!==keys.length || fastAvailable!==keys.length)ready=false;
console.log('Ready for deployment:',ready);
process.exitCode=ready?0:1;

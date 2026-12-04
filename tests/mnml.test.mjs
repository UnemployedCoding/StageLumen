import test from 'node:test';
import assert from 'node:assert/strict';
import { MNML_ENGINE, MnmlError, outputImageUrl, readRender, stagingPrompt, startRender } from '../src/lib/mnml.ts';

assert.equal(MNML_ENGINE, 'v4.6-ultra');

test('v2 submits one paid render with a stable idempotency key and supported controls', async t => {
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    assert.equal(url, 'https://api.mnml.ai/v2/renders');
    assert.equal(init.headers['Idempotency-Key'], 'request-123');
    assert.equal(init.headers.Authorization, 'Bearer test-key');
    assert.equal(init.body.get('engine'), MNML_ENGINE);
    assert.equal(init.body.get('mode'), 'interior');
    assert.equal(init.body.get('aspect_ratio'), 'auto');
    assert.equal(init.body.get('count'), '1');
    assert.deepEqual(JSON.parse(init.body.get('settings')), {renderStyle:'raw'});
    assert.equal(init.body.has('expert_name'), false);
    assert.equal(init.body.has('geometry'), false);
    return Response.json({success:true,data:{id:'10482',status:'queued'}}, {status:202});
  });
  assert.equal(await startRender('test-key','request-123',new Blob(['photo']),stagingPrompt('living_room','coastal'),false),'10482');
});
test('outdoor requests use the landscape mode', async t => {
  t.mock.method(globalThis,'fetch',async (_, init) => {
    assert.equal(init.body.get('mode'),'landscape');
    return Response.json({success:true,data:{id:42}},{status:202});
  });
  assert.equal(await startRender('test','id',new Blob(['photo']),'brief',true),'42');
});
test('polls the v2 job envelope without caching', async t => {
  t.mock.method(globalThis,'fetch',async (url,init) => {
    assert.equal(url,'https://api.mnml.ai/v2/jobs/10482');
    assert.equal(init.cache,'no-store');
    return Response.json({success:true,data:{id:'10482',status:'failed',error:{code:'NO_CHANGE'}}});
  });
  assert.equal((await readRender('key','10482')).status,'failed');
});
test('provider rejection preserves HTTP status and does not leak credentials/messages', async t => {
  t.mock.method(globalThis,'fetch',async () => Response.json({success:false,error:{message:'sensitive-provider-details'}},{status:402}));
  await assert.rejects(readRender('secret','10482'),error => error instanceof MnmlError && error.status===402 && !error.message.includes('sensitive'));
});
test('malformed provider responses do not masquerade as completed renders', async t => {
  t.mock.method(globalThis,'fetch',async () => Response.json({success:true,data:{status:'unknown'}}));
  await assert.rejects(readRender('key','10482'),/Unknown/);
  await assert.rejects(startRender('key','id',new Blob(['photo']),'brief',false),/missing a job ID/);
});
test('only provider image files can be downloaded, never arbitrary output URLs', () => {
  const job=url=>({id:'1',status:'succeeded',outputs:[{media:'image',url,expires_at:'2026-12-01'}]});
  assert.equal(outputImageUrl(job('https://api.mnml.ai/v2/files/1?sig=abc')),'https://api.mnml.ai/v2/files/1?sig=abc');
  for(const url of ['http://api.mnml.ai/v2/files/1','https://localhost/internal','https://api.mnml.ai.evil.test/v2/files/1','https://api.mnml.ai/v1/status/1']) {
    assert.throws(()=>outputImageUrl(job(url)));
  }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler, { countVisit, validSessionId } from '../api/visits.js';
const id='e2db5ea7-6554-4e2a-908d-805726b46200';
test('accepts proper random session IDs only',()=>{
  assert.equal(validSessionId(id),true);
  for(const invalid of [null,'', 'abc', '../x','a'.repeat(200)]) assert.equal(validSessionId(invalid),false);
});
test('atomic Redis script increments once and keeps token server-side', async()=>{
 let total=0; const sessions=new Set();
 const fetcher=async (endpoint, options)=>{
   const [command,script,numKeys,key,session,rate,ttl,window,limit]=JSON.parse(options.body);
   assert.equal(command,'EVAL'); assert.equal(numKeys,'3'); assert.equal(ttl,'86400'); assert.equal(window,'60'); assert.equal(limit,'30');
   assert.match(rate,/^portfolio:visits:v1:rate:[a-f0-9]{64}$/); assert.ok(!rate.includes('192.0.2.1'));
   assert.match(script,/SET.*NX.*EX/); assert.match(script,/INCR/);
   assert.equal(key,'portfolio:visits:v1');
   if(!sessions.has(session)){sessions.add(session);total++}
   return {ok:true,json:async()=>({result:total})};
 };
 const options={url:'https://example.redis.test',token:'example-test-secret',clientIp:'192.0.2.1',fetcher};
 assert.equal(await countVisit(id,options),1);
 assert.equal(await countVisit(id,options),1);
 assert.equal(await countVisit('9cac9308-97c6-41de-a9a8-978c11ba84fd',options),2);
});
test('missing storage and invalid counter results fail closed',async()=>{
 await assert.rejects(countVisit(id,{}),/not configured/);
 await assert.rejects(countVisit(id,{url:'https://example.redis.test',token:'x',clientIp:'192.0.2.1',fetcher:async()=>({ok:true,json:async()=>({result:'2'})})}),/Invalid counter result/);
});
test('wrong method and cross-origin requests cannot count',async()=>{
 let status;const res={setHeader(){},status(n){status=n;return this},json(){}};
 await handler({method:'GET',headers:{}},res);assert.equal(status,405);
 await handler({method:'POST',headers:{origin:'https://another.example',host:'portfolio.example'},body:{sessionId:id}},res);assert.equal(status,403);
 await handler({method:'POST',headers:{origin:'https://portfolio.example',host:'portfolio.example'},body:{sessionId:'bad'}},res);assert.equal(status,400);
});

test('rate limit result is recognized without counting an invalid request', async()=>{
 const options={url:'https://example.redis.test',token:'test',clientIp:'192.0.2.1',fetcher:async()=>({ok:true,json:async()=>({result:-1})})};
 assert.equal(await countVisit(id,options),-1);
 await assert.rejects(countVisit(id,{...options,clientIp:'not an ip'}),/address unavailable/);
});

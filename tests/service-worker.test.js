const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','sw.js'),'utf8');
const scope='https://example.test/Blind/';
function worker({network,match=async()=>undefined,put=async()=>{},openError=false}){
 const handlers={};
 const cache={match,put};
 vm.runInNewContext(source,{
  URL,Request,Response,location:{origin:new URL(scope).origin},
  self:{registration:{scope},addEventListener:(name,fn)=>{handlers[name]=fn}},
  caches:{open:async()=>{if(openError)throw Error('storage unavailable');return cache}},
  fetch:network
 });
 return (url=scope+'index.html',mode='navigate',method='GET')=>{
  let result;
  handlers.fetch({request:{url,mode,method},respondWith:p=>{result=p}});
  return result;
 };
}
test('successful network response survives a failed cache write',async()=>{
 const online=new Response('fresh');
 const run=worker({network:async()=>online,put:async()=>{throw Error('quota')}});
 assert.equal(await run(),online);
});
test('successful network response survives unavailable cache storage',async()=>{
 const online=new Response('fresh');
 assert.equal(await worker({network:async()=>online,openError:true})(),online);
});
test('server outage falls back to cached application shell',async()=>{
 const cached=new Response('offline');
 const run=worker({network:async()=>new Response('unavailable',{status:503}),match:async key=>key==='./index.html'?cached:undefined});
 assert.equal(await run(scope+'?launch=1'),cached);
});
test('server outage falls back to the same cached asset only',async()=>{
 const cached=new Response('cached script');
 const url=scope+'sampler.js';
 const run=worker({network:async()=>new Response('unavailable',{status:503}),match:async key=>key.url===url?cached:undefined});
 assert.equal(await run(url,'cors'),cached);
});
test('uncached 503 and genuine 404 remain network responses',async()=>{
 for(const status of [503,404]){
  const online=new Response('error',{status});
  const run=worker({network:async()=>online,match:async()=>status===404?new Response('cached'):undefined});
  assert.equal(await run(),online);
 }
});
test('network exception falls back to cache; unavailable storage returns network error',async()=>{
 const network=async()=>{throw Error('offline')};
 const cached=new Response('offline');
 assert.equal(await worker({network,match:async()=>cached})(),cached);
 assert.equal((await worker({network,openError:true})()).type,'error');
});
test('unrelated, cross-origin and non-GET requests are not intercepted',()=>{
 const run=worker({network:async()=>new Response('fresh')});
 assert.equal(run(scope+'other.js','cors'),undefined);
 assert.equal(run('https://elsewhere.test/index.html'),undefined);
 assert.equal(run(scope+'index.html','navigate','POST'),undefined);
});

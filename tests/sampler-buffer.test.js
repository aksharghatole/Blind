const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRgba}=require('../sampler.js');
test('reject truncated and absent pixel buffers',()=>{
  for(const data of [null,undefined,new Uint8ClampedArray([10,20,30,255,40]),new Uint8ClampedArray([10,20,30])]) assert.equal(analyzeRgba(data),null);
  assert.deepEqual(analyzeRgba(new Uint8ClampedArray([10,20,30,255])).rgb,[10,20,30]);
});

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRgba}=require('../sampler.js');

test('sampling ignores transparent pixels and weights partial alpha',()=>{
  const result=analyzeRgba(Uint8ClampedArray.from([100,80,60,255,200,160,120,128,255,255,255,0]));
  const weight=128/255;
  const expected=[100,80,60].map((v,i)=>(v+[200,160,120][i]*weight)/(1+weight));
  result.rgb.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<1e-9));
  assert.equal(analyzeRgba(Uint8ClampedArray.from([255,255,255,0])),null);
});
test('large uniform and mixed samples retain quality flags',()=>{
  const pixels=new Uint8ClampedArray(31*31*4);
  for(let i=0;i<pixels.length;i+=4)pixels.set([90,110,130,255],i);
  assert.deepEqual(analyzeRgba(pixels),{rgb:[90,110,130],deviation:0,coverage:1,warnings:[]});
  for(let i=0;i<pixels.length;i+=8)pixels.set([255,255,255,255],i);
  const mixed=analyzeRgba(pixels);
  assert.ok(mixed.warnings.some(w=>w.includes('Mixed colours')));
  assert.ok(mixed.warnings.some(w=>w.includes('Highlights are clipped')));
});

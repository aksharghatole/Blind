const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRgba}=require('../sampler.js');
const px=(r,g,b,a=255)=>[r,g,b,a];

test('uniform opaque colour keeps the existing raw RGB value without a warning',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([...px(90,120,150),...px(90,120,150)]));
 assert.deepEqual(result.rgb,[90,120,150]);assert.deepEqual(result.warnings,[]);
});

test('transparent pixels do not affect the sample',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([...px(80,100,120),...px(255,255,255,0)]));
 assert.deepEqual(result.rgb,[80,100,120]);assert.deepEqual(result.warnings,[]);
});

test('mixed regions produce a descriptive warning',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([...px(20,20,20),...px(220,220,220)]));
 assert.ok(result.warnings.some(w=>w.includes('Mixed colours')));
});

test('very dark samples produce a lighting warning',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([...px(10,12,8),...px(15,10,12)]));
 assert.ok(result.warnings.some(w=>w.includes('very dark')));
});

test('clipped highlights produce a glare warning',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([...px(255,255,255),...px(252,250,255)]));
 assert.ok(result.warnings.some(w=>w.includes('clipped')));
});

test('an entirely transparent area has no colour estimate',()=>{
 assert.equal(analyzeRgba(Uint8ClampedArray.from([...px(0,0,0,0),...px(255,255,255,0)])),null);
});

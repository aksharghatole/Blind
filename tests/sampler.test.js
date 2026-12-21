const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRgba,createStabilityGate,createSourceGuard}=require('../sampler.js');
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

test('stable reading gate accepts only after three similar samples',()=>{
 const gate=createStabilityGate(3,18);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([95,117,152]),false);
 assert.equal(gate.push([98,115,148]),true);
});

test('slow colour drift cannot pass by staying close only to the previous sample',()=>{
 const gate=createStabilityGate(3,18);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([105,120,150]),false);
 assert.equal(gate.push([120,120,150]),false);
 assert.equal(gate.push([121,120,150]),false);
 assert.equal(gate.push([122,120,150]),true);
});

test('a changing colour restarts the stability window',()=>{
 const gate=createStabilityGate(3,18);
 gate.push([90,120,150]);gate.push([92,118,149]);
 assert.equal(gate.push([130,120,150]),false);
 assert.equal(gate.push([131,121,150]),false);
 assert.equal(gate.push([132,122,151]),true);
});

test('reset clears a pending stable reading and invalid values are rejected',()=>{
 const gate=createStabilityGate();
 gate.push([90,120,150]);gate.reset();
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([NaN,120,150]),false);
});


test('an incomplete RGB array invalidates the current stability streak',()=>{
 const gate=createStabilityGate(2,18);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([90,,150]),false);
 assert.equal(gate.push(Array(3)),false);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([90,120,150]),true);
});


test('malformed channel values cannot produce a colour estimate',()=>{
 for(const value of [[90,,150,255],[90,NaN,150,255],[90,120,256,255],[90,120,150,-1],[90,120,150,1.5]])assert.equal(analyzeRgba(value),null);
 assert.deepEqual(analyzeRgba([90,120,150,255]).rgb,[90,120,150]);
});


test('source guard invalidates previous camera and photo sessions on every transition',()=>{
 const guard=createSourceGuard();
 const camera=guard.begin();
 assert.equal(guard.isCurrent(camera),true);
 const photo=guard.begin();
 assert.equal(guard.isCurrent(camera),false);
 assert.equal(guard.isCurrent(photo),true);
 const ended=guard.invalidate();
 assert.equal(guard.isCurrent(photo),false);
 assert.equal(guard.isCurrent(ended),true);
 const replacement=guard.begin();
 assert.equal(guard.isCurrent(ended),false);
 assert.equal(guard.isCurrent(replacement),true);
});

test('source guard ignores unknown and malformed generation tokens',()=>{
 const guard=createSourceGuard();
 assert.equal(guard.isCurrent(0),false);
 assert.equal(guard.isCurrent('1'),false);
 assert.equal(guard.isCurrent(NaN),false);
});

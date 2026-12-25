const test=require('node:test');
const assert=require('node:assert/strict');
const {analyzeRgba,createStabilityGate,createSourceGuard,calibrateNeutralReference,applyNeutralCalibration}=require('../sampler.js');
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

test('stability gate rejects oversized windows to keep memory bounded',()=>{
 assert.throws(()=>createStabilityGate(11,18),/between 2 and 10/);
 assert.throws(()=>createStabilityGate(1,18),/between 2 and 10/);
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

test('detached push and reset methods preserve their stability gate',()=>{
 const gate=createStabilityGate(2,18);
 const {push,reset}=gate;
 assert.equal(push([90,120,150]),false);
 assert.equal(push([92,119,151]),true);
 reset();
 assert.equal(push([90,120,150]),false);
 assert.equal(push([92,119,151]),true);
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

test('neutral reference calibration accepts a bounded matte grey reference',()=>{
 const calibration=calibrateNeutralReference([120,128,124],128);
 assert.ok(calibration);
 assert.deepEqual(calibration.reference,[120,128,124]);
 assert.deepEqual(applyNeutralCalibration([100,80,60],calibration),[107,80,62]);
});

test('neutral reference calibration rejects coloured, dark and clipped references',()=>{
 assert.equal(calibrateNeutralReference([120,160,120],128),null);
 assert.equal(calibrateNeutralReference([20,22,21],128),null);
 assert.equal(calibrateNeutralReference([250,250,250],128),null);
});

test('neutral reference calibration bounds correction gains and target range',()=>{
 assert.equal(calibrateNeutralReference([100,100,100],128),null);
 assert.equal(calibrateNeutralReference([128,128,128],255),null);
 assert.equal(calibrateNeutralReference([128,128,128],128).gains.every(g=>g>=.8&&g<=1.25),true);
});

test('calibration returns a new estimate without mutating raw RGB values',()=>{
 const raw=[80,100,120],calibration=calibrateNeutralReference([120,128,124],128);
 const adjusted=applyNeutralCalibration(raw,calibration);
 assert.deepEqual(raw,[80,100,120]);
 assert.notDeepEqual(adjusted,raw);
});

test('malformed calibration and sample inputs are rejected',()=>{
 assert.equal(applyNeutralCalibration([1,2],{gains:[1,1,1]}),null);
 assert.equal(applyNeutralCalibration([1,2,3],null),null);
 assert.equal(applyNeutralCalibration([1,2,3],{gains:[1,NaN,1]}),null);
});

test('neutral calibration enforces the documented neutral and gain boundaries',()=>{
 assert.ok(calibrateNeutralReference([120,144,132],128));
 assert.equal(calibrateNeutralReference([120,145,132],128),null);
 assert.ok(calibrateNeutralReference([100,100,100],128)===null);
 assert.ok(calibrateNeutralReference([196,196,196],160));
 assert.equal(calibrateNeutralReference([34,34,34],128),null);
 assert.equal(calibrateNeutralReference([246,246,246],128),null);
 assert.ok(calibrateNeutralReference([160,160,160],128));
 assert.equal(calibrateNeutralReference([100,100,100],80),null);
});

test('alpha-weighted sampling ignores transparent colour data and weights partial pixels',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([
  ...px(200,100,50,255),
  ...px(0,0,0,0),
  ...px(100,50,25,128)
 ]));
 assert.ok(result);
 const expected=[(200+100*128/255)/(1+128/255),(100+50*128/255)/(1+128/255),(50+25*128/255)/(1+128/255)];
 result.rgb.forEach((value,index)=>assert.ok(Math.abs(value-expected[index])<1e-9));
});

test('stable reading gate stays ready across a rolling window of steady frames',()=>{
 const gate=createStabilityGate(3,18);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([92,119,151]),false);
 assert.equal(gate.push([94,118,152]),true);
 assert.equal(gate.push([95,118,151]),true);
 assert.equal(gate.push([96,117,152]),true);
 assert.equal(gate.push([140,117,152]),false);
 assert.equal(gate.push([141,118,152]),false);
 assert.equal(gate.push([142,119,153]),true);
});

test('stability gate supports the full ten-sample bound and rolls without growing',()=>{
 const gate=createStabilityGate(10,18);
 for(let i=0;i<9;i++)assert.equal(gate.push([90+i,120,150]),false);
 assert.equal(gate.push([99,120,150]),true);
 assert.equal(gate.push([100,120,150]),true);
});


test('stability gate measures combined RGB movement, not independent channel limits',()=>{
 const gate=createStabilityGate(3,18);
 assert.equal(gate.push([90,120,150]),false);
 assert.equal(gate.push([90,120,150]),false);
 // Each channel moves by less than 18, but the combined RGB distance exceeds 18.
 assert.equal(gate.push([101,131,161]),false);
 assert.equal(gate.push([101,131,161]),false);
 assert.equal(gate.push([102,130,160]),true);
});


test('mostly transparent regions warn when the estimate is based on too little visible image area',()=>{
 const pixels=[...px(90,120,150),...Array.from({length:9},()=>px(255,0,0,0)).flat()];
 const result=analyzeRgba(Uint8ClampedArray.from(pixels));
 assert.ok(result);
 assert.equal(result.coverage,.1);
 assert.ok(result.warnings.some(w=>w.includes('mostly transparent')));
});

test('half-visible sampling regions remain usable without a transparency warning',()=>{
 const result=analyzeRgba(Uint8ClampedArray.from([...px(90,120,150),...px(255,0,0,0)]));
 assert.equal(result.coverage,.5);
 assert.equal(result.warnings.some(w=>w.includes('transparent')),false);
});

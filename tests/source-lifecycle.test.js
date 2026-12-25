'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const html = fs.readFileSync(require('node:path').join(__dirname, '../index.html'), 'utf8');
const sampleQuality = require('../sampler.js');

// Execute the actual inline app in a minimal deterministic DOM. Camera, photo, canvas
// pixels and speech are synthetic; this is not a physical-device test.
function fixture(){
 const ids=new Map(), speech=[], stopped=[], frames=[],photoResolvers=[],drawnImages=[];
 let pixels=new Uint8ClampedArray([180,70,80,255]), resolveCamera, rejectCamera;const trackListeners={};
 const context2d={clearRect(){},fillRect(){},drawImage(image){drawnImages.push(image)},getImageData(){return {data:pixels}}};
 function element(){
  return {textContent:'',value:'',style:{},hidden:false,checked:false,children:[],
   append(...children){this.children.push(...children)},replaceChildren(...children){this.children=children},
   setAttribute(){}, addEventListener(){},getContext(){return context2d},focus(){},click(){return this.onclick?.()},
   getBoundingClientRect(){return {width:100,height:100,left:0,top:0}},width:100,height:100};
 }
 function get(id){if(!ids.has(id))ids.set(id,element());return ids.get(id)}
 Object.assign(get('video'),{videoWidth:100,videoHeight:100,readyState:2,play:async()=>{},pause(){}});
 get('sample').value='1';get('rate').value='500';get('contrastFg').value='#000000';
 get('contrastBg').value='#FFFFFF';get('contrastTarget').value='4.5';
 const document={getElementById:get,createElement:element,querySelectorAll:()=>[],addEventListener(){},hidden:false};
 const track={stop(){stopped.push(true)},addEventListener(type,fn){(trackListeners[type]??=[]).push(fn)},getCapabilities:()=>({})};
 const stream={getTracks:()=>[track],getVideoTracks:()=>[track]};
 const native={speak(t){speech.push(t)},stopSpeech(){speech.push('cancelled')}};
 const ctx=vm.createContext({document,navigator:{mediaDevices:{getUserMedia:()=>new Promise((resolve,reject)=>{resolveCamera=resolve;rejectCamera=reject})}},
  window:{addEventListener(){},BlindNative:native},BlindNative:native,BlindSampleQuality:sampleQuality,
  localStorage:{getItem:()=>null,setItem(){}},ResizeObserver:class{observe(){}},requestAnimationFrame(fn){frames.push(fn);return frames.length},
  cancelAnimationFrame(){},devicePixelRatio:1,URL:{createObjectURL:()=> 'blob:photo',revokeObjectURL(){}},
  Image:class{constructor(){this.naturalWidth=this.naturalHeight=100;this.id=photoResolvers.length+1}decode(){return new Promise(r=>photoResolvers.push(r))}},
  console,Date
 });
 for(const match of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)){
  if(match[1].includes('serviceWorker.register'))continue;
  vm.runInContext(match[1],ctx);
 }
 return {get,speech,stopped,frames,ctx,setPixels:v=>pixels=new Uint8ClampedArray(v),
  track,endCamera:()=>{for(const fn of trackListeners.ended||[])fn()},resolveCamera:()=>resolveCamera(stream),denyCamera:()=>rejectCamera(Object.assign(Error('denied'),{name:'NotAllowedError'})),
  resolvePhoto:(index=0)=>photoResolvers[index]?.(),drawnImages,run:s=>vm.runInContext(s,ctx)};
}
test('camera permission denial clears previous readings and blocks speech and garment capture',async()=>{
 const f=fixture();
 f.get('manualHex').value='#112233';f.get('lookup').onclick();
 assert.equal(f.get('hex').textContent,'#112233');
 f.get('setGarmentA').onclick();
 const oldGarment=f.get('garmentALabel').textContent;
 const request=f.get('camera').onclick();
 assert.equal(f.get('hex').textContent,'—');
 assert.equal(f.get('assistOriginalLabel').textContent,'—');
 f.denyCamera();await request;
 const count=f.speech.length;
 f.get('speak').onclick();f.get('assistSpeak').onclick();f.get('setGarmentB').onclick();
 assert.equal(f.speech.length,count);
 assert.equal(f.get('garmentALabel').textContent,oldGarment);
 assert.equal(f.get('garmentBLabel').textContent,'Not selected');
});
test('manual lookup cancels pending camera and photo rather than being overwritten',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();
 f.get('manualHex').value='#123456';f.get('lookup').onclick();
 f.resolveCamera();await camera;
 assert.equal(f.stopped.length,1);
 assert.equal(f.get('hex').textContent,'#123456');
 assert.equal(f.run('mode'),'none');
 const photo=f.get('photo').onchange({target:{files:[{}]}});
 f.get('manualHex').value='#ABCDEF';f.get('lookup').onclick();
 f.resolvePhoto();await photo;
 assert.equal(f.get('hex').textContent,'#ABCDEF');
 assert.equal(f.run('mode'),'none');
});
test('transparent photo invalidates reading and same RGB later renders again',async()=>{
 const f=fixture();
 const photo=f.get('photo').onchange({target:{files:[{}]}});f.resolvePhoto();await photo;
 assert.equal(f.get('hex').textContent,'#B44650');
 f.setPixels([0,0,0,0]);f.get('center').onclick();
 assert.equal(f.get('hex').textContent,'—');
 assert.match(f.get('status').textContent,/Transparent/);
 const count=f.speech.length;f.get('speak').onclick();assert.equal(f.speech.length,count);
 f.setPixels([180,70,80,255]);f.get('center').onclick();
 assert.equal(f.get('hex').textContent,'#B44650');
 assert.equal(f.run('sampleValid'),true);
});
test('camera frame loss cannot freeze or sample prior source pixels',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);assert.equal(f.get('hex').textContent,'#B44650');
 f.get('video').readyState=1;f.frames.shift()(2000);
 assert.equal(f.get('hex').textContent,'—');
 assert.match(f.get('sampleQuality').textContent,/Waiting for a camera frame/);
 f.get('freeze').onclick();
 assert.equal(f.run('mode'),'camera');
 f.get('manualHex').value='#AABBCC';f.get('lookup').onclick();
 assert.equal(f.run('mode'),'none');
 assert.equal(f.get('hex').textContent,'#AABBCC');
 assert.equal(f.get('sampleQuality').textContent,'');
});
test('stop camera clears sample without clearing captured garment colours',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);
 f.get('setGarmentA').onclick();const garment=f.get('garmentALabel').textContent;
 await f.get('camera').onclick();
 assert.equal(f.get('hex').textContent,'—');
 assert.equal(f.get('garmentALabel').textContent,garment);
 assert.equal(f.stopped.length,1);
 f.get('setGarmentB').onclick();assert.equal(f.get('garmentBLabel').textContent,'Not selected');
});

test('unexpected camera track end clears the active sample and preserves captured garments',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);
 assert.equal(f.get('hex').textContent,'#B44650');
 f.get('setGarmentA').onclick();const garment=f.get('garmentALabel').textContent;
 f.endCamera();
 assert.equal(f.run('mode'),'none');
 assert.equal(f.get('hex').textContent,'—');
 assert.match(f.get('sampleQuality').textContent,/source ended/);
 assert.equal(f.get('garmentALabel').textContent,garment);
 assert.equal(f.get('camera').textContent,'Open camera');
});

test('direct centre sampling cannot reuse old camera pixels after frame loss',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;f.frames.shift()(1000);
 f.get('video').readyState=1;f.get('center').onclick();
 assert.equal(f.get('hex').textContent,'—');
 assert.equal(f.run('sampleValid'),false);
});
test('rolling stable frames keep an accepted announcement ready without a waiting warning',async()=>{
 const f=fixture();f.get('stableReading').checked=true;f.get('autoSpeak').checked=true;
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 for(const time of [1000,2000,3000])f.frames.shift()(time);
 assert.equal(f.get('hex').textContent,'#B44650');
 assert.notEqual(f.speech.at(-1),'cancelled');
 const count=f.speech.length;
 f.frames.shift()(4000);
 assert.equal(f.speech.length,count);
 assert.doesNotMatch(f.get('sampleQuality').textContent,/previous reading/);
});


test('late flashlight completion cannot modify a stopped camera or manual lookup',async()=>{
 const f=fixture();let resolveTorch,requests=0;
 f.track.getCapabilities=()=>({torch:true});f.track.applyConstraints=()=>{requests++;return new Promise(resolve=>resolveTorch=resolve)};
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 const pending=f.get('torch').onclick();assert.equal(f.get('torch').disabled,true);
 await f.get('torch').onclick();assert.equal(requests,1);
 f.get('manualHex').value='#123456';f.get('lookup').onclick();
 resolveTorch();await pending;
 assert.equal(f.get('torch').textContent,'Flashlight off');assert.equal(f.get('torch').disabled,false);
 assert.equal(f.get('torch').hidden,true);assert.equal(f.get('hex').textContent,'#123456');assert.equal(f.run('torchOn'),false);
});

test('neutral reference calibration is displayed separately and resets when the camera stops',async()=>{
 const f=fixture();f.setPixels([110,120,115,255]);
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;f.frames.shift()(1000);
 f.get('calibrateNeutral').onclick();
 assert.equal(f.get('calibrationResult').hidden,false);
 assert.equal(f.get('calibratedHex').textContent,'#808080');
 assert.equal(f.get('hex').textContent,'#6E7873');
 f.setPixels([80,90,100,255]);f.get('center').onclick();
 assert.equal(f.get('hex').textContent,'#505A64');
 assert.equal(f.get('calibratedHex').textContent,'#5D606F');
 await f.get('camera').onclick();
 assert.equal(f.get('calibrationResult').hidden,true);
 assert.equal(f.get('resetCalibration').disabled,true);
});

test('neutral reference calibration rejects a strongly coloured live sample',async()=>{
 const f=fixture();f.setPixels([180,70,80,255]);
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;f.frames.shift()(1000);
 f.get('calibrateNeutral').onclick();
 assert.equal(f.get('calibrationResult').hidden,true);
 assert.match(f.get('status').textContent,/Reference rejected/);
 await f.get('camera').onclick();
});


test('last accepted live colour remains valid and speakable while a replacement stabilizes',async()=>{
 const f=fixture();f.get('stableReading').checked=true;
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 for(const time of [1000,2000,3000])f.frames.shift()(time);
 assert.equal(f.run('sampleValid'),true);
 assert.equal(f.get('hex').textContent,'#B44650');
 const speechBefore=f.speech.length;
 // A distinctly different frame starts a fresh stability window but must not
 // invalidate the already accepted reading or make its manual speech action inert.
 f.setPixels([20,180,70,255]);f.frames.shift()(4000);
 assert.equal(f.get('hex').textContent,'#B44650');
 assert.equal(f.run('sampleValid'),true);
 assert.match(f.get('sampleQuality').textContent,/previous reading/);
 f.get('speak').onclick();
 assert.ok(f.speech.length>speechBefore);
 await f.get('camera').onclick();
});


test('resetting neutral calibration restores the raw reading immediately',async()=>{
 const f=fixture();f.setPixels([110,120,115,255]);
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;f.frames.shift()(1000);
 f.get('calibrateNeutral').onclick();
 assert.equal(f.get('calibratedHex').textContent,'#808080');
 assert.equal(f.get('hex').textContent,'#6E7873');
 f.get('resetCalibration').onclick();
 assert.equal(f.get('calibrationResult').hidden,true);
 assert.equal(f.get('resetCalibration').disabled,true);
 assert.equal(f.get('hex').textContent,'#6E7873');
 f.setPixels([80,90,100,255]);f.get('center').onclick();
 assert.equal(f.get('hex').textContent,'#505A64');
 assert.equal(f.get('calibrationResult').hidden,true);
 await f.get('camera').onclick();
});


test('live camera quality warning clears when lighting recovers',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);
 assert.equal(f.get('sampleQuality').textContent,'');
 f.setPixels([10,12,8,255]);
 f.frames.shift()(2000);
 assert.match(f.get('sampleQuality').textContent,/very dark/i);
 f.setPixels([120,130,140,255]);
 f.frames.shift()(3000);
 assert.equal(f.get('sampleQuality').textContent,'');
 assert.equal(f.get('hex').textContent,'#78828C');
});


test('freezing a calibrated camera frame drops the camera-only estimate and preserves raw colour',async()=>{
 const f=fixture();f.setPixels([110,120,115,255]);
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;f.frames.shift()(1000);
 f.get('calibrateNeutral').onclick();
 assert.equal(f.get('calibratedHex').textContent,'#808080');
 assert.equal(f.get('hex').textContent,'#6E7873');
 f.get('freeze').onclick();
 assert.equal(f.run('mode'),'photo');
 assert.equal(f.get('hex').textContent,'#6E7873');
 assert.equal(f.get('calibrationResult').hidden,true);
 assert.equal(f.get('resetCalibration').disabled,true);
});

test('neutral calibration rejects mixed pixels even when their average looks neutral',async()=>{
 const f=fixture();
 f.setPixels([80,80,80,255,160,160,160,255]);
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);
 assert.equal(f.get('hex').textContent,'#787878');
 assert.match(f.get('sampleQuality').textContent,/Mixed colours/);
 f.get('calibrateNeutral').onclick();
 assert.equal(f.get('calibrationResult').hidden,true);
 assert.equal(f.get('resetCalibration').disabled,true);
 assert.match(f.get('status').textContent,/uniform, well-lit area/);
 assert.equal(f.get('hex').textContent,'#787878');
 await f.get('camera').onclick();
});


test('stable reading never accepts dark or mixed samples',async()=>{
 const f=fixture();f.get('stableReading').checked=true;f.get('autoSpeak').checked=true;
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 for(const time of [1000,2000,3000])f.frames.shift()(time);
 assert.equal(f.get('hex').textContent,'#B44650');
 f.setPixels([10,12,8,255]);
 for(const time of [4000,5000,6000])f.frames.shift()(time);
 assert.equal(f.get('hex').textContent,'#B44650');
 assert.match(f.get('sampleQuality').textContent,/very dark/i);
 assert.match(f.get('sampleQuality').textContent,/Improve the lighting/);
 f.get('sample').value='3';
 f.setPixels([80,80,80,255,160,160,160,255]);
 for(const time of [7000,8000,9000])f.frames.shift()(time);
 assert.equal(f.get('hex').textContent,'#B44650');
 assert.match(f.get('sampleQuality').textContent,/Mixed colours/);
 f.get('sample').value='1';
 f.setPixels([120,130,140,255]);
 f.frames.shift()(10000);f.frames.shift()(11000);
 assert.equal(f.get('hex').textContent,'#B44650');
 f.frames.shift()(12000);
 assert.equal(f.get('hex').textContent,'#78828C');
 assert.equal(f.get('sampleQuality').textContent,'');
 await f.get('camera').onclick();
});

 
test('manual speech includes current live sampling warnings for accessible guidance',async()=>{
 const f=fixture();
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);
 f.setPixels([10,12,8,255]);
 f.frames.shift()(2000);
 assert.match(f.get('sampleQuality').textContent,/very dark/i);
 f.get('speak').onclick();
 assert.match(f.speech.at(-1),/Sampling warning/i);
 assert.match(f.speech.at(-1),/very dark/i);
 f.setPixels([120,130,140,255]);
 f.frames.shift()(3000);
 assert.equal(f.get('sampleQuality').textContent,'');
 f.get('speak').onclick();
 assert.doesNotMatch(f.speech.at(-1),/Sampling warning/i);
 await f.get('camera').onclick();
});



test('manual speech includes low-visible-coverage warnings for live samples',async()=>{
 const f=fixture();
 f.get('sample').value='3';
 f.setPixels([90,120,150,255,...Array.from({length:9},()=>[255,0,0,0]).flat()]);
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 f.frames.shift()(1000);
 assert.match(f.get('sampleQuality').textContent,/transparent/i);
 f.get('speak').onclick();
 assert.match(f.speech.at(-1),/Sampling warning/i);
 assert.match(f.speech.at(-1),/transparent/i);
 await f.get('camera').onclick();
});


test('latest selected photo wins when image decodes finish out of order',async()=>{
 const f=fixture();
 const older=f.get('photo').onchange({target:{files:[{name:'older.png'}]}});
 const newer=f.get('photo').onchange({target:{files:[{name:'newer.png'}]}});
 f.resolvePhoto(1);
 await newer;
 assert.equal(f.run('mode'),'photo');
 assert.ok(f.drawnImages.some(image=>image.id===2));
 const drawCount=f.drawnImages.length;
 f.resolvePhoto(0);
 await older;
 assert.equal(f.run('mode'),'photo');
 assert.equal(f.get('stageLabel').textContent,'Still image');
 assert.equal(f.drawnImages.length,drawCount);
 assert.equal(f.drawnImages.some(image=>image.id===1),false,'the stale older photo must never be drawn');
 assert.equal(f.run('sampleValid'),true);
});

test('starting the camera invalidates a photo that is still decoding',async()=>{
 const f=fixture();
 const photo=f.get('photo').onchange({target:{files:[{name:'stale.png'}]}});
 const camera=f.get('camera').onclick();
 f.resolvePhoto(0);
 await photo;
 assert.equal(f.run('mode'),'none');
 assert.equal(f.drawnImages.length,0,'a photo superseded by camera startup must not draw');
 f.resolveCamera();
 await camera;
 assert.equal(f.run('mode'),'camera');
 assert.equal(f.get('camera').textContent,'Stop camera');
});


test('camera track ending during pending flashlight setup cannot restore stale torch state',async()=>{
 const f=fixture();let finishTorch,requests=0;
 f.track.getCapabilities=()=>({torch:true});
 f.track.applyConstraints=()=>{requests++;return new Promise(resolve=>finishTorch=resolve)};
 const camera=f.get('camera').onclick();f.resolveCamera();await camera;
 assert.equal(f.get('torch').hidden,false);
 const pending=f.get('torch').onclick();
 assert.equal(f.get('torch').disabled,true);
 f.endCamera();
 assert.equal(f.run('mode'),'none');
 assert.equal(f.get('torch').hidden,true);
 assert.equal(f.get('torch').disabled,false);
 finishTorch();await pending;
 assert.equal(requests,1);
 assert.equal(f.get('torch').hidden,true);
 assert.equal(f.get('torch').disabled,false);
 assert.equal(f.get('torch').textContent,'Flashlight off');
 assert.equal(f.run('torchOn'),false);
});

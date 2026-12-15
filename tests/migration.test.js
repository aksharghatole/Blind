const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const html=fs.readFileSync(require('node:path').join(__dirname,'../index.html'),'utf8');
test('inline scripts parse',()=>{
 for(const m of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
});
test('contrast repair meets selected threshold',()=>{
 const names=['luminance','contrast','repairTextContrast'];
 const context=vm.createContext({});
 const linear=html.split('\n').find(line=>line.startsWith('const toLinear='));
 assert.ok(linear,'sRGB lookup');
 vm.runInContext(linear,context);
 for(const name of names){
  const start=html.indexOf('function '+name+'(');
  assert.ok(start>=0,name);
  const end=html.indexOf('\n',start);
  const source=name==='repairTextContrast'?html.slice(start,html.indexOf('\nlet contrastSuggestion',start)):html.slice(start,end);
  vm.runInContext(source,context);
 }
 assert.equal(vm.runInContext('contrast([0,0,0],[255,255,255])',context),21);
 assert.ok(vm.runInContext('contrast(repairTextContrast([150,150,150],[255,255,255],4.5),[255,255,255])>=4.5',context));
});

test('palette parser validates and normalizes portable backups',()=>{
 const start=html.indexOf('const MAX_BACKUP_LENGTH=');
 const end=html.indexOf('function makePaletteBackup()',start);
 assert.ok(start>=0&&end>start);
 const context=vm.createContext({});
 vm.runInContext(html.slice(start,end),context);
 const parse=value=>vm.runInContext('parsePaletteBackup('+JSON.stringify(JSON.stringify(value))+')',context);
 const valid={format:'colour-lens-palette',version:1,colours:[{hex:'#aabbcc',name:'Sample',date:''}]};
 assert.equal(parse(valid)[0].hex,'#AABBCC');
 assert.throws(()=>parse({...valid,version:2}));
 assert.throws(()=>parse({...valid,colours:[{hex:'invalid',name:'Sample'}]}));
});
test('automatic speech requires accepted sample',()=>{
 assert.ok(html.includes("if(accepted&&$('autoSpeak').checked)speakColour(true)"));
});

test('editing backup text invalidates an outstanding file import',async()=>{
 const elements={backupText:{value:'original',addEventListener(type,fn){this.edit=fn}},paletteImport:{}};
 const context=vm.createContext({$:id=>elements[id],MAX_BACKUP_LENGTH:1000000,
  parsePaletteBackup:()=>[{hex:'#AABBCC'}],backupStatus:()=>{}});
 const start=html.indexOf('let importVersion=0;');
 const end=html.indexOf('const backupStatus=',start);
 vm.runInContext(html.slice(start,end),context);
 const handler=html.split('\n').find(line=>line.trim().startsWith("$('paletteImport').onchange="));
 assert.ok(handler);
 vm.runInContext(handler,context);
 let resolve;
 const pending=elements.paletteImport.onchange({target:{files:[{size:10,text:()=>new Promise(r=>{resolve=r})}]}});
 elements.backupText.value='newer manual edit';
 elements.backupText.edit();
 resolve('older file contents');
 await pending;
 assert.equal(elements.backupText.value,'newer manual edit');
});

test('older failed palette import cannot replace newer import feedback',async()=>{
 const elements={backupText:{value:'',addEventListener(){}},paletteImport:{}};
 const messages=[];
 const context=vm.createContext({$:id=>elements[id],MAX_BACKUP_LENGTH:1000000,
  parsePaletteBackup:()=>[{hex:'#AABBCC'}],backupStatus:t=>messages.push(t)});
 const start=html.indexOf('let importVersion=0;');
 vm.runInContext(html.slice(start,html.indexOf('const backupStatus=',start)),context);
 const handler=html.split('\n').find(line=>line.trim().startsWith("$('paletteImport').onchange="));
 assert.ok(handler);
 vm.runInContext(handler,context);
 let rejectOld;
 const old=elements.paletteImport.onchange({target:{files:[{size:10,text:()=>new Promise((resolve,reject)=>{rejectOld=reject})}]}});
 await elements.paletteImport.onchange({target:{files:[{size:10,text:async()=> 'new backup'}]}});
 rejectOld(Error('old read failed'));
 await old;
 assert.equal(elements.backupText.value,'new backup');
 assert.equal(messages.length,1);
 assert.match(messages[0],/^Loaded 1 colours/);
});

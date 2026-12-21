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

test('complete RGB queries preserve channel order and exact values',()=>{
 const start=html.indexOf("const query=$('savedSearch')");
 const end=html.indexOf(";$('noMatches')",start);
 assert.ok(start>=0&&end>start);
 const saved=[{name:'Orange',hex:'#FF8000'},{name:'Blue',hex:'#0080FF'},{name:'Dark',hex:'#0F0800'}];
 const search=value=>vm.runInNewContext(html.slice(start,end)+';results.map(x=>x.v.hex).join(",")',{
  $:()=>({value}),saved,fromHex:hex=>hex.slice(1).match(/../g).map(x=>parseInt(x,16))
 });
 assert.equal(search('rgb(255, 128, 0)'),'#FF8000');
 assert.equal(search('0 128 255'),'#0080FF');
 assert.equal(search('15, 8, 0'),'#0F0800');
 assert.equal(search('256, 128, 0'),'');
 assert.equal(search('orange'),'#FF8000');
 assert.equal(search('#0080ff'),'#0080FF');
});

test('CSV export reports download failures and releases temporary resources',()=>{
 const start=html.indexOf("$('export').onclick=");
 const end=html.indexOf("\n$('extract').onclick=",start);
 assert.ok(start>=0&&end>start,'CSV handler exists');
 const handler=html.slice(start,end);
 const saved=[{name:'Blue',hex:'#0080FF',date:''}];
 function run(options={}){
  const messages=[],releases=[],links=[];
  let clicks=0;
  const element={};
  const anchor=()=>({href:'',download:'',remove(){},click(){clicks++;if(options.failClick)throw Error('download blocked')}});
  const context=vm.createContext({
   $:()=>element,saved,status:message=>messages.push(message),fromHex:()=>[0,128,255],
   window:options.native?{BlindNative:{exportCsv(){throw Error('native blocked')}}}:{},
   BlindNative:{exportCsv(){throw Error('native blocked')}},
   Blob:class Blob{},
   URL:{createObjectURL(){if(options.failURL)throw Error('object URL blocked');return 'blob:palette'},revokeObjectURL:url=>releases.push(url)},
   document:{createElement:()=>anchor(),body:{append:link=>links.push(link)}},
   setTimeout:fn=>fn()
  });
  vm.runInContext(handler,context);element.onclick();
  return {messages,releases,links,clicks};
 }
 assert.match(run({failURL:true}).messages[0],/Could not start CSV download/);
 const clickFailed=run({failClick:true});
 assert.match(clickFailed.messages[0],/Could not start CSV download/);
 assert.equal(clickFailed.releases.length,1);
 const nativeFailed=run({native:true});
 assert.match(nativeFailed.messages[0],/Could not request CSV export/);
 const ok=run();
 assert.equal(ok.clicks,1);
 assert.match(ok.messages[0],/CSV download requested/);
 assert.equal(ok.releases.length,1);
});


test('CSV export preserves Unicode and escapes quoted comma names while neutralizing spreadsheet formulas',()=>{
 const start=html.indexOf("$('export').onclick=");
 const end=html.indexOf("\\n$('extract').onclick=",start);
 assert.ok(start>=0&&end>start,'CSV handler exists');
 const handler=html.slice(start,end);
 const saved=[
  {name:'深蓝, "晴天"',hex:'#0080FF',date:'2026-12-21T00:00:00Z'},
  {name:'=HYPERLINK("https://example.test")',hex:'#FF0000',date:'2026-12-21'},
  {name:'  +SUM(1,1)',hex:'#00FF00',date:'2026-12-20'}
 ];
 let csv='',clicked=0,revoked=[];
 const context=vm.createContext({
  $:()=>({}),saved,status(){},
  fromHex:hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)),
  window:{},Blob:class{constructor(parts){csv=parts.join('')}},
  URL:{createObjectURL:()=> 'blob:palette',revokeObjectURL:url=>revoked.push(url)},
  document:{createElement:()=>({click(){clicked++},remove(){}}),body:{append(){}}},
  setTimeout:fn=>fn()
 });
 vm.runInContext(handler,context);context.$=()=>({});vm.runInContext("void 0",context);
 // The extracted handler closes over the same VM global bindings.
 const run=vm.runInContext('(function(){'+handler+'})',context);
 run.call(context);
 assert.equal(clicked,1);
 assert.equal(csv,[
  'Name,HEX,Red,Green,Blue,Date',
  '"深蓝, ""晴天""",#0080FF,0,128,255,"2026-12-21T00:00:00Z"',
  '"\'=HYPERLINK(""https://example.test"")",#FF0000,255,0,0,"2026-12-21"',
  '"\'  +SUM(1,1)",#00FF00,0,255,0,"2026-12-20"'
 ].join('\\r\\n'));
 assert.deepEqual(revoked,['blob:palette']);
});

test('CSV export with an empty palette reports the empty state without creating a download',()=>{
 const start=html.indexOf("$('export').onclick=");
 const end=html.indexOf("\\n$('extract').onclick=",start);
 assert.ok(start>=0&&end>start,'CSV handler exists');
 const messages=[];let downloads=0;
 const context=vm.createContext({
  $:()=>({}),saved:[],status:message=>messages.push(message),
  URL:{createObjectURL(){downloads++;return 'blob:unused'}},
  document:{createElement(){downloads++;return {click(){downloads++}}}},
  Blob:class{constructor(){downloads++}}
 });
 const handler=html.slice(start,end);
 vm.runInContext('(function(){'+handler+'})()',context);
 assert.deepEqual(messages,['No saved colours to export.']);
 assert.equal(downloads,0);
});

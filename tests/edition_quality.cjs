const assert=require('node:assert/strict'), vm=require('node:vm'), fs=require('node:fs');
const {selection,compute,sameEvent,ageLabel}=require('../copilot/kompass.js');
const day='2026-12-13';
const data={edition:day+'-mittag',rows:[
  'Familienleistungen: Bauer will Anpassung an Inflation ab 2029',
  'Bauer will Familienleistungen 2029 wieder valorisieren',
  'Wohnungen in Wien','Fahrplanwechsel','Neue Forschung','Strompreise in Wien','Kunst und Kultur'
].map((title,i)=>({title,source:i?'ORF':undefined,date:day,earlier:[],id:String(i),edition:i?'':day+'-mittag'}))};
const memory={read:{},votes:{},radar:[]},prefs={text:'Familienleistungen',exclude:''};
const rows=compute(data,prefs,memory);
assert.equal(selection(data,rows,true,memory).length,5);
assert(sameEvent(rows[0],rows[1]));
assert(!sameEvent(rows[0],{...rows[1],title:rows[1].title.replace('2029','2031')}));
assert(!selection(data,rows,true,memory).some(r=>r.id==='1'));
memory.mode='free';
const free=selection(data,compute(data,prefs,memory),true,memory);
assert.equal(free.length,5);
assert(free.every(r=>r.source==='ORF'));
assert.equal(ageLabel(day,'2026-12-14'),'Gestern');
memory.votes.x={less:true,up:false,keys:['strompreise']};
const rated=compute(data,prefs,memory).find(r=>r.id==='5');
assert(rated.score<rows.find(r=>r.id==='5').score);

const events={},removed=[],stored=new Map(),scope='https://example.org/auf-stand/';
const cache={match:async key=>stored.get(key),put:async(k,v)=>stored.set(k,v),keys:async()=>[]};
vm.runInNewContext(fs.readFileSync('site/sw.js','utf8'),{
 self:{location:new URL(scope),registration:{scope},clients:{claim(){}},addEventListener:(k,f)=>events[k]=f},
 URL,Response,caches:{open:async()=>cache,delete:k=>removed.push(k)},fetch:async()=>{throw Error('offline')}
});
(async()=>{
 let response;
 await new Promise(resolve=>events.activate({waitUntil:resolve}));
 assert.deepEqual(removed,['copilot-v2']);
 stored.set('./index.html','fallback');
 const req={method:'GET',headers:new Headers(),url:scope+'stimmen/index.json',cache:'reload'};
 const load=()=>{events.fetch({request:req,waitUntil(){},respondWith:p=>response=p});return response;};
 assert.equal((await load()).type,'error');
 stored.set(req,'index');
 assert.equal(await load(),'index');
})().catch(err=>{console.error(err);process.exitCode=1;});

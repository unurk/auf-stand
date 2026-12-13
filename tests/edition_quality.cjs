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


// An event should not return under another publisher after a new selection.
for(const state of [{read:{0:'read'}},{votes:{0:{up:false,keys:[]}}}]){
  const mem={read:{},votes:{},radar:[],...state};
  const items=selection(data,compute(data,prefs,mem),true,mem);
  assert(!items.some(r=>['0','1'].includes(r.id)));
  assert.equal(items.length,5);
}
const event=(x,y)=>sameEvent({id:'a',title:x,days:0},{id:'b',title:y,days:0,source:'ORF'});
assert(!event('Wien baut 2 neue Schulen','Wien baut 9 neue Schulen'));
assert(!event('Österreich erhöht Steuern für Unternehmen ab 2027','Österreich senkt Steuern für Unternehmen ab 2027'));
assert(!event('Stadt Wien beschließt 1,5 Prozent Erhöhung','Stadt Wien beschließt 1,9 Prozent Erhöhung'));
const localHits=text=>compute(data,{text,exclude:''},{votes:{},read:{},radar:[]}).find(r=>r.id==='5').hits;
assert(localHits('KI, Wien').includes('wien'));
assert.deepEqual(localHits('Mieten in Wien'),[]);

const events={},removed=[],stored=new Map(),scope='https://example.org/auf-stand/';
const cache={match:async key=>stored.get(key),put:async(k,v)=>stored.set(k,v),keys:async()=>[]};
let calls=0,status=0;
vm.runInNewContext(fs.readFileSync('site/sw.js','utf8'),{
 self:{location:new URL(scope),registration:{scope},clients:{claim(){}},addEventListener:(k,f)=>events[k]=f},
 URL,Response,caches:{open:async()=>cache,delete:k=>removed.push(k)},fetch:async()=>{
   calls++;
   if(!status)throw Error('offline');
   return new Response(new Uint8Array(8000).fill(255),{status});
 }
});
(async()=>{
 await new Promise(resolve=>events.activate({waitUntil:resolve}));
 assert.deepEqual(removed,['copilot-v2']);
 stored.set('./index.html','fallback');
 const req={method:'GET',headers:new Headers(),url:scope+'stimmen/index.json',cache:'reload'};
 async function load(request){
   let response,done;
   events.fetch({request,waitUntil:p=>done=p,respondWith:p=>response=p});
   await done;
   return response;
 }
 assert.equal((await load(req)).type,'error');
 stored.set(req,'index');
 assert.equal(await load(req),'index');
 status=404;
 assert.equal(await load(req),'index');
 const mp3={...req,url:scope+'stimmen/'+'f'.repeat(64)+'.mp3'};
 status=200;
 await load(mp3);
 const before=calls;
 status=0;
 assert.equal((await load(mp3)).status,200);
 assert.equal(calls,before);
 assert.equal((await load({...req,mode:'navigate',url:scope+'archiv/missing.html'})),'fallback');
 assert.equal(await load({...req,cache:'no-store'}),undefined);
})().catch(err=>{console.error(err);process.exitCode=1;});

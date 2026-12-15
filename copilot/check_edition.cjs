// Check only published material. Never read or transmit actual reader profiles.
const fs=require('node:fs');
const {compute,selection,sameEvent,enabled}=require('./kompass.js');
const html=fs.readFileSync('site/index.html','utf8');
const embedded=html.match(/<script type="application\/json" id="briefing-data">([\s\S]*?)<\/script>/);
if(!embedded)throw Error('Missing issue data');
const data=JSON.parse(embedded[1]);
const seen=new Set();
for(const row of data.rows){
  if(!row.title || !row.id || seen.has(row.id) || !row.link.startsWith('https://'))throw Error('Invalid public story');
  seen.add(row.id);
}
const profiles=[
  ['all',''],['free',''],['free','Wien'],['subs',''],['all','KI-Forschung, Energie'],
  ['all','Familienleistungen, Inflation'],['all','ÖBB, Fahrplanwechsel']
];
let common;
for(const [mode,text] of profiles){
  const memory={mode,subscriptions:['Die Presse'],votes:{},read:{},radar:[]};
  const rows=compute(data,{text,exclude:''},memory);
  const items=selection(data,rows,true,memory);
  const top=items.filter(r=>r.top).map(r=>r.id);
  common??=top;
  if(common.join()!==top.join() || items.slice(0,top.length).some(r=>!r.top))
    throw Error('Shared overview changed for '+mode);
  if(items.length){
    const read={...memory,read:{[items[0].id]:items[0].rev||'read'}};
    const next=selection(data,compute(data,{text,exclude:''},read),false,read);
    if(next.some(r=>!r.changed && sameEvent(items[0],r)))throw Error('Read story resurfaced for '+mode);
  }
  if(items.length>5 || items.some((r,i)=>(!r.top && !enabled(r,memory))||r.days<0||r.days>2||
     items.slice(0,i).some(other=>sameEvent(r,other))))throw Error('Invalid selection for '+mode);
  console.log(mode,items.length,'stories,',items.filter(r=>r.fact).length,'with context');
  if(!text && items.length<5 && rows.filter(r=>r.days<=2).length>=5)
    console.warn('::warning::Short selection for '+mode);
}
if(process.argv.includes('--audio')){
  const index=JSON.parse(fs.readFileSync('site/stimmen/index.json','utf8'));
  if(data.edition!==index.edition)throw Error('Wrong audio edition');
  const current=data.rows.filter(r=>{
    const days=(Date.parse(data.edition.slice(0,10))-Date.parse(r.date))/86400000;
    return days>=0 && days<=2;
  });
  const missing=current.filter(r=>{
    const clip=index.clips[r.id];
    if(!clip||clip.title!==r.title||clip.fact!==(r.fact||'')||!Number.isFinite(clip.seconds)||
       clip.seconds<=0||clip.seconds>=190||!/^[a-f0-9]{64}\.mp3$/.test(clip.file))return true;
    const file='site/stimmen/'+clip.file;
    if(!fs.existsSync(file)||fs.statSync(file).size!==Math.round(clip.seconds*8000))return true;
    const fd=fs.openSync(file,'r');
    try{
      const first=Buffer.alloc(1);
      return fs.readSync(fd,first,0,1,0)!==1 || first[0]!==255;
    }finally{fs.closeSync(fd);}
  });
  if(missing.length)console.warn('::warning::Missing or inconsistent audio for '+missing.length+' stories');
}

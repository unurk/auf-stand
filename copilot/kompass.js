(() => {
  'use strict';
  const norm = s => s.toLowerCase().replace(/ß/g,'ss').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const words = s => norm(s).match(/[a-z0-9]{2,}/g) || [];
  const stopWords = new Set(words(`ich mir mich meine mein meinem einer fur eine und oder ist wir sind uber als in am im es
    auf die den des der dem das ein eine aus zum zu um zur ob hat werden war von mit bei wie was wann warum
    welche welchen wer wo gern gerne interessiere interessieren interessiert verfolge vor allem nur bitte mehr
    mich direkt betrifft auswirkungen gibt neue neues neuen neu will mochte auch wissen heute nachrichten
    offentlich gibt sich entwickeln entwickelt entwicklung werden wird konnen mir bringt vom weitere zunehmend folgen interessieren profitieren profitiert einfluss auf dieses diese werden stand markt kann mich aktuell
    geht nach leben lebe wohne habe aktuelle personlich besonders thema themen wichtigsten seit ohne frage
    hat dieser diese dieses doch dazu gibt zwischen durch rund vor noch bis sein ihre aber laut gegen sind`));
  const concepts = [
    ['miet','wohnkosten','mieter','mieten','mietrecht','mietpreis','wohnungsmarkt','wohnungen','wohnungsbestand'],
    ['wohn','wohnung','wohnen','wohnungsmarkt','immobilien'],
    ['strom','strompreise','stromkosten','elektrizitat','energiepreis','electricity','power grid','power demand'],
    ['stromnetz','stromnetze','stromnetzen','stromnetzbetreiber','power grid','electricity grid','grid congestion'],
    ['energie','strom','fernwarme','energiepreis','gaspreis'],
    ['ki','ai','openai','chatgpt','kunstliche intelligenz','artificial intelligence','machine learning','deepmind','llm','gpt'],
    ['agent','agenten','agentic','agentensysteme','kiagenten','agents','autonomous agents'],
    ['forschung','research','forscher','wissenschaft','studie','scientist'],
    ['infrastruktur','infrastructure'],['modelle','models','llm'],
    ['klima','climate','erwarmung','warming'],
    ['halbleiter','chip','chips','chipindustrie','semiconductor'],
    ['rechenzentr','rechenzentren','rechenzentrum','datacenter','data center','data centre'],
    ['borse','aktie','aktien','borsen','anleger','nasdaq','dax','atx','wertpapiere','shares','stock market','equities'],
    ['krypto','crypto','bitcoin','ethereum','blockchain'],
    ['offis','nahverkehr','strassenbahn','wiener linien'],
    ['zinsen','zins','ezb','leitzins'], ['inflation','teuerung','kaufkraft'],
    ['medizin','arzt','arztpraxis','gesundheit','spital'],
    ['fussball','bundesliga','uefa','fifa','champions league','soccer','football'],
    ['sport','fussball','tennis','bundesliga','skisport','formel 1'],
    ['osterreich','osterreichische','osterreichischen','osterreichisch','austria'], ['wien','wiener','vienna']
  ];
  const lex = text => ' ' + words(text).join(' ') + ' ';
  const unique = a => [...new Set(a)];
  const worldNews=['BBC','NPR','CBC'];
  const providers=[...worldNews,'Reuters','Import AI','Interconnects','One Useful Thing','OpenAI','Google DeepMind','Google Research'];
  const names=new Map([...providers,'ORF','ORF Wien','tagesschau','Die Presse'].map(name=>[norm(name).replaceAll(' ',''),name]));
  function tokens(s) {
    // Treat publisher names as units. “One Useful Thing” must not match “one”.
    const text=norm(s).replace(/\b(import ai|one useful thing|google research|google deepmind|orf wien|die presse)\b/g,
      name=>name.replaceAll(' ',''));
    return unique(words(text).filter(w => !stopWords.has(w)));
  }
  function match(term, text) {
    if(names.has(term))return text.includes(' '+norm(names.get(term))+' ');
    const group = concepts.find(c=>c[0]===term) || concepts.find(c=>c.includes(term)) || [term];
    return group.some(t => text.includes(' '+t+(t.length<=3?' ':''))
      || (t.length>=6 && text.includes(t)));
  }
  function parse(text) {
    const yes=[], no=[];
    for (const sentence of text.split(/[.!?;\n]+/)) {
      if (/interessier(?:t|en) mich nicht\s*$/i.test(sentence)) {
        no.push(...tokens(sentence)); continue;
      }
      const [a,b] = sentence.split(/\b(?:kein(?:e|en|er|em|es)?|ohne|außer|ausser|nicht)\b/i,2);
      yes.push(...tokens(a));
      if (b) no.push(...tokens(b));
    }
    const scopes=[];
    // „Mieten in Wien und Strompreise“ bindet Wien nur an das erste Thema.
    for(const m of norm(text).matchAll(/([a-z0-9]+)\s+(?:in|aus)\s+(wien|osterreich)\b/g))
      scopes.push([m[1],m[2]]);
    for(const m of norm(text).matchAll(/\bki[- ](agenten|forschung|modelle|infrastruktur)\b/g))
      scopes.push(['ki',m[1]]);
    return {yes:unique(yes),no:unique(no),scopes};
  }
  const geo = t => /^(wien|osterreich)/.test(t);
  const pretty = w => names.get(w) || ({ki:'KI',ai:'AI',eu:'EU',usa:'USA',ezb:'EZB',atx:'ATX',borse:'Börse',
    osterreich:'Österreich',fussball:'Fußball',offis:'Öffis'}[w] || w[0].toUpperCase()+w.slice(1));
  function related(terms, text, strict=false) {
    const hits=terms.filter(t=>match(t,text));
    const subject=terms.filter(t=>!geo(t));
    if (subject.length && hits.every(geo)) return [];
    if (strict && (terms.some(t=>geo(t) && !hits.includes(t)) ||
        hits.filter(t=>!geo(t)).length < Math.min(2, subject.length))) return [];
    return hits;
  }
  const german=['Die Presse','ORF','ORF Wien','tagesschau'];
  const modes={all:'Alle Quellen',free:'Ohne Abo',subs:'Meine Abos'};
  const brands={
    ORF:['O','#c02c37'],'ORF Wien':['W','#a02d46'],tagesschau:['t','#1369ad'],
    Reuters:['R','#c4571c'],'Import AI':['I','#583c87'],Interconnects:['i','#24675e'],
    'One Useful Thing':['1','#a45a2a'],OpenAI:['O','#193936'],'Google DeepMind':['D','#305fa4'],'Google Research':['G','#276bbe']
  };
  const origin=r=>r.source||'Die Presse';
  const publisher=r=>r.source==='Reuters'?'Reuters via Google News':origin(r)+(r.wire?' · '+r.wire:'');
  const isEnglish=r=>providers.includes(r.source);
  const isOpen=r=>['ORF','ORF Wien','tagesschau','Google Research','Google DeepMind','OpenAI'].includes(r.source);
  function enabled(row,memory) {
    if((memory.disabled||[]).includes(origin(row)))return false;
    if(memory.mode==='free')return isOpen(row);
    if(memory.mode==='subs')return (memory.subscriptions||[]).includes(origin(row));
    return true;
  }
  function prompts(prefs) {
    const interests=[], avoid=[];
    for (const sentence of prefs.text.split(/[.!?;\n]+/)) {
      if (/interessier(?:t|en) mich nicht\s*$/i.test(sentence)) {
        avoid.push(sentence.replace(/interessier(?:t|en) mich nicht\s*$/i,'')); continue;
      }
      const [a,b]=sentence.split(/\b(?:kein(?:e|en|er|em|es)?|ohne|außer|ausser|nicht)\b/i,2);
      interests.push(...a.split(','));
      if (b) avoid.push(b);
    }
    avoid.push(prefs.exclude);
    const clean=list=>unique(list.map(t=>t.trim()).filter(t=>tokens(t).length)).slice(0,20);
    return {interests:clean(interests),avoid:clean(avoid.flatMap(t=>t.split(/[,;.\n]+/)))};
  }
  function job(data,prefs,memory) {
    return {...prompts(prefs),questions:memory.radar.slice(0,30),
      stories:data.rows.filter(r=>enabled(r,memory)).map(r=>({
        id:r.id,text:[r.title,r.fact].filter(Boolean).join('. ').slice(0,360)
      }))};
  }
  function compatible(scope,text) {
    return scope.yes.filter(t=>geo(t) || names.has(t)).every(t=>match(t,text)) &&
      scope.scopes.every(([,b])=>match(b,text));
  }
  function compute(data, prefs, memory, scores={}) {
    const interests=prompts(prefs).interests.map(t=>({t,...parse(t)}));
    const p=parse(prefs.text);
    const independentPlaces=unique(interests.flatMap(v=>v.yes.length===1 && geo(v.yes[0])?v.yes:[]));
    const likes=Object.values(memory.votes).filter(v=>v.up);
    const dislikes=Object.values(memory.votes).filter(v=>v.less);
    const negative=unique([...p.no,...tokens(prefs.exclude)]);
    const questions=memory.radar.map(q=>({q,...parse(q)}));
    const today=data.edition.slice(0,10);
    const age = d => (Date.parse(today)-Date.parse(d))/86400000;
    const shared=row=>row.edition===data.edition && row.position<3;
    return data.rows.filter(row=>shared(row)||enabled(row,memory)).map(row=>{
      const text=lex([row.title,row.fact||'',...(row.tags||[]),row.group||'',row.source==='ORF Wien'?'Wien':''].join(' '));
      const named=[norm(origin(row)).replaceAll(' ','')];
      const hits=unique([...related(p.yes,text),...named.filter(t=>p.yes.includes(t))]).filter(term=>{
        const scoped=p.scopes.filter(pair=>pair.includes(term));
        return !scoped.length || scoped.some(pair=>pair.every(t=>match(t,text)));
      });
      for(const place of independentPlaces)if(!hits.includes(place) && match(place,text))hits.push(place);
      const similarity=scores[row.id];
      const semantic=interests.find((v,i)=>similarity?.interests[i]>=.5 && compatible(v,text))?.t;
      const watches=questions.filter((w,i)=>!w.no.some(t=>match(t,text)) &&
        (related(w.yes,text,true).length || (w.yes.length===1 && named.includes(w.yes[0])) || (similarity?.questions[i]>=.54 && compatible(w,text)))).map(w=>w.q);
      const excluded=negative.some(t=>named.includes(t)||match(t,text)) || similarity?.avoid>=.64;
      const last=memory.read[row.id];
      const changed=!!(last && row.changed && row.rev && last!==row.rev);
      const seen=!!last && !changed;
      const older=row.earlier.length>0;
      const vote=memory.votes[row.id];
      const liked=likes.some(v=>v.keys.some(t=>match(t,text)));
      const direct=!!(row.group && tokens(row.group).some(t=>match(t,lex(prefs.text))));
      const relevant=watches.length ? 1 : Math.min(1,Math.max(semantic?.85:0,hits.length*.5)+(liked?.25:0));
      const fresh=seen ? 0 : (older && !changed ? .55 : 1) / (1 + age(row.date)*.45);
      const publicValue=row.urgent ? 1 : row.edition ? (row.position===0?.85:.65) : .15;
      const impact=direct?1:watches.length?.8:semantic?.65:hits.length?.45:0;
      const insight=!hits.length && !semantic && !liked && !watches.length && row.fact && row.next ? 1 : 0;
      const reduced=dislikes.some(v=>v.keys.some(t=>match(t,text)));
      const score=(reduced?-24:0)+30*relevant+25*fresh+20*publicValue+15*impact+10*insight;
      const top=shared(row);
      return {...row,hits,watches,semantic,direct,seen,changed,liked,reduced,score,days:age(row.date),top,
        excluded:!top && excluded, muted:!top && vote && !vote.up};
    }).sort((a,b)=>b.score-a.score || b.date.localeCompare(a.date));
  }
  const desk=r=>origin(r)==='ORF Wien'?'ORF':origin(r);
  const copy=(a,b)=>a.fact && b.fact && lex(a.fact)===lex(b.fact);
  // A related headline is insufficient. Require a new, sourced finding in the teaser.
  function context(story,data){
    const subject=tokens(story.title).filter(t=>t.length>=5 && !geo(t));
    const known=lex(story.title+' '+(story.fact||''));
    return data.rows.find(t=>{
      if(!t.fact || !t.link || t.wire || desk(t)===desk(story) || copy(t,story) ||
         ![...german,...worldNews].includes(origin(t)) || t.link===story.link ||
         Math.abs(Date.parse(t.date)-Date.parse(story.date))>86400000)return false;
      if(data.rows.some(other=>other.wire && copy(other,t)))return false;
      const text=lex(t.title+' '+t.fact);
      return subject.filter(k=>match(k,text)).length>=2 &&
        /\b(studie|daten|statistik|analyse|urteil|gutachten|befragung|erhebung|research|survey|study|data)\b/i.test(t.fact) &&
        !/\b(angeblich|unbestätigt|gerücht|unconfirmed|rumou?rs?)\b/i.test(t.fact) &&
        tokens(t.fact).filter(k=>k.length>=5 && !match(k,known)).length>=3;
    });
  }
  // Conservative clustering. A shared subject alone is not an event.
  function sameEvent(a,b) {
    if(a.id===b.id || (a.link && a.link===b.link))return true;
    // Keep digits, signs and directions even when keyword extraction drops them.
    const figures=r=>(r.title.match(/[+−-]?\d+(?:[.,:]\d+)*(?:\s*%)?/g)||[]).join('|');
    if(figures(a)!==figures(b))return false;
    if(copy(a,b))return true;
    const headline=r=>norm(r.title).replace(/\[premium\]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
    if(headline(a) && headline(a)===headline(b))return true;
    if(origin(a)===origin(b) || Math.abs(a.days-b.days)>1)return false;
    const qualifiers=/\b(?:nicht|ohne|kein\w*|dementiert|steig\w*|sink\w*|senk\w*|erhoh\w*|abgelehnt|beschlossen|widerspricht|stoppt|fur|gegen|verliert|gewinnt)\b/g;
    if(String(headline(a).match(qualifiers))!==String(headline(b).match(qualifiers)))return false;
    const keys=r=>tokens(r.title).filter(t=>t.length>=4 || /^\d+$/.test(t));
    const x=keys(a),y=keys(b);
    const shared=x.filter(t=>y.includes(t));
    if(a.wire && a.wire===b.wire && shared.length>=2 && shared.some(t=>t.length>=7 && !geo(t)))return true;
    return shared.length>=3 && shared.length>=Math.min(x.length,y.length)*.6 &&
      shared.some(t=>t.length>=7 && !geo(t));
  }
  const readingBudget=250;
  const wordCount=s=>s.trim().split(/\s+/).filter(Boolean).length;
  const storySize=r=>wordCount(r.title+' '+(r.fact||''));
  const impactLabel='Was heißt das für mich?';
  // Keep the shared stories intact. Spend only the remaining reading time on
  // complete answers, in display order, also for an already cached selection.
  function withImpact(items,prefs){
    let remaining=readingBudget-items.reduce((n,r)=>n+storySize(r),0);
    const {yes,no}=parse(prefs.text);
    const avoid=[...no,...tokens(prefs.exclude)];
    return items.map(r=>{
      const why=(r.why||'').replace(/\s*\((?:Wirtschaft|Politik|Recht|International|Wissenschaft|Kultur|Sport|Chronik|Wien|Ausland|Inland)(?: · [^()]*)?\)\s*$/,'').trim();
      const group=tokens(r.group||'').filter(t=>!geo(t));
      const tailored=r.direct && r.effect && group.length &&
        group.every(t=>match(t,lex(yes.join(' '))) && !match(t,lex(avoid.join(' '))));
      let answer=why;
      if(r.draft || /Reifegrad:\s*Entwurf\b/i.test(why)){
        answer='Der Entwurf allein ändert die geltenden Regeln noch nicht.';
      }else if(r.group && r.effect && (tailored || !why)){
        answer='Für '+r.group+' · '+r.effect;
      }
      if(!answer || lex(answer)===lex(r.fact||''))return {...r,answer:'',inline:false};
      const cost=wordCount(impactLabel+' '+answer);
      if(cost>remaining)return {...r,answer,inline:false};
      remaining-=cost;
      return {...r,answer,inline:true};
    });
  }
  function selection(data,rows,first,memory={}) {
    const recent=rows.filter(r=>r.days>=0 && r.days<=2 && !r.excluded);
    const handled=recent.filter(r=>r.seen||r.muted);
    // Suppress repeats in Today only. Keep the original reading history and the Radar intact.
    const usable=recent.filter(r=>!r.seen && !r.muted &&
      (r.changed || !handled.some(other=>sameEvent(r,other))));
    const priority=usable.filter(r=>!r.top && (r.edition===data.edition ||
      !r.source && r.fact && (data.brand ? r.days===0 : !first && r.days<=1) && (!r.earlier.length || r.changed) ||
      r.hits.length || r.watches.length || r.semantic || r.liked || r.direct));
    const general=usable.filter(r=>!r.top && r.source && (german.includes(r.source)||worldNews.includes(r.source)) && r.days<=1)
      // Without a teaser the reader learns nothing here („Erwin Wurm zu Gast“).
      .sort((a,b)=>Number(!a.fact)-Number(!b.fact) || Number(!!a.wire)-Number(!!b.wire));
    const pool=unique([...priority,...general]);
    if(memory.mode==='subs'||memory.mode==='free'||memory.disabled?.includes('Die Presse'))
      for(const row of usable)if(!row.top && !pool.includes(row))pool.push(row);
    const result=[];
    const editorial=recent.filter(r=>r.top).sort((a,b)=>a.position-b.position);
    let wordsLeft=readingBudget; // reserve room for source labels within 90 s at 3.2 words/s
    function add(row){
      if(result.length>=5 || result.some(t=>sameEvent(row,t)))return;
      if(isEnglish(row) && result.filter(isEnglish).length>=2)return;
      const size=storySize(row);
      if(size>wordsLeft)return;
      wordsLeft-=size;
      result.push(row);
    }
    for(const row of editorial)if(!row.seen)add(row);
    // Prefer multiple publishers, then fill open slots, even with one feed.
    for(const group of [priority,general,pool]){
      for(const row of group)if(!row.reduced && !result.some(t=>origin(t)===origin(row)))add(row);
      for(const row of group)if(!row.reduced)add(row);
    }
    for(const row of pool)if(row.reduced)add(row);
    return result.filter(r=>r.top).concat(result.filter(r=>!r.top).sort((a,b)=>b.score-a.score));
  }
  function viennaDay(now=new Date()){
    return now.toLocaleDateString('sv-SE',{timeZone:'Europe/Vienna'});
  }
  function ageLabel(d,today=viennaDay()){
    const age=(Date.parse(today)-Date.parse(d))/86400000;
    return age===0?'Heute':age===1?'Gestern':d.slice(8,10)+'.'+d.slice(5,7)+'.';
  }
  if (typeof document==='undefined') { module.exports={compute,selection,withImpact,parse,job,enabled,sameEvent,ageLabel,context}; return; }

  const root=document.getElementById('briefing');
  const data=JSON.parse(document.getElementById('briefing-data').textContent);
  // Single-publisher edition, see prototyp.py. The public app never sets a brand.
  const press=data.brand==='presse';
  if(press)root.dataset.brand='presse';
  const $=sel=>root.querySelector(sel);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const short=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.';
  const icons={
    heute:'M5 3h12q2 0 2 2v14q0 2 2 2H5q-2 0-2-2V5q0-2 2-2z M21 21q1 0 1-2V8 M7 8h8M7 12h8M7 16h4',
    wave:'M2 10v4m4-8v12m4-16v20m4-15v10m4-13v16m4-10v4',
    quellen:'M3 4q5-1 9 2 4-3 9-2v15q-4-1-9 2-5-3-9-2zM12 6v15',
    saved:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5z',
    adjust:'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0M18 17a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0',
    close:'M6 6l12 12M6 18L18 6', next:'M4 12h16m-7-7 7 7-7 7',
    spark:'M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9zm9-1v6m-3-3h6',
    radar:'M12 12l8-8 M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 11v2',
    welt:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
    pause:'M6 4h4v16H6z M14 4h4v16h-4z', play:'M7 4l12 8-12 8z', stop:'M6 6h12v12H6z', check:'M4 12l5 5L20 6',
    more:'M6 9l6 6 6-6', arrow:'M6 18L18 6 M6 6h12v12', plus:'M4 12h16 M12 4v16'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
  let blocked=false;
  function get(k){try{return localStorage.getItem(k);}catch{blocked=true;return null;}}
  function put(k,v){try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch{blocked=true;}}
  function read(k,def){try{return JSON.parse(get(k))??def;}catch{return def;}}
  const space=press?'prototyp:':'';
  const key=space+'aufstand:welt:2', profileKey=space+'presse:interessen:v1', nameKey=space+'presse:name';
  const empty=()=>({read:{},days:{},votes:{},radar:[],notes:{},visited:false,saved:{},subscriptions:[],links:[]});
  let memory={...empty(),...read(key,{})};
  let prefs={text:'',exclude:'',...read(profileKey,{})}, name=get(nameKey)||'';
  function save(){put(key,JSON.stringify(memory));}
  if (!get(key) && !press) {
    // Übernehme nur ausdrücklich gespeicherte Ausgaben und persönliche Favoriten.
    for(const r of data.rows){
      if ([r.edition,...r.earlier].some(e=>e && get('presse:gelesen:'+e)==='1'))
        {memory.read[r.id]=r.rev||'read';memory.days[r.id]=r.date;}
    }
    const fav=read('copilot_prefs',[]);
    if(Array.isArray(fav)) memory.radar=unique(fav.filter(t=>typeof t==='string' && t.trim()));
    memory.visited=Object.keys(memory.read).length>0;
    save();
  }
  // draw() setzt visited vor dem Rendern. Den Einstieg beim Tabwechsel beibehalten.
  const firstVisit=!memory.visited;
  let tab,rows,brief,playing=false,notice='',speech,focusQuestion='',draft='';
  const route=()=>({'#radar':'radar','#welt':'welt','#quellen':press?'heute':'quellen','#saved':'saved'}[location.hash]||'heute');
  const date=data.edition.slice(0,10), slot=data.edition.slice(11);
  const day=new Date(date+'T12:00:00Z');
  const stamp=day.toLocaleDateString('de-AT',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Vienna'});
  const edition={morgen:'Morgen',mittag:'Mittag',nachmittag:'Nachmittag',abend:'Abend',catchup:'Rückblick'}[slot]||'Ausgabe';
  const topic=r=>r.tags?.[0] || r.hits[0] && pretty(r.hits[0]) || (r.watches.length?'Radar':'Lagebild');
  const title=r=>r.title.replace(/\s*\[premium\]/ig,'');
  const byId=id=>rows.find(r=>r.id===id);
  function listenText() {
    return brief.map(r=>title(r)+'. '+(r.fact||'')).join(' ');
  }
  // Match only the current public version of each item. No profile leaves the device.
  let manifest=null, loading=null, request=null, objectUrl='', checkedClips=0;
  const speedOptions=[.85,1,1.15,1.3,1.5];
  let speed=speedOptions.includes(memory.speed)?memory.speed:1;
  let loadedClips=[];
  function getClips(){
    if(objectUrl)return loadedClips;
    if(!manifest || manifest.edition!==data.edition || !brief?.length)return [];
    const clips=brief.map(r=>manifest.clips?.[r.id]);
    return clips.filter((c,i)=>c && c.title===brief[i].title && c.fact===(brief[i].fact||'')
      && /^[a-f0-9]{64}\.mp3$/.test(c.file) && c.seconds>0 && c.seconds<190);
  }
  function stop(){
    request?.abort();request=null;
    const player=$('#recording');
    if(player){
      player.onplay=player.onpause=player.onended=player.onerror=null;
      player.pause();player.removeAttribute('src');player.load();
    }
    if(objectUrl)URL.revokeObjectURL(objectUrl);
    objectUrl='';loadedClips=[];playing=false;
    if(speech){speech=null;window.speechSynthesis?.cancel();}
  }
  function paintAudio(){
    const button=$('[data-act=audio]');
    const dock=$('#dock');
    dock.hidden=!objectUrl&&!speech&&!request;
    $('#dock-stop').hidden=!!objectUrl;
    $('#dock-stop').textContent=request?'Laden abbrechen':'Vorlesen stoppen';
    $('#recording').hidden=!objectUrl;
    $('#audio-tools').hidden=!objectUrl;
    $('#speed').textContent=String(speed).replace('.',',')+'×';
    if(!button)return;
    const clips=getClips();
    const voices=unique(clips.map(c=>c.lang==='en'?'Alba':'Jürgen')).join(' & ');
    const msg=$('#voice-state');
    const player=$('#recording');
    const busy=!!request;
    button.innerHTML=busy?icon('stop')+' Abbrechen':
        playing?(speech?icon('stop')+' Stoppen':icon('pause')+' Pause'):
        objectUrl&&!player.ended?icon('play')+' Weiter':playLabel();
    msg.textContent=speech?'Gerätestimme':busy?'Audio wird geladen …':
      voices?(clips.length<brief.length?clips.length+' von '+brief.length+' vertont · ':'KI-Stimme · ')+voices:loading?'Audio wird geprüft …':press?'Vorgelesen von deinem Gerät':'Noch keine Aufnahme';
    $('#device-audio').hidden=!!(press||busy||objectUrl||speech||(voices&&clips.length===brief.length)||loading||!window.speechSynthesis);
  }
  function checkClips(force=false){
    if(press)return Promise.resolve();
    if(loading)return loading;
    if(!force && Date.now()-checkedClips<45000)return Promise.resolve();
    checkedClips=Date.now();
    const controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),9000);
    loading=fetch('stimmen/index.json',{cache:'reload',signal:controller.signal})
      .then(resp=>{if(!resp.ok)throw Error();return resp.json();})
      .then(index=>{if(index.edition===data.edition)manifest=index;})
      .catch(()=>{}).finally(()=>{loading=null;clearTimeout(timeout);paintAudio();});
    paintAudio();
    return loading;
  }
  function playTrack(player){
    const current=objectUrl;
    player.playbackRate=speed;
    player.play().catch(error=>{
      if(player!==$('#recording')||objectUrl!==current||!objectUrl||error.name==='AbortError')return;
      if(error.name==='NotAllowedError')toast('Bereit. Tippe im Player auf Play.');
      else audioFailed();
    });
  }
  function audioFailed(){
    stop();paintAudio();
    if(!$('#device-audio'))return toast('Audio nicht verfügbar.');
    $('#device-audio').hidden=!window.speechSynthesis;
    $('#voice-state').textContent='Audio nicht verfügbar. Erneut versuchen.';
  }
  async function toggleAudio(){
    const player=$('#recording');
    if(request||speech){stop();paintAudio();return;}
    if(press)return readOnDevice();
    if(objectUrl){
      if(player.paused)playTrack(player);else player.pause();
      return;
    }
    const task=request=new AbortController();
    paintAudio();
    const timeout=setTimeout(()=>task.abort(),30000);
    try{
      if(getClips().length<brief.length)await checkClips(true);
      if(request!==task)return;
      const clips=getClips();
      if(!clips.length){
        request=null;paintAudio();
        toast('Noch keine Aufnahme für diese Auswahl. Nutze vorerst die Gerätestimme.');
        return;
      }
      const results=await Promise.allSettled(clips.map(async clip=>{
        const res=await fetch('stimmen/'+clip.file,{signal:task.signal});
        if(!res.ok)throw Error();
        const bytes=new Uint8Array(await res.arrayBuffer());
        if(bytes[0]!==255 || bytes.length!==Math.round(clip.seconds*8000))throw Error();
        return bytes;
      }));
      if(request!==task)return;
      const parts=results.filter(r=>r.status==='fulfilled').map(r=>r.value);
      if(!parts.length)throw Error('No playable clips');
      loadedClips=clips.filter((_,i)=>results[i].status==='fulfilled');
      if(parts.length<brief.length)toast(parts.length+' von '+brief.length+' Beiträgen verfügbar.');
      // One local MP3 supports scrubbing and uninterrupted transitions on mobile.
      objectUrl=URL.createObjectURL(new Blob(parts,{type:'audio/mpeg'}));
      player.onplay=()=>{playing=true;paintAudio();};
      player.onpause=player.onended=()=>{playing=false;paintAudio();};
      player.onerror=audioFailed;
      player.defaultPlaybackRate=speed;
      request=null;player.src=objectUrl;paintAudio();playTrack(player);
    }catch{if(request===task)audioFailed();}
    finally{clearTimeout(timeout);}
  }
  function readOnDevice(){
    if(!window.speechSynthesis||speech)return;
    stop();
    const utterance=speech=new SpeechSynthesisUtterance(listenText());
    utterance.lang='de-AT';
    utterance.rate=speed;
    utterance.onend=utterance.onerror=e=>{
      if(speech!==utterance)return;
      speech=null;playing=false;paintAudio();
      if(e.type==='error')toast('Gerätestimme nicht verfügbar.');
    };
    playing=true;paintAudio();window.speechSynthesis.speak(utterance);
  }
  function playerMarkup(){
    return `<section class="voice-box" aria-label="Audiobriefing">
      <div class="voice-line"><span id="voice-state" role="status">Audio wird geprüft …</span>
      <button id="device-audio" hidden data-act="device">Gerätestimme nutzen</button>
      </div></section>`;
  }
  // The actual media element lives outside the view that changes on navigation.
  root.innerHTML=`<div id="view"></div><section id="dock" aria-label="Wiedergabe" hidden>
      <button id="dock-stop" data-act="close-audio"></button>
      <div id="audio-tools" hidden><button data-act="speed" id="speed" aria-label="Tempo ändern"></button>
      <button data-act="close-audio" aria-label="Player schließen">${icon('close')}</button></div>
      <audio controls playsinline preload="metadata" hidden id="recording" aria-label="Persönliches Briefing"></audio>
    </section>`;
  function reason(r){
    if(r.watches.length && !r.direct) return 'Dein Radar · '+r.watches[0];
    if(r.semantic) return 'Sinngemäß passend · '+r.semantic;
    if(r.hits.length) return 'Deine Interessen · '+r.hits.slice(0,3).map(pretty).join(', ');
    if(r.liked) return 'Ähnlich wie eine von dir markierte Meldung';
    return r.urgent?'Von allgemeiner Bedeutung':'Aus der '+(r.edition===data.edition?'aktuellen Ausgabe':'Ausgabe vom '+short(r.date));
  }
  function badge(source) {
    const [mark,color]=brands[source]||[source.slice(0,1),'#26395c'];
    return `<span aria-hidden="true" class="mark" style="background:${color}">${esc(mark)}</span>`;
  }
  function access(r) {
    if(isOpen(r))return 'Ohne Abo';
    if((memory.subscriptions||[]).includes(origin(r)))return 'Mein Abo';
    return r.premium || /\[premium\]/i.test(r.title)?'Original mit Abo':'';
  }
  const linkAttrs='target="_blank" rel="noopener noreferrer"';
  const eventDate=r=>ageLabel(r.date);
  function pin(r) {
    const marked=!!memory.saved[r.id];
    return `<button class="round pin" data-act="pin" aria-pressed="${marked}" aria-label="${marked?'Aus Leseliste entfernen':'Für später speichern'}">${icon('saved')}</button>`;
  }
  function card(r){
    const type=access(r);
    const extra=context(r,data);
    const personalised=r.changed||r.watches.length||r.semantic||r.hits.length||r.liked;
    const impact=r.answer?'<div class="impact"><h3>'+impactLabel+'</h3><p>'+esc(r.answer)+'</p></div>':'';
    const background=r.why && !r.why.startsWith(r.answer) && lex(r.why)!==lex(r.fact||'');
    return `<article data-story="${esc(r.id)}">
      <div class="bylineNew">${press?'<span class="source">'+esc(topic(r)==='Lagebild'?'Aktuell':topic(r))+'</span>':
        '<a class="source" href="'+esc(r.link)+'" '+linkAttrs+'>'+badge(origin(r))+esc(publisher(r))+'</a>'}
        <span class="when">${eventDate(r)}${isEnglish(r)?' · EN':''}</span>
        ${type?'<span class="tag">'+type+'</span>':''}${pin(r)}
      </div>
      <h2 ${isEnglish(r)?'lang="en"':''}><a href="${esc(r.link)}" ${linkAttrs}>${esc(title(r))}${r.fact?'':' '+icon('arrow')}</a></h2>
      ${r.fact?'<p>'+esc(r.fact)+'</p>':''}
      ${r.inline?impact:''}
      ${press?'<a class="original" href="'+esc(r.link)+'" '+linkAttrs+'>In der „Presse“ weiterlesen '+icon('arrow')+'</a>':''}
      ${!r.top && !r.inline && personalised?'<div class="why">'+icon('spark')+esc(r.changed?'Aktualisiert':reason(r))+'</div>':''}
      <div class="storybar">
        <details><summary>${impact&&!r.inline?'Was heißt das?':extra?'Weitere Quelle':impact||r.next?'Hintergrund':'Details'} ${icon('more')}</summary>
          <div class="insight">
          ${!r.inline?impact:''}
          ${background?'<h3>KI-Einordnung</h3><p>'+esc(r.why)+'</p>':''}
          ${r.next?'<h3>Worauf es ankommt</h3><p>'+esc(r.next)+'</p>':''}
          ${extra?'<h3>Weitere Einordnung · <a href="'+esc(extra.link)+'" '+linkAttrs+'>'+esc(publisher(extra))+'</a></h3><p>'+esc(extra.fact)+'</p>':''}
          ${r.earlier.length&&!press?'<p class="hint">Auch in der Ausgabe vom '+short(r.earlier[0])+' · <a href="archiv/'+r.earlier[0]+'.html">Vergleichen</a></p>':''}
          ${press?'':'<a class="simple" href="'+esc(r.link)+'" '+linkAttrs+'>Weiterlesen bei '+esc(origin(r)==='Die Presse'?'der Presse':publisher(r))+' '+icon('arrow')+'</a>'}
          <div class="tools"><button data-act="up" aria-pressed="${memory.votes[r.id]?.up===true}">Relevant</button>
          ${r.top?'':'<button data-act="down">Artikel ausblenden</button>'}
          ${suggest(r)?'<button data-act="less">Seltener · '+esc(suggest(r))+'</button>':''}<button data-act="share">Teilen</button></div>
          </div>
        </details>
        <div class="quick"><button class="round" data-act="watch" aria-label="Im Radar beobachten">${icon('radar')}</button>
        <button data-act="read">${icon('check')} Gelesen</button></div>
      </div>
    </article>`;
  }
  const duration=()=>{
    const seconds=Math.round(getClips().reduce((n,c)=>n+c.seconds,0)) || Math.max(5,Math.round(listenText().split(/\s+/).length/3));
    return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
  };
  const playLabel=()=>icon('play')+' Anhören <span>'+duration()+'</span>';
  function today(){
    const n=brief.length;
    const top=brief.filter(r=>r.top), picks=brief.filter(r=>!r.top);
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Vienna',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
    const greeting=hour<5||hour>=18?'Guten Abend':hour<11?'Guten Morgen':'Guten Tag';
    const missed=rows.filter(r=>r.edition===data.edition && (r.excluded||r.muted)).length;
    const read=rows.filter(r=>r.seen && r.days<3);
    const panel=slot==='abend' ? rows.filter(r=>r.days===0 && r.fact && !r.excluded && !r.muted) : [];
    const batch=memory.batch.ids.map(byId).filter(Boolean);
    const hidden=batch.filter(r=>!r.seen && (r.excluded||r.muted)).length;
    const finished=!n && !hidden && (batch.length?batch.every(r=>r.seen):read.some(r=>r.edition===data.edition));
    const noSubs=memory.mode==='subs' && !memory.subscriptions.length;
    const older=memory.mode==='subs' && rows.filter(r=>r.days>2 && !r.muted && !r.excluded)
      .sort((a,b)=>b.date.localeCompare(a.date))[0];
    const emptyText=finished?'Du hast alle Meldungen dieser Auswahl gelesen.':
      hidden?'Du hast die übrigen Meldungen ausgeblendet.':
      noSubs?'Markiere deine Abos unter Quellen oder ändere deine Auswahl.':
      memory.mode==='subs' && !rows.length?'Prüfe, ob deine abonnierten Quellen aktiviert sind.':
      'Für diese Auswahl gibt es gerade keine neuen Meldungen.';
    const intro=n && firstVisit && !name;
    const headline=intro ? (date===viennaDay()?'Was heute zählt':'Nachrichten im Überblick') :
      greeting+(name?', '+name:'')+'.';
    const welcome=n?headline:finished?'Du bist auf Stand.':hidden?'Auswahl ausgeblendet.':'Keine neue Ausgabe.';
    const scope=modes[memory.mode]||'Alle Quellen';
    return `<div class="cover">
      <div class="coverText">
        <div class="edition">${n?icon('wave'):''}${slot==='catchup'||edition==='Ausgabe'?edition:(slot==='mittag'||slot==='nachmittag'?edition+'s':edition)+'ausgabe'}</div>
        <h1>${esc(welcome)}</h1>
        ${intro?'<div class="intro">Lesen oder anhören · ohne Anmeldung</div>':''}
      </div>
        ${n?'<button class="listen" data-act="audio">'+playLabel()+'</button>':
          '<a class="listen" href="'+(finished?'#radar':hidden?'#welt':'#quellen')+'">'+(finished?'Zum Radar':hidden?'Feedback prüfen':'Quellen wählen')+'</a>'}
      ${n?playerMarkup():''}
    </div>
    ${top.length?'<div class="sectionHead"><b>Topmeldungen <span>'+top.length+'</span></b></div>'+top.map(card).join(''):''}
    ${picks.length?'<div class="sectionHead"><b>'+(press&&!prefs.text&&!memory.radar.length?'Außerdem wichtig':'Für dich')+' <span>'+picks.length+'</span></b>'+(press?'':'<a href="#quellen">'+icon('adjust')+scope+'</a>')+'</div>'+picks.map(card).join(''):''}
    ${n?'':'<p class="sub">'+emptyText+'</p>'}
    ${!n && !hidden && !finished && older?'<h3>Zuletzt veröffentlicht</h3>'+mini(older):''}
    ${n?'<button class="primary wide" data-act="finish">'+icon('check')+' Briefing abschließen</button>':''}
    ${!prefs.text&&!memory.radar.length?'<a class="invite" href="#welt"><b>Was interessiert dich?</b><span>Dein Briefing personalisieren</span>'+icon('arrow')+'</a>':''}
    ${memory.radar.length?'<a class="invite" href="#radar"><b>Dein Radar</b><span>'+memory.radar.length+' Beobachtungen · '+rows.filter(r=>r.watches.length&&!r.seen&&!r.excluded&&!r.muted).length+' ungelesene Treffer</span>'+icon('arrow')+'</a>':''}
    ${panel.length?'<details><summary>Der Tag im Rückblick '+icon('more')+'</summary>'+panel.map(r=>mini(r)).join('')+'</details>':''}
    ${missed?'<p class="hint">'+missed+' durch deine Filter ausgeblendet.</p>':''}
    ${read.length?'<details><summary>Schon gelesen ('+read.length+') '+icon('more')+'</summary>'+read.map(r=>mini(r,true)).join('')+'</details>':''}
    ${enabled({},memory)&&!press?'<a class="simple" href="archiv/'+data.edition+'.html">Zum Archiv · '+edition+' '+icon('arrow')+'</a>':''}
    <p class="foot">${press?'Kurztexte mit KI aus öffentlichen Titeln und Teasern der „Presse“ erstellt. Prototyp, kein Angebot der „Presse“.':
      'Kurztexte aus den Feeds oder mit KI erstellt · Originale öffnen beim Anbieter'}</p>`;
  }
  function mini(r,undo=false) {
    return `<div class="mini" data-story="${esc(r.id)}"><small>${short(r.date)} · ${esc(publisher(r))}${isEnglish(r)?' · EN':''} ${esc(access(r))}</small>
      <a href="${esc(r.link)}" ${linkAttrs}>${esc(title(r))} ${icon('arrow')}</a>
      ${undo?'<button data-act="undo">Ungelesen</button>':''}</div>`;
  }
  function savedPage() {
    const saved=Object.values(memory.saved).reverse();
    return `<div class="eyebrow">Für später</div><h1>Leseliste</h1>
      ${saved.length?saved.map(r=>'<div class="savedrow" data-story="'+esc(r.id)+'">'+mini(r)+pin(r)+'</div>').join(''):
        '<div class="empty">'+icon('saved')+'<h2>Noch nichts gespeichert</h2><p>Tippe beim Lesen auf das Lesezeichen. Hier findest du deine Artikel später wieder.</p><a class="primary" href="#heute">Zum Briefing</a></div>'}`;
  }
  function timeline(q,i){
    const list=rows.filter(r=>r.watches.includes(q)&&!r.excluded&&!r.muted).sort((a,b)=>b.date.localeCompare(a.date));
    const count=list.filter(r=>!r.seen).length;
    return `<details class="track" data-index="${i}" ${q===focusQuestion?'open':''}><summary>
      <span class="eyebrow">${count?count+' ungelesen':list.length?'Gelesen':'Noch offen'}</span>
      <span class="question">${esc(q)}</span>${icon('more')}</summary>
      <p class="hint">${list.length?'Wie ordnest du den jeweiligen Treffer ein?':'Noch kein passender Artikel. Versuche ein präzises Stichwort.'}</p>
      ${list.map(r=>`<div class="event" data-story="${r.id}">${mini(r)}
        ${r.fact?'<p>'+esc(r.fact)+'</p>':''}
        <div class="tools">${['Stützt','Widerspricht','Verändert','Offen'].map(v=>`<button data-act="note" aria-pressed="${(memory.notes[JSON.stringify([q,r.id])]||'Offen')===v}">${v}</button>`).join('')}</div>
        <button data-act="${r.seen?'undo':'read'}">${r.seen?'Ungelesen':'Als gelesen markieren'}</button></div>`).join('')}
      <div class="actions"><button data-act="edit">Bearbeiten</button><button data-act="remove">Entfernen</button></div></details>`;
  }
  function radar() {
    const international=rows.filter(r=>isEnglish(r) && !r.muted && !r.excluded && !r.seen);
    const reads=unique(international.map(r=>r.source)).map(name=>international.find(r=>r.source===name));
    return `<div class="eyebrow">Deine Beobachtungen</div><h1>Radar</h1>
      <p class="sub">Welche Frage möchtest du im Blick behalten?</p>
      <form id="track" autocomplete="off"><textarea spellcheck="false" aria-label="Radarfrage" maxlength="180" required rows="3" placeholder="Wie entwickeln sich die Mieten in Wien?">${esc(draft)}</textarea>
      <button class="primary" type="submit">${icon('plus')} Beobachten</button></form>
      ${memory.radar.map(timeline).join('')}
      ${reads.length?'<section class="reading"><h2>Internationale Lektüre</h2><p class="hint">Je ein englischer Originaltitel pro Quelle aus den letzten sieben Tagen. Bei Newslettern bis zu 14 Tage.</p>'+reads.map(r=>mini(r)).join('')+'</section>':''}
      <details class="track" ${day.getUTCDay()===0?'open':''}><summary><span class="eyebrow">Wochenrückblick</span>
      <span class="question">Was hat sich getan?</span>${icon('more')}</summary>
      ${week()}</details>
      <p class="foot">Neue Treffer beim nächsten Laden der App. Deine Fragen bleiben auf diesem Gerät.</p>`;
  }
  function week(){
    const topics=new Map();
    for(const r of rows.filter(r=>!r.muted&&!r.excluded && r.fact)){
      for(const t of unique([...r.watches,...(r.tags||[]).slice(0,1),...r.hits.slice(0,1).map(pretty)])){
        if(!topics.has(t))topics.set(t,[]);
        topics.get(t).push(r);
      }
    }
    const themes=[...topics].filter(([,v])=>new Set(v.map(r=>r.date)).size>1).sort((a,b)=>b[1].length-a[1].length).slice(0,3);
    if(themes.length)return themes.map(([t,rs])=>'<h3>'+esc(t)+'</h3>'+rs.sort((a,b)=>b.date.localeCompare(a.date)).slice(0,3).map(r=>mini(r)).join('')).join('');
    return rows.filter(r=>r.fact&&!r.muted&&!r.excluded).slice(0,5).map(r=>mini(r)).join('') || '<p>Noch keine Entwicklungen.</p>';
  }
  function sources() {
    const mode=memory.mode||'all';
    function line(source) {
      const row={source};
      const isSub=memory.subscriptions.includes(source);
      const selectable=mode==='all'||(mode==='free'?isOpen(row):isSub);
      const active=enabled(row,memory);
      const count=data.rows.filter(r=>origin(r)===source).length;
      return `<div class="publication">
        ${badge(source)}
        <div><b>${esc(publisher(row))}</b>
          <span>${isEnglish(row)?'EN':'DE'} · ${count?count+' Titel':'Keine Titel'}${isOpen(row)?' · Ohne Abo':''}</span>
        </div>
        ${isOpen(row)?'':`<button data-act="subscribe" data-name="${esc(source)}" aria-pressed="${isSub}" aria-label="Mein Abo bei ${esc(source)}" class="abo">${isSub?icon('check'):icon('plus')} Abo</button>`}
        <input aria-label="${esc(source)} im Briefing" type="checkbox" role="switch" name="feed" value="${esc(source)}" ${active?'checked':''} ${selectable?'':'disabled'}>
      </div>`;
    }
    return `<div class="eyebrow">Deine Auswahl</div><h1>Quellen</h1>
      <p class="sub">Die Topmeldungen sind für alle gleich. Welche Quellen möchtest du bei den Empfehlungen sehen?</p>
      <div class="segments" role="group" aria-label="Zugang">
        ${Object.entries(modes).map(([k,label])=>`<button data-act="mode" data-item="${k}" aria-pressed="${mode===k}">${label}</button>`).join('')}
      </div>
      <p class="hint">${mode==='free'?'Nur Quellen, die üblicherweise frei zugänglich sind. Der Anbieter entscheidet über den Zugang.':
        mode==='subs'?'Markiere deine Abos mit „+ Abo“. Anmelden kannst du dich direkt beim Anbieter.':'Mit „+ Abo“ merkst du dir bestehende Abos. Es wird nichts gekauft oder freigeschaltet.'}</p>
      <h3>Deutschsprachig</h3><div class="group">${german.map(line).join('')}</div>
      <h3>International</h3><div class="group">${providers.map(line).join('')}</div>
      <a class="primary wide" href="#heute">Briefing ansehen ${icon('next')}</a>
      <h3>Weitere Zeitungen</h3>
      <p class="hint">Lege hier einen Direktlink zu deiner Zeitung ab. Diese Links bleiben auf deinem Gerät. Ihre Artikel werden nicht ins Briefing importiert.</p>
      ${memory.links.map((item,i)=>`<div class="external"><a href="${esc(item.url)}" ${linkAttrs}>${esc(item.label)} ${icon('arrow')}</a><button data-act="unlink" data-item="${i}" aria-label="Link entfernen">${icon('close')}</button></div>`).join('')}
      <form id="addpaper" autocomplete="off">
        <label>Name der Zeitung<input name="label" value="${esc(paperDraft?.label)}" required maxlength="45" placeholder="Meine Zeitung"></label>
        <label>Website<input type="url" name="url" value="${esc(paperDraft?.url)}" required maxlength="500" placeholder="https://…" autocapitalize="off"></label>
        <button class="chip">${icon('plus')} Direktlink speichern</button>
      </form>`;
  }
  function appearance(){
    root.dataset.size=memory.size||'normal';
    root.dataset.tone=memory.tone||'auto';
    const meta=document.querySelector('meta[name=theme-color]');
    if(meta)meta.content=getComputedStyle(root).getPropertyValue('--paper').trim();
  }
  function masthead() {
    function choices(key,options,defaultKey) {
      return Object.entries(options).map(([value,label])=>
        `<button data-act="${key}" data-item="${value}" aria-pressed="${(memory[key]||defaultKey)===value}">${label}</button>`).join('');
    }
    return `<div class="masthead">
      <a href="#heute" class="logo">auf-stand${press?'<em>mit Artikeln der „Presse“ · Prototyp</em>':''}${tab==='heute'?'<span>'+esc(stamp)+'</span>':''}</a>
      <button data-act="appearance" class="round type" aria-label="Darstellung" aria-haspopup="dialog">Aa</button>
      <a href="${tab==='saved'?'#heute':'#saved'}" class="round library" aria-label="${tab==='saved'?'Schließen':'Leseliste'}">${icon(tab==='saved'?'close':'saved')}</a>
    </div>
    <dialog aria-label="Darstellung">
      <div class="sectionHead"><b>Darstellung</b><button class="round" data-act="close" aria-label="Schließen">${icon('close')}</button></div>
      <h3>Schriftgröße</h3><div class="segments">${choices('size',{small:'Klein',normal:'Standard',large:'Groß'},'normal')}</div>
      <h3>Farben</h3><div class="segments">${choices('tone',{auto:'System',light:'Hell',dark:'Dunkel'},'auto')}</div>
      <p class="sample">Die Welt in deinem Tempo.</p>
    </dialog>`;
  }
  function world(){
    const fields=profileDraft||{...prefs,name,meaning:memory.meaning};
    const votes=Object.entries(memory.votes);
    const ideas=unique(votes.filter(([,v])=>v.up).flatMap(([,v])=>v.keys)).filter(t=>!match(t,lex(prefs.text))).slice(0,4);
    return `<div class="eyebrow">Persönliches Profil</div><h1>Meine Welt</h1>
      <p class="sub">Was sollte auf-stand wissen, um die richtigen Nachrichten für dich zu finden?</p>
      <form id="profile" autocomplete="off">
      <label>Deine Interessen<textarea name="text" rows="5" maxlength="600" spellcheck="false" placeholder="Ich wohne in Wien zur Miete und verfolge, wie sich KI auf den Strombedarf auswirkt.">${esc(fields.text)}</textarea></label>
      <label>Themen ausblenden<input name="exclude" maxlength="200" value="${esc(fields.exclude)}" placeholder="z. B. Fußball, Promis"></label>
      ${press?'':`<fieldset class="matching">
        <label><input name="meaning" type="checkbox" ${fields.meaning?'checked':''}>Nach Bedeutung auswählen</label>
        <p class="hint">Vergleicht deine Interessen und Radarfragen auch mit anders formulierten englischen und deutschen Texten. Der erste Download von jsDelivr und Hugging Face umfasst ca. 135 MB.</p>
      </fieldset>`}
      <label>Vorname · optional<input name="name" maxlength="32" value="${esc(fields.name)}"></label>
      ${ideas.length?'<p class="hint">Aus deinem Feedback · Zum Übernehmen antippen</p>'+ideas.map(t=>'<button type="button" class="chip" data-act="idea">'+esc(pretty(t))+'</button>').join(''):''}
      <p class="hint">Dein Text, dein Radar und dein Lesestand bleiben in diesem Browser.</p>
      <button class="primary wide">Briefing aktualisieren</button></form>
      <details><summary>Feedback und Lesestand ${icon('more')}</summary>
        ${votes.map(([k,v])=>'<div class="mini" data-story="'+esc(k)+'"><small>'+(v.up?'Relevant':v.less?'Seltener':'Ausgeblendet')+'</small>'+esc(v.title)+'<button data-act="resetvote">Zurücknehmen</button></div>').join('') || '<p class="hint">Noch keine Bewertungen.</p>'}
        <p class="hint">Gelesene Quellen und Bewertungen werden für bis zu 30 Tage berücksichtigt.</p>
        <button data-act="clear">Profil, Radar und Lesestand zurücksetzen</button></details>
      <details><summary>Wie wird ausgewählt? ${icon('more')}</summary>
        <p class="hint">Bis zu fünf Meldungen. Gewichte im Ranking: 30 % persönliche Relevanz, 25 % Neuigkeit, 20 % öffentliche Bedeutung, 15 % Betroffenheit und 10 % neue Perspektiven. Die ersten drei Meldungen der Ausgabe stehen vor den Empfehlungen und bleiben unabhängig von deinem Profil. „Seltener“ stuft ähnliche Beiträge zurück. Falls Plätze frei bleiben, können sie weiter erscheinen.</p>
        <p class="hint">Wir vergleichen Stichwörter und Synonyme. ${press?'':'Optional vergleicht ein mehrsprachiges Modell auf deinem Gerät die Bedeutung deiner ersten 20 Interessen und 30 Radarfragen mit Überschriften und verfügbaren Kurztexten.'} Die Zuordnung kann irren. Radar-Treffer sind Hinweise, keine Belege für eine Annahme. Der Versand bleibt unabhängig vom Gerät.</p></details>
      ${press?'':`<a class="simple" href="#quellen">Quellen und Abos ${icon('next')}</a>
      <a class="simple" href="dossier.html">Themen, Profil, Podcast &amp; Push ${icon('arrow')}</a>
      <a class="simple" href="archiv/index.html">Alle Ausgaben ${icon('arrow')}</a>
      <a class="simple" href="nyt/">NYT Briefing ${icon('arrow')}</a>`}`;
  }
  let scores={}, active='', worker, deadline, status='', pendingScores=null;
  function showStatus(message) {
    status=message;
    if($('#model')) $('#model').textContent=message;
  }
  function release(){
    clearTimeout(deadline);
    if(worker) worker.terminate();
    worker=null;
  }
  function syncModel(){
    const input=memory.meaning?job(data,prefs,memory):null;
    const id=input?JSON.stringify(input):'';
    if(active===id)return;
    release();
    active=id; scores={}; pendingScores=null;
    if(!input)return showStatus('');
    if(!input.stories.length)return showStatus('');
    if(!input.interests.length && !input.questions.length && !input.avoid.length)
      return showStatus('Für die semantische Auswahl fehlt noch ein Interesse oder eine Radarfrage.');
    const failed=()=>{
      if(active!==id)return;
      release();
      showStatus('Modell nicht verfügbar. Stichwörter und Synonyme bleiben aktiv.');
    };
    showStatus('Sprachmodell wird geladen …');
    try {
      const current=worker=new Worker('semantic.js',{type:'module'});
      deadline=setTimeout(failed,180000);
      current.onerror=failed;
      current.onmessage=({data:reply})=>{
        if(current!==worker || active!==id)return;
        if(reply.error) return failed();
        if(reply.ready) return current.postMessage(input);
        if(!reply.scores)return showStatus('Vergleiche Bedeutungen · '+reply.progress+' %');
        release();
        if(playing || request || objectUrl || (tab==='heute' && ($('dialog[open]') || $('details[open]') || $('main').scrollTop))){
          pendingScores=reply.scores;
          showStatus('Neue Auswahl bereit.');
          if(tab==='heute')$('#apply-model').hidden=false;
          return;
        }
        scores=reply.scores;
        showStatus('Nach Bedeutung ausgewählt · auf diesem Gerät');
        if(!memory.batch?.semantic) delete memory.batch;
        if(tab==='heute')draw(false);
      };
    } catch { failed(); }
  }
  function draw(reset=true){
    const before=brief?.map(r=>r.id).join();
    tab=route();
    const previous=$('main')?.scrollTop||0;
    syncModel();

    rows=compute(data,prefs,memory,scores);
    const current=memory.batch?.edition===data.edition;
    const stale=date<viennaDay();
    const revision = 'v5:'+data.rows.filter(r=>r.edition===data.edition || (enabled(r,memory) && r.source)).map(r=>r.id+(r.rev||'')).join();
    if (tab==='heute' && (!current || memory.batch.revision!==revision)) {
      memory.batch={edition:data.edition,revision,semantic:!!Object.keys(scores).length,ids:selection(data,rows,!memory.visited,memory).map(r=>r.id)};
      memory.visited=true;
      save();
    }
    brief=withImpact((memory.batch?.ids||[]).map(byId).filter(r=>r&&!r.seen&&!r.muted&&!r.excluded),prefs);
    if(before!==brief.map(r=>r.id).join() && (objectUrl||request||speech))stop();
    $('#view').innerHTML=`${masthead()}
      <main tabindex="-1"><p id="stale" class="alert" ${stale?'':'hidden'}>${press?'Ausgabe vom '+short(date):`Gespeicherte Ausgabe vom ${short(date)} · <button data-act="refresh">Neu laden</button>`}</p>${blocked?'<p class="alert">Speicher blockiert. Änderungen gelten nur bis zum Neuladen.</p>':''}
      <div class="hint" id="model" role="status">${esc(status)}</div>
      <button id="apply-model" class="chip" data-act="apply-model" ${pendingScores && tab==='heute'?'':'hidden'}>Neue Auswahl anzeigen</button>
      ${({welt:world,radar,heute:today,quellen:sources,saved:savedPage})[tab]()}</main>
      <nav aria-label="Hauptnavigation">${Object.entries({heute:'Heute',radar:'Radar',...(press?{}:{quellen:'Quellen'}),welt:'Meine Welt'}).map(([k,v])=>`<a href="#${k}" ${k===tab?'aria-current="page"':''}>${icon(k)}${v}</a>`).join('')}</nav>
      <div role="status" id="meldung"></div>`;
    root.dataset.tab=tab;
    appearance();
    if($('#voice-state'))checkClips();
    paintAudio();
    $('main').scrollTop=reset?0:previous;
    if(notice){toast(notice);notice='';}
  }
  let timer;
  function toast(msg){
    clearTimeout(timer);
    $('#meldung').textContent=msg;
    timer=setTimeout(()=>{$('#meldung').textContent='';},3400);
  }
  function go(to){
    if(tab===to)draw();else location.hash=to;
  }
  function mark(r){
    memory.read[r.id]=r.rev||'read';
    memory.days[r.id]=date;
  }
  function suggest(r){
    return r.tags?.[0] || r.hits[0] && pretty(r.hits[0]) ||
      title(r).split(/[^\p{L}]+/u).filter(w=>w.length>=4 && !stopWords.has(norm(w))).slice(0,2).join(' ');
  }
  function forgetQuestion(q){
    memory.radar=memory.radar.filter(t=>t!==q);
    for(const k of Object.keys(memory.notes))if(JSON.parse(k)[0]===q)delete memory.notes[k];
  }
  let editing='', profileDraft=null, paperDraft=null;
  function keepDraft(form){
    if(form?.id==='profile'){
      const d=new FormData(form);
      profileDraft={text:d.get('text'),exclude:d.get('exclude'),name:d.get('name'),meaning:d.has('meaning')};
    }else if(form?.id==='track')draft=form.querySelector('textarea').value;
    else if(form?.id==='addpaper')paperDraft=Object.fromEntries(new FormData(form));
  }
  root.addEventListener('input',e=>keepDraft(e.target.form));
  root.addEventListener('submit',e=>{
    e.preventDefault();
    const f=e.target;
    if(f.id==='addpaper'){
      const d=new FormData(f);
      const label=d.get('label').trim();
      let url;
      try{ url=new URL(d.get('url')); }catch{return toast('Bitte gib eine gültige Adresse an.');}
      if(!label||url.protocol!=='https:'||url.username||url.password||url.search||url.hash)
        return toast('Bitte nur Name und HTTPS-Adresse ohne Parameter oder Anmeldedaten eingeben.');
      if(memory.links.some(l=>l.url===url.href))return toast('Schon gespeichert.');
      paperDraft=null;
      memory.links.push({label,url:url.href});
      save();draw(false);toast('Direktlink gespeichert.');return;
    }
    if(f.id==='profile'){
      const d=new FormData(f);
      profileDraft=null;
      name=d.get('name').trim();
      prefs={text:d.get('text').trim(),exclude:d.get('exclude').trim()};
      memory.meaning=d.has('meaning');
      put(nameKey,name||null);
      put(profileKey,JSON.stringify(prefs));
      delete memory.batch;
      save();
      notice='Dein Briefing wurde aktualisiert.';
      go('heute');
    }
    if(f.id==='track'){
      const q=f.querySelector('textarea').value.trim();
      if(!parse(q).yes.length)return toast('Bitte nenne ein konkretes Thema.');
      if(editing && editing!==q)forgetQuestion(editing);
      memory.radar=unique([q,...memory.radar]);
      focusQuestion=q; editing=''; draft='';
      delete memory.batch; save(); draw();
      $('.track').scrollIntoView({block:'nearest'});
    }
  });
  root.addEventListener('change',e=>{
    if(e.target.name!=='feed')return;
    const source=e.target.value;
    const off=new Set(memory.disabled);
    if(e.target.checked)off.delete(source);else off.add(source);
    memory.disabled=[...off];
    delete memory.batch;save();syncModel();
  });
  root.addEventListener('click',e=>{
    const button=e.target.closest('[data-act]');
    if(!button)return;
    const r=byId(button.closest('[data-story]')?.dataset.story);
    const q=memory.radar[button.closest('[data-index]')?.dataset.index];
    const act=button.dataset.act;
    if(q)focusQuestion=q;
    switch(act){
      case 'appearance': $('dialog').showModal();return;
      case 'close': $('dialog').close();return;
      case 'size':
      case 'tone':
        memory[act]=button.dataset.item;
        for(const b of button.parentElement.children)b.setAttribute('aria-pressed',String(b===button));
        appearance();save();return;
      case 'pin':{
        const id=button.closest('[data-story]').dataset.story;
        if(memory.saved[id])delete memory.saved[id];
        else if(r)memory.saved[id]={id,title:r.title,link:r.link,date:r.date,source:r.source,premium:r.premium};
        save();
        if(tab==='saved')draw(false);else {
          button.setAttribute('aria-pressed',String(!!memory.saved[id]));
          button.setAttribute('aria-label',memory.saved[id]?'Aus Leseliste entfernen':'Für später speichern');
        }
        toast(memory.saved[id]?'In der Leseliste gespeichert.':'Aus der Leseliste entfernt.');return;
      }
      case 'unlink':
        if(!confirm('Diesen Direktlink entfernen?'))return;
        memory.links.splice(Number(button.dataset.item),1);break;
      case 'mode':
        memory.mode=button.dataset.item;
        delete memory.batch;break;
      case 'subscribe':{
        const source=button.dataset.name;
        const subs=new Set(memory.subscriptions);
        if(subs.has(source))subs.delete(source);
        else {subs.add(source);memory.disabled=(memory.disabled||[]).filter(n=>n!==source);}
        memory.subscriptions=[...subs];
        delete memory.batch;break;
      }
      case 'apply-model':
        if(!pendingScores)return;
        scores=pendingScores;pendingScores=null;delete memory.batch;
        showStatus('Nach Bedeutung ausgewählt · auf diesem Gerät');
        go('heute');return;
      case 'refresh': location.reload(); return;
      case 'audio': toggleAudio();return;
      case 'close-audio': stop();paintAudio();return;
      case 'device': readOnDevice();return;
      case 'speed':
        speed=speedOptions[(speedOptions.indexOf(speed)+1)%speedOptions.length];
        memory.speed=speed;save();
        $('#recording').playbackRate=speed;
        paintAudio();return;
      case 'share':
        if(navigator.share)navigator.share({title:title(r),url:r.link}).catch(()=>{});
        else if(navigator.clipboard)navigator.clipboard.writeText(r.link).then(()=>toast('Link kopiert')).catch(()=>toast('Bitte den Quellenlink kopieren.'));
        else toast('Bitte den Quellenlink kopieren.');
        return;
      case 'watch':
        if(draft.trim() && draft!==suggest(r) && !confirm('Entwurf durch dieses Thema ersetzen?'))return;
        editing='';draft=suggest(r);focusQuestion='';go('radar');return;
      case 'edit':
        if(draft.trim() && draft!==q && !confirm('Entwurf durch diese Frage ersetzen?'))return;
        editing=q;draft=q;draw();$('#track textarea').focus();return;
      case 'remove':
        if(!confirm('Diese Frage mit deinen Einordnungen entfernen?'))return;
        forgetQuestion(q);if(editing===q){editing='';draft='';}focusQuestion='';delete memory.batch;break;
      case 'note':
        memory.notes[JSON.stringify([q,r.id])]=button.textContent;
        mark(r); break;
      case 'finish':
        brief.forEach(mark);break;
      case 'read': mark(r);break;
      case 'undo':
        delete memory.read[r.id];delete memory.batch;break;
      case 'idea':
        $('#profile textarea').value+=($('#profile textarea').value?', ':'')+button.textContent;
        keepDraft($('#profile'));button.remove();return;
      case 'up':
      case 'down':
      case 'less':
        if(act==='up' && memory.votes[r.id]?.up)delete memory.votes[r.id];
        else memory.votes[r.id]={title:title(r),keys:tokens(suggest(r)),up:act==='up',less:act==='less'};
        memory.days[r.id]=date;
        if(act==='less')delete memory.batch;
        notice=act==='less'?'Ähnliche Themen werden seltener gezeigt.':act==='up'?'Feedback gespeichert.':'Ausgeblendet. In „Meine Welt“ rückgängig machen.';
        break;
      case 'resetvote':delete memory.votes[r.id];delete memory.batch;break;
      case 'clear':
        if(!confirm('Profil, Radar, Leseliste, Quellen, Direktlinks und Lesestand auf diesem Gerät löschen?'))return;
        profileDraft=paperDraft=null;
        prefs={text:'',exclude:''}; name='';memory=empty();speed=1;editing='';focusQuestion='';draft='';
        put(profileKey,null);put(nameKey,null);notice='Zurückgesetzt.';break;
      default:return;
    }
    save();draw(false);
  });
  for (const [id,d] of Object.entries(memory.days)){
    if(Date.parse(date)-Date.parse(d)>30*86400000){
      delete memory.days[id];delete memory.read[id];delete memory.votes[id];
      for(const k of Object.keys(memory.notes))if(JSON.parse(k)[1]===id)delete memory.notes[k];
    }
  }
  save();
  window.addEventListener('hashchange',()=>draw());
  window.addEventListener('pagehide',()=>{stop();paintAudio();});
  window.addEventListener('pageshow', event=>{
    if(!event.persisted || tab!=='heute')return;
    memory={...empty(),...read(key,memory)};
    const fresh=read(profileKey,{text:'',exclude:''});
    if (fresh.text!==prefs.text || fresh.exclude!==prefs.exclude) {
      prefs=fresh; delete memory.batch;
    }
    draw(false);
  });
  // Bei erneutem Öffnen eine neue Ausgabe anbieten, ohne Texteingaben zu verlieren.
  let checked=Date.now();
  document.addEventListener('visibilitychange',async()=>{
    if(!document.hidden && tab==='heute'){
      for(const el of root.querySelectorAll('article[data-story] .when')){
        const r=byId(el.closest('article').dataset.story);
        if(r)el.textContent=eventDate(r)+(isEnglish(r)?' · EN':'');
      }
      $('#stale').hidden=date>=viennaDay();
    }
    if(press || document.hidden || tab!=='heute' || Date.now()-checked<60000 || location.protocol==='file:')return;
    checked=Date.now();
    try{
      const response=await fetch('index.html',{cache:'no-store'});
      if(!response.ok)return;
      const latest=(await response.text()).match(/<header class="lagebild-header" data-ausgabe="([^"]+)"/);
      if(latest && latest[1]!==data.edition && tab==='heute' && !$('#new-edition')){
        const button=document.createElement('button');
        button.id='new-edition';button.className='primary wide';
        button.textContent='Neue Ausgabe laden';
        button.onclick=()=>location.reload();
        $('main').prepend(button);
        $('main').scrollTop=0;
      }
    }catch{}
  });
  setInterval(()=>{
    if(!document.hidden && $('#voice-state') && !playing && !request && !objectUrl && getClips().length<brief.length)checkClips();
  },60000);
  draw();
  document.querySelector('.app').hidden=true;
  root.hidden=false;
  if (!press && 'serviceWorker' in navigator && location.protocol==='https:') {
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
})();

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
  const providers=['Reuters','Import AI','Interconnects','One Useful Thing','OpenAI','Google DeepMind','Google Research'];
  const names=new Map(providers.map(name=>[norm(name).replaceAll(' ',''),name]));
  function tokens(s) {
    // Treat publisher names as units. “One Useful Thing” must not match “one”.
    const text=norm(s).replace(/\b(import ai|one useful thing|google research|google deepmind)\b/g,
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
  const publisher=r=>r.source==='Reuters'?'Reuters via Google News':r.source;
  const enabled=(row,memory)=>!row.source || !(memory.disabled||[]).includes(row.source);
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
    const negative=unique([...p.no,...tokens(prefs.exclude)]);
    const questions=memory.radar.map(q=>({q,...parse(q)}));
    const today=data.edition.slice(0,10);
    const age = d => (Date.parse(today)-Date.parse(d))/86400000;
    return data.rows.filter(row=>enabled(row,memory)).map(row=>{
      const text=lex([row.title,row.fact||'',...(row.tags||[]),row.group||'',row.source||''].join(' '));
      const hits=related(p.yes,text).filter(term=>{
        const scoped=p.scopes.filter(pair=>pair.includes(term));
        return !scoped.length || scoped.some(pair=>pair.every(t=>match(t,text)));
      });
      const similarity=scores[row.id];
      const semantic=interests.find((v,i)=>similarity?.interests[i]>=.5 && compatible(v,text))?.t;
      const watches=questions.filter((w,i)=>!w.no.some(t=>match(t,text)) &&
        (related(w.yes,text,true).length || (similarity?.questions[i]>=.54 && compatible(w,text)))).map(w=>w.q);
      const excluded=negative.some(t=>match(t,text)) || similarity?.avoid>=.64;
      const last=memory.read[row.id];
      const changed=!!(last && row.changed && row.rev && last!==row.rev);
      const seen=!!last && !changed;
      const older=row.earlier.length>0;
      const vote=memory.votes[row.id];
      const liked=Object.values(memory.votes).some(v=>v.up && v.keys.some(t=>match(t,text)));
      const direct=!!(row.group && tokens(row.group).some(t=>match(t,lex(prefs.text))));
      const relevant=watches.length ? 1 : Math.min(1,Math.max(semantic?.85:0,hits.length*.5)+(liked?.25:0));
      const fresh=seen ? 0 : (older && !changed ? .55 : 1) / (1 + age(row.date)*.45);
      const publicValue=row.urgent ? 1 : row.edition ? (row.position===0?.85:.65) : .15;
      const impact=direct?1:watches.length?.8:semantic?.65:hits.length?.45:0;
      const insight=!hits.length && !semantic && !liked && !watches.length && row.fact && row.next ? 1 : 0;
      const score=30*relevant+25*fresh+20*publicValue+15*impact+10*insight;
      return {...row,hits,watches,semantic,direct,seen,changed,excluded,liked,score,days:age(row.date),
        muted:vote && !vote.up};
    }).sort((a,b)=>b.score-a.score || b.date.localeCompare(a.date));
  }
  function selection(data,rows,first) {
    const usable=rows.filter(r=>!r.seen && !r.muted && !r.excluded && r.days>=0 && r.days<=2);
    const editorial=usable.filter(r=>r.edition===data.edition ||
      (!first && r.fact && r.days<=1 && (!r.earlier.length || r.changed)));
    const extra=usable.filter(r=>r.hits.length || r.watches.length || r.semantic || r.liked || r.direct);
    const sorted=unique([...editorial,...extra]).sort((a,b)=>b.score-a.score);
    // Ein Platz bleibt für die wichtigste aktuelle Nachricht reserviert.
    const lead=editorial.find(r=>r.edition===data.edition);
    const result=[],titles=new Set(),links=new Set();
    const deferred=[];
    // Prefer a second perspective when two sources cover the same interest.
    for(const row of sorted){
      if(row.source && result.some(r=>r.source===row.source)){
        deferred.push(row);continue;
      }
      if(row.source && result.filter(r=>r.source).length>=2)continue;
      const key=lex(row.title);
      if(titles.has(key) || (row.link && links.has(row.link)))continue;
      titles.add(key);links.add(row.link);result.push(row);
      if(result.length===5)break;
    }
    if(result.length<5 && result.filter(r=>r.source).length===1) {
      const second=deferred.find(r=>!titles.has(lex(r.title)) && (!r.link || !links.has(r.link)));
      if(second)result.push(second);
    }
    if (lead && !result.includes(lead)) {
      const identical=result.findIndex(r=>lex(r.title)===lex(lead.title) || (r.link && r.link===lead.link));
      result[identical<0?Math.min(result.length,4):identical]=lead;
    }
    return result.sort((a,b)=>b.score-a.score);
  }
  if (typeof document==='undefined') { module.exports={compute,selection,parse,job}; return; }

  const root=document.getElementById('briefing');
  const data=JSON.parse(document.getElementById('briefing-data').textContent);
  const $=sel=>root.querySelector(sel);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const short=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.';
  const icons={
    heute:'M4 5h16v14H4z M8 9h8 M8 13h3 M14 13h2',
    radar:'M12 12l8-8 M21 12a9 9 0 1 1-9-9 M17 12a5 5 0 1 1-5-5 M12 11v2',
    welt:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21a8 7 0 0 1 16 0',
    play:'M7 4l12 8-12 8z', stop:'M6 6h12v12H6z', check:'M4 12l5 5L20 6',
    more:'M6 9l6 6 6-6', arrow:'M6 18L18 6 M6 6h12v12', plus:'M4 12h16 M12 4v16'
  };
  const icon=k=>`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
  let blocked=false;
  function get(k){try{return localStorage.getItem(k);}catch{blocked=true;return null;}}
  function put(k,v){try{if(v===null)localStorage.removeItem(k);else localStorage.setItem(k,v);}catch{blocked=true;}}
  function read(k,def){try{return JSON.parse(get(k))??def;}catch{return def;}}
  const key='aufstand:welt:2', profileKey='presse:interessen:v1';
  const empty=()=>({read:{},days:{},votes:{},radar:[],notes:{},visited:false});
  let memory={...empty(),...read(key,{})};
  let prefs={text:'',exclude:'',...read(profileKey,{})}, name=get('presse:name')||'';
  function save(){put(key,JSON.stringify(memory));}
  if (!get(key)) {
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
  let tab,rows,brief,playing=false,notice='',speech,focusQuestion='',draft='';
  const route=()=>({'#radar':'radar','#welt':'welt'}[location.hash]||'heute');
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
  function stop(){
    if (playing) {playing=false; speech=null; window.speechSynthesis?.cancel();}
  }
  function reason(r){
    if(r.watches.length && !r.direct) return 'Dein Radar · '+r.watches[0];
    if(r.direct) return 'KI-Einordnung für '+r.group+(r.effect?' · '+r.effect:'');
    if(r.semantic) return 'Sinngemäß passend · '+r.semantic;
    if(r.hits.length) return 'Deine Interessen · '+r.hits.slice(0,3).map(pretty).join(', ');
    if(r.liked) return 'Ähnlich wie eine von dir markierte Meldung';
    return r.urgent?'Von allgemeiner Bedeutung':'Aus der '+(r.edition===data.edition?'aktuellen Ausgabe':'Ausgabe vom '+short(r.date));
  }
  function source(r){return `<a class="source" href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${r.source?esc(publisher(r))+' · EN':'Die Presse'}${r.title.includes('[premium]')?' · Premium':''} ${icon('arrow')}</a>`;}
  function card(r,i){
    const type=r.changed?'Aktualisiert':r.watches.length?'Radar':r.semantic||r.hits.length||r.liked||r.direct?'Für dich':r.earlier.length?'Bereits berichtet':'Im Überblick';
    return `<article data-story="${r.id}">
      <div class="over"><span class="num">0${i+1}</span> ${esc(type)}<time>${short(r.date)}</time></div>
      <h2 ${r.source?'lang="en"':''}>${esc(title(r))}</h2>
      ${r.source?source(r):''}
      ${r.fact?'<p>'+esc(r.fact)+'</p>':''}
      <div class="why">${esc(reason(r))}</div>
      <details><summary>Vertiefen ${icon('more')}</summary>
        ${r.why?'<h3>KI-Einordnung</h3><p>'+esc(r.why)+'</p>':''}
        ${r.next?'<h3>Worauf es ankommt</h3><p>'+esc(r.next)+'</p>':''}
        ${r.earlier.length?'<p class="hint">Auch in der Ausgabe vom '+short(r.earlier[0])+' · <a href="archiv/'+r.earlier[0]+'.html">Vergleichen</a></p>':''}
        ${r.source?'':source(r)}
        <div class="tools"><button data-act="up" aria-pressed="${memory.votes[r.id]?.up===true}">Relevant</button>
        <button data-act="down">Weniger davon</button><button data-act="share">Teilen</button></div>
      </details>
      <div class="actions"><button data-act="watch">${icon('radar')} Beobachten</button>
      <button data-act="read">${icon('check')} Gelesen</button></div>
    </article>`;
  }
  function dial(n) {
    return `<svg class="dial" aria-hidden="true" viewBox="0 0 100 100">${Array.from({length:40},(_,i)=>
      '<path transform="rotate('+i*9+' 50 50)" d="M50 4v'+(i%8===0?10:6)+'" stroke="'+(i<n*8?'#d65735':'#d6d6c9')+'" stroke-width="2.3"/>').join('')}
      <text x="50" y="61" text-anchor="middle">${n}</text></svg>`;
  }
  function today(){
    const n=brief.length;
    const hour=Number(new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Vienna',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
    const greeting=hour<5||hour>=18?'Guten Abend':hour<11?'Guten Morgen':'Guten Tag';
    const seconds=Math.max(5,Math.round(listenText().split(/\s+/).length/3));
    const missed=rows.filter(r=>r.edition===data.edition && (r.excluded||r.muted)).length;
    const read=rows.filter(r=>r.seen && r.days<3);
    const overview=edition;
    const weekLink=day.getUTCDay()===0?'<a class="invite" href="#radar"><b>Deine Woche</b><span>Entwicklungen der letzten sieben Tage</span>'+icon('arrow')+'</a>':'';
    const panel=slot==='abend' ? rows.filter(r=>r.days===0 && r.fact && !r.excluded && !r.muted) : [];
    return `<div class="intro"><div><div class="eyebrow">${esc(stamp)} · ${edition}</div>
      <h1>${n?greeting+(name?', '+esc(name):'')+'.':'Du bist auf Stand.'}</h1>
      <p class="sub">${n?(n===1?'Eine Meldung':n+' Meldungen')+' · ca. '+seconds+' Sek.': 'Keine weiteren Treffer in dieser Auswahl.'}</p>
      </div>${dial(n)}</div>
      ${n && window.speechSynthesis?'<button class="listen" data-act="audio">'+icon('play')+' Briefing anhören</button>':''}
      ${brief.map(card).join('')}
      ${weekLink}
      ${panel.length?'<details><summary>Der Tag im Rückblick '+icon('more')+'</summary>'+panel.map(r=>mini(r)).join('')+'</details>':''}
      ${n?'<button class="primary wide" data-act="finish">'+icon('check')+' Briefing abschließen</button>':''}
      ${!prefs.text&&!memory.radar.length?'<a class="invite" href="#welt"><b>Gestalte dein Briefing</b><span>Was möchtest du genauer verfolgen?</span>'+icon('arrow')+'</a>':''}
      ${memory.radar.length?'<a class="invite" href="#radar"><b>Dein Radar</b><span>'+memory.radar.length+' Beobachtungen · '+rows.filter(r=>r.watches.length&&!r.seen&&!r.excluded&&!r.muted).length+' ungelesene Treffer</span>'+icon('arrow')+'</a>':''}
      ${missed?'<p class="hint">'+missed+' durch deine Filter ausgeblendet.</p>':''}
      ${read.length?'<details><summary>Schon gelesen ('+read.length+') '+icon('more')+'</summary>'+read.map(r=>mini(r,true)).join('')+'</details>':''}
      <a class="simple" href="archiv/${data.edition}.html">${overview} · Ganze Ausgabe ${icon('arrow')}</a>
      <p class="foot">Die Presse · Mit KI zusammengefasst<br>Internationale Originaltitel · Englisch</p>`;
  }
  function mini(r,undo=false) {
    return `<div class="mini" data-story="${r.id}"><small>${short(r.date)} · ${esc(r.source?publisher(r)+" · EN":topic(r))}</small>
      <a href="${esc(r.link)}" target="_blank" rel="noopener noreferrer">${esc(title(r))} ${icon('arrow')}</a>
      ${undo?'<button data-act="undo">Ungelesen</button>':''}</div>`;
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
    const international=rows.filter(r=>r.source && !r.muted && !r.excluded && !r.seen);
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
  function world(){
    const votes=Object.entries(memory.votes);
    const ideas=unique(votes.filter(([,v])=>v.up).flatMap(([,v])=>v.keys)).filter(t=>!match(t,lex(prefs.text))).slice(0,4);
    return `<div class="eyebrow">Persönliches Profil</div><h1>Meine Welt</h1>
      <p class="sub">Was sollte Auf Stand wissen, um die richtigen Nachrichten für dich zu finden?</p>
      <form id="profile" autocomplete="off">
      <label>Deine Interessen<textarea name="text" rows="5" maxlength="600" spellcheck="false" placeholder="Ich wohne in Wien zur Miete und verfolge, wie sich KI auf den Strombedarf auswirkt.">${esc(prefs.text)}</textarea></label>
      <label>Weniger davon<input name="exclude" maxlength="200" value="${esc(prefs.exclude)}" placeholder="z. B. Fußball, Promis"></label>
      <fieldset class="matching">
        <label><input name="meaning" type="checkbox" ${memory.meaning?'checked':''}>Nach Bedeutung auswählen</label>
        <p class="hint">Vergleicht deine Interessen und Radarfragen auch mit anders formulierten englischen und deutschen Texten. Der erste Download von jsDelivr und Hugging Face umfasst ca. 135 MB. Am besten im WLAN aktivieren.</p>
      </fieldset>
      <details class="feeds"><summary>Internationale Quellen · ${providers.filter(source=>enabled({source},memory)).length} von ${providers.length} ${icon('more')}</summary>
        <p class="hint">Bis zu zwei passende englische Titel pro Briefing. Im Radar findest du weitere Artikel.</p>
        ${providers.map(source=>'<label><input type="checkbox" name="feed" value="'+esc(source)+'" '+(enabled({source},memory)?'checked':'')+'>'+esc(publisher({source}))+'</label>').join('')}
      </details>
      <label>Vorname · optional<input name="name" maxlength="32" value="${esc(name)}"></label>
      ${ideas.length?'<p class="hint">Aus deinem Feedback · Zum Übernehmen antippen</p>'+ideas.map(t=>'<button type="button" class="chip" data-act="idea">'+esc(pretty(t))+'</button>').join(''):''}
      <p class="hint">Dein Text, dein Radar und dein Lesestand bleiben in diesem Browser.</p>
      <button class="primary wide">Briefing aktualisieren</button></form>
      <details><summary>Feedback und Lesestand ${icon('more')}</summary>
        ${votes.map(([k,v])=>'<div class="mini" data-story="'+esc(k)+'"><small>'+(v.up?'Relevant':'Ausgeblendet')+'</small>'+esc(v.title)+'<button data-act="resetvote">Zurücknehmen</button></div>').join('') || '<p class="hint">Noch keine Bewertungen.</p>'}
        <p class="hint">Gelesene Quellen und Bewertungen werden für bis zu 30 Tage berücksichtigt.</p>
        <button data-act="clear">Profil, Radar und Lesestand zurücksetzen</button></details>
      <details><summary>Wie wird ausgewählt? ${icon('more')}</summary>
        <p class="hint">Bis zu fünf Meldungen. Gewichte im Ranking: 30 % persönliche Relevanz, 25 % Neuigkeit, 20 % öffentliche Bedeutung, 15 % Betroffenheit und 10 % neue Perspektiven. Ein Platz ist für die aktuelle Ausgabe reserviert.</p>
        <p class="hint">Wir vergleichen Stichwörter und Synonyme. Optional vergleicht ein mehrsprachiges Modell auf deinem Gerät die Bedeutung deiner ersten 20 Interessen und 30 Radarfragen mit Überschriften und verfügbaren Kurztexten. Die Zuordnung kann irren. Radar-Treffer sind Hinweise, keine Belege für eine Annahme. Der Versand bleibt unabhängig vom Gerät.</p></details>
      <a class="simple" href="dossier.html">Themen, Profil, Podcast &amp; Push ${icon('arrow')}</a>
      <a class="simple" href="archiv/index.html">Alle Ausgaben ${icon('arrow')}</a>
      <a class="simple" href="https://www.diepresse.com/epaper">E-Paper ${icon('arrow')}</a>
      <a class="simple" href="nyt/">NYT Briefing ${icon('arrow')}</a>`;
  }
  let scores={}, active='', worker, deadline, status='';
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
    active=id; scores={};
    if(!input)return showStatus('');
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
        scores=reply.scores;
        showStatus('Nach Bedeutung ausgewählt · auf diesem Gerät');
        if(!memory.batch?.semantic) delete memory.batch;
        // Never interrupt a draft, audio or an article already being read.
        if(tab==='heute' && !playing && !$('details[open]') && !$('main').scrollTop){
          draw(false);
        } else if(tab!=='welt'){
          $('#apply-model').hidden=false;
        }
      };
    } catch { failed(); }
  }
  function draw(reset=true){
    stop();
    tab=route();
    const previous=$('main')?.scrollTop||0;
    syncModel();

    rows=compute(data,prefs,memory,scores);
    const current=memory.batch?.edition===data.edition;
    const stale=Date.parse(new Date().toLocaleDateString('sv-SE',{timeZone:'Europe/Vienna'}))-Date.parse(date)>86400000;
    const revision = data.rows.filter(r=>r.edition===data.edition || (r.source && enabled(r,memory))).map(r=>r.id+(r.rev||'')).join();
    if (tab==='heute' && (!current || memory.batch.revision!==revision)) {
      memory.batch={edition:data.edition,revision,semantic:!!Object.keys(scores).length,ids:selection(data,rows,!memory.visited).map(r=>r.id)};
      memory.visited=true;
      save();
    }
    brief=(memory.batch?.ids||[]).map(byId).filter(r=>r&&!r.seen&&!r.muted&&!r.excluded);
    root.innerHTML=`<div class="brand"><a href="#heute"><i></i>Auf Stand</a><span>${rows.some(r=>r.source)?'International':'Die Presse'}</span></div>
      <main tabindex="-1">${stale?'<p class="alert">Gespeicherte Ausgabe vom '+short(date)+' · <button data-act="refresh">Neu laden</button></p>':''}${blocked?'<p class="alert">Speicher blockiert. Änderungen gelten nur bis zum Neuladen.</p>':''}
      <div class="hint" id="model" role="status">${esc(status)}</div>
      <button id="apply-model" class="chip" data-act="apply-model" hidden>Neue Auswahl anzeigen</button>
      ${tab==='welt'?world():tab==='radar'?radar():today()}</main>
      <nav aria-label="Hauptnavigation">${Object.entries({heute:'Heute',radar:'Radar',welt:'Meine Welt'}).map(([k,v])=>`<a href="#${k}" ${k===tab?'aria-current="page"':''}>${icon(k)}${v}</a>`).join('')}</nav>
      <div role="status" id="meldung"></div>`;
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
  let editing='';
  root.addEventListener('submit',e=>{
    e.preventDefault();
    const f=e.target;
    if(f.id==='profile'){
      const d=new FormData(f);
      name=d.get('name').trim();
      prefs={text:d.get('text').trim(),exclude:d.get('exclude').trim()};
      memory.disabled=providers.filter(source=>!d.getAll('feed').includes(source));
      memory.meaning=d.has('meaning');
      put('presse:name',name||null);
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
  root.addEventListener('click',e=>{
    const button=e.target.closest('[data-act]');
    if(!button)return;
    const r=byId(button.closest('[data-story]')?.dataset.story);
    const q=memory.radar[button.closest('[data-index]')?.dataset.index];
    const act=button.dataset.act;
    if(q)focusQuestion=q;
    switch(act){
      case 'apply-model': draw();return;
      case 'refresh': location.reload(); return;
      case 'audio':
        if(playing){stop();button.innerHTML=icon('play')+' Briefing anhören';return;}
        speech=new SpeechSynthesisUtterance(listenText());
        speech.lang='de-AT';
        speech.onend=speech.onerror=evt=>{
          if(evt.target!==speech)return;
          if(evt.type==='error')toast('Vorlesen ist auf diesem Gerät nicht verfügbar.');
          playing=false;button.innerHTML=icon('play')+' Briefing anhören';
        };
        playing=true;
        button.innerHTML=icon('stop')+' Stoppen';
        window.speechSynthesis.speak(speech);
        return;
      case 'share':
        if(navigator.share)navigator.share({title:title(r),url:r.link}).catch(()=>{});
        else if(navigator.clipboard)navigator.clipboard.writeText(r.link).then(()=>toast('Link kopiert')).catch(()=>toast('Bitte den Quellenlink kopieren.'));
        else toast('Bitte den Quellenlink kopieren.');
        return;
      case 'watch':
        editing='';draft=suggest(r);focusQuestion='';go('radar');return;
      case 'edit':
        editing=q;draft=q;draw();$('#track textarea').focus();return;
      case 'remove':
        if(!confirm('Diese Frage mit deinen Einordnungen entfernen?'))return;
        forgetQuestion(q);editing='';draft='';focusQuestion='';delete memory.batch;break;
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
        button.remove();return;
      case 'up':
      case 'down':
        if(act==='up' && memory.votes[r.id]?.up)delete memory.votes[r.id];
        else memory.votes[r.id]={title:title(r),keys:tokens(suggest(r)),up:act==='up'};
        memory.days[r.id]=date;
        notice=act==='up'?'Feedback gespeichert.':'Ausgeblendet. In „Meine Welt“ rückgängig machen.';
        break;
      case 'resetvote':delete memory.votes[r.id];delete memory.batch;break;
      case 'clear':
        if(!confirm('Interessen, Name, Radar, Feedback und Lesestand dieser Ansicht auf diesem Gerät löschen?'))return;
        prefs={text:'',exclude:''}; name='';memory=empty();editing='';focusQuestion='';draft='';
        put(profileKey,null);put('presse:name',null);notice='Zurückgesetzt.';break;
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
  window.addEventListener('hashchange',()=>{if(route()!=='radar'){editing='';draft='';}draw();});
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow', event=>{
    if(!event.persisted || tab!=='heute')return;
    memory=read(key,memory);
    const fresh=read(profileKey,{text:'',exclude:''});
    if (fresh.text!==prefs.text || fresh.exclude!==prefs.exclude) {
      prefs=fresh; delete memory.batch;
    }
    draw(false);
  });
  // Bei erneutem Öffnen eine neue Ausgabe anbieten, ohne Texteingaben zu verlieren.
  let checked=Date.now();
  document.addEventListener('visibilitychange',async()=>{
    if(document.hidden || tab!=='heute' || Date.now()-checked<60000 || location.protocol==='file:')return;
    checked=Date.now();
    try{
      const response=await fetch('index.html',{cache:'no-store'});
      if(!response.ok)return;
      const latest=(await response.text()).match(/<header class="lagebild-header" data-ausgabe="([^"]+)"/);
      if(latest && latest[1]!==data.edition && tab==='heute'){
        const button=document.createElement('button');
        button.className='primary wide';
        button.textContent='Neue Ausgabe laden';
        button.onclick=()=>location.reload();
        $('main').prepend(button);
        $('main').scrollTop=0;
      }
    }catch{}
  });
  draw();
  document.querySelector('.app').hidden=true;
  root.hidden=false;
  if ('serviceWorker' in navigator && location.protocol==='https:') {
    navigator.serviceWorker.register('sw.js').catch(()=>{});
  }
})();

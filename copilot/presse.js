(() => {
  // Welche Wörter des Vorschlags stehen nicht im Original? Grob über Wortanfänge.
  const woerter=t=>String(t).toLowerCase().match(/[a-zäöüß]{4,}|\d[\d.,]*/g)||[];
  function fremd(wort,original){
    const w=woerter(wort)[0];
    if(!w || FUELL.has(w))return false;
    return !woerter(original).some(o=>o===w || w.length>4 && o.length>4 && (o.slice(0,5)===w.slice(0,5) || o.includes(w) || w.includes(o)));
  }
  const FUELL=new Set(('aber alle auch dabei damit dass deshalb diese dieser dieses doch durch eine einem einen einer eines '+
    'haben hatte ihre ihrer ihren jetzt kann können mehr muss nach nicht noch oder rund sein seine sich sind soll sowie über '+
    'unter vorerst wegen weil wenn werden wieder will wird wurde wurden zudem zwar').split(' '));
  // Angaben macht man selbst. Sie ändern nur die Einordnung, nie die Auswahl der Meldungen.
  const PROFIL={
    miete:['Ich wohne zur Miete','weil du zur Miete wohnst','Miete'],kredit:['Ich zahle einen Kredit ab','weil du einen Kredit abzahlst','Kredit'],
    job:['Ich bin angestellt','weil du angestellt bist','Angestellt'],selbst:['Ich bin selbstständig','weil du selbstständig bist','Selbstständig'],
    studium:['Ich studiere','weil du studierst','Studium'],anlegen:['Ich lege Geld an','weil du Geld anlegst','Geldanlage'],
    kinder:['Ich habe Kinder','weil du Kinder hast','Kinder'],online:['Ich kaufe online ein','weil du online einkaufst','Onlinekauf']};
  // Der erste passende Grund zählt. Passt keiner, gilt der Satz für alle, ohne Betroffenheit zu behaupten.
  function grund(fuer,profil){
    const k=Object.keys(fuer||{}).find(x=>PROFIL[x]&&profil.includes(x)&&fuer[x].trim());
    return k?{text:fuer[k],wegen:PROFIL[k][1]}:{text:(fuer?.alle||'').trim(),wegen:''};
  }
  // Suche im Archiv der „Presse“, ohne KI: Sie findet Artikel und zitiert sie, sie formuliert nichts.
  const FRAGE=new Set(('was wer wie wo wann warum wieso weshalb welche welcher welches wem wen wessen wohin woher womit worum gibt gab geht ging gehen ist sind war waren wird werden '+
    'wurde hat haben hatte habe kann können könnte muss müssen soll sollen sollte darf dürfen will wollen macht machen passiert passierte heißt bedeutet meint sagt schreibt schreiben kommt kommen steht '+
    'stehen läuft weiter weitergeht entwickelt entwickeln verändert ändert der die das den dem des ein eine einen einem einer eines und oder aber auch nur noch schon sehr mehr mal denn doch etwas alles nichts viel viele '+
    'ich du er sie es wir ihr mich mir mein meine meinen meiner dich dir dein deine uns unser unsere man sich nicht kein keine mit von vom zum zur zu für auf aus bei beim nach über unter gegen ohne durch um an am in im ins als ob dass wenn weil '+
    'heute gestern morgen jetzt gerade aktuell aktuelle aktuellen neu neue neues neuen neueste letzte letzten jahr jahre jahren woche monat zeit bitte danke hallo presse artikel archiv thema infos information informationen '+
    'erkläre erklär erklären zeig zeige sag wissen weißt da dazu davon damit dafür daran so sonst dann hier diese dieser dieses eigentlich genau los plant planen lang lange lesen kosten kostet lohnt funktioniert').split(' '));
  // Alltagswort → so heißt es in der Zeitung.
  const GLEICH={teuer:['inflation','teuerung','preise'],teurer:['inflation','teuerung','preise'],preise:['inflation','teuerung'],teuerung:['inflation'],inflation:['teuerung'],wohnung:['miete','immobilien'],wohnen:['miete','immobilien','wohnung'],
    miete:['mietrecht','mieter'],strom:['energie'],zinsen:['leitzins','ezb'],oenb:['nationalbank'],nationalbank:['oenb'],rbi:['raiffeisen'],ki:['intelligenz','chatgpt'],job:['arbeitsmarkt','arbeitslose'],jobs:['arbeitsmarkt'],gehalt:['lohn','löhne','gehälter'],
    pension:['pensionen','pensionisten'],aktien:['börse'],börse:['aktien'],uni:['universität','studium'],studium:['universität','studierende'],arzt:['ärzte','gesundheit'],auto:['autos','elektroauto'],klima:['klimaschutz','klimawandel']};
  const stamm=w=>{const n=w.toLowerCase().replace(/ä/g,'a').replace(/ö/g,'o').replace(/ü/g,'u').replace(/ß/g,'ss');return n.length>6?n.replace(/(innen|ern|en|er|es|em|e|n|s)$/,''):n.length>4?n.replace(/(en|es|em|e|n|s)$/,''):n;};
  // Kurze Wörter zählen nur als Kürzel (KI, EZB, FPÖ).
  const begriffe=t=>(String(t).match(/[\wÄÖÜäöüß]+/g)||[]).filter(w=>w.length>3||/^[A-ZÄÖÜ]{2,3}$/.test(w)||/^(ki|rbi|ezb|fpö|övp|spö|eu|usa|uno|orf|uni|job)$/.test(w));
  // „Leitzins“ passt zu „Zins“, „Steuer“ aber nicht zu „teuer“.
  function passt(such,wort){return such===wort?1:such.length>3&&wort.startsWith(such)?.8:such.length>4&&wort.endsWith(such)&&wort.length>such.length+3?.6:0;}
  function finde(frage,archiv,hoechstens=3){
    archiv.forEach(a=>{a.w=a.w||[begriffe(a.titel).map(stamm),begriffe(a.text).map(stamm)];});
    const erstes=String(frage).trim().split(/\s/)[0], roh=begriffe(frage).filter(w=>!FRAGE.has(w.toLowerCase()));
    if(!roh.length)return [];
    const treffer=roh.map(w=>{
      const arten=[[stamm(w),1],...(GLEICH[w.toLowerCase()]||[]).map(x=>[stamm(x),.7])];
      return archiv.map(a=>Math.max(...arten.map(([s,g])=>g*Math.max(...a.w[0].map(x=>1.5*passt(s,x)),...a.w[1].map(x=>passt(s,x)),0))));
    });
    // Seltene Wörter und Hauptwörter sagen mehr. Ein Wort, das nirgends vorkommt, zählt voll dagegen.
    const gewicht=treffer.map((t,k)=>Math.log(1+archiv.length/(1+t.filter(Boolean).length))*(GLEICH[roh[k].toLowerCase()]||roh[k]!==erstes&&/^[A-ZÄÖÜ]/.test(roh[k])?2:1));
    const summe=gewicht.reduce((x,y)=>x+y,0), neu=Math.max(...archiv.map(a=>Date.parse(a.zeit)||0));
    return archiv.map((a,i)=>{
      const deckt=gewicht.reduce((s,g,k)=>s+(treffer[k][i]?g:0),0)/summe, tage=(neu-(Date.parse(a.zeit)||0))/864e5;
      return [deckt>=.5?gewicht.reduce((s,g,k)=>s+g*treffer[k][i],0)*(1+.35*Math.exp(-tage/20)):0,a];
    }).filter(x=>x[0]).sort((x,y)=>y[0]-x[0]).slice(0,hoechstens).map(x=>x[1]);
  }
  const THEMEN=[[/Inflation|Teuerung/,'zur Inflation'],[/Kredit/,'zu Krediten'],[/Raiffeisen|RBI/,'zu Raiffeisen'],[/Nationalbank|OeNB/,'zur Nationalbank'],[/Strabag/,'zur Strabag'],[/Miet/,'zu Mieten'],[/Aktie/,'zu Aktien'],[/Pension/,'zu Pensionen'],
    [/Budget/,'zum Budget'],[/Zins/,'zu Zinsen'],[/Steuer/,'zu Steuern'],[/Immobilie/,'zu Immobilien'],[/Energie|Strom/,'zu Energie'],[/Schul/,'zu Schulen'],[/Trump/,'zu Trump'],[/Russland/,'zu Russland']];

  const sekunden=(texte,wps)=>Math.round(texte.join(' ').split(/\s+/).filter(Boolean).length/wps);
  const dauer=s=>s<50?`${Math.max(10,Math.round(s/10)*10)} Sekunden`:s<=70?'1 Minute':s<=100?'1½ Minuten':`${Math.round(s/60)} Minuten`;
  const naechste=slot=>({morgen:'heute um 11 Uhr',mittag:'heute um 16 Uhr',nachmittag:'heute um 20 Uhr'})[slot]||'morgen um 6 Uhr';
  // Die ersten zwei Sätze des Vorspanns im Wortlaut, wenn es keinen geprüften Kurztext gibt.
  // Ohne Lookbehind: Den verstehen iPhones erst ab iOS 16.4.
  function anfangssaetze(text){
    return String(text).replace(/([^\d][.!?][“"]?) (?=[A-ZÄÖÜ„])/g,'$1\n').split('\n').slice(0,2).join(' ');
  }
  const ohneStern=t=>String(t).replace(/\*\*/g,'');
  // Was dich direkt betrifft, steht vorn. Weg fällt dadurch nichts.
  const ordne=m=>[...m.filter(x=>x.wegen),...m.filter(x=>!x.wegen)];
  if(typeof module!=='undefined'){module.exports={anfangssaetze,ohneStern,ordne,fremd,sekunden,dauer,naechste,grund,finde,THEMEN,PROFIL};return;}

  const app=document.getElementById('app'), quelle=document.getElementById('daten');
  const daten=JSON.parse(quelle.textContent);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fett=t=>esc(t).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>');
  const bild=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I={suche:'M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13M15.5 15.5L21 21',konto:'M12 2.5a9.5 9.5 0 100 19 9.5 9.5 0 000-19M12 6.5a3 3 0 100 6 3 3 0 000-6M5.8 19q1-4 6.2-4t6.2 4',menue:'M3 6h18M3 12h18M3 18h18',zu:'M6 6l12 12M18 6L6 18',start:'M7 4l12 8-12 8z',haken:'M4 12l5 5L20 6',tag:'M12 7a5 5 0 100 10 5 5 0 000-10M12 1v2M12 21v2M1 12h2M21 12h2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',nacht:'M20 14A8.5 8.5 0 0110 4a8.5 8.5 0 1010 10z',stopp:'M7 7h10v10H7z',weiter:'M9 5l7 7-7 7',hoch:'M6 15l6-6 6 6',runter:'M6 9l6 6 6-6',
    senden:'M12 19V5M6 11l6-6 6 6',weg:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',wieder:'M5 12a7 7 0 107-7H7M10 2L7 5l3 3'};
  const [tag,slot]=[daten.ausgabe.slice(0,10),daten.ausgabe.slice(11)];
  const uhr=iso=>iso.slice(11,16).replace(':','.')+' Uhr';
  const tagkurz=iso=>`${+iso.slice(8,10)}.${+iso.slice(5,7)}.`;

  // Redaktioneller Stand
  const speicher='auf-stand:prototyp:'+daten.ausgabe+':'+daten.abgeglichen;
  const lies=()=>{try{return JSON.parse(localStorage.getItem(speicher));}catch{return null;}};
  const anfang=()=>daten.fassung||{folge:daten.meldungen.map(m=>m.id),meldungen:{}};
  let fassung=lies()||structuredClone(anfang());
  const sichern=()=>{try{localStorage.setItem(speicher,JSON.stringify(fassung));}catch{}};
  const roh=id=>daten.meldungen.find(m=>m.id===id);
  const stand=id=>({weg:false,kurz:'',lesen:'',...roh(id),...fassung.meldungen[id],fuer:{alle:'',...roh(id).fuer,...fassung.meldungen[id]?.fuer}});
  const aendere=(id,werte)=>{fassung.meldungen[id]={...fassung.meldungen[id],...werte};sichern();};
  const alle=()=>fassung.folge.map(stand);
  // Ein Absatz des Ausblicks: was passiert ist und was es für dich heißt.
  function liste(){
    return ordne(alle().filter(m=>!m.weg).map(m=>{
      const g=grund(m.fuer,profil);
      return {...m,wegen:g.wegen,absatz:[m.kurz.trim()||anfangssaetze(m.text),g.text].filter(Boolean).join(' ')};
    }));
  }
  const hole=k=>{try{return JSON.parse(localStorage.getItem(k))||[];}catch{return [];}};
  const lege=(k,w)=>{try{localStorage.setItem(k,JSON.stringify(w));}catch{}};
  const merker='auf-stand:prototyp:profil', folgtSpeicher='auf-stand:prototyp:folgt';
  let profil=hole(merker), folgt=hole(folgtSpeicher);
  // Selbst aufgenommene Erklärungen, nur für die Vorführung: bleiben im offenen Fenster.
  const medien={};
  const mitProfil=m=>!!m.autor?.foto&&!(fassung.ohneProfil||[]).includes(m.autor.name);
  const initialen=n=>n.split(/\s+/).map(w=>w[0]).slice(0,2).join('');
  const gesicht=a=>`<span class="gesicht ${folgt.includes(a.name)?'folgt':''}" data-autor="${esc(a.name)}"><i aria-hidden="true">${esc(initialen(a.name))}</i><img src="${esc(a.foto)}" alt="" referrerpolicy="no-referrer" draggable="false"></span>`;

  let offen=fassung.folge[0], auf=false, gelesen=false, blatt=null, spricht=false, gespraech=[];
  app.dataset.ansicht='lesen';
  app.innerHTML='<div class="telefon" role="region" aria-label="Leseransicht"></div><section class="redaktion" aria-label="Redaktionsansicht"></section>';
  const telefon=app.children[0], redaktion=app.children[1];

  const zeichen=slot==='abend'?I.nacht:I.tag;
  const ZAHL=['Keine','Eine','Zwei','Drei','Vier','Fünf'];
  function treffer(m){
    const n=m.filter(x=>x.wegen).length;
    return n?`${ZAHL[n]||n} von ${(ZAHL[m.length]||m.length+'').toLowerCase()} Geschichten ${n===1?'betrifft':'betreffen'} dich heute direkt.`:'Heute betrifft dich nichts direkt. Das solltest du trotzdem wissen.';
  }
  const lesezeit=m=>sekunden(m.flatMap(x=>[ohneStern(x.absatz),ohneStern(x.lesen||x.titel)]),daten.wps);
  const extern=l=>`href="${esc(l)}" target="_blank" rel="noopener"`;

  // Die Presse-App ist nur angedeutet. Neu ist eine Zeile über ihrem Feed.
  function start(){
    const m=liste(), grau='<div class="grau"><i></i><i></i><i></i><i></i></div>';
    return `<main class="start" tabindex="-1"><div aria-hidden="true"><div class="kopf">${bild(I.suche)}<i></i>${bild(I.konto)}</div><div class="rubriken">${bild(I.menue)}<span>POLITIK</span><span>WIRTSCHAFT</span><span>KULTUR</span></div></div>
      <button class="zeile" data-tun="auf">${bild(gelesen?I.haken:zeichen)}<span><b>${gelesen?'Du bist auf Stand':'Dein täglicher Ausblick'}</b><small>${gelesen?`Weiter geht es ${naechste(slot)}`:`Lesen oder anhören · ${dauer(lesezeit(m)).replace('Sekunden','Sek.')}`}</small></span>${bild(I.weiter)}</button>
      <div aria-hidden="true">${grau}</div><p class="hint">Hier läuft der Feed der App unverändert weiter.<br>Prototyp, kein Angebot der „Presse“.</p>
      <button class="textknopf nurklein" data-tun="redaktion">Redaktionsansicht öffnen</button></main>`;
  }
  const ton=()=>'speechSynthesis' in window?`<button class="pille" data-tun="ton" aria-pressed="${spricht}">${bild(spricht?I.stopp:I.start)}${spricht?'Stopp':'Anhören'}</button>`:'';
  const wahl=()=>`<div class="wahl">${Object.entries(PROFIL).map(([k,v])=>`<button data-tun="angabe" data-wert="${k}" aria-pressed="${profil.includes(k)}">${v[2]}</button>`).join('')}</div>`;
  function absatz(m){
    const e=medien[m.id], a=m.autor, name=a?.foto?`<span>${m.freigabe?'Einordnung':'Artikel'} von <b>${esc(a.name)}</b></span>${gesicht(a)}`:'';
    return `<div class="absatz" data-id="${m.id}"><p>${fett(m.absatz)}</p>${!name?'':mitProfil(m)?`<button class="wer" data-tun="autor" data-id="${m.id}">${name}</button>`:`<div class="wer">${name}</div>`}
      ${e?e.film?`<video src="${e.url}" controls playsinline preload="metadata"></video>`:`<audio src="${e.url}" controls preload="metadata"></audio>`:''}</div>`;
  }
  // KI schreibt vorerst. Der Name steht erst dafür ein, wenn der Autor zugestimmt hat.
  function freigaben(m){
    const n=m.filter(x=>x.freigabe).length;
    return `Presse-Einordnung mit KI · ${n===m.length?'von den Autoren freigegeben':n?`${n} von ${m.length} freigegeben`:'noch nicht freigegeben'}`;
  }
  function lesenswert(m){
    const innen=`<span>${fett(m.lesen.trim()||m.titel)}<small>${esc(m.ressort)}${m.abo?' · Mit Abo':''}</small></span>${bild(I.weiter)}`;
    return `<li><a ${extern(m.link)}>${m.autor?.foto?gesicht(m.autor):''}${innen}</a></li>`;
  }
  function ausblick(){
    const m=liste(), gruss={morgen:'Guten Morgen',abend:'Guten Abend'}[slot]||'Hallo';
    return `<header><span class="badge">${bild(zeichen)}Ausblick</span>${ton()}<button class="pille" data-tun="profil">Über dich</button><button class="round" data-tun="zu" aria-label="Ausblick schließen">${bild(I.zu)}</button></header>
      <div class="text" tabindex="-1"><h1 tabindex="-1">${gruss}</h1>
        ${!m.length?'<p>Heute gibt es wenig Wesentliches.</p>':`<p class="vorspann">${profil.length?treffer(m):'Das zählt heute. Sag mir, was auf dich zutrifft, dann wird es dein Ausblick.'}</p>${profil.length?'':wahl()}
        ${m.map(absatz).join('')}<p class="hint">${freigaben(m)}</p>
        <h2>Heute lesenswert für dich</h2><ul class="lesen">${m.map(lesenswert).join('')}</ul>`}
        <p>Damit bist du auf Stand. Der nächste Ausblick kommt ${naechste(slot)}.</p>
        <div role="log">${gespraech.map(x=>`<div class="${x.du?'du':'app'}">${x.du?esc(x.text):x.text}</div>`).join('')}</div>
        ${gespraech.length?`<p class="hint">${umfang()}</p>`:''}</div>
      <footer><div class="ideen">${vorschlaege(m).map(f=>`<button data-tun="frage" data-frage="${esc(f)}">${esc(f)}</button>`).join('')}</div>
        <form><input name="frage" maxlength="160" autocomplete="off" placeholder="Frag das „Presse“-Archiv" aria-label="Frag das „Presse“-Archiv"><button class="round" aria-label="Senden">${bild(I.senden)}</button></form></footer>`;
  }
  const archiv=[...daten.meldungen.map(m=>({...m,autor:m.autor})),...(daten.archiv||[])];
  const am=iso=>iso?new Date(iso).toLocaleDateString('de-AT',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Vienna'}):'';
  // Nur Fragen vorschlagen, zu denen es außer der heutigen Geschichte etwas gibt.
  function vorschlaege(m){
    const heute=m.map(x=>x.titel+' '+x.text).join(' ')+profil.map(k=>({miete:' Miete',anlegen:' Aktie',kredit:' Kredit'})[k]||'').join('');
    return THEMEN.filter(t=>t[0].test(heute)).map(t=>`Was gibt es ${t[1]}?`)
      .filter(f=>!gespraech.some(x=>x.text===f)&&finde(f,archiv).some(a=>!m.some(x=>x.link===a.link))).slice(0,3);
  }
  function umfang(){
    return `Antworten im Wortlaut der „Presse“, ohne KI. Der Prototyp durchsucht ${archiv.length} eigene Artikel aus ihren öffentlichen Feeds.`;
  }
  const angaben=a=>[a.ressort,am(a.zeit),a.abo&&'Mit Abo'].filter(Boolean).join(' · ');
  const beleg=a=>`<a class="beleg" ${extern(a.link)}><b>${esc(a.titel)}</b><span>${esc(a.text)}</span><small>${a.autor?.name?`Von ${esc(a.autor.name)} · `:''}${esc(angaben(a))}</small></a>`;
  // Jede Antwort ist ein Artikel der „Presse“ im Wortlaut. Ohne Artikel gibt es keine Antwort.
  function antwort(text){
    const m=liste(), eigene=m.filter(x=>x.wegen);
    if(/für mich|betrifft mich/i.test(text)&&eigene.length)return '<p>Diese Geschichten betreffen dich heute:</p>'+eigene.map(beleg).join('');
    const [erste,...rest]=finde(text,archiv);
    if(!erste)return `<p>Dazu finde ich keinen passenden Artikel der „Presse“.</p><a class="textknopf" ${extern('https://www.diepresse.com/suche')}>Selbst im ganzen Archiv suchen</a>`;
    return `<p>Am besten passt dieser Artikel:</p>${beleg(erste)}${rest.length?`<p class="hint">Auch dazu</p><ul>${rest.map(a=>`<li><a ${extern(a.link)}>${esc(a.titel)}</a><small>${esc(angaben(a))}</small></li>`).join('')}</ul>`:''}`;
  }
  function frage(text){
    schweige();
    const a=antwort(text);
    gespraech.push({du:true,text},{text:a});zeichne();
    telefon.querySelector('.ausblick input').focus({preventScroll:true});
    const t=telefon.querySelector('.text'), f=[...telefon.querySelectorAll('.du')].pop();
    t.scrollTo({top:f.offsetTop-t.offsetTop-16,behavior:sanft()});
  }

  function zeichneBlatt(){
    const vorher=telefon.querySelector('.blatt'), schon=vorher?.dataset.art===blatt?.art;
    vorher?.remove();
    telefon.querySelector('.start').inert=auf||!!blatt;
    const unten=telefon.querySelector('.ausblick');if(unten)unten.inert=!!blatt;
    if(!blatt)return;
    const d=document.createElement('div');
    d.className='blatt '+(schon?'offen':'');d.dataset.art=blatt.art;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
    let titel, innen;
    if(blatt.art==='profil'){
      titel='Über dich';
      innen=`<h1 tabindex="-1">${titel}</h1><p>Was trifft auf dich zu? Danach richtet sich dein Ausblick.</p>${wahl()}
        <button class="primary" data-tun="blattzu">Fertig</button><p class="hint">Deine Angaben bleiben auf diesem Gerät.</p>`;
    }else{
      const a=roh(blatt.id).autor, an=folgt.includes(a.name);
      titel='Profil von '+a.name;
      innen=`<div class="person">${gesicht(a)}<div><h1 tabindex="-1">${esc(a.name)}</h1>${a.rolle?`<p class="hint">${esc(a.rolle)}</p>`:''}</div></div>
        <button class="primary" data-tun="folgen" data-autorname="${esc(a.name)}" aria-pressed="${an}">${an?'Du folgst':'Folgen'}</button>
        ${a.text?`<p>${esc(a.text)}</p>`:''}
        ${a.geschichten?.length?`<h2>Zuletzt geschrieben</h2><ul>${a.geschichten.map(g=>`<li><a ${extern(g.link)}>${esc(g.titel)}</a></li>`).join('')}</ul>`:''}
        <a class="textknopf" ${extern(a.link)}>Alle Geschichten</a>`;
    }
    d.setAttribute('aria-label',titel);
    d.innerHTML=`<button class="hinter" data-tun="blattzu" aria-label="Schließen"></button><div class="innen"><button class="round zu" data-tun="blattzu" aria-label="Schließen">${bild(I.zu)}</button>${innen}</div>`;
    telefon.append(d);
  }
  const absatzVon=id=>telefon.querySelector(`.absatz[data-id="${id}"]`);
  function zeichne(){
    const war=telefon.querySelector('.ausblick'), oben=telefon.querySelector('.text')?.scrollTop||0;
    if(blatt?.id&&!liste().some(m=>m.id===blatt.id))blatt=null;
    telefon.innerHTML=start()+(auf?`<section class="ausblick ${war?'offen':''}" role="dialog" aria-modal="true" aria-label="Dein täglicher Ausblick">${ausblick()}</section>`:'')+'<p class="toast" role="status"></p>';
    if(auf)telefon.querySelector('.text').scrollTop=oben;
    zeichneBlatt();
  }
  function oeffne(){auf=true;zeichne();telefon.querySelector('.ausblick h1').focus({preventScroll:true});}
  function zu(){schweige();auf=false;gelesen=true;gespraech=[];zeichne();telefon.querySelector('.zeile').focus({preventScroll:true});}
  function zeigeBlatt(neu){schweige();blatt=neu;zeichneBlatt();telefon.querySelector('.blatt h1').focus({preventScroll:true});}
  function schliesse(){
    const {art,id}=blatt;
    blatt=null;zeichne();
    telefon.querySelector(`[data-tun=${art}]${id?`[data-id="${id}"]`:''}`)?.focus({preventScroll:true});
  }
  let toastUhr;
  function sage(text){
    const t=telefon.querySelector('.toast');
    t.textContent=text;t.classList.add('da');clearTimeout(toastUhr);toastUhr=setTimeout(()=>t.classList.remove('da'),1800);
  }
  const tippen=()=>{try{navigator.vibrate?.(12);}catch{}};

  function markiert(text,original){
    return ohneStern(text).split(/(\s+)/).map(w=>fremd(w,original)?`<mark>${esc(w)}</mark>`:esc(w)).join('');
  }
  const WER={wohne:'wohnt',zahle:'zahlt',studiere:'studiert',lege:'legt',kaufe:'kauft',bin:'ist',habe:'hat'};
  const gruppe=k=>k==='alle'?'Für alle':'Wer '+PROFIL[k][0].slice(4).replace(/^\w+/,v=>WER[v]);
  const hatText=m=>!!(m.kurz.trim()||Object.values(m.fuer).some(t=>t.trim()));
  function vergleich(m){
    const warn=m.ki?.hinweise||[];
    return `<div class="vergleich"><div class="fassung"><h2>Original der „Presse“</h2><h3>${esc(m.titel)}</h3><p>${esc(m.text)}</p></div>
      <div class="fassung"><h2>Im Ausblick, markiert ist, was im Original fehlt</h2><p>${m.kurz.trim()?markiert(m.kurz,m.titel+' '+m.text):esc(anfangssaetze(m.text))}</p>${m.kurz.trim()?'':'<p class="leise">Wortlaut des Originals, weil es keinen geprüften Kurztext gibt.</p>'}
        ${warn.length?`<ul class="hinweise"><li>Vorschlag nicht übernommen: ${esc(m.ki.text)}</li>${warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}</div></div>`;
  }
  const kopfzeile=(m)=>`<button data-tun="oeffnen" aria-expanded="${m.id===offen}"><span>${esc(m.titel)}</span><small>${m.weg?'Entfernt':(m.autor?.name?esc(m.autor.name)+' · ':'')+(m.freigabe?'freigegeben':'noch nicht freigegeben')}</small></button>`;
  const freigabe=m=>hatText(m)?`<p class="freigabe">${m.autor?.foto?`<img src="${esc(m.autor.foto)}" alt="" referrerpolicy="no-referrer">`:''}<button class="knopf ${m.freigabe?'rand':'voll'}" data-tun="freigabe">${m.freigabe?'Freigabe zurücknehmen':'Freigeben als Einordnung von '+esc(m.autor?.name||'der Redaktion')}</button></p>`:'';
  function eintrag(m,i,n){
    return `<article class="eintrag ${m.weg?'weg':''}" data-id="${m.id}">
      <div class="titel">${kopfzeile(m)}
        <button class="round" data-tun="hoch" aria-label="Nach oben" ${i?'':'disabled'}>${bild(I.hoch)}</button>
        <button class="round" data-tun="runter" aria-label="Nach unten" ${i<n-1?'':'disabled'}>${bild(I.runter)}</button>
        <button class="round" data-tun="weg" aria-label="${m.weg?'Wieder aufnehmen':'Entfernen'}">${bild(m.weg?I.wieder:I.weg)}</button></div>
      ${m.id===offen&&!m.weg?`${vergleich(m)}
      <label class="feld">Was ist passiert?<textarea rows="3" data-feld="kurz">${esc(m.kurz)}</textarea></label>
      <h2 class="teil">Was heißt das für mich?</h2><p class="leise">Jede Gruppe sieht nur ihren Satz, alle anderen den allgemeinen. **Sternchen** machen Text fett.</p>
      ${Object.keys(m.fuer).filter(k=>k==='alle'||PROFIL[k]).map(k=>`<label class="feld">${gruppe(k)}<textarea rows="2" data-fuer="${k}">${esc(m.fuer[k])}</textarea></label>`).join('')}
      <div class="gruppen"><span class="leise">Gruppe ergänzen:</span>${Object.keys(PROFIL).filter(k=>!(k in m.fuer)).map(k=>`<button data-tun="gruppe" data-wert="${k}">${PROFIL[k][2]}</button>`).join('')}</div>
      <label class="feld">Heute lesenswert, weil …<textarea rows="2" data-feld="lesen" placeholder="Ohne Text erscheint die Schlagzeile.">${esc(m.lesen)}</textarea></label>
      <div class="frei">${freigabe(m)}</div>
      ${m.autor?.foto?`<h2 class="teil">${esc(m.autor.name)}</h2><p class="leise">Mit Profil: Der Name öffnet Biografie, letzte Geschichten und den Folgen-Knopf.</p>
      <p><button class="knopf rand" data-tun="profilschalter" aria-pressed="${mitProfil(m)}">${mitProfil(m)?'Profil ausblenden':'Profil zeigen'}</button></p>
      <label class="feld">Selbst erklärt: Hochkant-Video oder Sprachnachricht<input type="file" accept="video/*,audio/*" data-medien></label>
      <p class="leise">${medien[m.id]?'Aufnahme liegt beim Absatz. <button data-tun="medienweg">Entfernen</button>':'Nur zur Vorführung: Die Aufnahme bleibt in diesem Fenster und wird nicht gespeichert oder übertragen.'}</p>`:''}`:''}
    </article>`;
  }
  function kennzahl(){
    const m=liste(), s=lesezeit(m);
    return `${m.length} ${m.length===1?'Geschichte':'Geschichten'} · <span class="${s>90?'ueber':''}">${s} Sekunden Lesezeit${s>90?', mehr als die vorgesehenen 90':''}</span> · mit den Originalen abgeglichen am ${tagkurz(daten.abgeglichen)}, ${uhr(daten.abgeglichen)}`;
  }
  function zeichneRedaktion(){
    const a=alle();
    redaktion.innerHTML=`<header><h1>Redaktion</h1><button class="knopf rand nurklein" data-tun="lesen">Zur Leseransicht</button></header>
      <p class="kennzahl leise" id="kennzahl">${kennzahl()}</p>
      <p style="margin-bottom:18px">Der Ausblick setzt sich aus einem Absatz je Geschichte zusammen. KI schreibt den Entwurf, der Autor gibt ihn frei. Jede Änderung hebt die Freigabe auf.</p>
      ${a.map((m,i)=>eintrag(m,i,a.length)).join('')}
      <div class="eintrag" style="display:flex;flex-wrap:wrap;gap:10px;padding-top:18px"><button class="knopf voll" data-tun="datei">Diese Fassung als Datei speichern</button><button class="knopf" data-tun="neu">Zurücksetzen</button></div>`;
  }
  function neu(){zeichne();zeichneRedaktion();}

  const sanft=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
  let lauf=0;
  function tonknopf(){const b=telefon.querySelector('[data-tun=ton]');if(b)b.outerHTML=ton();}
  function markiere(id){telefon.querySelectorAll('.absatz').forEach(x=>x.classList.toggle('liest',x.dataset.id===id));telefon.querySelector('.text')?.classList.toggle('laut',!!id);}
  function schweige(){lauf++;window.speechSynthesis?.cancel();if(!spricht)return;spricht=false;tonknopf();markiere();}
  // Liest den Ausblick Absatz für Absatz vor und hört nach dem letzten auf.
  function sprich(nr){
    const m=liste()[nr], meiner=++lauf;
    if(!m)return schweige();
    markiere(m.id);
    telefon.querySelector('.liest').scrollIntoView({block:'center',behavior:sanft()});
    const u=new SpeechSynthesisUtterance(ohneStern(m.absatz));
    u.lang='de-AT';
    const stimme=speechSynthesis.getVoices().filter(v=>v.lang.startsWith('de')).sort((a,b)=>(b.lang==='de-AT')-(a.lang==='de-AT'))[0];
    if(stimme)u.voice=stimme;
    // Ein abgebrochener Text meldet sich später noch einmal: nur der letzte Lauf zählt.
    u.onend=()=>{if(meiner===lauf)sprich(nr+1);};
    u.onerror=()=>{if(meiner!==lauf)return;schweige();sage('Auf diesem Gerät ist keine Vorlesestimme verfügbar.');};
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }
  // Wer eine Geschichte bearbeitet, sieht ihren Absatz links daneben.
  function zeig(id){absatzVon(id)?.scrollIntoView({block:'center'});}

  app.addEventListener('click',e=>{
    const b=e.target.closest('[data-tun]');
    if(!b)return;
    const tun=b.dataset.tun, id=b.closest('.eintrag')?.dataset.id;
    if(tun==='auf')return oeffne();
    if(tun==='zu')return zu();
    if(tun==='profil')return zeigeBlatt({art:'profil'});
    if(tun==='autor')return zeigeBlatt({art:'autor',id:b.dataset.id});
    if(tun==='angabe'){
      const w=b.dataset.wert, erste=!blatt;
      profil=profil.includes(w)?profil.filter(x=>x!==w):[...profil,w];tippen();lege(merker,profil);
      if(erste)return zeigeBlatt({art:'profil'});
      zeichneBlatt();return telefon.querySelector(`.blatt [data-wert=${w}]`).focus({preventScroll:true});
    }
    if(tun==='folgen'){
      const n=b.dataset.autorname, an=!folgt.includes(n);
      folgt=an?[...folgt,n]:folgt.filter(x=>x!==n);tippen();lege(folgtSpeicher,folgt);
      telefon.querySelectorAll('[data-autor]').forEach(x=>x.classList.toggle('folgt',folgt.includes(x.dataset.autor)));
      b.setAttribute('aria-pressed',an);b.textContent=an?'Du folgst':'Folgen';return;
    }
    if(tun==='frage')return frage(b.dataset.frage);
    if(tun==='blattzu')return schliesse();
    if(tun==='ton'){
      if(spricht)return schweige();
      spricht=true;tonknopf();return sprich(0);
    }
    if(tun==='redaktion'||tun==='lesen'){schweige();app.dataset.ansicht=tun;blatt=null;auf=tun==='lesen';neu();return scrollTo(0,0);}
    if(tun==='datei')return speichere();
    schweige();blatt=null;auf=true;
    if(tun==='oeffnen')offen=offen===id?'':id;
    if(tun==='profilschalter'){const n=roh(id).autor.name, o=fassung.ohneProfil||[];fassung.ohneProfil=o.includes(n)?o.filter(x=>x!==n):[...o,n];sichern();}
    if(tun==='medienweg'){URL.revokeObjectURL(medien[id].url);delete medien[id];}
    if(tun==='freigabe')aendere(id,{freigabe:!stand(id).freigabe});
    if(tun==='gruppe'){aendere(id,{fuer:{...fassung.meldungen[id]?.fuer,[b.dataset.wert]:''}});neu();return redaktion.querySelector(`[data-id="${id}"] [data-fuer=${b.dataset.wert}]`).focus();}
    if(tun==='weg'){aendere(id,{weg:!stand(id).weg});if(stand(id).weg&&offen===id)offen='';}
    if(tun==='hoch'||tun==='runter'){
      const f=fassung.folge,i=f.indexOf(id),j=i+(tun==='hoch'?-1:1);
      [f[i],f[j]]=[f[j],f[i]];sichern();
    }
    if(tun==='neu'){if(!confirm('Alle Änderungen verwerfen?'))return;fassung=structuredClone(anfang());sichern();}
    neu();if(id){zeig(id);redaktion.querySelector(`[data-id="${id}"] [data-tun="${tun}"]:not(:disabled)`)?.focus();}
  });
  telefon.addEventListener('submit',e=>{e.preventDefault();const t=e.target.frage.value.trim();if(t)frage(t);});
  redaktion.addEventListener('change',e=>{
    if(!('medien' in e.target.dataset)||!e.target.files[0])return;
    const id=e.target.closest('.eintrag').dataset.id, datei=e.target.files[0];
    if(medien[id])URL.revokeObjectURL(medien[id].url);
    medien[id]={url:URL.createObjectURL(datei),film:datei.type.startsWith('video/')};
    schweige();blatt=null;auf=true;neu();zeig(id);
  });
  redaktion.addEventListener('input',e=>{
    const {feld,fuer}=e.target.dataset, id=e.target.closest('.eintrag')?.dataset.id;
    if(!feld&&!fuer)return;
    aendere(id,{freigabe:false,...(fuer?{fuer:{...fassung.meldungen[id]?.fuer,[fuer]:e.target.value}}:{[feld]:e.target.value})});
    schweige();blatt=null;auf=true;zeichne();zeig(id);
    // Nur die Teile um das Eingabefeld tauschen, sonst gingen Cursor und nächster Klick verloren.
    const alt=e.target.closest('.eintrag'), m=stand(id);
    alt.querySelector('.titel>button').outerHTML=kopfzeile(m);
    alt.querySelector('.vergleich').outerHTML=vergleich(m);
    alt.querySelector('.frei').innerHTML=freigabe(m);
    redaktion.querySelector('#kennzahl').innerHTML=kennzahl();
  });

  // Ohne Netz oder Porträt bleiben die Initialen stehen.
  telefon.addEventListener('error',e=>{if(e.target.tagName==='IMG')e.target.remove();},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'){if(blatt)schliesse();else if(auf)zu();}});
  addEventListener('pagehide',schweige);

  function speichere(){
    const kopie=document.documentElement.cloneNode(true);
    kopie.querySelector('#app').replaceWith(Object.assign(document.createElement('div'),{id:'app'}));
    // Neuer Abgleich-Stempel wäre falsch: Gespeichert wird nur die Bearbeitung.
    kopie.querySelector('#daten').textContent=JSON.stringify({...daten,fassung}).replace(/</g,'\\u003c');
    const url=URL.createObjectURL(new Blob(['<!doctype html>'+kopie.outerHTML],{type:'text/html'}));
    Object.assign(document.createElement('a'),{href:url,download:`auf-stand-${daten.ausgabe}.html`}).click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  }
  neu();
})();

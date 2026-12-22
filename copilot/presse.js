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
  const GLOSSAR=[
    [/OeNB|Nationalbank/i,'Was ist die OeNB?','Die Oesterreichische Nationalbank ist die Zentralbank Österreichs. Sie gehört zum Eurosystem und beobachtet Wirtschaft, Preise und Banken.'],
    [/\bEZB\b|Zentralbank/i,'Was macht die EZB?','Die Europäische Zentralbank legt die Leitzinsen für den Euroraum fest und beaufsichtigt große Banken.'],
    [/\bBIP\b|Bruttoinlandsprodukt/i,'Was ist das BIP?','Das Bruttoinlandsprodukt misst den Wert aller Waren und Dienstleistungen, die ein Land in einem Zeitraum erzeugt. Wächst es, wächst die Wirtschaft.'],
    [/Inflation|Teuerung/i,'Was heißt Inflation?','Die Preise steigen insgesamt. Für denselben Betrag bekommst du dann weniger.'],
    [/Leitzins/i,'Was ist der Leitzins?','Zu diesem Zins leihen und parken Banken Geld bei der Zentralbank. Er beeinflusst, was Kredite kosten und Erspartes bringt.'],
    [/Nur Ja heißt Ja/i,'Was heißt „Nur Ja heißt Ja“?','Entscheidend ist die Zustimmung. Schweigen oder fehlende Gegenwehr gelten nicht als Ja.'],
    [/PayLife/i,'Was ist PayLife?','PayLife ist die Kreditkartenmarke der BAWAG.'],
    [/Strabag/i,'Was ist die Strabag?','Die Strabag ist ein großer österreichischer Baukonzern.'],
    [/\bDSN\b|Staatsschutz/i,'Wer ist die DSN?','Die Direktion Staatsschutz und Nachrichtendienst ist der Verfassungsschutz Österreichs. Sie gehört zum Innenministerium.'],
    [/VfGH|Verfassungsgerichtshof/i,'Was macht der VfGH?','Der Verfassungsgerichtshof prüft, ob Gesetze der Verfassung entsprechen, und kann sie aufheben.'],
    [/\bFMA\b|Finanzmarktaufsicht/i,'Was macht die FMA?','Die Finanzmarktaufsicht kontrolliert in Österreich Banken, Versicherungen und Wertpapiermärkte.'],
    [/U-Ausschuss|Untersuchungsausschuss/i,'Was ist ein U-Ausschuss?','Ein Untersuchungsausschuss des Nationalrats prüft, ob in der Verwaltung alles richtig lief. Er urteilt nicht wie ein Gericht.'],
    [/Kollektivvertrag|KV-Verhandl/i,'Was ist ein Kollektivvertrag?','Gewerkschaft und Arbeitgeber legen darin für eine ganze Branche Mindestlöhne und Regeln fest.']];
  const FRAGEWORT=new Set('welche welcher welches warum wieso weshalb wann gibt sagt heißt bedeutet passiert dazu mich mein meine dich'.split(' '));
  // Suche in den heutigen Schlagzeilen. Findet sie nichts, sagt sie das.
  function finde(text,archiv,ohne=[]){
    const suche=woerter(text).filter(w=>!FUELL.has(w)&&!FRAGEWORT.has(w));
    return archiv.filter(a=>!ohne.includes(a.link)).map(a=>[suche.filter(w=>woerter(a.titel).some(o=>o===w||w.length>4&&(o.startsWith(w)||w.startsWith(o)&&o.length>4))).length,a])
      .filter(x=>x[0]).sort((a,b)=>b[0]-a[0]).slice(0,3).map(x=>x[1]);
  }
  function sekunden(meldungen,wps){
    const n=meldungen.reduce((s,m)=>s+[m.titel,m.text,m.grund||''].join(' ').split(/\s+/).filter(Boolean).length,0);
    return Math.round(n/wps);
  }
  const dauer=s=>s<50?`${Math.max(10,Math.round(s/10)*10)} Sekunden`:s<=70?'1 Minute':s<=100?'1½ Minuten':`${Math.round(s/60)} Minuten`;
  const naechste=slot=>({morgen:'heute um 11 Uhr',mittag:'heute um 16 Uhr',nachmittag:'heute um 20 Uhr'})[slot]||'morgen um 6 Uhr';

  // Kürzel wie OeNB oder ÖVP und Stichwörter, die in der Schlagzeile als ganzes Wort stehen.
  // Ohne Lookbehind: Den verstehen iPhones erst ab iOS 16.4.
  function namen(m){
    const teile=(m.titel.match(/[\wÄÖÜäöüß]+/g)||[]), tags=(m.tags||[]).filter(t=>/^[A-ZÄÖÜ][\wäöüß]{3,}$/.test(t));
    const kuerzel=teile.filter(w=>/^[A-ZÄÖÜ][a-zäöü]?[A-ZÄÖÜ][A-Za-zÄÖÜäöü]*$/.test(w));
    return [...new Set([...kuerzel,...teile.filter(w=>tags.includes(w))])];
  }
  // Auf den ersten Blick zwei Sätze im Wortlaut, der Rest steht im Hintergrund.
  function teile(text){
    const s=String(text).replace(/([^\d][.!?][“"]?) (?=[A-ZÄÖÜ„])/g,'$1\n').split('\n');
    return [s.slice(0,2).join(' '),s.slice(2).join(' ')];
  }
  if(typeof module!=='undefined'){module.exports={teile,fremd,sekunden,dauer,naechste,grund,finde,GLOSSAR,PROFIL};return;}

  const app=document.getElementById('app'), quelle=document.getElementById('daten');
  const daten=JSON.parse(quelle.textContent);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bild=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  // Dieselben Zeichen wie in der App „auf-stand“.
  const I={zu:'M6 6l12 12M18 6L6 18',merken:'M5 5q0-2 2-2h10q2 0 2 2v16l-7-5-7 5z',welle:'M2 10v4m4-8v12m4-16v20m4-15v10m4-13v16m4-10v4',start:'M7 4l12 8-12 8z',stopp:'M7 7h10v10H7z',
    mehr:'M6 9l6 6 6-6',hin:'M6 18L18 6 M6 6h12v12',haken:'M4 12l5 5L20 6',hoch:'M6 15l6-6 6 6',runter:'M6 9l6 6 6-6',weg:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',wieder:'M5 12a7 7 0 107-7H7M10 2L7 5l3 3',
    heute:'M4 4h13v16H6q-2 0-2-2z M17 8h3v10q0 2-2 2 M7 8h7 M7 12h7 M7 16h4'};
  const [tag,slot]=[daten.ausgabe.slice(0,10),daten.ausgabe.slice(11)];
  const datum=new Date(tag+'T12:00:00Z').toLocaleDateString('de-AT',{weekday:'long',day:'numeric',month:'long',timeZone:'Europe/Vienna'});
  const uhr=iso=>iso.slice(11,16).replace(':','.')+' Uhr';
  const tagkurz=iso=>`${+iso.slice(8,10)}.${+iso.slice(5,7)}.`;

  // Redaktioneller Stand: ohne Eingriff gilt immer der Wortlaut des Originals.
  const speicher='auf-stand:prototyp:'+daten.ausgabe+':'+daten.abgeglichen;
  const lies=()=>{try{return JSON.parse(localStorage.getItem(speicher));}catch{return null;}};
  const anfang=()=>daten.fassung||{folge:daten.meldungen.map(m=>m.id),meldungen:{}};
  let fassung=lies()||structuredClone(anfang());
  const sichern=()=>{try{localStorage.setItem(speicher,JSON.stringify(fassung));}catch{}};
  const roh=id=>daten.meldungen.find(m=>m.id===id);
  const stand=id=>({herkunft:'original',weg:false,titel:roh(id).titel,text:roh(id).text,...fassung.meldungen[id],
    fuer:{alle:'',...roh(id).fuer,...fassung.meldungen[id]?.fuer}});
  const aendere=(id,werte)=>{fassung.meldungen[id]={...fassung.meldungen[id],...werte};sichern();};
  const alle=()=>fassung.folge.map(id=>({...roh(id),...stand(id)}));
  const liste=()=>alle().filter(m=>!m.weg).map(m=>{const g=grund(m.fuer,profil);return {...m,grund:g.text,wegen:g.wegen};});
  const merker='auf-stand:prototyp:profil';
  let profil=(()=>{try{return JSON.parse(localStorage.getItem(merker))||[];}catch{return [];}})(), blatt=null;
  // Folgen markiert das Gesicht. Auswahl und Reihenfolge der Meldungen bleiben für alle gleich.
  const folgtSpeicher='auf-stand:prototyp:folgt';
  let folgt=(()=>{try{return JSON.parse(localStorage.getItem(folgtSpeicher))||[];}catch{return [];}})();
  // Selbst aufgenommene Erklärungen, nur für die Vorführung: bleiben im offenen Fenster.
  const medien={};
  const mitProfil=m=>!!m.autor?.foto&&!(fassung.ohneProfil||[]).includes(m.autor.name);
  const initialen=n=>n.split(/\s+/).map(w=>w[0]).slice(0,2).join('');
  const gesicht=a=>`<span class="gesicht ${folgt.includes(a.name)?'folgt':''}" data-autor="${esc(a.name)}"><i aria-hidden="true">${esc(initialen(a.name))}</i><img src="${esc(a.foto)}" alt="" referrerpolicy="no-referrer" draggable="false"></span>`;

  let offen=fassung.folge[0], gemerkt=new Set(), spricht=false, fertig=false, gross=false;
  const nachgefragt=new Map(); // aufgeklappter Hintergrund je Meldung, mit Fragen und Antworten
  app.dataset.ansicht='lesen';
  app.innerHTML='<div class="telefon" role="region" aria-label="Leseransicht"></div><section class="redaktion" aria-label="Redaktionsansicht"></section>';
  const telefon=app.children[0], redaktion=app.children[1];

  const ton=()=>'speechSynthesis' in window?`<button class="anhoeren" data-tun="ton" aria-pressed="${spricht}">${bild(spricht?I.stopp:I.start)} ${spricht?'Stopp':'Anhören'}</button>`:'';
  const extern=m=>`href="${esc(m.link)}" target="_blank" rel="noopener"`;

  // „Standl“, die Figur zu „Auf Stand“: ein Zeitungsblatt, das aufgestanden ist.
  const GESICHT={
    gut:'<g class="augen"><ellipse class="a" cx="25" cy="31" rx="3.4" ry="4.6"/><ellipse class="a" cx="41" cy="31" rx="3.4" ry="4.6"/></g><path class="m" d="M28 42q5 4.5 10 0"/>',
    denkt:'<g class="augen"><ellipse class="a" cx="28" cy="27" rx="3.4" ry="4.6"/><ellipse class="a" cx="44" cy="27" rx="3.4" ry="4.6"/></g><path class="m" d="M30 42h7"/>',
    froh:'<path class="m" d="M20.5 32q4.5-6 9 0M36.5 32q4.5-6 9 0M26 40q7 8 14 0"/>'}
  const standl=(laune='gut',klasse='')=>`<svg class="standl ${laune} ${klasse}" viewBox="0 0 66 74" aria-hidden="true">
    <path class="l" d="M26 56v14h-4M40 56v14h4"/><path class="l arm" d="${laune==='froh'?'M9 34L3 23M57 34l6-11':'M9 38q-5 3-5 9M57 38q5 3 5 9'}"/>
    <path class="k" d="M20 4h22l15 15v23a16 16 0 01-16 16H25A16 16 0 019 42V15A11 11 0 0120 4z"/><path class="o" d="M42 4v9a6 6 0 006 6h9z"/>${GESICHT[laune]}</svg>`;
  function treffer(m){
    const n=m.filter(x=>x.wegen).length;
    return n?`${n} von ${m.length} ${n===1?'betrifft':'betreffen'} dich direkt`:'Heute betrifft dich nichts direkt';
  }
  const wann=m=>{
    const t=m.zeit.slice(0,10), gestern=new Date(Date.parse(tag+'T12:00Z')-864e5).toISOString().slice(0,10);
    return m.aktualisiert?'Aktualisiert':t===tag?'Heute':t===gestern?'Gestern':tagkurz(m.zeit);
  };
  function herkunft(m){
    return {original:'Wortlaut der „Presse“',ki:'Mit KI gekürzt, von der Redaktion freigegeben',eigen:'Von der Redaktion bearbeitet'}[m.herkunft];
  }
  const ausKi=m=>[...Object.values(roh(m.id).fuer||{}),roh(m.id).ki?.einordnung].includes(m.grund);
  // Den Satz schreibt vorerst KI. Der Name steht erst dafür ein, wenn der Autor ihn freigegeben hat.
  function verfasser(m){
    const a=m.autor, wer=`<small>Presse-Einordnung${m.freigabe?'':', noch nicht freigegeben'}</small>`;
    if(!a?.foto)return `<div class="verfasser"><span>${wer}</span></div>`;
    const innen=`${gesicht(a)}<span><b>${m.freigabe?'':'Artikel von '}${esc(a.name)}</b>${wer}</span>`;
    return mitProfil(m)?`<button class="verfasser" data-tun="autor" data-id="${m.id}">${innen}</button>`:`<div class="verfasser">${innen}</div>`;
  }
  function einordnung(m){
    const e=medien[m.id];
    if(!m.grund&&!e&&!m.autor?.foto)return '';
    return `<div class="impact">${verfasser(m)}
      ${e?e.film?`<video src="${e.url}" controls playsinline preload="metadata"></video>`:`<audio src="${e.url}" controls preload="metadata"></audio>`:''}
      ${m.grund?`<h3 class="${ausKi(m)?'ki':''}">Was heißt das für mich?</h3><p>${esc(m.grund)}</p>${m.wegen?`<small class="wegen">Für dich, ${esc(m.wegen)}.</small>`:''}`:''}</div>`;
  }
  function hintergrund(m){
    const v=nachgefragt.get(m.id);
    if(!v)return '';
    const rest=teile(m.text)[1];
    return `<div class="insight">${rest?`<p>${esc(rest)}</p>`:''}${v.length?`<div role="log">${v.map(x=>`<div class="${x.du?'du':'app'}">${x.du?esc(x.text):standl(x.ratlos?'denkt':'gut')+`<div>${x.text}</div>`}</div>`).join('')}</div>`:''}
      <div class="ideen">${vorschlaege(m).filter(f=>!v.some(x=>x.text===f)).slice(0,2).map(f=>`<button data-tun="frage" data-id="${m.id}" data-frage="${esc(f)}">${esc(f)}</button>`).join('')}</div>
      <form data-id="${m.id}"><input name="frage" maxlength="160" autocomplete="off" placeholder="Frag Standl" aria-label="Frag Standl"><button class="round" aria-label="Senden">${bild(I.hoch)}</button></form>
      ${v.length?'<p class="hint">Prototyp: Standl antwortet aus einem Glossar und heutigen „Presse“-Geschichten, noch ohne KI-Modell.</p>':''}
      <div class="tools"><span>Stand ${tagkurz(m.zeit)}, ${uhr(m.zeit)}</span><button data-tun="teilen" data-id="${m.id}">Teilen</button></div></div>`;
  }
  function artikel(m){
    const auf=nachgefragt.has(m.id);
    return `<article data-id="${m.id}"><div class="byline"><b>${esc(m.ressort)}</b><span class="when">${wann(m)}</span>${m.abo?'<span class="tag">Mit Abo</span>':''}
        <button class="round" data-tun="merken" data-id="${m.id}" aria-pressed="${gemerkt.has(m.id)}" aria-label="Für später speichern">${bild(I.merken)}</button></div>
      <h2><a ${extern(m)}>${esc(m.titel)}</a></h2><p>${esc(teile(m.text)[0])}</p>${m.herkunft!=='original'?`<small class="wegen">${herkunft(m)}</small>`:''}
      ${einordnung(m)}
      <div class="storybar"><button data-tun="hintergrund" data-id="${m.id}" aria-expanded="${auf}">Hintergrund ${bild(I.mehr)}</button><a ${extern(m)}>Weiterlesen ${bild(I.hin)}</a></div>
      ${hintergrund(m)}</article>`;
  }
  // Aufbau wie die Heute-Seite von „auf-stand“. In der Presse-App ist sie ein eigener Tab neben dem Feed.
  function seite(){
    const m=liste(), ausgabe={morgen:'Morgenausgabe',mittag:'Mittagsausgabe',nachmittag:'Nachmittagsausgabe',abend:'Abendausgabe'}[slot]||'Ausgabe';
    const platz='<span class="platz"><i></i><i></i></span>';
    return `<header class="masthead"><div class="logo">auf-stand<span>${datum}</span></div>
        <button class="round" data-tun="groesse" aria-pressed="${gross}" aria-label="Große Schrift">Aa</button>
        <button class="round" data-tun="gemerkt" aria-label="Gespeicherte Meldungen">${bild(I.merken)}</button></header>
      <main tabindex="-1" class="${gross?'gross':''}">
        <div class="cover"><div><div class="edition">${bild(I.welle)}${ausgabe}</div><h1>Was heute zählt</h1>
            <p class="intro">${m.length?`${m.length} ${m.length===1?'Meldung':'Meldungen'} · ${dauer(sekunden(m.map(x=>({...x,text:teile(x.text)[0]})),daten.wps))}`:'Heute wenig Wesentliches.'}</p></div>${standl('gut')}
          ${m.length?ton():''}
          <div class="voice-line"><span>${profil.length?treffer(m):'Was trifft auf dich zu?'}</span><button data-tun="profil">${profil.length?'Ändern':'Auswählen'}</button></div></div>
        ${m.length?`<div class="sectionHead">Topmeldungen <span>${m.length}</span></div>${m.map(artikel).join('')}`:''}
        <div id="schluss">${schluss()}</div>
        <p class="hint">Schlagzeilen und Vorspanne im Wortlaut der „Presse“ · Einordnung mit KI · Prototyp, kein Angebot der „Presse“</p>
        <button class="textknopf nurklein" data-tun="redaktion">Redaktionsansicht öffnen</button></main>
      <nav aria-hidden="true">${platz}<span class="da">${bild(I.heute)}auf-stand</span>${platz}${platz}</nav><p class="toast" role="status"></p>`;
  }
  const schluss=()=>fertig?`<div class="fertig">${standl('froh')}<div><h2 tabindex="-1">Du bist auf Stand.</h2><p>Nächste Ausgabe ${naechste(slot)}.</p></div></div>`:
    `<button class="primary" data-tun="fertig">${bild(I.haken)} Briefing abschließen</button>`;
  const mehrDazu=m=>finde([...(m.tags||[]).slice(0,1),...namen(m)].join(' '),daten.archiv||[],liste().map(x=>x.link));
  function vorschlaege(m){
    const l=GLOSSAR.filter(g=>g[0].test(m.titel+' '+m.text)).slice(0,3).map(g=>g[1]);
    return [...l,...(mehrDazu(m).length?['Was gibt es noch dazu?']:[])];
  }
  function antwort(frage,m){
    const links=l=>`<ul>${l.map(a=>`<li><a href="${esc(a.link)}" target="_blank" rel="noopener">${esc(a.titel)}</a></li>`).join('')}</ul>`;
    if(frage==='Was gibt es noch dazu?')return 'Heute auch in der „Presse“:'+links(mehrDazu(m));
    const g=GLOSSAR.find(x=>x[1]===frage)||GLOSSAR.find(x=>x[0].test(frage));
    if(g)return esc(g[2]);
    if(/für mich|betrifft|bedeutet das|wichtig/i.test(frage)&&m.grund)return esc(m.grund);
    const l=finde(frage,daten.archiv||[]);
    return l.length?'Dazu passen heute diese Artikel:'+links(l):`Das kann ich aus den heutigen Schlagzeilen nicht beantworten. Vielleicht steht es im <a ${extern(m)}>ganzen Artikel</a>.`;
  }
  function zeichneBlatt(){
    const vorher=telefon.querySelector('.blatt'), schon=vorher?.dataset.art===blatt?.art;
    vorher?.remove();
    telefon.querySelectorAll('.masthead,main').forEach(x=>{x.inert=!!blatt;});
    if(!blatt)return;
    const d=document.createElement('div'), m=liste();
    d.className='blatt '+blatt.art+(schon?' offen':'');d.dataset.art=blatt.art;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
    let titel, innen;
    if(blatt.art==='profil'){
      titel='Was trifft auf dich zu?';
      innen=`<p class="edition">Persönliches Profil</p><h1 tabindex="-1">${titel}</h1><p class="hint" role="status">${profil.length?treffer(m)+'.':'Dann steht bei jeder Meldung, was sie für dich heißt.'}</p>
        <div class="wahl">${Object.entries(PROFIL).map(([k,v])=>`<button data-tun="angabe" data-wert="${k}" aria-pressed="${profil.includes(k)}">${v[2]}</button>`).join('')}</div>
        <button class="primary" data-tun="blattzu">Fertig</button><p class="hint">Deine Angaben bleiben auf diesem Gerät.</p>`;
    }else if(blatt.art==='gemerkt'){
      titel='Gespeichert';const l=m.filter(x=>gemerkt.has(x.id));
      innen=`<h1 tabindex="-1">${titel}</h1>${l.length?`<ul>${l.map(x=>`<li><a ${extern(x)}>${esc(x.titel)}</a></li>`).join('')}</ul>`:'<p class="hint">Noch nichts gespeichert.</p>'}`;
    }else{
      const a=m.find(x=>x.id===blatt.id).autor, an=folgt.includes(a.name);
      titel='Profil von '+a.name;
      innen=`<div class="person">${gesicht(a)}<div><h1 tabindex="-1">${esc(a.name)}</h1>${a.rolle?`<p class="hint">${esc(a.rolle)}</p>`:''}</div></div>
        <button class="primary" data-tun="folgen" data-autorname="${esc(a.name)}" aria-pressed="${an}">${an?'Du folgst':'Folgen'}</button>
        ${a.text?`<p>${esc(a.text)}</p>`:''}
        ${a.geschichten?.length?`<h2>Zuletzt geschrieben</h2><ul>${a.geschichten.map(g=>`<li><a href="${esc(g.link)}" target="_blank" rel="noopener">${esc(g.titel)}</a></li>`).join('')}</ul>`:''}
        <a class="textknopf" href="${esc(a.link)}" target="_blank" rel="noopener">Alle Geschichten</a>`;
    }
    d.setAttribute('aria-label',titel);
    d.innerHTML=`<button class="hinter" data-tun="blattzu" aria-label="Schließen"></button><div class="innen"><button class="round zu" data-tun="blattzu" aria-label="Schließen">${bild(I.zu)}</button>${innen}</div>`;
    telefon.append(d);
  }
  const meldung=id=>telefon.querySelector(`article[data-id="${id}"]`);
  function tausche(id){meldung(id).outerHTML=artikel(liste().find(m=>m.id===id));}
  function frage(id,text){
    const a=antwort(text,liste().find(x=>x.id===id));
    nachgefragt.get(id).push({du:true,text},{text:a,ratlos:a.startsWith('Das kann ich')});tausche(id);
    const feld=meldung(id).querySelector('input');feld.focus({preventScroll:true});feld.scrollIntoView({block:'center'});
  }
  function zeichne(){
    const oben=telefon.querySelector('main')?.scrollTop||0;
    telefon.innerHTML=seite();
    telefon.querySelector('main').scrollTop=oben;
    if(blatt?.id&&!liste().some(m=>m.id===blatt.id))blatt=null;
    zeichneBlatt();
  }
  function zeigeBlatt(neu){schweige();blatt=neu;zeichneBlatt();telefon.querySelector('.blatt h1').focus({preventScroll:true});}
  let toastUhr;
  function sage(text){
    const t=telefon.querySelector('.toast');if(!t)return;
    t.textContent=text;t.classList.add('da');clearTimeout(toastUhr);toastUhr=setTimeout(()=>t.classList.remove('da'),1800);
  }
  const tippen=()=>{try{navigator.vibrate?.(12);}catch{}};
  function merke(id){
    const an=!gemerkt.has(id);
    an?gemerkt.add(id):gemerkt.delete(id);tippen();
    meldung(id).querySelector('[data-tun=merken]').setAttribute('aria-pressed',an);
    sage(an?'Gespeichert.':'Nicht mehr gespeichert.');
  }
  async function versende(id){
    const m={...roh(id),...stand(id)};
    try{
      if(navigator.share)await navigator.share({title:m.titel,url:m.link});
      else{await navigator.clipboard.writeText(m.titel+'\n'+m.link);sage('Link kopiert.');}
    }catch(e){if(e.name!=='AbortError')sage('Teilen ist hier nicht möglich.');}
  }

  function markiert(text,original){
    return text.split(/(\s+)/).map(w=>fremd(w,original)?`<mark>${esc(w)}</mark>`:esc(w)).join('');
  }
  function eintrag(m,i,n){
    const auf=m.id===offen, original=roh(m.id), basis=original.titel+' '+original.text, ki=original.ki, warn=ki?.hinweise||[];
    const status=m.weg?'Entfernt':{original:'Original',ki:'KI-Vorschlag übernommen',eigen:'Bearbeitet'}[m.herkunft]+(Object.values(m.fuer).some(t=>t.trim())?' · Einordnung '+(m.freigabe?'freigegeben':'offen'):'');
    return `<article class="eintrag ${m.weg?'weg':''}" data-id="${m.id}">
      <div class="titel"><button data-tun="oeffnen" aria-expanded="${auf}"><span>${esc(m.titel)}</span><small>${esc(status)}${warn.length&&m.herkunft==='original'&&!m.weg?` · Vorschlag mit ${warn.length===1?'einem Hinweis':warn.length+' Hinweisen'}`:''}</small></button>
        <button class="round" data-tun="hoch" aria-label="Nach oben" ${i?'':'disabled'}>${bild(I.hoch)}</button>
        <button class="round" data-tun="runter" aria-label="Nach unten" ${i<n-1?'':'disabled'}>${bild(I.runter)}</button>
        <button class="round" data-tun="weg" aria-label="${m.weg?'Wieder aufnehmen':'Entfernen'}">${bild(m.weg?I.wieder:I.weg)}</button></div>
      ${auf&&!m.weg?`<div class="vergleich">
        <div class="fassung ${m.herkunft==='original'?'aktiv':''}"><h2>Original der „Presse“</h2><h3>${esc(original.titel)}</h3><p>${esc(original.text)}</p>
          ${m.herkunft==='original'?'<p class="leise">Wird gezeigt</p>':'<button class="knopf rand" data-tun="original">Original verwenden</button>'}</div>
        ${ki?`<div class="fassung ${m.herkunft==='ki'?'aktiv':''}"><h2>KI-Vorschlag, markiert ist, was im Original fehlt</h2><h3>${markiert(ki.titel,basis)}</h3><p>${markiert(ki.text,basis)}</p>
          ${warn.length?`<ul class="hinweise">${warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}
          ${m.herkunft==='ki'?'<p class="leise">Wird gezeigt</p>':`<button class="knopf rand" data-tun="ki">${warn.length?'Trotz Hinweis freigeben':'Freigeben'}</button>`}</div>`:''}</div>
      <label class="feld">Schlagzeile<textarea rows="2" data-feld="titel">${esc(m.titel)}</textarea></label>
      <label class="feld">Text<textarea rows="4" data-feld="text">${esc(m.text)}</textarea></label>
      <h2 class="teil">Was heißt das für mich?</h2><p class="leise">Jede Gruppe sieht nur ihren Satz, alle anderen den allgemeinen. Leere Felder erscheinen nicht.</p>
      ${Object.keys(m.fuer).filter(k=>k==='alle'||PROFIL[k]).map(k=>`<label class="feld">${k==='alle'?'Für alle':PROFIL[k][0].replace('Ich ','Wer ').replace(/^Wer (wohne|zahle|studiere|lege|kaufe|bin|habe)/,(_,v)=>'Wer '+({wohne:'wohnt',zahle:'zahlt',studiere:'studiert',lege:'legt',kaufe:'kauft',bin:'ist',habe:'hat'})[v])}<textarea rows="2" data-fuer="${k}">${esc(m.fuer[k])}</textarea></label>`).join('')}
      ${Object.values(m.fuer).some(t=>t.trim())?`<p class="freigabe">${m.autor?.foto?`<img src="${esc(m.autor.foto)}" alt="" referrerpolicy="no-referrer">`:''}<button class="knopf ${m.freigabe?'rand':'voll'}" data-tun="freigabe">${m.freigabe?'Freigabe zurücknehmen':'Freigeben als Einordnung von '+esc(m.autor?.name||'der Redaktion')}</button></p>`:''}
      <div class="gruppen"><span class="leise">Gruppe ergänzen:</span>${Object.keys(PROFIL).filter(k=>!(k in m.fuer)).map(k=>`<button data-tun="gruppe" data-wert="${k}">${PROFIL[k][0].replace('Ich ','')}</button>`).join('')}</div>
      ${m.autor?.foto?`<h2 class="teil">${esc(m.autor.name)}</h2><p class="leise">Mit Profil: Das Porträt öffnet Biografie, letzte Geschichten und den Folgen-Knopf.</p>
      <p><button class="knopf rand" data-tun="profilschalter" aria-pressed="${mitProfil(m)}">${mitProfil(m)?'Profil ausblenden':'Profil zeigen'}</button></p>
      <label class="feld">Selbst erklärt: Hochkant-Video oder Sprachnachricht<input type="file" accept="video/*,audio/*" data-medien></label>
      <p class="leise">${medien[m.id]?'Aufnahme liegt bei der Meldung. <button data-tun="medienweg">Entfernen</button>':'Nur zur Vorführung: Die Aufnahme bleibt in diesem Fenster und wird nicht gespeichert oder übertragen.'}</p>`:''}
      ${ki?.einordnung&&!m.fuer.alle?`<p class="vorschlag"><span class="leise">KI-Vorschlag für alle, bitte am Artikel prüfen: ${esc(ki.einordnung)}</span><br><button data-tun="einordnen">Vorschlag ins Feld übernehmen</button></p>`:''}`:''}
    </article>`;
  }
  function kennzahl(){
    const m=liste(), s=sekunden(m,daten.wps);
    return `${m.length} ${m.length===1?'Meldung':'Meldungen'} · <span class="${s>90?'ueber':''}">${s} Sekunden Lesezeit${s>90?', mehr als die vorgesehenen 90':''}</span> · mit den Originalen abgeglichen am ${tagkurz(daten.abgeglichen)}, ${uhr(daten.abgeglichen)}`;
  }
  function zeichneRedaktion(){
    const a=alle();
    redaktion.innerHTML=`<header><h1>Redaktion</h1><button class="knopf rand nurklein" data-tun="lesen">Zur Leseransicht</button></header>
      <p class="kennzahl leise" id="kennzahl">${kennzahl()}</p>
      <p style="margin-bottom:18px">Ohne Freigabe erscheinen Schlagzeile und Vorspann des Originals. KI-Kurztexte sind nur Vorschläge. Die Einordnung „Was heißt das für mich?“ gilt als Entwurf, bis der Autor sie freigibt. Jede Änderung hebt die Freigabe auf.</p>
      ${a.map((m,i)=>eintrag(m,i,a.length)).join('')}
      <div class="eintrag" style="display:flex;flex-wrap:wrap;gap:10px;padding-top:18px"><button class="knopf voll" data-tun="datei">Diese Fassung als Datei speichern</button><button class="knopf" data-tun="neu">Zurücksetzen</button></div>`;
  }
  function neu(){zeichne();zeichneRedaktion();}

  const sanft=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
  let lauf=0;
  function tonknopf(){const b=telefon.querySelector('[data-tun=ton]');if(b)b.outerHTML=ton();}
  function markiere(id){telefon.querySelectorAll('article').forEach(x=>x.classList.toggle('liest',x.dataset.id===id));}
  function schweige(){lauf++;window.speechSynthesis?.cancel();if(!spricht)return;spricht=false;tonknopf();markiere();}
  // Liest die Meldungen der Reihe nach vor und hört nach dem letzten auf.
  function sprich(nr){
    const m=liste()[nr], meiner=++lauf;
    if(!m)return schweige();
    markiere(m.id);
    telefon.querySelector('.liest').scrollIntoView({block:'start',behavior:sanft()});
    const u=new SpeechSynthesisUtterance([m.titel,teile(m.text)[0],m.grund&&'Was heißt das für mich? '+m.grund].filter(Boolean).join('. '));
    u.lang='de-AT';
    const stimme=speechSynthesis.getVoices().filter(v=>v.lang.startsWith('de')).sort((a,b)=>(b.lang==='de-AT')-(a.lang==='de-AT'))[0];
    if(stimme)u.voice=stimme;
    // Ein abgebrochener Text meldet sich später noch einmal: nur der letzte Lauf zählt.
    u.onend=()=>{if(meiner===lauf)sprich(nr+1);};
    u.onerror=()=>{if(meiner!==lauf)return;schweige();sage('Auf diesem Gerät ist keine Vorlesestimme verfügbar.');};
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }

  app.addEventListener('click',e=>{
    const b=e.target.closest('[data-tun]');
    if(!b)return;
    const tun=b.dataset.tun, id=b.closest('.eintrag')?.dataset.id;
    if(tun==='profil')return zeigeBlatt({art:'profil'});
    if(tun==='autor')return zeigeBlatt({art:'autor',id:b.dataset.id});
    if(tun==='gemerkt')return zeigeBlatt({art:'gemerkt'});
    if(tun==='groesse'){gross=!gross;schweige();return zeichne();}
    if(tun==='hintergrund'){
      const i=b.dataset.id;nachgefragt.has(i)?nachgefragt.delete(i):nachgefragt.set(i,[]);tausche(i);
      return meldung(i).querySelector('[data-tun=hintergrund]').focus({preventScroll:true});
    }
    if(tun==='fertig'){
      fertig=true;schweige();tippen();telefon.querySelector('#schluss').innerHTML=schluss();
      return telefon.querySelector('.fertig h2').focus();
    }
    if(tun==='angabe'){
      const w=b.dataset.wert;profil=profil.includes(w)?profil.filter(x=>x!==w):[...profil,w];tippen();
      try{localStorage.setItem(merker,JSON.stringify(profil));}catch{}
      zeichneBlatt();return telefon.querySelector(`[data-wert=${w}]`).focus({preventScroll:true});
    }
    if(tun==='folgen'){
      const n=b.dataset.autorname, an=!folgt.includes(n);
      folgt=an?[...folgt,n]:folgt.filter(x=>x!==n);tippen();
      try{localStorage.setItem(folgtSpeicher,JSON.stringify(folgt));}catch{}
      telefon.querySelectorAll('[data-autor]').forEach(x=>x.classList.toggle('folgt',folgt.includes(x.dataset.autor)));
      b.setAttribute('aria-pressed',an);b.textContent=an?'Du folgst':'Folgen';return;
    }
    if(tun==='frage')return frage(b.dataset.id,b.dataset.frage);
    if(tun==='blattzu')return schliesse();
    if(tun==='teilen')return versende(b.dataset.id);
    if(tun==='merken')return merke(b.dataset.id);
    if(tun==='ton'){
      if(spricht)return schweige();
      spricht=true;tonknopf();return sprich(0);
    }
    if(tun==='redaktion'||tun==='lesen'){schweige();app.dataset.ansicht=tun;blatt=null;neu();return scrollTo(0,0);}
    if(tun==='datei')return speichere();
    schweige();
    // Wer eine Meldung bearbeitet, sieht sie links daneben.
    let ziel='';
    const zeig=()=>{ziel=id;};
    blatt=null;
    if(tun==='oeffnen'){offen=offen===id?'':id;if(offen)zeig();}
    if(tun==='original'){aendere(id,{herkunft:'original',titel:roh(id).titel,text:roh(id).text});zeig();}
    if(tun==='ki'){aendere(id,{herkunft:'ki',titel:roh(id).ki.titel,text:roh(id).ki.text});zeig();}
    if(tun==='einordnen'){aendere(id,{freigabe:false,fuer:{...fassung.meldungen[id]?.fuer,alle:roh(id).ki.einordnung}});zeig();}
    if(tun==='profilschalter'){const n=roh(id).autor.name, o=fassung.ohneProfil||[];fassung.ohneProfil=o.includes(n)?o.filter(x=>x!==n):[...o,n];sichern();zeig();}
    if(tun==='medienweg'){URL.revokeObjectURL(medien[id].url);delete medien[id];zeig();}
    if(tun==='freigabe'){aendere(id,{freigabe:!stand(id).freigabe});zeig();}
    if(tun==='gruppe'){aendere(id,{fuer:{...fassung.meldungen[id]?.fuer,[b.dataset.wert]:''}});neu();return redaktion.querySelector(`[data-id="${id}"] [data-fuer=${b.dataset.wert}]`).focus();}
    if(tun==='weg'){aendere(id,{weg:!stand(id).weg});if(stand(id).weg&&offen===id)offen='';}
    if(tun==='hoch'||tun==='runter'){
      const f=fassung.folge,i=f.indexOf(id),j=i+(tun==='hoch'?-1:1);
      [f[i],f[j]]=[f[j],f[i]];sichern();
    }
    if(tun==='neu'){if(!confirm('Alle Änderungen verwerfen?'))return;fassung=structuredClone(anfang());sichern();}
    neu();if(ziel)meldung(ziel)?.scrollIntoView({block:'start'});
    if(id)redaktion.querySelector(`[data-id="${id}"] [data-tun="${tun}"]:not(:disabled)`)?.focus();
  });
  function schliesse(){
    const {art,id}=blatt;
    blatt=null;zeichne();
    telefon.querySelector(`[data-tun=${art}]${id?`[data-id="${id}"]`:''}`)?.focus({preventScroll:true});
  }
  telefon.addEventListener('submit',e=>{e.preventDefault();const t=e.target.frage.value.trim();if(t)frage(e.target.dataset.id,t);});
  redaktion.addEventListener('change',e=>{
    if(!('medien' in e.target.dataset)||!e.target.files[0])return;
    const id=e.target.closest('.eintrag').dataset.id, datei=e.target.files[0];
    if(medien[id])URL.revokeObjectURL(medien[id].url);
    medien[id]={url:URL.createObjectURL(datei),film:datei.type.startsWith('video/')};
    blatt=null;neu();meldung(id)?.scrollIntoView({block:'start'});
  });
  redaktion.addEventListener('input',e=>{
    const {feld,fuer}=e.target.dataset, id=e.target.closest('.eintrag')?.dataset.id;
    if(!feld&&!fuer)return;
    schweige();
    aendere(id,fuer?{freigabe:false,fuer:{...fassung.meldungen[id]?.fuer,[fuer]:e.target.value}}:{[feld]:e.target.value,herkunft:'eigen'});
    blatt=null;zeichne();meldung(id)?.scrollIntoView({block:fuer?'end':'start'});
    // Nur die Teile um das Eingabefeld tauschen, sonst gingen Cursor und nächster Klick verloren.
    const alt=e.target.closest('.eintrag'), frisch=document.createElement('div'), a=alle(), k=a.findIndex(m=>m.id===id);
    frisch.innerHTML=eintrag(a[k],k,a.length);
    for(const teil of ['.titel>button','.vergleich'])alt.querySelector(teil).replaceWith(frisch.querySelector(teil));
    const f=alt.querySelector('.freigabe'), g=frisch.querySelector('.freigabe');
    if(f&&g)f.replaceWith(g);else if(f)f.remove();else if(g)alt.querySelector('.gruppen').before(g);
    redaktion.querySelector('#kennzahl').innerHTML=kennzahl();
  });

  // Ohne Netz oder Porträt bleiben die Initialen stehen.
  telefon.addEventListener('error',e=>{if(e.target.tagName==='IMG'){e.target.remove();}},true);
  addEventListener('keydown',e=>{if(e.key==='Escape'&&blatt)schliesse();});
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

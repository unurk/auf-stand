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

  // Kleine Zahlenfolge aus der Artikel-Nummer: gleiche Meldung, gleiches Bild.
  function zufall(id){let x=[...String(id)].reduce((a,c)=>(a*31+c.charCodeAt(0))>>>0,7);return ()=>(x=(x*1103515245+12345)%2147483648)/2147483648;}

  // Ernste Meldungen eignen sich nicht für ein Ratespiel.
  const ERNST=/sexual|missbrauch|vergewalt|\btot\b|\btote|tod\b|tödlich|gestorben|getötet|mord|krieg|terror|anschlag|messer|opfer|verletzt|unfall|suizid|gewalt|leiche/i;
  const mitWort=(text,wort)=>text.toLowerCase().includes(wort.toLowerCase());
  // Kürzel wie OeNB oder ÖVP und Stichwörter, die in der Schlagzeile als ganzes Wort stehen.
  // Ohne Lookbehind: Den verstehen iPhones erst ab iOS 16.4.
  function namen(m){
    const teile=(m.titel.match(/[\wÄÖÜäöüß]+/g)||[]), tags=(m.tags||[]).filter(t=>/^[A-ZÄÖÜ][\wäöüß]{3,}$/.test(t));
    const kuerzel=teile.filter(w=>/^[A-ZÄÖÜ][a-zäöü]?[A-ZÄÖÜ][A-Za-zÄÖÜäöü]*$/.test(w));
    return [...new Set([...kuerzel,...teile.filter(w=>tags.includes(w))])];
  }
  // Lückentext aus den gelesenen Schlagzeilen: nichts erfunden, nichts nachzuladen.
  function quiz(meldungen){
    const alle=meldungen.flatMap(namen), fragen=[];
    for(const m of meldungen){
      const [antwort]=namen(m), ganz=m.titel+' '+m.text;
      if(!antwort || ERNST.test(ganz))continue;
      const falsch=[...new Set(alle)].filter(n=>!mitWort(ganz,n)), z=zufall(m.id);
      if(falsch.length<2)continue;
      const mische=l=>l.map(n=>[z(),n]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
      const i=m.titel.indexOf(antwort);
      fragen.push({vor:m.titel.slice(0,i),nach:m.titel.slice(i+antwort.length),antwort,optionen:mische([antwort,...mische(falsch).slice(0,2)])});
    }
    return fragen.slice(0,3);
  }
  if(typeof module!=='undefined'){module.exports={fremd,sekunden,dauer,naechste,quiz,grund,finde,GLOSSAR,PROFIL};return;}

  const app=document.getElementById('app'), quelle=document.getElementById('daten');
  const daten=JSON.parse(quelle.textContent);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bild=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I={zu:'M6 6l12 12M18 6L6 18',teilen:'M12 15V4M8 8l4-4 4 4M5 12v7h14v-7',merken:'M6 4h12v16l-6-4-6 4z',ton:'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11',
    stopp:'M7 7h10v10H7z',hoch:'M6 15l6-6 6 6',runter:'M6 9l6 6 6-6',weg:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',wieder:'M5 12a7 7 0 107-7H7M10 2L7 5l3 3'};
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
  let profil=(()=>{try{return JSON.parse(localStorage.getItem(merker))||[];}catch{return [];}})(), gefragt=profil.length>0, blatt=null;

  // seite: -1 Startseite, 0…n-1 Meldungen, n Ende
  let seite=-1, offen=fassung.folge[0], gemerkt=new Set(), spricht=false, runde=null, fertig=false;
  app.dataset.ansicht='lesen';
  app.innerHTML='<div class="telefon" role="region" aria-label="Leseransicht"></div><section class="redaktion" aria-label="Redaktionsansicht"></section>';
  const telefon=app.children[0], redaktion=app.children[1];

  const ton=()=>'speechSynthesis' in window?`<button class="rund" data-tun="ton" aria-pressed="${spricht}" aria-label="${spricht?'Vorlesen stoppen':'Vorlesen'}">${bild(spricht?I.stopp:I.ton)}</button>`:'';
  const extern=m=>`href="${esc(m.link)}" target="_blank" rel="noopener"`;

  // Foto des Artikels. Fehlt es, trägt das Ressort in großer Schrift das Bildfeld.
  function foto(m){
    const b=m.bild||{};
    return `<div class="foto"><span class="wort" aria-hidden="true">${esc(m.ressort)}</span>${b.url?`<img src="${esc(b.url)}" alt="${esc(b.text)}" referrerpolicy="no-referrer" draggable="false">
      <small>${/^symbolbild/i.test(b.text)?'Symbolbild · ':''}${esc(b.von)}</small>`:''}</div>`;
  }
  // „Standl“, die Figur zu „Auf Stand“: ein Zeitungsblatt, das aufgestanden ist.
  const GESICHT={
    gut:'<g class="augen"><ellipse class="a" cx="25" cy="31" rx="3.4" ry="4.6"/><ellipse class="a" cx="41" cy="31" rx="3.4" ry="4.6"/></g><path class="m" d="M28 42q5 4.5 10 0"/>',
    ernst:'<g class="augen"><ellipse class="a" cx="25" cy="33" rx="3.4" ry="4.6"/><ellipse class="a" cx="41" cy="33" rx="3.4" ry="4.6"/></g>',
    denkt:'<g class="augen"><ellipse class="a" cx="28" cy="27" rx="3.4" ry="4.6"/><ellipse class="a" cx="44" cy="27" rx="3.4" ry="4.6"/></g><path class="m" d="M30 42h7"/>',
    froh:'<path class="m" d="M20.5 32q4.5-6 9 0M36.5 32q4.5-6 9 0M26 40q7 8 14 0"/>',
    schlaf:'<path class="m" d="M20.5 32q4.5 4 9 0M36.5 32q4.5 4 9 0M31 43h4"/>'}
  const standl=(laune='gut',klasse='')=>`<svg class="standl ${laune} ${klasse}" viewBox="0 0 66 74" aria-hidden="true">
    <path class="l" d="M26 56v14h-4M40 56v14h4"/><path class="l arm" d="${laune==='froh'?'M9 34L3 23M57 34l6-11':'M9 38q-5 3-5 9M57 38q5 3 5 9'}"/>
    <path class="k" d="M20 4h22l15 15v23a16 16 0 01-16 16H25A16 16 0 019 42V15A11 11 0 0120 4z"/><path class="o" d="M42 4v9a6 6 0 006 6h9z"/>${GESICHT[laune]}</svg>`;
  const laune=m=>ERNST.test(m.titel+' '+m.text)?'ernst':'gut';
  const gruss=()=>{const h=new Date().getHours();return h<5||h>=18?'Guten Abend':h<11?'Guten Morgen':'Hallo';};
  function treffer(m){
    const n=m.filter(x=>x.wegen).length;
    return !profil.length?'Was heute für dich zählt.':
      n?`${n} von ${m.length} Meldungen ${n===1?'betrifft':'betreffen'} dich direkt.`:'Heute betrifft dich nichts direkt.';
  }
  // Angezeigt werden Schlagzeile und Einordnung, der Vorspann erst auf Wunsch.
  const lesezeit=m=>dauer(sekunden(m.map(x=>({...x,text:''})),daten.wps));
  const farbe=m=>'f'+(fassung.folge.indexOf(m.id)%5);
  function start(){
    const m=liste(), erste=m[0];
    const attrappe='<div class="attrappe"><div><span class="balken" style="width:30%"></span><span class="balken"></span><span class="balken" style="width:75%"></span></div><span class="balken bild"></span></div>';
    return `<div class="rolle">
      <div class="appkopf"><span class="balken" style="width:120px;height:22px"></span><span class="leise">Prototyp</span></div>
      ${m.length?`<section class="modul ${farbe(erste)}"><button class="deckel" data-tun="gehe" data-nr="0">
          <span class="buehne">${foto(erste)}</span>${standl(fertig?'schlaf':'gut')}
          <strong>${fertig?'Du bist auf Stand.':gruss()}</strong>
          <span class="erste">${fertig?`Standl schläft. Nächste Ausgabe ${naechste(slot)}.`:treffer(m)}</span>
          <span class="los">${fertig?'Noch einmal ansehen':`Los, ${lesezeit(m)}`}</span></button>
          ${'speechSynthesis' in window?`<button class="rund" data-tun="ton" aria-label="Anhören">${bild(I.ton)}</button>`:''}</section>`:
        '<section class="modul f0"><p>Heute wenig Wesentliches.</p></section>'}
      <div class="feed" aria-hidden="true">${attrappe.repeat(6)}</div>
      <div class="fuss">${profil.length?'<button data-tun="profil">Deine Angaben ändern</button>':''}<p class="leise">Prototyp, kein Angebot der „Presse“. Die grauen Flächen stehen für die bestehende App.</p>
        <button class="nurklein" data-tun="redaktion">Redaktionsansicht öffnen</button></div>
    </div>`;
  }
  function herkunft(m){
    return {original:'Wortlaut der „Presse“',ki:'Mit KI gekürzt, von der Redaktion freigegeben',eigen:'Von der Redaktion bearbeitet'}[m.herkunft];
  }
  const merkknopf=id=>`<button class="rund" data-tun="merken" data-id="${id}" aria-pressed="${gemerkt.has(id)}" aria-label="Für später merken">${bild(I.merken)}</button>`;
  function karte(m,i,n){
    const b=m.bild||{}, ki=[...Object.values(roh(m.id).fuer||{}),roh(m.id).ki.einordnung];
    const quelle=[b.url&&`${/^symbolbild/i.test(b.text)?'Symbolbild':'Foto'}: ${b.von}`,m.herkunft!=='original'&&herkunft(m),m.grund&&(ki.includes(m.grund)?'Einordnung mit KI':'Einordnung von der Redaktion bearbeitet')];
    return `<section class="karte ${farbe(m)}" data-seite="${i}" data-id="${m.id}" aria-label="Meldung ${i+1} von ${n}">
      <div class="bildfeld">${foto(m)}<span class="plopp" aria-hidden="true">${bild(I.merken)}</span></div>
      <article class="meldung">
        ${standl(laune(m))}
        ${m.grund?`<button class="wegen" data-tun="profil">${m.wegen?'Für dich, '+esc(m.wegen):'Gut zu wissen'}</button>`:''}
        <h1 tabindex="-1">${esc(m.grund||m.titel)}</h1>
        ${m.grund?`<p class="original">${esc(m.titel)}</p>`:''}
        <div class="leiste"><a class="knopf" ${extern(m)}>${m.abo?'Mit Abo lesen':'Weiterlesen'}</a><button class="knopf" data-tun="fragen" data-id="${m.id}">Mehr dazu</button></div>
        <p class="herkunft">${esc(quelle.filter(Boolean).join(' · '))}</p>
      </article></section>`;
  }
  function ratespiel(m){
    const fragen=quiz(m);
    runde=runde&&runde.fragen.length===fragen.length?runde:{fragen,nr:0,richtig:0,wahl:''};
    const f=runde.fragen[runde.nr];
    if(!f)return `<div class="quiz"><h2>${runde.richtig} von ${runde.fragen.length} richtig</h2><p>${runde.richtig===runde.fragen.length?'Alles behalten.':'Die richtigen Namen kennst du jetzt.'}</p></div>`;
    return `<div class="quiz"><h2>Welcher Name fehlt? <small>${runde.nr+1} von ${runde.fragen.length}</small></h2>
      <p class="frage">${esc(f.vor)}<span class="luecke">${runde.wahl?esc(f.antwort):'<span class="nurvor">Lücke</span>'}</span>${esc(f.nach)}</p>
      <div class="optionen">${f.optionen.map(o=>`<button data-tun="raten" data-wahl="${esc(o)}" class="${runde.wahl?o===f.antwort?'richtig':o===runde.wahl?'falsch':'':''}" ${runde.wahl?'disabled':''}>${esc(o)}</button>`).join('')}</div>
      <p class="nurvor" role="status">${runde.wahl?runde.wahl===f.antwort?'Richtig':'Falsch, richtig ist '+esc(f.antwort):''}</p></div>`;
  }
  function gemerktes(m){
    const wahl=m.filter(x=>gemerkt.has(x.id));
    return wahl.length?`<h2>Gemerkt</h2><ul>${wahl.map(x=>`<li><a ${extern(x)}>${esc(x.titel)}${x.abo?'<small>Mit Abo</small>':''}</a></li>`).join('')}</ul>`:'';
  }
  function ende(m){
    return `<section class="karte ende" data-seite="${m.length}" aria-label="Abschluss"><div class="rolle">
      ${standl('froh')}
      <h1 tabindex="-1">Du bist auf Stand.</h1><p class="leise">Nächste Ausgabe ${naechste(slot)}.</p>
      <div id="quiz">${quiz(m).length>1?'<button class="knopf" data-tun="spiel">Kurz mitraten</button>':''}</div><div id="gemerkt">${gemerktes(m)}</div>
      <button class="knopf voll" data-tun="fertig">Fertig</button>
      <button class="knopf zumfeed" data-tun="feed">Weiter zum Feed</button></div></section>`;
  }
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
    telefon.querySelector('.blatt')?.remove();
    telefon.querySelectorAll('.strom,.kopf,.rolle').forEach(x=>{x.inert=!!blatt;});
    if(!blatt)return;
    const d=document.createElement('div');
    d.className='blatt '+blatt.art;d.setAttribute('role','dialog');d.setAttribute('aria-modal','true');
    if(blatt.art==='profil'){
      d.setAttribute('aria-label','Was trifft auf dich zu?');
      d.innerHTML=`<div class="innen">${standl(profil.length?'froh':'gut')}<h1 tabindex="-1">Was trifft auf dich zu?</h1>
        <p role="status">${profil.length?treffer(liste()):'Ich bin Standl. Ich sage dir, was die Nachrichten für dich heißen.'}</p>
        <div class="wahl">${Object.entries(PROFIL).map(([k,v])=>`<button data-tun="angabe" data-wert="${k}" aria-pressed="${profil.includes(k)}">${v[2]}</button>`).join('')}</div>
        <div class="unten"><button class="knopf voll" data-tun="profilfertig">${profil.length?'Weiter':'Überspringen'}</button><p class="klein">Deine Angaben bleiben auf diesem Gerät.</p></div></div>`;
    }else{
      const m=liste().find(x=>x.id===blatt.id);
      d.setAttribute('aria-label','Frag nach');
      const ratlos=blatt.verlauf.at(-1)?.ratlos;
      d.innerHTML=`<button class="hinter" data-tun="blattzu" aria-label="Schließen"></button><div class="innen"><div class="griff">${standl(ratlos?'denkt':laune(m))}<h1 tabindex="-1">Mehr dazu</h1>
          ${merkknopf(m.id)}<button class="rund" data-tun="teilen" data-id="${m.id}" aria-label="Teilen">${bild(I.teilen)}</button><button class="rund" data-tun="blattzu" aria-label="Schließen">${bild(I.zu)}</button></div>
        <div class="verlauf" role="log"><p>${esc(m.text)}</p>${m.zeit?`<p class="stand">Stand ${m.zeit.slice(0,10)===tag?'':tagkurz(m.zeit)+', '}${uhr(m.zeit)}${m.aktualisiert?', aktualisiert':''}</p>`:''}${blatt.verlauf.map(v=>`<div class="${v.du?'du':'app'}">${v.du?esc(v.text):v.text}</div>`).join('')}</div>
        <div class="ideen">${vorschlaege(m).filter(f=>!blatt.verlauf.some(v=>v.text===f)).slice(0,2).map(f=>`<button data-tun="frage" data-frage="${esc(f)}">${esc(f)}</button>`).join('')}</div>
        <form><input name="frage" maxlength="160" autocomplete="off" placeholder="Frag Standl" aria-label="Frag Standl"><button class="rund" aria-label="Senden">${bild(I.hoch)}</button></form>
        <p class="klein">Prototyp: Standl antwortet aus einem Glossar und den heutigen Schlagzeilen, noch ohne KI-Modell.</p></div>`;
      const v=d.querySelector('.verlauf');if(blatt.verlauf.length)requestAnimationFrame(()=>{v.scrollTop=v.scrollHeight;});
    }
    telefon.append(d);
  }
  function frage(text){
    const m=liste().find(x=>x.id===blatt.id);
    const a=antwort(text,m);
    blatt.verlauf.push({du:true,text},{text:a,ratlos:a.startsWith('Das kann ich')});zeichneBlatt();
    telefon.querySelector('.blatt input').focus({preventScroll:true});
  }
  const strom=()=>telefon.querySelector('.strom');
  function fortschritt(){
    telefon.querySelectorAll('.teile i').forEach((x,k)=>x.classList.toggle('da',k<=seite));
    telefon.querySelectorAll('.karte').forEach((x,k)=>x.classList.toggle('aktiv',k===seite));
    telefon.querySelector('.kopf')?.classList.toggle('dunkel',seite>=liste().length);
  }
  function zeichne(fokus){
    const m=liste();
    seite=Math.min(seite,m.length);
    if(seite<0||!m.length){seite=-1;telefon.innerHTML=start();zeichneBlatt();return;}
    telefon.innerHTML=`<header class="kopf"><div class="teile" aria-hidden="true">${'<i></i>'.repeat(m.length)}</div>
      <div class="zeile">${ton()}<button class="rund" data-tun="schliessen" aria-label="Schließen">${bild(I.zu)}</button></div></header>
      <div class="strom">${m.map((x,i)=>karte(x,i,m.length)).join('')}${ende(m)}</div><p class="toast" role="status"></p>`;
    const s=strom(), ziel=s.children[seite];
    s.scrollTop=ziel.offsetTop;
    fortschritt();
    s.addEventListener('scroll',()=>{
      const mitte=s.scrollTop+s.clientHeight/2, k=[...s.children].findLastIndex(x=>x.offsetTop<=mitte);
      if(k===seite)return;
      seite=k;
      // Wer beim Vorlesen selbst weiterwischt, hört die Meldung, die er sieht.
      if(spricht&&lautSeite!==seite){if(seite<liste().length)sprich();else{schweige();tonknopf();}}
      fortschritt();
    },{passive:true});
    zeichneBlatt();
    if(fokus){ziel.querySelector('h1').focus({preventScroll:true});s.classList.add('neu');}
  }
  let toastUhr;
  function sage(text){
    const t=telefon.querySelector('.toast');if(!t)return;
    t.textContent=text;t.classList.add('da');clearTimeout(toastUhr);toastUhr=setTimeout(()=>t.classList.remove('da'),1800);
  }
  const tippen=()=>{try{navigator.vibrate?.(12);}catch{}};
  function merke(id,nurAn){
    const an=nurAn||!gemerkt.has(id);
    an?gemerkt.add(id):gemerkt.delete(id);tippen();
    telefon.querySelector(`[data-tun=merken][data-id="${id}"]`)?.setAttribute('aria-pressed',an);
    telefon.querySelector('#gemerkt').innerHTML=gemerktes(liste());
    if(an){
      const p=telefon.querySelector(`.karte[data-id="${id}"] .plopp`);
      p.classList.remove('an');void p.offsetWidth;p.classList.add('an');
    }
    sage(an?'Gemerkt. Du findest es am Ende.':'Nicht mehr gemerkt.');
  }
  async function teile(id){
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
    const auf=m.id===offen, original=roh(m.id), basis=original.titel+' '+original.text, ki=original.ki, warn=ki.hinweise;
    const status=m.weg?'Entfernt':{original:'Original',ki:'KI-Vorschlag übernommen',eigen:'Bearbeitet'}[m.herkunft]+(Object.values(m.fuer).some(t=>t.trim())?' · mit „Für dich“':'');
    return `<article class="eintrag ${m.weg?'weg':''}" data-id="${m.id}">
      <div class="titel"><button data-tun="oeffnen" aria-expanded="${auf}"><span>${esc(m.titel)}</span><small>${esc(status)}${warn.length&&m.herkunft==='original'&&!m.weg?` · Vorschlag mit ${warn.length===1?'einem Hinweis':warn.length+' Hinweisen'}`:''}</small></button>
        <button class="rund" data-tun="hoch" aria-label="Nach oben" ${i?'':'disabled'}>${bild(I.hoch)}</button>
        <button class="rund" data-tun="runter" aria-label="Nach unten" ${i<n-1?'':'disabled'}>${bild(I.runter)}</button>
        <button class="rund" data-tun="weg" aria-label="${m.weg?'Wieder aufnehmen':'Entfernen'}">${bild(m.weg?I.wieder:I.weg)}</button></div>
      ${auf&&!m.weg?`<div class="vergleich">
        <div class="fassung ${m.herkunft==='original'?'aktiv':''}"><h2>Original der „Presse“</h2><h3>${esc(original.titel)}</h3><p>${esc(original.text)}</p>
          ${m.herkunft==='original'?'<p class="leise">Wird gezeigt</p>':'<button class="knopf rand" data-tun="original">Original verwenden</button>'}</div>
        <div class="fassung ${m.herkunft==='ki'?'aktiv':''}"><h2>KI-Vorschlag, markiert ist, was im Original fehlt</h2><h3>${markiert(ki.titel,basis)}</h3><p>${markiert(ki.text,basis)}</p>
          ${warn.length?`<ul class="hinweise">${warn.map(w=>`<li>${esc(w)}</li>`).join('')}</ul>`:''}
          ${m.herkunft==='ki'?'<p class="leise">Wird gezeigt</p>':`<button class="knopf rand" data-tun="ki">${warn.length?'Trotz Hinweis freigeben':'Freigeben'}</button>`}</div></div>
      <label class="feld">Schlagzeile<textarea rows="2" data-feld="titel">${esc(m.titel)}</textarea></label>
      <label class="feld">Text<textarea rows="4" data-feld="text">${esc(m.text)}</textarea></label>
      <h2 class="teil">Für dich</h2><p class="leise">Jede Gruppe sieht nur ihren Satz, alle anderen den allgemeinen. Leere Felder erscheinen nicht.</p>
      ${Object.keys(m.fuer).filter(k=>k==='alle'||PROFIL[k]).map(k=>`<label class="feld">${k==='alle'?'Für alle':PROFIL[k][0].replace('Ich ','Wer ').replace(/^Wer (wohne|zahle|studiere|lege|kaufe|bin|habe)/,(_,v)=>'Wer '+({wohne:'wohnt',zahle:'zahlt',studiere:'studiert',lege:'legt',kaufe:'kauft',bin:'ist',habe:'hat'})[v])}<textarea rows="2" data-fuer="${k}">${esc(m.fuer[k])}</textarea></label>`).join('')}
      <div class="gruppen"><span class="leise">Gruppe ergänzen:</span>${Object.keys(PROFIL).filter(k=>!(k in m.fuer)).map(k=>`<button data-tun="gruppe" data-wert="${k}">${PROFIL[k][0].replace('Ich ','')}</button>`).join('')}</div>
      ${ki.einordnung&&!m.fuer.alle?`<p class="vorschlag"><span class="leise">KI-Vorschlag für alle, bitte am Artikel prüfen: ${esc(ki.einordnung)}</span><br><button data-tun="einordnen">Vorschlag ins Feld übernehmen</button></p>`:''}`:''}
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
      <p style="margin-bottom:18px">Ohne Freigabe erscheinen Schlagzeile und Vorspann des Originals. KI-Kurztexte sind nur Vorschläge. Die Einordnung „Für dich“ ist immer als KI-Text gekennzeichnet und hier änderbar.</p>
      ${a.map((m,i)=>eintrag(m,i,a.length)).join('')}
      <div class="eintrag" style="display:flex;flex-wrap:wrap;gap:10px;padding-top:18px"><button class="knopf voll" data-tun="datei">Diese Fassung als Datei speichern</button><button class="knopf" data-tun="neu">Zurücksetzen</button></div>`;
  }
  function neu(){runde=null;blatt=null;zeichne();zeichneRedaktion();}

  let lauf=0, lautSeite=-1;
  function tonknopf(){const b=telefon.querySelector('.kopf [data-tun=ton]');if(b)b.outerHTML=ton();}
  function schweige(){lauf++;spricht=false;lautSeite=-1;window.speechSynthesis?.cancel();}
  function sprich(){
    const m=liste()[seite], nr=++lauf;
    if(!m)return;
    lautSeite=seite;
    const u=new SpeechSynthesisUtterance([m.grund,m.titel].filter(Boolean).join('. '));
    u.lang='de-AT';
    const stimme=speechSynthesis.getVoices().filter(v=>v.lang.startsWith('de')).sort((a,b)=>(b.lang==='de-AT')-(a.lang==='de-AT'))[0];
    if(stimme)u.voice=stimme;
    // Ein abgebrochener Text meldet sich später noch einmal: nur der letzte Lauf zählt.
    u.onend=()=>{if(nr===lauf)rolle(seite+1);};
    u.onerror=()=>{if(nr!==lauf)return;schweige();tonknopf();sage('Auf diesem Gerät ist keine Vorlesestimme verfügbar.');};
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }
  // Rollt weich, wie beim Wischen. Alles Weitere erledigt der scroll-Handler.
  function rolle(nr){
    const s=strom(), ziel=s?.children[Math.max(0,Math.min(nr,liste().length))];
    ziel&&s.scrollTo({top:ziel.offsetTop,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'});
  }
  function oeffne(nr){schweige();runde=null;seite=nr;zeichne(true);}

  app.addEventListener('click',e=>{
    const b=e.target.closest('[data-tun]');
    if(!b)return;
    const tun=b.dataset.tun, id=b.closest('.eintrag')?.dataset.id;
    if(tun==='gehe'){
      if(gefragt)return oeffne(+b.dataset.nr);
      blatt={art:'profil',dann:0};zeichneBlatt();return telefon.querySelector('.blatt h1').focus({preventScroll:true});
    }
    if(tun==='profil'){schweige();tonknopf();blatt={art:'profil',dann:seite};zeichneBlatt();return telefon.querySelector('.blatt h1').focus({preventScroll:true});}
    if(tun==='angabe'){
      const w=b.dataset.wert;profil=profil.includes(w)?profil.filter(x=>x!==w):[...profil,w];tippen();
      try{localStorage.setItem(merker,JSON.stringify(profil));}catch{}
      zeichneBlatt();return telefon.querySelector(`[data-wert=${w}]`).focus({preventScroll:true});
    }
    if(tun==='profilfertig'){gefragt=true;const ziel=blatt.dann;blatt=null;zeichneRedaktion();if(ziel<0){seite=-1;return zeichne();}return oeffne(ziel);}
    if(tun==='fragen'){schweige();tonknopf();blatt={art:'fragen',id:b.dataset.id,verlauf:[]};zeichneBlatt();return telefon.querySelector('.blatt h1').focus({preventScroll:true});}
    if(tun==='frage')return frage(b.dataset.frage);
    if(tun==='blattzu'){const id=blatt.id;blatt=null;zeichneBlatt();return telefon.querySelector(`[data-tun=fragen][data-id="${id}"]`)?.focus({preventScroll:true});}
    if(tun==='teilen')return teile(b.dataset.id);
    if(tun==='spiel'){runde=null;telefon.querySelector('#quiz').innerHTML=ratespiel(liste());return telefon.querySelector('#quiz button').focus({preventScroll:true});}
    if(tun==='schliessen'||tun==='fertig'){fertig=tun==='fertig';schweige();seite=-1;zeichne();return telefon.querySelector('.deckel')?.focus({preventScroll:true});}
    // „Auf Stand“ ersetzt den Feed nicht, es führt hinein.
    if(tun==='feed'){schweige();fertig=true;seite=-1;zeichne();return telefon.querySelector('.feed').scrollIntoView();}
    if(tun==='merken')return merke(b.dataset.id);
    if(tun==='raten'){
      const f=runde.fragen[runde.nr], r=runde, zeig=()=>{const q=telefon.querySelector('#quiz');if(q&&runde===r)q.innerHTML=ratespiel(liste());};
      r.wahl=b.dataset.wahl;if(r.wahl===f.antwort)r.richtig++;tippen();zeig();
      return setTimeout(()=>{r.nr++;r.wahl='';zeig();telefon.querySelector('#quiz button')?.focus({preventScroll:true});},1300);
    }
    if(tun==='ton'){
      if(spricht){schweige();return tonknopf();}
      if(seite<0||seite>=liste().length)oeffne(0);
      spricht=true;tonknopf();return sprich();
    }
    if(tun==='redaktion'||tun==='lesen'){schweige();app.dataset.ansicht=tun;neu();return scrollTo(0,0);}
    if(tun==='datei')return speichere();
    schweige();
    const zeig=()=>{const i=liste().findIndex(m=>m.id===id);if(i>=0)seite=i;};
    if(tun==='oeffnen'){offen=offen===id?'':id;if(offen)zeig();}
    if(tun==='original'){aendere(id,{herkunft:'original',titel:roh(id).titel,text:roh(id).text});zeig();}
    if(tun==='ki'){aendere(id,{herkunft:'ki',titel:roh(id).ki.titel,text:roh(id).ki.text});zeig();}
    if(tun==='einordnen'){aendere(id,{fuer:{...fassung.meldungen[id]?.fuer,alle:roh(id).ki.einordnung}});zeig();}
    if(tun==='gruppe'){aendere(id,{fuer:{...fassung.meldungen[id]?.fuer,[b.dataset.wert]:''}});neu();return redaktion.querySelector(`[data-id="${id}"] [data-fuer=${b.dataset.wert}]`).focus();}
    if(tun==='weg'){aendere(id,{weg:!stand(id).weg});if(stand(id).weg&&offen===id)offen='';}
    if(tun==='hoch'||tun==='runter'){
      const f=fassung.folge,i=f.indexOf(id),j=i+(tun==='hoch'?-1:1);
      [f[i],f[j]]=[f[j],f[i]];sichern();zeig();
    }
    if(tun==='neu'){if(!confirm('Alle Änderungen verwerfen?'))return;fassung=structuredClone(anfang());sichern();seite=-1;}
    neu();
    if(id)redaktion.querySelector(`[data-id="${id}"] [data-tun="${tun}"]:not(:disabled)`)?.focus();
  });
  telefon.addEventListener('submit',e=>{e.preventDefault();const t=e.target.frage.value.trim();if(t)frage(t);});
  redaktion.addEventListener('input',e=>{
    const {feld,fuer}=e.target.dataset, id=e.target.closest('.eintrag')?.dataset.id;
    if(!feld&&!fuer)return;
    schweige();
    aendere(id,fuer?{fuer:{...fassung.meldungen[id]?.fuer,[fuer]:e.target.value}}:{[feld]:e.target.value,herkunft:'eigen'});
    const i=liste().findIndex(m=>m.id===id);if(i>=0)seite=i;
    zeichne();
    // Nur die Teile um das Eingabefeld tauschen, sonst gingen Cursor und nächster Klick verloren.
    const alt=e.target.closest('.eintrag'), frisch=document.createElement('div'), a=alle(), k=a.findIndex(m=>m.id===id);
    frisch.innerHTML=eintrag(a[k],k,a.length);
    for(const teil of ['.titel>button','.vergleich'])alt.querySelector(teil).replaceWith(frisch.querySelector(teil));
    redaktion.querySelector('#kennzahl').innerHTML=kennzahl();
  });

  // Ohne Netz oder Foto bleibt die Schriftfassung stehen.
  telefon.addEventListener('error',e=>{if(e.target.tagName==='IMG'){e.target.nextElementSibling?.remove();e.target.remove();}},true);
  let letzter=0;
  telefon.addEventListener('pointerup',e=>{
    if(blatt)return;
    const k=e.target.closest('.karte[data-id]');
    if(!k||e.target.closest('a,button')){letzter=0;return;}
    if(e.timeStamp-letzter<320){getSelection()?.removeAllRanges();merke(k.dataset.id,true);letzter=0;}else letzter=e.timeStamp;
  });
  telefon.addEventListener('pointercancel',()=>{letzter=0;});
  addEventListener('keydown',e=>{
    if(e.key==='Escape'&&blatt){gefragt=true;blatt=null;return zeichneBlatt();}
    if(blatt||e.target.closest?.('textarea,.redaktion')||seite<0||app.dataset.ansicht!=='lesen')return;
    const schritt={ArrowDown:1,ArrowRight:1,PageDown:1,ArrowUp:-1,ArrowLeft:-1,PageUp:-1}[e.key];
    if(schritt){e.preventDefault();rolle(seite+schritt);}
    if(e.key==='Escape'){schweige();seite=-1;zeichne();}
  });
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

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
  function sekunden(meldungen,wps){
    const n=meldungen.reduce((s,m)=>s+[m.titel,m.text,m.einordnung||''].join(' ').split(/\s+/).filter(Boolean).length,0);
    return Math.round(n/wps);
  }
  const dauer=s=>s<50?`${Math.max(10,Math.round(s/10)*10)} Sekunden`:s<=70?'1 Minute':s<=100?'1½ Minuten':`${Math.round(s/60)} Minuten`;
  const naechste=slot=>({morgen:'heute um 11 Uhr',mittag:'heute um 16 Uhr',nachmittag:'heute um 20 Uhr'})[slot]||'morgen um 6 Uhr';
  if(typeof module!=='undefined'){module.exports={fremd,sekunden,dauer,naechste};return;}

  const app=document.getElementById('app'), quelle=document.getElementById('daten');
  const daten=JSON.parse(quelle.textContent);
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const bild=d=>`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const I={zu:'M6 6l12 12M18 6L6 18',zurueck:'M15 5l-7 7 7 7',weiter:'M9 5l7 7-7 7',merken:'M6 4h12v16l-6-4-6 4z',ton:'M4 10v4h4l5 4V6L8 10zM16 9a4 4 0 010 6M18.5 6.5a8 8 0 010 11',
    stopp:'M7 7h10v10H7z',haken:'M5 12.5l4.5 4.5L19 7.5',hoch:'M6 15l6-6 6 6',runter:'M6 9l6 6 6-6',weg:'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',wieder:'M5 12a7 7 0 107-7H7M10 2L7 5l3 3'};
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
  const stand=id=>({herkunft:'original',einordnung:'',weg:false,titel:roh(id).titel,text:roh(id).text,...fassung.meldungen[id]});
  const aendere=(id,werte)=>{fassung.meldungen[id]={...fassung.meldungen[id],...werte};sichern();};
  const alle=()=>fassung.folge.map(id=>({...roh(id),...stand(id)}));
  const liste=()=>alle().filter(m=>!m.weg);

  // seite: -1 Startseite, 0…n-1 Meldungen, n Ende
  let seite=-1, offen=fassung.folge[0], gemerkt=new Set(), spricht=false, meldungTon='';
  app.dataset.ansicht='lesen';
  app.innerHTML='<div class="telefon" role="region" aria-label="Leseransicht"></div><section class="redaktion" aria-label="Redaktionsansicht"></section>';
  const telefon=app.children[0], redaktion=app.children[1];

  const ton=()=>'speechSynthesis' in window?`<button class="rund" data-tun="ton" aria-pressed="${spricht}" aria-label="${spricht?'Vorlesen stoppen':'Vorlesen'}">${bild(spricht?I.stopp:I.ton)}</button>`:'';
  const extern=m=>`href="${esc(m.link)}" target="_blank" rel="noopener"`;

  function start(){
    const m=liste();
    const attrappe='<div class="attrappe"><div><span class="balken" style="width:30%"></span><span class="balken"></span><span class="balken" style="width:75%"></span></div><span class="balken bild"></span></div>';
    return `<div class="rolle">
      <div class="appkopf"><span class="balken" style="width:120px;height:22px"></span><span class="leise">Prototyp</span></div>
      <section class="modul" aria-labelledby="modultitel">
        <p class="leise">${esc(datum)}</p><h1 id="modultitel">Auf Stand</h1>
        ${m.length?`<ol>${m.map((x,i)=>`<li><button data-tun="gehe" data-nr="${i}">${esc(x.titel)}</button></li>`).join('')}</ol>
        <div class="reihe"><button class="knopf" data-tun="gehe" data-nr="0">In ${dauer(sekunden(m,daten.wps))} lesen</button>${ton()}</div>`:'<p>Heute wenig Wesentliches.</p>'}
      </section>
      <div aria-hidden="true">${attrappe.repeat(3)}</div>
      <div class="fuss"><p class="leise">Prototyp, kein Angebot der „Presse“. Die grauen Flächen stehen für die bestehende App.</p>
        <button class="nurklein" data-tun="redaktion">Redaktionsansicht öffnen</button></div>
    </div>`;
  }
  function herkunft(m){
    return {original:'Wortlaut der „Presse“',ki:'Mit KI gekürzt, von der Redaktion freigegeben',eigen:'Von der Redaktion bearbeitet'}[m.herkunft];
  }
  function karte(m,i,n){
    return `<header class="kopf"><div class="teile" aria-hidden="true">${Array.from({length:n},(_,k)=>`<i class="${k<=i?'da':''}"></i>`).join('')}</div>
      <div class="zeile"><b>Auf Stand</b><span class="leise">${i+1} von ${n}</span>${ton()}<button class="rund" data-tun="schliessen" aria-label="Schließen">${bild(I.zu)}</button></div></header>
    <div class="rolle"><article class="meldung" lang="de">
      <p class="marke"><b>${esc(m.ressort)}</b>${m.zeit?`<span>${m.zeit.slice(0,10)===tag?'':tagkurz(m.zeit)+', '}${uhr(m.zeit)}</span>`:''}${m.aktualisiert?'<em>Aktualisiert</em>':''}</p>
      <h1 tabindex="-1">${esc(m.titel)}</h1><p class="text">${esc(m.text)}</p>
      ${m.einordnung.trim()?`<div class="einordnung"><h2>Warum das wichtig ist</h2><p>${esc(m.einordnung)}</p></div>`:''}
      <p class="leise herkunft">${herkunft(m)}</p>
      <p class="leise" role="status">${esc(meldungTon)}</p></article></div>
    <footer class="fussleiste"><a class="knopf rand" ${extern(m)}>${m.abo?'Ganzen Artikel mit Abo lesen':'Ganzen Artikel lesen'}</a>
      <div class="reihe"><button class="rund" data-tun="zurueck" aria-label="Zurück">${bild(I.zurueck)}</button>
      <button class="rund" data-tun="merken" data-id="${m.id}" aria-pressed="${gemerkt.has(m.id)}" aria-label="Für später merken">${bild(I.merken)}</button>
      <button class="knopf voll" data-tun="weiter">${i+1<n?'Weiter':'Fertig'} ${bild(I.weiter)}</button></div></footer>`;
  }
  function ende(m){
    const wahl=m.filter(x=>gemerkt.has(x.id)), zeigen=wahl.length?wahl:m;
    return `<div class="rolle"><div class="ende"><span class="haken">${bild(I.haken)}</span>
      <h1 tabindex="-1">Sie sind auf Stand.</h1><p>Das war das Wichtigste. Die nächste Ausgabe kommt ${naechste(slot)}.</p>
      <h2>${wahl.length?'Für später gemerkt':'Zum Vertiefen'}</h2>
      <ul>${zeigen.map(x=>`<li><a ${extern(x)}>${esc(x.titel)}${x.abo?'<small>Mit Abo</small>':''}</a></li>`).join('')}</ul></div></div>
    <footer class="fussleiste"><button class="knopf voll" data-tun="schliessen" style="width:100%">Zur Startseite</button></footer>`;
  }
  function zeichne(fokus){
    const m=liste();
    seite=Math.min(seite,m.length);
    telefon.innerHTML=seite<0||!m.length?start():seite<m.length?karte(m[seite],seite,m.length):ende(m);
    if(!fokus)return;
    const titel=telefon.querySelector('h1[tabindex]');
    titel?.focus({preventScroll:true});
    titel?.parentElement.classList.add('neu');
  }

  function markiert(text,original){
    return text.split(/(\s+)/).map(w=>fremd(w,original)?`<mark>${esc(w)}</mark>`:esc(w)).join('');
  }
  function eintrag(m,i,n){
    const auf=m.id===offen, original=roh(m.id), basis=original.titel+' '+original.text, ki=original.ki, warn=ki.hinweise;
    const status=m.weg?'Entfernt':{original:'Original',ki:'KI-Vorschlag übernommen',eigen:'Bearbeitet'}[m.herkunft]+(m.einordnung.trim()?' · mit Einordnung':'');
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
      <label class="feld">Warum das wichtig ist (optional)<textarea rows="2" data-feld="einordnung" placeholder="Bleibt leer, bis die Redaktion etwas einträgt.">${esc(m.einordnung)}</textarea></label>
      ${ki.einordnung&&!m.einordnung?`<p class="vorschlag"><span class="leise">KI-Vorschlag, bitte am Artikel prüfen: ${esc(ki.einordnung)}</span><br><button data-tun="einordnen">Vorschlag ins Feld übernehmen</button></p>`:''}`:''}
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
      <p style="margin-bottom:18px">Ohne Freigabe erscheinen Schlagzeile und Vorspann des Originals. KI-Texte sind nur Vorschläge.</p>
      ${a.map((m,i)=>eintrag(m,i,a.length)).join('')}
      <div class="eintrag" style="display:flex;flex-wrap:wrap;gap:10px;padding-top:18px"><button class="knopf voll" data-tun="datei">Diese Fassung als Datei speichern</button><button class="knopf" data-tun="neu">Zurücksetzen</button></div>`;
  }
  function neu(){zeichne();zeichneRedaktion();}

  let lauf=0;
  function schweige(){lauf++;spricht=false;window.speechSynthesis?.cancel();}
  function sprich(){
    const m=liste()[seite], nr=++lauf;
    if(!m)return;
    const u=new SpeechSynthesisUtterance([m.titel,m.text,m.einordnung].filter(Boolean).join('. '));
    u.lang='de-AT';
    const stimme=speechSynthesis.getVoices().filter(v=>v.lang.startsWith('de')).sort((a,b)=>(b.lang==='de-AT')-(a.lang==='de-AT'))[0];
    if(stimme)u.voice=stimme;
    // Ein abgebrochener Text meldet sich später noch einmal: nur der letzte Lauf zählt.
    u.onend=()=>{if(nr!==lauf)return;seite++;if(seite<liste().length){zeichne();sprich();}else{spricht=false;zeichne(true);}};
    u.onerror=()=>{if(nr!==lauf)return;spricht=false;meldungTon='Auf diesem Gerät ist keine Vorlesestimme verfügbar.';zeichne();meldungTon='';};
    speechSynthesis.cancel();speechSynthesis.speak(u);
  }
  function gehe(nr){
    const redet=spricht;
    schweige();
    seite=Math.max(-1,Math.min(nr,liste().length));
    if(redet && seite>=0 && seite<liste().length){spricht=true;zeichne(true);sprich();}
    else zeichne(true);
  }

  app.addEventListener('click',e=>{
    const b=e.target.closest('[data-tun]');
    if(!b)return;
    const tun=b.dataset.tun, id=b.closest('.eintrag')?.dataset.id;
    if(tun==='gehe')return gehe(+b.dataset.nr);
    if(tun==='weiter')return gehe(seite+1);
    if(tun==='zurueck')return gehe(seite-1);
    if(tun==='schliessen'){schweige();seite=-1;return zeichne();}
    if(tun==='merken'){
      gemerkt.has(b.dataset.id)?gemerkt.delete(b.dataset.id):gemerkt.add(b.dataset.id);
      return b.setAttribute('aria-pressed',gemerkt.has(b.dataset.id));
    }
    if(tun==='ton'){
      if(spricht){schweige();return zeichne();}
      spricht=true;seite=Math.max(0,seite);zeichne();return sprich();
    }
    if(tun==='redaktion'||tun==='lesen'){schweige();app.dataset.ansicht=tun;neu();return scrollTo(0,0);}
    if(tun==='datei')return speichere();
    schweige();
    const zeig=()=>{const i=liste().findIndex(m=>m.id===id);if(i>=0)seite=i;};
    if(tun==='oeffnen'){offen=offen===id?'':id;if(offen)zeig();}
    if(tun==='original'){aendere(id,{herkunft:'original',titel:roh(id).titel,text:roh(id).text});zeig();}
    if(tun==='ki'){aendere(id,{herkunft:'ki',titel:roh(id).ki.titel,text:roh(id).ki.text});zeig();}
    if(tun==='einordnen'){aendere(id,{einordnung:roh(id).ki.einordnung});zeig();}
    if(tun==='weg'){aendere(id,{weg:!stand(id).weg});if(stand(id).weg&&offen===id)offen='';}
    if(tun==='hoch'||tun==='runter'){
      const f=fassung.folge,i=f.indexOf(id),j=i+(tun==='hoch'?-1:1);
      [f[i],f[j]]=[f[j],f[i]];sichern();zeig();
    }
    if(tun==='neu'){if(!confirm('Alle Änderungen verwerfen?'))return;fassung=structuredClone(anfang());sichern();seite=-1;}
    neu();
    if(id)redaktion.querySelector(`[data-id="${id}"] [data-tun="${tun}"]:not(:disabled)`)?.focus();
  });
  redaktion.addEventListener('input',e=>{
    const feld=e.target.dataset.feld, id=e.target.closest('.eintrag')?.dataset.id;
    if(!feld)return;
    schweige();
    aendere(id,feld==='einordnung'?{einordnung:e.target.value}:{[feld]:e.target.value,herkunft:'eigen'});
    const i=liste().findIndex(m=>m.id===id);if(i>=0)seite=i;
    zeichne();
    // Nur die Teile um das Eingabefeld tauschen, sonst gingen Cursor und nächster Klick verloren.
    const alt=e.target.closest('.eintrag'), frisch=document.createElement('div'), a=alle(), k=a.findIndex(m=>m.id===id);
    frisch.innerHTML=eintrag(a[k],k,a.length);
    for(const teil of ['.titel>button','.vergleich'])alt.querySelector(teil).replaceWith(frisch.querySelector(teil));
    redaktion.querySelector('#kennzahl').innerHTML=kennzahl();
  });

  let x0=null;
  telefon.addEventListener('pointerdown',e=>{x0=e.target.closest('.meldung')?[e.clientX,e.clientY]:null;});
  telefon.addEventListener('pointerup',e=>{
    if(!x0)return;
    const dx=e.clientX-x0[0],dy=e.clientY-x0[1];x0=null;
    if(Math.abs(dx)>60 && Math.abs(dx)>2*Math.abs(dy) && !String(getSelection()))gehe(seite+(dx<0?1:-1));
  });
  addEventListener('keydown',e=>{
    if(e.target.closest?.('textarea')||seite<0||app.dataset.ansicht!=='lesen')return;
    if(e.key==='ArrowRight')gehe(seite+1);
    if(e.key==='ArrowLeft')gehe(seite-1);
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

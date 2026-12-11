// Der Lesestand bleibt auf diesem Gerät. Nur tatsächlich gelesene Ausgaben zählen.
function rueckblick(liste, gelesen, start) {
  const index = liste.findIndex(a => gelesen(a.id));
  const bis = liste.findIndex(a => a.id === start);
  const ende = bis >= 0 ? bis : (start ? liste.length : Math.max(index, 0));
  return {
    letzte: liste[index],
    offen: liste.slice(1, ende).filter(a => !gelesen(a.id))
  };
}

(function () {
  const liste = window.__AUSGABEN__;
  const stand = document.getElementById('lesestand');
  if (!liste || !liste.length || !stand) return;
  const titel = document.getElementById('begrussung');
  const feld = document.getElementById('namensfeld');
  const input = feld.querySelector('input');
  function begruessen() {
    const stunde = Number(new Intl.DateTimeFormat('de-AT', {
      hour: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Vienna'
    }).formatToParts(new Date()).find(p => p.type === 'hour').value);
    const gruss = stunde < 5 || stunde >= 18 ? 'Guten Abend' :
      stunde < 11 ? 'Guten Morgen' : 'Guten Tag';
    const name = input.value.trim();
    titel.textContent = gruss + (name ? ', ' + name : '') + '.';
  }
  begruessen();
  function gruppe(label, links) {
    if (!links.length) return;
    const details = document.createElement('details');
    const summary = document.createElement('summary');
    summary.textContent = label;
    details.append(summary);
    for (const [ausgabe, text] of links) {
      const link = document.createElement('a');
      link.href = ausgabe.url;
      const datum = document.createElement('small');
      datum.textContent = ausgabe.label;
      link.append(datum, text);
      details.append(link);
    }
    stand.append(details);
  }
  function anzeigen() {
    const get = key => localStorage.getItem(key);
    const gelesen = id => get('presse:gelesen:' + id) === '1';
    const {letzte, offen} = rueckblick(liste, gelesen, get('presse:start'));
    stand.replaceChildren();
    if (letzte) {
      stand.append(letzte === liste[0] ? 'Diese Ausgabe hast du schon gelesen.' :
        'Seit deiner letzten Ausgabe (' + letzte.label + ') ' +
        (liste.indexOf(letzte) === 1 ? 'ist eine Ausgabe erschienen.' :
          'sind ' + liste.indexOf(letzte) + ' Ausgaben erschienen.'));
    }
    const nachholen = offen.map(a => [
      a, a.artikel && a.artikel.length ? a.artikel.map(pair => pair[1]).join(' · ') : a.top
    ]);
    gruppe(offen.length + (offen.length === 1 ? ' frühere Ausgabe nachholen' :
      ' frühere Ausgaben nachholen'), nachholen);
    const relevant = [];
    for (const a of liste.slice(1)) {
      for (const [key, title] of a.artikel || []) {
        if (get('afb_' + key) === 'up') relevant.push([a, title]);
      }
    }
    gruppe('Von dir als relevant markiert (' + relevant.length + ')', relevant);
  }
  try {
    input.value = localStorage.getItem('presse:name') || '';
    feld.hidden = false;
    begruessen();
    input.addEventListener('input', () => {
      begruessen();
      try {
        if (input.value.trim()) localStorage.setItem('presse:name', input.value.trim());
        else localStorage.removeItem('presse:name');
      } catch (_) { feld.hidden = true; }
    });
    anzeigen();
    window.addEventListener('pageshow', event => { if (event.persisted) anzeigen(); });
    window.addEventListener('storage', anzeigen);
  } catch (_) { feld.hidden = true; }
})();

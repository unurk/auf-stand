(() => {
  const id = key => document.getElementById(key);
  const panel = id('fuer-dich');
  if (!panel) return;
  const items = JSON.parse(id('katalog').textContent);
  const form = id('wunsch');
  const key = 'presse:interessen:v1';
  const words = text => text.toLowerCase().replace(/ß/g, 'ss').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{2,}/g) || [];
  const ignore = new Set(words(`ich mich mir meine mein meinen meiner wir uns unsere du dein deine die der dem den das ein eine
    einem einer einen von bei fur in aus mit auf als und zum zur zu im oder an am uber vom nach durch wie was welche
    wenn weil wo ist wird hat sind auch aber und bitte mehr nur vor allem besonders speziell mochte will mag suche
    wissen lesen sehen gerne gern finde zeigen zeig wichtige wichtig relevant interessieren interessiert interessiertes
    berichte artikel themen thema nachrichten news informationen aktuelle aktuellen aktuell geht rund alles verfolge
    wohne lebe arbeite habe dabei etwa beispiel neue neuen neues neu gibt auswirkungen folgen osterreichischen
    bitte lieber gerne lesen neuesten dabei soll sollen interessiere interessanten zwischen nachrichten zeige such suche
    interessieren informieren mir alles vor allem mochte nichts dazu uberhaupt wichtig uberwiegend sowohl als auch`));
  // Kurze Kürzel nur als ganze Wörter werten. Längere Stämme erfassen auch Komposita.
  const groups = [
    ['miet','wohnkosten','mietpreis','mieter','mieten','mietrecht'],
    ['wohn','wohnung','immobilien','wohnraum'],
    ['strom','strompreise','stromkosten','elektrizitat','energiepreis'],
    ['energie','strom','gaspreis','fernwarme'],
    ['ki','ai','chatgpt','openai','kunstliche intelligenz','kunstlicher intelligenz'],
    ['aktie','aktien','borse','borsen','nasdaq','dax','atx','wertpapier'],
    ['krypto','crypto','bitcoin','ethereum','blockchain'],
    ['zinsen','zins','ezb','leitzins'],
    ['inflation','teuerung','kaufkraft'],
    ['fussball','bundesliga','champions league','uefa','fifa'],
    ['sport','fussball','tennis','bundesliga','formel 1','skisport'],
    ['klima','klimawandel','klimaschutz'],
    ['offis','nahverkehr','wiener linien','strassenbahn','offentlicher verkehr'],
    ['wien','wiener'], ['osterreich','osterreichische','osterreichisch']
  ];
  const names = {ki:'KI', ai:'KI', eu:'EU', krypto:'Krypto', borse:'Börse', borsen:'Börsen',
    osterreich:'Österreich', fussball:'Fußball', offis:'Öffis', ezb:'EZB', etf:'ETF'};
  const label = word => names[word] || word[0].toUpperCase() + word.slice(1);
  function terms(text) {
    const result = [];
    let tokens = words(text);
    while (tokens.length && result.length < 36) {
      let token = tokens.shift();
      if (ignore.has(token)) continue;
      const pair = token + ' ' + tokens[0];
      if (groups.some(group => group.includes(pair))) {
        token = pair;
        tokens.shift();
      }
      if (!result.includes(token)) result.push(token);
    }
    return result;
  }
  function parse(profile) {
    const yes = [], no = terms(profile.exclude);
    for (const sentence of profile.text.split(/[.!?;\n]+/)) {
      const reversed = sentence.match(/^(.*?)\s+(?:interessiert|interessieren)\s+mich\s+nicht\s*$/i);
      if (reversed) { no.push(...terms(reversed[1])); continue; }
      const [positive, negative] = sentence.split(/\b(?:kein(?:e|en|er|em|es)?|ohne|außer|ausser|nicht)\b/i, 2);
      yes.push(...terms(positive));
      if (negative) no.push(...terms(negative));
    }
    return {yes: [...new Set(yes)].filter(t => !no.includes(t)).slice(0,36), no: [...new Set(no)]};
  }
  function matches(term, tokens) {
    const variants = groups.find(g => g[0] === term) || groups.find(g => g.includes(term)) || [term];
    return variants.some(v => v.includes(' ') ? (' ' + tokens.join(' ') + ' ').includes(' ' + v + ' ') :
      tokens.some(word => word === v || (v.length >= 4 && word.startsWith(v)) ||
        (v.length >= 6 && word.includes(v))));
  }
  function rank(profile) {
    const {yes, no} = parse(profile);
    const locations = ['wien','wiener','osterreich','osterreichisch','osterreichische'];
    const meaningful = yes.filter(t => !locations.includes(t));
    const hits = [];
    for (const item of items) {
      const tokens = words(item.title);
      if (no.some(t => matches(t, tokens))) continue;
      const reasons = yes.filter(t => matches(t, tokens));
      if (!reasons.length || (meaningful.length && !reasons.some(t => meaningful.includes(t)))) continue;
      hits.push({...item, reasons});
    }
    return hits.sort((a,b) => b.reasons.length - a.reasons.length || b.date.localeCompare(a.date));
  }
  const empty = {text:'', exclude:''};
  function show(profile, notice = '') {
    panel.hidden = !form && !profile.text;
    const out = id('vorschlaege');
    out.replaceChildren();
    const results = profile.text ? rank(profile).slice(0, form ? 5 : 3) : [];
    for (const {title, link, date, reasons} of results) {
      const a = document.createElement('a');
      a.href = link;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      const meta = document.createElement('small');
      meta.textContent = date.split('-').reverse().join('.') + ' · ' + reasons.slice(0,3).map(label).join(' · ');
      a.append(meta, title);
      out.append(a);
    }
    id('trefferinfo').textContent = notice || (!profile.text ? '' : results.length ?
      'Passend zu deinen Interessen' : 'Gerade kein passender Artikel. Versuche ein breiteres Thema.');
  }
  function restore() {
    let profile = empty;
    try {
      const saved = JSON.parse(localStorage.getItem(key));
      if (typeof saved?.text === 'string' && typeof saved.exclude === 'string') profile = saved;
    } catch {}
    if (form) {
      id('freitext').value = profile.text;
      id('ausschluss').value = profile.exclude;
      id('interessen').open = !profile.text || location.hash === '#interessen';
      id('interessen').querySelector('summary').textContent = profile.text ? 'Interessen bearbeiten' : 'Was interessiert dich?';
    }
    show(profile);
  }
  if (form) {
    form.onsubmit = event => {
      event.preventDefault();
      const profile = {text:id('freitext').value.trim(), exclude:id('ausschluss').value.trim()};
      if (!parse(profile).yes.length) {
        id('trefferinfo').textContent = 'Nenne mindestens ein Interesse, etwa „Strompreise“.';
        return;
      }
      try {
        localStorage.setItem(key, JSON.stringify(profile));
        id('interessen').open = false;
        id('interessen').querySelector('summary').textContent = 'Interessen bearbeiten';
        show(profile);
      } catch { show(profile, 'Speichern ist blockiert. Diese Auswahl gilt nur hier.'); }
    };
    id('vergessen').onclick = () => {
      try { localStorage.removeItem(key); }
      catch {
        form.reset();
        show(empty, 'Der Browserspeicher ist blockiert. Löschen nicht bestätigt.');
        return;
      }
      restore();
      id('freitext').focus();
    };
  }
  restore();
  window.addEventListener('pageshow', event => { if (event.persisted) restore(); });
  window.addEventListener('storage', event => { if (!event.key || event.key === key) restore(); });
})();

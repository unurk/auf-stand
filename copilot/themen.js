(() => {
  const id = key => document.getElementById(key);
  const list = id('topic-list');
  const cards = new Map([...list.querySelectorAll('.dossier-topic')].map(c => [c.dataset.topicName, c]));
  const normalize = s => s.trim().toLocaleLowerCase('de').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const valid = s => typeof s === 'string' && s.trim() && !/[|\r\n]/.test(s);
  function read(key) {
    try {
      const value = JSON.parse(localStorage.getItem('copilot_' + key) ??
        localStorage.getItem('auf_stand_' + key) ?? '[]');
      return Array.isArray(value) ? value : [];
    } catch { id('speicher').hidden = false; return []; }
  }
  const selected = new Set(read('prefs').filter(valid));
  const custom = new Map();
  function save() {
    try {
      localStorage.setItem('copilot_custom', JSON.stringify([...custom.values()]));
      localStorage.setItem('copilot_prefs', JSON.stringify([...selected]));
    } catch { id('speicher').hidden = false; }
  }
  function add(name, kw) {
    custom.set(name, {name, kw});
    const card = document.createElement('article');
    card.className = 'dossier-topic';
    card.dataset.topicName = name;
    card.dataset.kw = kw;
    card.innerHTML = '<div class="thema-meta"></div><div class="thema-titel"></div>' +
      '<p class="as-card-q">Lokal angelegt. Über Telegram aktivieren, um Beiträge zu erhalten.</p>' +
      '<button class="merken"></button><button class="entfernen">Lokal entfernen</button>';
    card.querySelector('.thema-meta').textContent = '#' + kw;
    card.querySelector('.thema-titel').textContent = name;
    card.querySelector('.entfernen').onclick = () => {
      selected.delete(name);
      custom.delete(name);
      cards.delete(name);
      card.remove();
      save();
      render();
    };
    list.prepend(card);
    cards.set(name, card);
  }
  for (const item of read('custom')) {
    if (valid(item?.name) && valid(item?.kw) && !cards.has(item.name)) add(item.name, item.kw);
  }
  let favorites = [...selected].some(name => cards.has(name));
  function render() {
    const query = normalize(id('suche').value).replace(/^#/, '');
    let shown = 0, count = 0;
    const keywords = [], commands = [];
    for (const [name, card] of cards) {
      const active = selected.has(name);
      const star = card.querySelector('.merken');
      star.hidden = false;
      star.textContent = active ? '★' : '☆';
      star.setAttribute('aria-pressed', String(active));
      star.setAttribute('aria-label', 'Favorit für ' + name);
      star.onclick = () => {
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        save();
        render();
        if (card.hidden) id('meine').focus();
      };
      if (active) {
        count++;
        if (custom.has(name)) commands.push('/thema-neu ' + name + '|' + card.dataset.kw);
        if (valid(card.dataset.kw)) keywords.push(card.dataset.kw);
      }
      const match = normalize(name + ' ' + card.dataset.kw + ' ' +
        [...card.querySelectorAll('.topic-article-title')].map(el => el.textContent).join(' '));
      card.hidden = (favorites && !active) || !match.includes(query);
      if (!card.hidden) shown++;
      const details = card.querySelector('details');
      if (details && query) {
        if (!('vorher' in details.dataset)) details.dataset.vorher = String(details.open);
        details.open = !card.hidden;
      } else if (details && 'vorher' in details.dataset) {
        details.open = details.dataset.vorher === 'true';
        delete details.dataset.vorher;
      }
    }
    id('meine').textContent = 'Favoriten (' + count + ')';
    id('alle').textContent = 'Alle (' + cards.size + ')';
    id('meine').setAttribute('aria-pressed', String(favorites));
    id('alle').setAttribute('aria-pressed', String(!favorites));
    id('hinweis').textContent = shown ? (query ? shown + ' Treffer' :
      'Neueste Beiträge zuerst · Mit dem Stern merken') :
      favorites && !count ? 'Wähle unter „Alle“ deine Favoriten mit dem Stern aus.' :
      query ? 'Kein Treffer. Prüfe den Suchbegriff oder wechsle zu „Alle“.' : 'Noch keine Themen.';
    if (keywords.length) commands.push('/themen ' + keywords.join(' '));
    id('sync').hidden = !commands.length;
    id('as-cmd-text').textContent = commands.join('\n');
    id('kopieren').textContent = 'Kopieren';
  }
  id('alle').onclick = () => { favorites = false; render(); };
  id('meine').onclick = () => { favorites = true; render(); };
  id('suche').oninput = render;
  const form = id('eigen');
  id('hinzu').onclick = () => {
    form.hidden = !form.hidden;
    id('hinzu').setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) form.elements.titel.focus();
  };
  form.onsubmit = event => {
    event.preventDefault();
    const name = form.elements.titel.value.trim(), kw = form.elements.wort.value.trim().replace(/^#/, '').trim();
    if (!valid(name) || !valid(kw) || /\s/.test(kw)) {
      id('fehler').textContent = 'Bitte Thema und ein einzelnes Schlagwort ohne | eingeben.';
      return;
    }
    if ([...cards].some(([n, c]) => normalize(n) === normalize(name) ||
        normalize(c.dataset.kw) === normalize(kw))) {
      id('fehler').textContent = 'Thema oder Schlagwort schon vorhanden.';
      return;
    }
    add(name, kw);
    selected.add(name);
    id('fehler').textContent = '';
    id('suche').value = '';
    form.reset();
    id('hinzu').click();
    save();
    render();
    cards.get(name).querySelector('.merken').focus();
  };
  id('kopieren').onclick = async () => {
    try {
      await navigator.clipboard.writeText(id('as-cmd-text').textContent);
      id('kopieren').textContent = 'Kopiert';
    } catch { id('kopieren').textContent = 'Bitte Text manuell kopieren'; }
  };
  render();
  id('werkzeuge').hidden = false;
})();

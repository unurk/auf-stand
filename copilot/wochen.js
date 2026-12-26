// Nur für die deutsche Ausgabe. Keine Kennung oder Ausgaben-ID im Ping.
(() => {
  const {hit, info} = document.currentScript.dataset;
  const key = 'aufstand:wochen:v1';
  const app = document.getElementById('briefing');
  const enabled = () => localStorage.getItem(key) !== null;

  function opened() {
    const edition = document.querySelector('.lagebild-header[data-ausgabe]')?.dataset.ausgabe;
    if (!/^\d{4}-\d\d-\d\d-(morgen|mittag|nachmittag|abend)$/.test(edition)) return;
    navigator.locks.request(key, () => {
      if (document.hidden || (app && app.dataset.tab !== 'heute')) return;
      const state = JSON.parse(localStorage.getItem(key));
      if (!state) return;
      const day = new Date(new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Vienna'}));
      day.setUTCDate(day.getUTCDate() - (day.getUTCDay()+6)%7);
      const week = day.toISOString().slice(0,10);
      if (state.counted >= week || state.week > week) return;
      if (state.week !== week) {
        localStorage.setItem(key, JSON.stringify({week, edition, counted:state.counted, first:state.first}));
        return;
      }
      if (state.edition === edition) return;
      day.setUTCDate(day.getUTCDate()-7);
      const type = !state.first ? 'neu' : state.first === day.toISOString().slice(0,10) ? 'rueckkehr' : 'aktiv';
      // Vor dem Versand reservieren. Bei Netzfehlern lieber unterzählen als doppelt senden.
      localStorage.setItem(key, JSON.stringify({counted:week, first:state.first || week}));
      fetch(hit + week + '_' + type, {credentials:'omit', referrerPolicy:'no-referrer',
        redirect:'error', cache:'no-store', mode:'cors'}).catch(() => {});
    }).catch(() => {});
  }

  if (!navigator.locks) return;
  customElements.define('wochen-statistik', class extends HTMLElement {
    connectedCallback() {
      this.innerHTML = `<p class="hint">Freiwillige Wochenstatistik für Reichweite und Rückkehr.
        Bei Zustimmung speichert dieser Browser bis zum Widerruf den Wochenstand
        (erste Ausgabe, erste und letzte aktive Woche). Ab zwei Ausgaben geht höchstens einmal pro Woche eine Meldung
        an Abacus (Woche und Gruppe, keine Kennung). Dabei sieht Abacus deine IP-Adresse.
        Unter „Meine Welt“ jederzeit widerrufbar. <a>Datenschutz</a></p><button class="chip"></button>`;
      this.querySelector('a').href = info;
      const button = this.querySelector('button');
      this.refresh();
      button.onclick = () => {
        const revoke = button.dataset.action === 'revoke';
        // Serialize withdrawal and consent with the read-modify-write in opened().
        navigator.locks.request(key, () => {
          if (revoke) localStorage.removeItem(key);
          else if (!enabled()) localStorage.setItem(key, '{}');
          this.refresh();
          if (!revoke) opened();
        }).catch(() => { button.textContent = 'Speicherung nicht möglich'; });
      };
    }
    refresh() {
      const button = this.querySelector('button');
      try {
        const active = enabled();
        button.dataset.action = active ? 'revoke' : 'allow';
        button.textContent = active ? 'Einwilligung widerrufen' : 'Wochenstatistik erlauben';
        this.hidden = false;
      } catch { this.hidden = true; }
    }
  });
  // A storage event is sent to other tabs only. Clearing all keys has key === null.
  const refresh = () => document.querySelectorAll('wochen-statistik').forEach(el => el.refresh());
  addEventListener('storage', event => {
    if (event.key === key || event.key === null) refresh();
  });
  addEventListener('pageshow', refresh);
  addEventListener('hashchange', opened);
  addEventListener('pageshow', opened);
  document.addEventListener('visibilitychange', opened);
  opened();
})();

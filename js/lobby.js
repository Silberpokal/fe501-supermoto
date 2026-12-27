/* =====================================================================
   Lobby im Startmenü: Alleine oder mit Freunden, Server hosten oder
   beitreten, Mitspieler mit ihren Bikes, gemeinsamer Start.
   Das Netz selbst steckt in js/net.js.
   ===================================================================== */
window.Lobby = (function () {
  const $ = s => document.querySelector(s), Net = window.Net, Bikes = window.Bikes;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  let screen = '', room = null, look = null, step = 0, nav = null;

  // ---------- Bausteine ----------
  const row = (no, t, d, fn, main) => { const b = el('button', 'row' + (main ? ' main' : '')); b.type = 'button'; b.append(el('span', 'no kbd', no), el('span', 't', t)); if (d) b.append(el('span', 'd mono', d), el('span', 'arr')); b.onclick = fn; return b; };
  const back = fn => { const b = row('Esc', 'Zurück', '', fn); b.classList.add('back'); return b; };
  /** Neue Ansicht zeigen; alles, was noch zur alten gehört, erkennt am Schritt, dass es zu spät ist */
  const show = (name, ...kids) => { screen = name; step++; const p = $('#play'); p.textContent = ''; p.append(...kids.filter(Boolean)); $('#nav').hidden = name !== ''; p.hidden = name === ''; document.body.classList.toggle('lesen', name !== ''); document.body.classList.toggle('play', name !== '' && name !== 'wahl' && name !== 'freunde'); document.dispatchEvent(new Event('ansicht')); const i = p.querySelector('input'); if (i) i.focus(); return step; };
  const note = (text, bad) => { const n = el('p', 'note mono' + (bad ? ' bad' : ''), text); n.setAttribute('role', 'status'); return n; };
  const field = (label, btn, fn) => {
    const f = el('form', 'code'), l = el('label', '', label), i = el('input'), b = el('button', 'btn accent', btn); i.type = 'text'; i.id = 'lobbyCode'; i.maxLength = 32; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'off'); l.htmlFor = i.id; b.type = 'submit';
    const line = el('div', 'line'), n = note(''); line.append(i, b); f.append(l, line, n); f.onsubmit = e => { e.preventDefault(); const v = i.value.trim(); if (!v) { say('Bitte ein Passwort eingeben.', true); i.focus(); return; } fn(v); };
    const say = (t, bad) => { n.textContent = t; n.classList.toggle('bad', !!bad); }, busy = on => { i.disabled = b.disabled = on; if (!on) { i.focus(); i.select(); } }; return { f, i, say, busy };
  };
  /** Streckenauswahl mit Höhenprofil. pick(id) nach jeder Wahl */
  const NS = 'http://www.w3.org/2000/svg', Maps = window.RideMaps;
  const maps = (now, pick) => {
    const box = el('div', 'maps'), g = el('div', 'mapsIn'), src = el('p', 'src mono'); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', 'Strecke wählen');
    const all = Maps.list.map(m => {
      const b = el('button', 'map'), v = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path'), f = document.createElementNS(NS, 'path'), d = Maps.pfad(m); b.type = 'button'; b.setAttribute('role', 'radio');
      v.setAttribute('viewBox', '0 0 1000 220'); v.setAttribute('preserveAspectRatio', 'none'); v.setAttribute('aria-hidden', 'true'); f.setAttribute('d', d + 'V220H0Z'); f.setAttribute('class', 'hill'); p.setAttribute('d', d); p.setAttribute('class', 'line'); v.append(f, p);
      b.append(v, el('span', 't', m.name), el('span', 'd', m.laenge)); b.title = m.ort; b.onclick = () => { mark(m); pick(m.id); }; g.append(b); return b;
    });
    const mark = m => { all.forEach((b, i) => { const on = Maps.list[i] === m; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); src.textContent = m.ort; (m.links || []).forEach(([t, u]) => { const a = el('a', '', t); a.href = u; a.target = '_blank'; a.rel = 'noopener'; src.append(' · ', a); }); };
    mark(Maps.get(now)); box.append(g, src); return box;
  };
  const stopLook = () => { if (look) { look.stop(); look = null; } };

  // ---------- Ansichten ----------
  const close = () => { stopLook(); show(''); };
  function open() { stopLook(); show('wahl', maps(Maps.saved, id => Maps.select(id)), row('1', 'Alleine', 'Sofort losfahren', () => { Net.forget(); nav('ride.html'); }, true), row('2', 'Mit Freunden', 'Zusammen fahren, bis zu ' + Net.MAX + ' Personen', friends), back(close)); }
  function friends() { stopLook(); show('freunde', row('1', 'Server hosten', 'Passwort setzen und Freunde reinlassen', host), row('2', 'Server beitreten', 'Offene Server anzeigen', join), back(open)); }

  function host() {
    stopLook(); const q = field('Passwort für deine Freunde', 'Server starten', async pw => {
      const my = step; q.busy(true); q.say('Server wird gestartet …'); try { const r = await Net.host(pw, Bikes.id, Maps.saved); if (my !== step) return r.leave(); enter(r, pw); } catch (e) { if (my !== step) return; q.busy(false); q.say(e.message, true); }
    }); q.say('Kurz reicht, zum Beispiel 123. Nur wer es kennt, kommt rein.'); show('host', el('h2', 'hd', 'Server hosten'), q.f, back(friends));
  }

  function join() {
    stopLook(); const box = el('div', 'servers'), n = note('Suche läuft …'); let open_ = 0, form = null, last = [];
    const my = show('liste', el('h2', 'hd', 'Offene Server'), box, n, back(friends));
    const draw = () => {
      const keep = open_ && last.some(l => l.slot === open_); if (!keep) { open_ = 0; form = null; } const had = form && document.activeElement === form.i;
      box.textContent = ''; last.forEach(l => { const full = l.n >= l.max, r = el('button', 'server' + (l.slot === open_ ? ' on' : '')); r.type = 'button'; r.disabled = full; r.append(el('i', 'dot'), el('span', 't', l.name), el('span', 'd mono', Maps.get(l.map).name + ' · ' + (full ? 'voll' : l.ride ? 'fährt schon' : 'in der Lobby')), el('span', 'n mono', l.n + ' / ' + l.max)); r.onclick = () => pick(l); box.append(r); if (l.slot === open_) box.append(form.f); });
      if (had) form.i.focus();
    };
    const pick = l => { if (open_ === l.slot) { form.i.focus(); return; } open_ = l.slot; form = field('Passwort', 'Beitreten', async pw => { const f = form; f.busy(true); f.say('Verbinde …'); try { const r = await look.join(l.slot, pw, Bikes.id); look = null; if (my !== step) return r.leave(); if (r.phase === 'ride') return nav('ride.html?mp=1'), r.drop(); enter(r); } catch (e) { if (my !== step) return; f.busy(false); f.say(e.message, true); } }); draw(); form.i.focus(); };
    Net.browse((l, s) => {
      if (my !== step) return; last = l; draw();
      n.textContent = l.length ? 'Server anklicken und Passwort eingeben.' : s.blocked ? 'Ein Server ist da, aber die direkte Verbindung klappt nicht. Vielleicht blockiert ein Netz sie (Firmen- oder Gastnetz).' : s.ready ? 'Noch kein Server offen. Sobald jemand hostet, erscheint er hier von selbst.' : 'Suche läuft …';
    }).then(b => { if (my !== step) b.stop(); else look = b; }).catch(e => { if (my !== step) return; n.textContent = e.message; n.classList.add('bad'); });
  }

  // ---------- In der Lobby ----------
  function enter(r, pw) {
    room = r; const title = el('h2', 'hd', r.name), list = el('div', 'riders'), n = note(''), foot = el('div', 'foot'), mine = r.role === 'host', where = mine ? maps(r.map, id => { Maps.select(id); r.setMap(id); }) : el('p', 'where');
    const out = el('button', 'btn', mine ? 'Server schliessen' : 'Verlassen'); out.type = 'button'; out.onclick = quit;
    if (mine) { const g = el('button', 'btn accent big', 'Losfahren'); g.type = 'button'; g.id = 'lobbyGo'; g.onclick = () => { g.disabled = true; r.go(); }; foot.append(g); } foot.append(out);
    const draw = () => {
      if (room !== r) return; title.textContent = r.name; if (!mine) where.textContent = 'Strecke: ' + Maps.get(r.map).name + ' · ' + Maps.get(r.map).laenge; list.textContent = ''; r.members.forEach(m => { const b = Bikes.get(m.bike), d = el('div', 'rider'); d.style.setProperty('--c', Bikes.riders[m.id]); d.append(el('i', 'dot'), el('span', 't', 'Fahrer ' + (m.id + 1)), el('span', 'b', b.brand + ' ' + b.name), el('span', 'd mono', (m.id === r.id ? 'du' : '') + (m.id === 0 ? (m.id === r.id ? ' · ' : '') + 'Host' : ''))); list.append(d); });
      n.textContent = mine ? (r.members.length < 2 ? 'Warte auf Freunde. Sie wählen Fahren, Mit Freunden, Server beitreten.' : 'Alle da? Dann los.') + (pw ? ' Passwort: ' + pw : '') : 'Dein Bike wählst du unten. Der Host startet die Fahrt.';
      if (window.Menu.guests) window.Menu.guests(r.members.filter(m => m.id !== r.id).map(m => m.bike));
    };
    r.on('room', draw); r.on('go', () => { room = null; nav('ride.html?mp=1'); }); r.on('end', (c, text) => { if (room !== r) return; room = null; clear(); show('liste', el('h2', 'hd', 'Verbindung weg'), note(text, true), row('1', 'Server suchen', 'Offene Server anzeigen', join), back(friends)); });
    show('raum', title, where, list, n, foot); draw();
  }
  const clear = () => { if (window.Menu.guests) window.Menu.guests([]); };
  function quit() { const r = room; room = null; if (r) r.leave(); clear(); friends(); }

  document.addEventListener('bike', e => { if (room) room.setBike(e.detail); });
  addEventListener('pagehide', () => { if (room) { room.leave(); room = null; } });
  return {
    /** nav: Seite mit Überblendung wechseln (aus js/menu.js) */
    init(f) { nav = f; }, open,
    get active() { return screen !== ''; },
    back() { if (screen === 'raum') return; ({ wahl: close, freunde: open, host: friends, liste: friends })[screen]?.(); }
  };
})();

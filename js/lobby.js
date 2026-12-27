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
  const row = (no, t, d, fn, small) => { const b = el('button', 'row' + (small ? ' small' : '')); b.type = 'button'; const ds = el('span', 'd mono mute'); d.forEach((x, i) => { if (i) ds.append(el('br')); ds.append(x); }); b.append(el('span', 'no mono', no), el('span', 't', t), ds, el('span', 'arr', small ? '←' : '→')); b.onclick = fn; return b; };
  const back = fn => row('Esc', 'Zurück', [], fn, true);
  /** Neue Ansicht zeigen; alles, was noch zur alten gehört, erkennt am Schritt, dass es zu spät ist */
  const show = (name, ...kids) => { screen = name; step++; const p = $('#play'); p.textContent = ''; p.append(...kids.filter(Boolean)); $('#nav').hidden = name !== ''; p.hidden = name === ''; document.body.classList.toggle('lesen', name !== ''); document.body.classList.toggle('play', name !== '' && name !== 'wahl' && name !== 'freunde'); document.dispatchEvent(new Event('ansicht')); const i = p.querySelector('input'); if (i) i.focus(); return step; };
  const note = (text, bad) => { const n = el('p', 'note mono' + (bad ? ' bad' : ''), text); n.setAttribute('role', 'status'); return n; };
  const field = (label, btn, fn) => {
    const f = el('form', 'code'), l = el('label', 'mono mute', label), i = el('input'), b = el('button', 'btn accent', btn); i.type = 'text'; i.id = 'lobbyCode'; i.maxLength = 32; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('autocapitalize', 'off'); l.htmlFor = i.id; b.type = 'submit';
    const line = el('div', 'line'), n = note(''); line.append(i, b); f.append(l, line, n); f.onsubmit = e => { e.preventDefault(); const v = i.value.trim(); if (!v) { say('Bitte ein Passwort eingeben.', true); i.focus(); return; } fn(v); };
    const say = (t, bad) => { n.textContent = t; n.classList.toggle('bad', !!bad); }, busy = on => { i.disabled = b.disabled = on; if (!on) { i.focus(); i.select(); } }; return { f, i, say, busy };
  };
  const stopLook = () => { if (look) { look.stop(); look = null; } };

  // ---------- Ansichten ----------
  const close = () => { stopLook(); show(''); };
  function open() { stopLook(); show('wahl', row('01', 'Alleine', ['Sofort losfahren'], () => { Net.forget(); nav('ride.html'); }), row('02', 'Mit Freunden', ['Zusammen auf der Strecke', 'bis zu ' + Net.MAX + ' Personen'], friends), back(close)); }
  function friends() { stopLook(); show('freunde', row('01', 'Server hosten', ['Passwort setzen', 'Freunde reinlassen'], host), row('02', 'Server beitreten', ['Offene Server', 'anzeigen'], join), back(open)); }

  function host() {
    stopLook(); const q = field('Passwort für deine Freunde', 'Server starten', async pw => {
      const my = step; q.busy(true); q.say('Server wird gestartet …'); try { const r = await Net.host(pw, Bikes.id); if (my !== step) return r.leave(); enter(r, pw); } catch (e) { if (my !== step) return; q.busy(false); q.say(e.message, true); }
    }); q.say('Kurz reicht, zum Beispiel 123. Nur wer es kennt, kommt rein.'); show('host', el('h2', '', 'Server hosten'), q.f, back(friends));
  }

  function join() {
    stopLook(); const box = el('div', 'servers'), n = note('Suche läuft …'); let open_ = 0, form = null, last = [];
    const my = show('liste', el('h2', '', 'Offene Server'), box, n, back(friends));
    const draw = () => {
      const keep = open_ && last.some(l => l.slot === open_); if (!keep) { open_ = 0; form = null; } const had = form && document.activeElement === form.i;
      box.textContent = ''; last.forEach(l => { const b = Bikes.get(l.bike), full = l.n >= l.max, r = el('button', 'server' + (l.slot === open_ ? ' on' : '')); r.type = 'button'; r.disabled = full; r.style.setProperty('--c', b.accent); r.append(el('i', 'dot'), el('span', 't', l.name), el('span', 'd mono mute', full ? 'voll' : l.ride ? 'fährt schon' : 'in der Lobby'), el('span', 'n mono', l.n + ' / ' + l.max)); r.onclick = () => pick(l); box.append(r); if (l.slot === open_) box.append(form.f); });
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
    room = r; const title = el('h2', '', r.name), list = el('div', 'riders'), n = note(''), foot = el('div', 'foot'), mine = r.role === 'host';
    const out = el('button', 'btn', mine ? 'Server schliessen' : 'Verlassen'); out.type = 'button'; out.onclick = quit;
    if (mine) { const g = el('button', 'btn accent big', 'Losfahren  →'); g.type = 'button'; g.id = 'lobbyGo'; g.onclick = () => { g.disabled = true; r.go(); }; foot.append(g); } foot.append(out);
    const draw = () => {
      if (room !== r) return; title.textContent = r.name; list.textContent = ''; r.members.forEach(m => { const b = Bikes.get(m.bike), d = el('div', 'rider'); d.style.setProperty('--c', b.accent); d.append(el('i', 'dot'), el('span', 't', 'Fahrer ' + (m.id + 1)), el('span', 'b', b.brand + ' ' + b.name), el('span', 'd mono mute', (m.id === r.id ? 'du' : '') + (m.id === 0 ? (m.id === r.id ? ' · ' : '') + 'Host' : ''))); list.append(d); });
      n.textContent = mine ? (r.members.length < 2 ? 'Warte auf Freunde. Sie wählen Fahren, Mit Freunden, Server beitreten.' : 'Alle da? Dann los.') + (pw ? ' Passwort: ' + pw : '') : 'Bike rechts wählen. Der Host startet die Fahrt.';
      if (window.Menu.guests) window.Menu.guests(r.members.filter(m => m.id !== r.id).map(m => m.bike));
    };
    r.on('room', draw); r.on('go', () => { room = null; nav('ride.html?mp=1'); }); r.on('end', (c, text) => { if (room !== r) return; room = null; clear(); show('liste', el('h2', '', 'Verbindung weg'), note(text, true), row('01', 'Server suchen', [], join), back(friends)); });
    show('raum', title, list, n, foot); draw();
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

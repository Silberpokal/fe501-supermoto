/* =====================================================================
   Mehrspieler-Netz: Lobbys finden, Passwort prüfen, Daten austauschen
   ---------------------------------------------------------------------
   Verbindung:  zuerst WebRTC direkt von Browser zu Browser, vermittelt
     vom öffentlichen PeerJS-Dienst. Klappt das nicht, läuft alles über
     den Umweg in js/relay.js. Ein Konto braucht es nirgends.
   Lobbyliste:  Es gibt SLOTS feste Plätze (Peer-Namen). Wer hostet,
     belegt den ersten freien, wer sucht, klopft bei allen an. Zugleich
     ruft der Host seine Lobby über den Umweg aus. Beides landet in
     derselben Liste, die Kennung u verhindert doppelte Einträge.
   Fahrt:       Beim Seitenwechsel ins Spiel reissen die Verbindungen ab.
     Der Host öffnet dort einen geheimen Raum, dessen Namen nur die
     Aufgenommenen kennen, und alle verbinden sich mit ihrem Ausweis neu.
   Zwei Kanäle: Steuerung (JSON, sicher zugestellt) und Lage (binär, ohne
     Wiederholung: eine alte Lage ist wertlos).
   Alles, was ankommt, wird geprüft. Freie Texte gehen nicht übers Netz.
   ===================================================================== */
window.Net = (function () {
  const PROTO = 3, SLOTS = 8, MAX = 4, BASE = 'supermoto-pass-v' + PROTO + '-', KEY = 'fe501.mp';
  const LIB = { src: 'https://cdn.jsdelivr.net/npm/peerjs@1.5.5/dist/peerjs.min.js', sri: 'sha384-x0YgkOr/3UOZP2CRDxGW9e0Q+2Qjyr3uJrm4xU32Y7ZCNAo7Cc7bjhrZMi/dwczu' };
  const OPT = { serialization: 'raw', reliable: true };
  const TEXT = {
    lib: 'Der Netzdienst lädt nicht. Internetverbindung prüfen.',
    net: 'Der Vermittler ist nicht erreichbar. Später nochmals versuchen, alleine fahren geht immer.',
    secure: 'Mehrspieler braucht eine sichere Seite (https).',
    rtc: 'Dieser Browser kann keine direkte Verbindung aufbauen.',
    slots: 'Alle Plätze sind belegt. Später nochmals versuchen.',
    pw: 'Falsches Passwort.', wait: 'Zu viele Versuche. Bitte eine Minute warten.',
    full: 'Die Lobby ist voll.', ver: 'Andere Spielversion. Seite neu laden, bei beiden.',
    gone: 'Die Lobby gibt es nicht mehr.', over: 'Der Host hat die Fahrt beendet.', lost: 'Verbindung zum Host verloren.', twice: 'Diese Fahrt läuft schon in einem anderen Tab.', time: 'Keine Verbindung zum Host. Vielleicht blockiert ein Netz die direkte Verbindung.'
  };
  const err = code => Object.assign(new Error(TEXT[code] || code), { code });
  /** Erster Erfolg zählt; Fehler nur, wenn alle Wege scheitern */
  const any = l => new Promise((ok, no) => { let n = l.length, why = null; l.forEach(p => p.then(ok, e => { if (!why || e.code === 'slots') why = e; if (!--n) no(why); })); });
  const safe = () => { if (!window.isSecureContext || !window.crypto || !crypto.subtle) throw err('secure'); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  // ---------- Prüfen, was von aussen kommt ----------
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, hexOk = (v, n) => typeof v === 'string' && v.length === n && /^[0-9a-f]+$/.test(v);
  const bikeOk = id => typeof id === 'string' && id.length <= 24 && !!window.Bikes.get(id), mapOk = id => typeof id === 'string' && id.length <= 24 && !!window.RideMaps.get(id), STAT = ['lobby', 'laden', 'fahrt'];
  const parse = d => { if (typeof d !== 'string' || d.length > 2000) return null; try { const m = JSON.parse(d); return m && typeof m === 'object' && !Array.isArray(m) && typeof m.t === 'string' ? m : null; } catch (e) { return null; } };
  const membersOk = l => { if (!Array.isArray(l) || !l.length || l.length > MAX) return null; const o = [], seen = new Set(); for (const q of l) { if (!Array.isArray(q) || !int(q[0], 0, MAX - 1) || seen.has(q[0]) || !bikeOk(q[1]) || !int(q[2], 0, 1) || !int(q[3], 0, 2)) return null; seen.add(q[0]); o.push({ id: q[0], bike: q[1], on: !!q[2], stat: STAT[q[3]] }); } return o; };
  /** Zählt Nachrichten: mehr als n pro Sekunde (mit Reserve) heisst zu viel */
  const meter = (n, burst) => { let k = burst, t = performance.now(); return () => { const q = performance.now(); k = Math.min(burst, k + (q - t) / 1000 * n); t = q; return --k >= 0; }; };

  // ---------- Passwort: gespeichert und verschickt wird nie das Passwort selbst ----------
  const hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''), rnd = n => hex(crypto.getRandomValues(new Uint8Array(n))), enc = s => new TextEncoder().encode(s);
  const derive = async (pw, salt) => hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: enc('supermoto' + salt), iterations: 60000 }, await crypto.subtle.importKey('raw', enc(pw.normalize('NFC')), 'PBKDF2', false, ['deriveBits']), 256));
  const proof = async (key, nonce) => hex(await crypto.subtle.digest('SHA-256', enc(key + ':' + nonce)));

  // ---------- PeerJS erst laden, wenn jemand mit Freunden fahren will ----------
  let libP = null;
  const lib = () => libP || (libP = new Promise((ok, no) => {
    if (!window.isSecureContext || !window.crypto || !crypto.subtle) return no(err('secure')); if (!window.RTCPeerConnection) return no(err('rtc')); if (window.Peer) return ok();
    const s = document.createElement('script'); s.src = LIB.src; s.integrity = LIB.sri; s.crossOrigin = 'anonymous'; s.onload = () => window.Peer ? ok() : no(err('lib')); s.onerror = () => { s.remove(); no(err('lib')); }; document.head.appendChild(s);
  }).catch(e => { libP = null; throw e; }));
  /** Beim Vermittler anmelden. id leer = beliebiger Name */
  const open = async id => {
    await lib();
    return new Promise((ok, no) => {
      const p = id ? new window.Peer(id, { debug: 0 }) : new window.Peer({ debug: 0 }); let done = false;
      const fail = c => { if (done) return; done = true; clearTimeout(tm); try { p.destroy(); } catch (e) { /* schon weg */ } no(err(c)); }, tm = setTimeout(() => fail('net'), 12000);
      p.on('open', () => { if (done) return; done = true; clearTimeout(tm); ok(p); });
      p.on('error', e => { if (!done) fail(e.type === 'unavailable-id' ? 'taken' : e.type === 'browser-incompatible' ? 'rtc' : 'net'); });
    });
  };
  /** Bricht nur die Leitung zum Vermittler ab, bleiben bestehende Verbindungen heil; danach wieder anmelden */
  const keep = (p, dead) => { let k = 0; p.on('disconnected', () => { if (p.destroyed) return; setTimeout(() => { if (!p.destroyed && p.disconnected) try { p.reconnect(); } catch (e) { /* gleich nochmals */ } }, Math.min(20000, 1500 * 1.6 ** k++)); }); p.on('open', () => { k = 0; }); p.on('close', () => dead && dead()); };
  const send = (c, m) => { try { if (c && c.open) c.send(JSON.stringify(m)); } catch (e) { /* Verbindung geht gerade zu */ } };
  const shut = c => { try { c.close(); } catch (e) { /* schon zu */ } };
  /** Zweiter Kanal auf derselben Verbindung, ohne erneutes Aushandeln */
  const lane = (conn, cb) => { if (conn.relay) { const ok = meter(150, 300); return conn.lane(b => { if (b.byteLength > 1 && b.byteLength <= 2048 && ok()) cb(b); }); } try { const ch = conn.peerConnection.createDataChannel('lage', { negotiated: true, id: 9, ordered: false, maxRetransmits: 0 }), ok = meter(150, 300); ch.binaryType = 'arraybuffer'; ch.onmessage = e => { if (e.data instanceof ArrayBuffer && e.data.byteLength > 1 && e.data.byteLength <= 2048 && ok()) cb(e.data); }; return ch; } catch (e) { console.warn('Lage-Kanal:', e); return null; } };
  const push = (ch, buf) => { try { if (ch && ch.readyState === 'open' && ch.bufferedAmount < 24000) ch.send(buf); } catch (e) { /* zu */ } };

  // ---------- Sitzung: überlebt den Seitenwechsel, nicht das Schliessen des Tabs ----------
  const store = s => { try { s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY); } catch (e) { /* privat */ } };
  const load = () => { try { const s = JSON.parse(sessionStorage.getItem(KEY)); return s && s.v === PROTO ? s : null; } catch (e) { return null; } };

  const emitter = o => { const L = {}; o.on = (n, f) => { (L[n] = L[n] || []).push(f); return o; }; o.emit = (n, ...a) => (L[n] || []).forEach(f => { try { f(...a); } catch (e) { console.error(e); } }); return o; };
  const lobbyName = l => { const b = window.Bikes.get(l.bike); return (b ? b.name : 'Lobby') + ' · ' + String(l.nr).padStart(2, '0'); };

  // ===================================================================
  // HOST
  // ===================================================================
  function hostRoom(s) {
    // s: { nr, map, seed, start, ride, salt, key, slot, tokens: {id: Ausweis}, members: [{id, bike}] }
    const R = emitter({ role: 'host', id: 0, nr: s.nr, seed: s.seed, phase: s.phase || 'lobby', members: [], name: '', closed: false, online: true }), M = new Map(), conns = new Set(), peers = new Set(), airs = new Set(), fails = []; s.uid = s.uid || rnd(8);
    s.members.forEach(m => M.set(m.id, { id: m.id, bike: m.bike, stat: m.id ? 'laden' : 'lobby', conn: null, lane: null, seen: performance.now(), lost: m.id ? performance.now() : 0 }));
    const lockUntil = () => { const t = performance.now(); while (fails.length && t - fails[0] > 60000) fails.shift(); return fails.length >= 15; };
    const list = () => [...M.values()].sort((a, b) => a.id - b.id), wire = () => list().map(m => [m.id, m.bike, m.id === 0 || m.conn ? 1 : 0, STAT.indexOf(m.stat)]);
    const info = () => ({ t: 'info', p: PROTO, u: s.uid, bike: M.get(0).bike, map: s.map, nr: s.nr, n: M.size, max: MAX, ph: R.phase === 'ride' ? 1 : 0 });
    const save = () => store({ v: PROTO, role: 'host', phase: R.phase, uid: s.uid, map: s.map, nr: s.nr, seed: s.seed, start: s.start, ride: s.ride, salt: s.salt, key: s.key, slot: s.slot, tokens: s.tokens, members: list().map(m => ({ id: m.id, bike: m.bike })) });
    const tell = () => { R.members = membersOk(wire()) || []; R.name = lobbyName({ bike: M.get(0).bike, nr: s.nr }); if (R.phase === 'ride') save(); const m = { t: 'room', ph: R.phase === 'ride' ? 1 : 0, map: s.map, nr: s.nr, m: wire() }, i = info(); conns.forEach(c => c.id ? send(c.conn, m) : c.hi && send(c.conn, i)); airs.forEach(a => a.poke()); R.emit('room'); };
    /** Über den Umweg erreichbar sein; offen = in der Lobbyliste ausrufen */
    const air = (id, open_) => { const a = window.Relay.serve(id, accept, open_ ? info : null); airs.add(a); return a.ready.catch(() => { throw err('net'); }); }, down = () => { peers.forEach(p => p.destroy()); airs.forEach(a => a.stop()); airs.clear(); };
    const leave = (id, now) => { const m = M.get(id); if (!m || !id) return; if (m.conn) { const c = m.conn; m.conn = null; m.lane = null; c.id = null; } if (now || R.phase !== 'ride') { M.delete(id); delete s.tokens[id]; R.emit('left', id); } else m.lost = performance.now(); tell(); };
    const admit = (c, id, bike) => {
      let m = M.get(id); if (!m) M.set(id, m = { id }); const old = m.conn; if (old && old !== c) { old.id = null; send(old.conn, { t: 'no', w: 'twice' }); setTimeout(() => shut(old.conn), 300); }
      m.bike = bike; m.conn = c; m.lost = 0; m.seen = performance.now(); if (!m.stat || R.phase === 'lobby') m.stat = R.phase === 'ride' ? 'laden' : 'lobby'; s.tokens[id] = s.tokens[id] || rnd(16); c.id = id;
      m.lane = lane(c.conn, b => { if (M.get(id) !== m || m.conn !== c) return; m.seen = performance.now(); const u = new Uint8Array(b);
        if (u[0] === 20 && b.byteLength === 9) { const v = new DataView(new ArrayBuffer(17)); v.setUint8(0, 21); v.setFloat64(1, new DataView(b).getFloat64(1)); v.setFloat64(9, R.now()); push(m.lane, v.buffer); }      // Uhrenabgleich
        else if (u[0] === 1 && b.byteLength <= 96) { u[1] = id; M.forEach(o => { if (o.id && o.id !== id) push(o.lane, b); }); R.emit('lage', id, b); } });      // Lage eines Gastes: Absender eintragen, an die anderen weiterreichen
      send(c.conn, { t: 'in', id, tok: s.tokens[id], ph: R.phase === 'ride' ? 1 : 0, map: s.map, nr: s.nr, seed: s.seed, start: s.start, ride: s.ride || '', m: wire() }); tell(); R.emit('came', id);
    };
    const onMsg = async (c, m) => {
      if (!m || R.closed) return;
      if (m.t === 'hi') { if (m.p !== PROTO) { send(c.conn, { t: 'no', w: 'ver' }); return; } c.hi = true; send(c.conn, info()); }
      else if (m.t === 'join' && !c.id && bikeOk(m.bike)) {
        if (M.size >= MAX) return send(c.conn, { t: 'no', w: 'full' }); if (c.tries >= 5 || lockUntil()) return send(c.conn, { t: 'no', w: 'wait' });
        c.bike = m.bike; c.nonce = rnd(16); send(c.conn, { t: 'salt', s: s.salt, n: c.nonce });
      } else if (m.t === 'key' && !c.id && c.nonce && hexOk(m.h, 64)) {
        const n = c.nonce; c.nonce = null; const good = await proof(s.key, n); if (R.closed || c.id || !c.conn.open) return;
        if (m.h !== good) { c.tries++; fails.push(performance.now()); await sleep(600); return send(c.conn, { t: 'no', w: c.tries >= 5 ? 'wait' : 'pw' }); }
        let id = 1; while (M.has(id)) id++; if (id >= MAX) return send(c.conn, { t: 'no', w: 'full' }); admit(c, id, c.bike);
      } else if (m.t === 'back' && !c.id && int(m.id, 1, MAX - 1) && hexOk(m.tok, 32) && bikeOk(m.bike)) { if (s.tokens[m.id] === m.tok && (M.has(m.id) || M.size < MAX)) admit(c, m.id, m.bike); else send(c.conn, { t: 'no', w: 'gone' }); }
      else if (c.id) {
        const q = M.get(c.id); if (!q || q.conn !== c) return; q.seen = performance.now();
        if (m.t === 'bike' && bikeOk(m.bike) && R.phase === 'lobby') { q.bike = m.bike; tell(); } else if (m.t === 'stat' && int(m.s, 0, 2)) { q.stat = STAT[m.s]; tell(); } else if (m.t === 'bye') leave(c.id, true);
      }
    };
    const accept = conn => {
      if (R.closed || conns.size >= 40 || conn.serialization !== 'raw') return void setTimeout(() => shut(conn), 50);
      const c = { conn, id: null, nonce: null, tries: 0, hi: false, bike: null }, ok = meter(12, 30); conns.add(c);
      const gone = () => { if (!conns.delete(c)) return; if (c.id && M.get(c.id) && M.get(c.id).conn === c) leave(c.id, false); };
      conn.on('data', d => { if (!ok()) { shut(conn); gone(); return; } onMsg(c, parse(d)); }); conn.on('close', gone); conn.on('error', gone); setTimeout(() => { if (!conn.open) { shut(conn); gone(); } }, 20000);
    };
    const add = p => { peers.add(p); p.on('connection', accept); p.on('error', () => {}); return p; };
    /** Platz in der Lobbyliste belegen */
    const claim = async () => {
      const order = Array.from({ length: SLOTS }, (_, i) => i + 1); if (s.slot) order.sort((a, b) => (b === s.slot) - (a === s.slot));
      for (const k of order) { if (R.closed) return; try { const p = add(await open(BASE + 'platz-' + k)); if (R.closed) return p.destroy(); s.slot = k; keep(p, () => { peers.delete(p); if (!R.closed) setTimeout(() => claim().catch(() => {}), 3000); }); return p; } catch (e) { if (e.code !== 'taken') throw e; } }
      throw err('slots');
    };
    const claimAll = () => any([claim(), air(rnd(8), true)]);
    /** Geheimer Raum für die Fahrt; nach dem Neuladen ist der Name noch kurz besetzt */
    let far = false; const room = async () => { if (!airs.size) air(s.ride, false).then(() => { far = true; R.online = true; R.emit('net', true); }, () => {}); for (let k = 0; !R.closed; k++) { try { const p = add(await open(BASE + 'fahrt-' + s.ride)); if (R.closed) return p.destroy(); if (!far) { R.online = true; R.emit('net', true); } keep(p, () => { peers.delete(p); if (!R.closed) setTimeout(room, 2000); }); return p; } catch (e) { if (k === 1 && !far) { R.online = false; R.emit('net', false, e.code === 'taken' ? 'net' : e.code); } await sleep(Math.min(15000, 1200 + k * 900)); } } };
    const wd = setInterval(() => { const t = performance.now(); M.forEach(m => { if (!m.id) return; if (m.conn && R.phase === 'ride' && t - m.seen > (m.stat === 'fahrt' ? 15000 : 90000)) shut(m.conn.conn), leave(m.id, false); else if (!m.conn && t - m.lost > 180000) leave(m.id, true); }); }, 2000);
    const base = Date.now() - performance.now(); R.now = () => Math.max(0, base + performance.now() - s.start); R.synced = true;
    R.setBike = id => { if (bikeOk(id) && M.get(0).bike !== id && R.phase === 'lobby') { M.get(0).bike = id; tell(); } };
    R.setMap = id => { if (mapOk(id) && s.map !== id && R.phase === 'lobby') { s.map = id; tell(); } };
    R.setStat = k => { M.get(0).stat = k; tell(); };
    R.cast = buf => { M.forEach(m => { if (m.id) push(m.lane, buf); }); };
    R.send = (id, buf) => { const m = M.get(id); if (m) push(m.lane, buf); };
    R.go = () => { if (R.phase === 'ride') return; R.phase = 'ride'; s.ride = rnd(12); s.start = Date.now(); s.slot = s.slot || 0; save(); conns.forEach(c => { if (c.id) send(c.conn, { t: 'go', map: s.map, ride: s.ride, start: s.start, m: wire() }); }); setTimeout(() => { R.closed = true; clearInterval(wd); down(); R.emit('go'); }, 500); };
    R.leave = () => { if (R.closed) return; conns.forEach(c => { if (c.id) send(c.conn, { t: 'end' }); }); R.closed = true; clearInterval(wd); store(null); setTimeout(down, 250); };
    R.drop = () => { R.closed = true; clearInterval(wd); down(); };
    Object.defineProperty(R, 'map', { get: () => s.map });
    tell(); return Object.assign(R, { _claim: claimAll, _room: room });
  }

  // ===================================================================
  // GAST
  // ===================================================================
  function guestRoom(s, first) {
    // s: { id, tok, map, nr, seed, start, ride, members, phase, bike }
    const R = emitter({ role: 'gast', id: s.id, nr: s.nr, seed: s.seed, phase: s.phase, members: s.members, name: '', closed: false, online: !!first }); let conn = null, ch = null, peer = null, stat = 'lobby', seen = performance.now(), offs = [], off = null, pingT = null;
    const kill = ms => { const c = conn, p = peer; setTimeout(() => { if (c) shut(c); if (p) p.destroy(); }, ms); };
    const save = () => store({ v: PROTO, role: 'gast', id: s.id, tok: s.tok, map: s.map, nr: s.nr, seed: s.seed, start: s.start, ride: s.ride, members: R.members.map(m => ({ id: m.id, bike: m.bike })), bike: s.bike });
    const paint = () => { const h = R.members.find(m => m.id === 0); R.name = lobbyName({ bike: h ? h.bike : '', nr: s.nr }); }; paint();
    const end = code => { if (R.closed) return; R.closed = true; R.online = false; clearInterval(pingT); store(null); R.emit('end', code, TEXT[code]); kill(200); };
    // Uhr des Hosts: die schnellste Antwort der letzten Pings ist die genaueste
    const pong = b => { const v = new DataView(b); if (b.byteLength !== 17) return; const t0 = v.getFloat64(1), th = v.getFloat64(9), t = performance.now(), rtt = t - t0; if (!(rtt >= 0 && rtt < 5000) || !Number.isFinite(th) || th < 0 || th > 1e9) return; offs.push([rtt, th + rtt / 2 - t]); if (offs.length > 10) offs.shift(); const best = offs.reduce((a, q) => q[0] < a[0] ? q : a); off = off === null || Math.abs(best[1] - off) > 400 ? best[1] : off + (best[1] - off) * 0.25; R.rtt = best[0]; };
    const base = Date.now() - performance.now(); R.now = () => Math.max(0, off === null ? base + performance.now() - s.start : off + performance.now()); Object.defineProperty(R, 'synced', { get: () => off !== null });
    const ping = () => { const v = new DataView(new ArrayBuffer(9)); v.setUint8(0, 20); v.setFloat64(1, performance.now()); push(ch, v.buffer); };
    const wire = c => {
      conn = c; seen = performance.now(); offs = []; ch = lane(c, b => { seen = performance.now(); if (new Uint8Array(b)[0] === 21) pong(b); else R.emit('lage', 0, b); }); clearInterval(pingT); if (s.phase === 'ride') { let k = 0; pingT = setInterval(() => { if (k++ < 12 || k % 5 === 0) ping(); if (performance.now() - seen > (c.relay ? 5000 : 15000) && stat === 'fahrt') lost(); }, 300); }
    };
    const onMsg = m => {
      if (!m || R.closed) return; seen = performance.now();
      if (m.t === 'room') { const l = membersOk(m.m); if (!l) return; if (int(m.nr, 1, 99)) s.nr = R.nr = m.nr; if (s.phase === 'lobby' && mapOk(m.map)) s.map = m.map; R.members = l; paint(); if (s.phase === 'ride') save(); R.emit('room'); }
      else if (m.t === 'go' && hexOk(m.ride, 24) && Number.isFinite(m.start) && s.phase === 'lobby') { const l = membersOk(m.m); if (l) R.members = l; if (mapOk(m.map)) s.map = m.map; s.ride = m.ride; s.start = m.start; s.phase = R.phase = 'ride'; save(); R.closed = true; kill(120); setTimeout(() => R.emit('go'), 250); }
      else if (m.t === 'end') end(s.phase === 'ride' ? 'over' : 'gone'); else if (m.t === 'no' && m.w === 'twice') end('twice');
    };
    function lost() { const c = conn; if (!c || R.closed) return; conn = null; ch = null; shut(c); R.online = false; if (s.phase === 'ride') { R.emit('net', false, 'lost'); again(90000); } else end('lost'); }
    const hook = c => { const ok = meter(30, 80); c.on('data', d => { if (conn === c && ok()) onMsg(parse(d)); }); c.on('close', () => { if (conn === c) lost(); }); c.on('error', () => { if (conn === c) lost(); }); };
    /** Leitung zum Raum: direkt, wenn es rasch klappt, sonst über den Umweg */
    const direct = async () => {
      if (!peer || peer.destroyed || peer.disconnected) { if (peer) peer.destroy(); peer = null; const p = await open(); if (R.closed) { p.destroy(); throw err('lost'); } peer = p; peer.on('error', () => {}); }
      return new Promise((ok, no) => { const c = peer.connect(BASE + 'fahrt-' + s.ride, OPT); let done = false; const fin = (f, v) => { if (done) return; done = true; clearTimeout(tm); peer && peer.off('error', away); f(v); }, away = e => { if (e.type === 'peer-unavailable') { shut(c); fin(no, err('gone')); } }, tm = setTimeout(() => { shut(c); fin(no, err('time')); }, 9000); peer.on('error', away); c.on('open', () => fin(ok, c)); c.on('close', () => fin(no, err('lost'))); });
    };
    const reach = () => new Promise((ok, no) => {
      let done = false, spare = null, waited = false, failed = false, left = 2, why = null; const take = c => { if (done) return shut(c); done = true; clearTimeout(w); if (spare && spare !== c) shut(spare); ok(c); }, bad = e => { if (!why || why.code === 'net') why = e; if (!--left && !done) { if (spare) take(spare); else { done = true; clearTimeout(w); no(why); } } };
      const w = setTimeout(() => { waited = true; if (spare) take(spare); }, 3500);
      direct().then(take, e => { failed = true; if (spare && !done) take(spare); else bad(e); }); window.Relay.dial(s.ride, 9000).then(c => { if (done || waited || failed) take(c); else spare = c; }, bad);
    });
    /** Mit dem Ausweis zurück in den Raum, bis es klappt oder die Zeit um ist */
    let busy = false;
    async function again(ms) {
      if (busy) return; busy = true; const until = performance.now() + ms; let why = 'time';
      while (!R.closed && !conn && performance.now() < until) {
        try {
          const c = await reach(); if (R.closed) { shut(c); break; }
          await new Promise((ok, no) => {
            let done = false; const bad = w => { if (done) return; done = true; clearTimeout(tm); shut(c); no(err(w)); }, tm = setTimeout(() => bad('time'), 9000); c.on('close', () => bad('lost'));
            c.on('data', d => { if (done || conn === c) return; const m = parse(d); if (!m) return; if (m.t === 'no') { bad(m.w === 'gone' ? 'out' : 'lost'); return; } if (m.t !== 'in') return; const l = membersOk(m.m); if (!l || R.closed) return bad('lost'); done = true; clearTimeout(tm); if (Number.isFinite(m.start)) s.start = m.start; R.members = l; paint(); wire(c); hook(c); R.online = true; send(c, { t: 'stat', s: STAT.indexOf(stat) }); save(); R.emit('net', true); R.emit('room'); ok(); });
            send(c, { t: 'back', id: s.id, tok: s.tok, bike: s.bike });
          });
        } catch (e) { if (e.code === 'out') { busy = false; return end('gone'); } why = e.code === 'gone' ? 'lost' : e.code; await sleep(1500); }
      }
      busy = false; if (!conn && !R.closed) end(why);
    }
    R.setBike = id => { if (bikeOk(id) && s.bike !== id && s.phase === 'lobby') { s.bike = id; send(conn, { t: 'bike', bike: id }); } };
    R.setStat = k => { stat = k; send(conn, { t: 'stat', s: STAT.indexOf(k) }); };
    R.cast = buf => push(ch, buf);
    R.leave = () => { if (R.closed) return; send(conn, { t: 'bye' }); R.closed = true; clearInterval(pingT); store(null); kill(250); };
    R.drop = () => { R.closed = true; clearInterval(pingT); kill(0); };
    if (first) { peer = first.peer; wire(first.conn); hook(first.conn); if (s.phase === 'ride') save(); }
    Object.defineProperty(R, 'map', { get: () => s.map });
    Object.defineProperty(R, 'way', { get: () => !conn ? '' : conn.relay ? 'umweg' : 'direkt' });
    return Object.assign(R, { _again: again });
  }

  // ===================================================================
  // LOBBYLISTE
  // ===================================================================
  const infoOk = m => m.p === PROTO && hexOk(m.u, 16) && bikeOk(m.bike) && mapOk(m.map) && int(m.nr, 1, 99) && int(m.n, 1, MAX) && int(m.max, 1, MAX) && int(m.ph, 0, 1) ? { u: m.u, bike: m.bike, map: m.map, nr: m.nr, n: m.n, max: m.max, ride: !!m.ph } : null;
  /** Fragt laufend beide Wege ab. cb(liste, zustand) nach jeder Änderung */
  async function browse(cb) {
    safe(); const S = Array.from({ length: SLOTS }, (_, i) => ({ k: i + 1, conn: null, next: 0, info: null, wait: null })), far = new Map(); let peer = null, stop = false, round = 0, taken = null, shown = '';
    const out = force => {
      if (stop) return; const L = new Map(); far.forEach((f, u) => L.set(u, f.info)); S.forEach(q => { if (q.info) L.set(q.info.u, q.info); });
      const l = [...L.values()].sort((a, b) => a.u < b.u ? -1 : 1).slice(0, 12).map(i => Object.assign({ slot: i.u, name: lobbyName(i) }, i)), k = JSON.stringify(l) + (round > 3); if (k === shown && !force) return; shown = k; cb(l, { ready: round > 3, blocked: false });
    };
    const free = (q, ms) => { const c = q.conn, had = q.info; q.conn = q.info = null; q.next = performance.now() + ms; clearTimeout(q.tm); if (q.wait) { const w = q.wait; q.wait = null; w.no(err('lost')); } if (c) shut(c); if (had) out(); };
    const knock = q => {
      const c = q.conn = peer.connect(BASE + 'platz-' + q.k, OPT); if (!c) { free(q, 4000); return; } const mine = () => q.conn === c && !stop, ok = meter(30, 80);
      q.tm = setTimeout(() => { if (mine() && !q.info) free(q, 6000); }, 10000);
      c.on('open', () => { if (mine()) send(c, { t: 'hi', p: PROTO }); }); c.on('close', () => { if (mine()) free(q, 1500); }); c.on('error', () => { if (mine()) free(q, 3000); });
      c.on('data', d => { if (!mine() || !ok()) return; const m = parse(d); if (!m) return; if (m.t === 'info') { const i = infoOk(m); if (!i) return; clearTimeout(q.tm); q.info = i; out(); } else if (q.wait) q.wait.msg(m); });
    };
    const seek = window.Relay.find(m => { if (stop) return; const i = infoOk(m); if (!i || (!far.has(i.u) && far.size >= 24)) return; far.set(i.u, { info: i, id: m.id, t: performance.now() }); out(); });
    const near = open().then(p => {
      if (stop) return p.destroy(); peer = p; keep(p, null);
      p.on('error', e => { if (e.type !== 'peer-unavailable') return; const m = /platz-(\d)$/.exec(e.message || ''), q = m && S[+m[1] - 1]; if (q && !q.info) free(q, 2500); });
    });
    const tick = () => { if (stop) return; const t = performance.now(); round++; far.forEach((f, u) => { if (t - f.t > 12000) far.delete(u); }); if (peer && !peer.destroyed && !peer.disconnected) S.forEach(q => { if (!q.conn && t >= q.next) knock(q); }); out(); }, iv = setInterval(tick, 900);
    const quit = () => { if (stop) return; stop = true; clearInterval(iv); seek.stop(); S.forEach(q => { clearTimeout(q.tm); if (q.conn && q.conn !== taken) shut(q.conn); }); if (peer && (!taken || taken.relay)) { peer.destroy(); peer = null; } };
    try { await any([near, seek.ready.catch(() => { throw err('net'); })]); } catch (e) { quit(); throw e; }
    tick();
    /** Passwortfrage über eine offene Leitung; hear(w) nimmt entgegen, wer die Antworten bekommt */
    const ask = (c, pw, bike, hear) => new Promise((ok, no) => {
      const tm = setTimeout(() => { hear(null); no(err('time')); }, 12000), fin = f => v => { clearTimeout(tm); hear(null); f(v); };
      hear({ no: fin(no), msg: async m => { if (m.t === 'salt' && hexOk(m.s, 32) && hexOk(m.n, 32)) send(c, { t: 'key', h: await proof(await derive(pw, m.s), m.n) }); else if (m.t === 'no') fin(no)(err(TEXT[m.w] ? m.w : 'gone')); else if (m.t === 'in') fin(ok)(m); } }); send(c, { t: 'join', bike });
    });
    let joining = false;
    return {
      stop: quit,
      /** Beitreten: liefert den Raum oder wirft einen Fehler mit kurzem deutschem Text */
      async join(u, pw, bike) {
        if (joining) throw err('wait'); joining = true;
        try {
          const q = S.find(x => x.conn && x.info && x.info.u === u), f = far.get(u), i = q ? q.info : f && f.info; if (!i) throw err('gone'); if (i.n >= i.max) throw err('full'); let c = null, m = null;
          if (q) try { c = q.conn; m = await ask(c, pw, bike, w => { q.wait = w; }); } catch (e) { if (!f || (e.code !== 'time' && e.code !== 'lost')) throw e; m = null; }
          if (!m) {
            c = await window.Relay.dial(f.id, 10000).catch(() => { throw err('time'); }); let w = null; const lost = () => w && w.no(err('lost')); c.on('data', d => { const x = parse(d); if (x && w) w.msg(x); }); c.on('close', lost);
            try { m = await ask(c, pw, bike, x => { w = x; }); } catch (e) { shut(c); throw e; }
          }
          const l = membersOk(m.m); if (!l || !int(m.id, 1, MAX - 1) || !hexOk(m.tok, 32) || !int(m.seed, 1, 2147483646) || !mapOk(m.map) || !int(m.nr, 1, 99) || !Number.isFinite(m.start) || (m.ph ? !hexOk(m.ride, 24) : m.ride !== '')) { shut(c); throw err('ver'); }
          taken = c; const p = c.relay ? null : peer; quit(); return guestRoom({ id: m.id, tok: m.tok, map: m.map, nr: m.nr, seed: m.seed, start: m.start, ride: m.ride, phase: m.ph ? 'ride' : 'lobby', members: l, bike }, { peer: p, conn: c });
        } finally { joining = false; }
      }
    };
  }

  return {
    MAX, SLOTS, text: c => TEXT[c] || TEXT.net, lobbyName, browse,
    /** Neue Lobby öffnen */
    async host(pw, bike, map) {
      safe(); const salt = rnd(16), R = hostRoom({ map: mapOk(map) ? map : window.RideMaps.id, nr: 10 + Math.floor(Math.random() * 90), seed: 1 + Math.floor(Math.random() * 2147483645), start: Date.now(), ride: '', salt, key: await derive(pw, salt), slot: 0, tokens: {}, members: [{ id: 0, bike }] });
      try { await R._claim(); } catch (e) { R.drop(); store(null); throw e.code ? e : err('net'); } return R;
    },
    /** Im Spiel: Raum aus der Sitzung wieder aufnehmen (null = alleine) */
    resume() {
      const s = load(), ok = s && hexOk(s.ride, 24) && mapOk(s.map) && int(s.seed, 1, 2147483646) && int(s.nr, 1, 99) && Number.isFinite(s.start) && Array.isArray(s.members) && s.members.length && s.members.length <= MAX && s.members.every(m => m && int(m.id, 0, MAX - 1) && bikeOk(m.bike)); if (!ok) return null;
      if (s.role === 'host') { if (!hexOk(s.key, 64) || !hexOk(s.salt, 32) || !s.tokens) return null; if (!hexOk(s.uid, 16)) s.uid = ''; const R = hostRoom(Object.assign(s, { phase: 'ride' })); setTimeout(async () => { R._room(); for (let k = 0; !R.closed; k++) { try { await R._claim(); break; } catch (e) { await sleep(8000 + k * 4000); } } }, 0); return R; }
      if (!int(s.id, 1, MAX - 1) || !hexOk(s.tok, 32) || !bikeOk(s.bike)) return null;
      const R = guestRoom(Object.assign(s, { phase: 'ride', members: s.members.map(m => ({ id: m.id, bike: m.bike, on: false, stat: 'laden' })) })); setTimeout(() => R._again(150000), 0); return R;
    },
    /** Strecke der laufenden Sitzung, schon vor resume() bekannt */
    map() { const s = load(); return s && mapOk(s.map) ? s.map : null; },
    forget: () => store(null)
  };
})();

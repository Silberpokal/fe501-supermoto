/* =====================================================================
   Umweg für den Mehrspieler: findet Server und trägt die Fahrt, wenn
   zwei Geräte keine direkte Verbindung aufbauen können
   ---------------------------------------------------------------------
   Viele Router und Browser lassen WebRTC zwischen zwei Geräten nicht zu,
   selbst im gleichen WLAN. Hier gehen beide nur nach aussen, über normale
   verschlüsselte Web-Verbindungen zu öffentlichen MQTT-Verteilern.
     Finden:  Hosts rufen ihre Lobby aus (nur Bike, Nummer, Anzahl).
     Reden:   Je Verbindung ein eigener Schlüssel (ECDH + AES-GCM), die
              Verteiler sehen nur unlesbare Pakete.
   Alle Verteiler laufen gleichzeitig, der schnellste gewinnt. Fällt einer
   aus, bleiben die anderen.
   Eine Verbindung hier sieht für js/net.js aus wie eine von PeerJS.
   ===================================================================== */
window.Relay = (function () {
  const URLS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt', 'wss://test.mosquitto.org:8081/mqtt'], ROOT = 'smpass-7f3c91d2/v1/';
  const enc = new TextEncoder(), dec = new TextDecoder(), hex = b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join(''), unhex = s => Uint8Array.from(s.match(/../g) || [], x => parseInt(x, 16)), rnd = n => hex(crypto.getRandomValues(new Uint8Array(n)));
  const isHex = (v, a, b) => typeof v === 'string' && v.length >= a && v.length <= b && v.length % 2 === 0 && /^[0-9a-f]+$/.test(v), fail = code => Object.assign(new Error(code), { code });
  const json = b => { if (b.length > 1500) return null; try { const m = JSON.parse(dec.decode(b)); return m && typeof m === 'object' && !Array.isArray(m) ? m : null; } catch (e) { return null; } };

  // ---------- Takt aus einem Helfer: läuft auch weiter, wenn der Tab im Hintergrund liegt ----------
  const beats = new Set(); let clock = null, lastBeat = 0;
  const beat = () => { const t = performance.now(), gap = lastBeat ? t - lastBeat : 0; lastBeat = t; beats.forEach(f => f(t, gap)); };
  const tick = f => { beats.add(f); if (!clock) { lastBeat = 0; try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 1000)'], { type: 'text/javascript' }))); w.onmessage = beat; clock = { stop: () => w.terminate() }; } catch (e) { const i = setInterval(beat, 1000); clock = { stop: () => clearInterval(i) }; } } return () => { beats.delete(f); if (!beats.size && clock) { clock.stop(); clock = null; } }; };

  // ---------- Ein Verteiler: das Nötigste von MQTT 3.1.1 ----------
  function Broker(url) {
    const subs = new Map(), ups = new Set(), downs = new Set(); let ws = null, up = false, buf = new Uint8Array(0), tries = 0, off = null, sent = 0, heard = 0, idle = null, retry = null, pid = 0;
    const str = s => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
    const raw = (type, body) => { if (!ws || ws.readyState !== 1) return; const h = [type]; let n = body.length; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; h.push(d); } while (n); const o = new Uint8Array(h.length + body.length); o.set(h); o.set(body, h.length); try { ws.send(o); sent = performance.now(); } catch (e) { /* geht gerade zu */ } };
    const ask = topic => raw(0x82, [++pid >> 8 & 255, pid & 255 || 1, ...str(ROOT + topic), 0]);
    function lost() { if (ws) { ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null; try { ws.close(); } catch (e) { /* schon zu */ } ws = null; } const was = up; up = false; if (was) [...downs].forEach(f => f()); if (subs.size && !retry) retry = setTimeout(() => { retry = null; open(); }, Math.min(15000, 800 * 1.7 ** tries++)); }
    function open() {
      if (ws || !subs.size) return; buf = new Uint8Array(0); heard = performance.now(); try { ws = new WebSocket(url, 'mqtt'); } catch (e) { ws = null; return lost(); } ws.binaryType = 'arraybuffer';
      ws.onopen = () => raw(0x10, [...str('MQTT'), 4, 2, 0, 60, ...str('sm' + rnd(9))]); ws.onclose = ws.onerror = lost;
      ws.onmessage = e => {
        if (!(e.data instanceof ArrayBuffer)) return; heard = performance.now(); const add = new Uint8Array(e.data), all = new Uint8Array(buf.length + add.length); all.set(buf); all.set(add, buf.length); buf = all;
        for (;;) {
          let n = 0, k = 1, m = 1, d = 128; while (d & 128) { if (k >= buf.length) return; if (k > 4) return lost(); d = buf[k++]; n += (d & 127) * m; m *= 128; } if (n > 70000) return lost(); if (buf.length < k + n) return;
          const type = buf[0], b = buf.slice(k, k + n); buf = buf.slice(k + n);
          if (type >> 4 === 2) { if (b[1] !== 0) return lost(); up = true; tries = 0; subs.forEach((f, t) => ask(t)); [...ups].forEach(f => f()); }
          else if (type >> 4 === 3 && b.length > 2) { const l = b[0] << 8 | b[1], t = dec.decode(b.subarray(2, 2 + l)), f = t.startsWith(ROOT) && subs.get(t.slice(ROOT.length)); if (f) f(b.slice(2 + l + (type & 6 ? 2 : 0)), me); }
        }
      };
    }
    const me = {
      url, get up() { return up; }, get backlog() { return ws ? ws.bufferedAmount : 1e9; }, ups, downs,
      sub(topic, f) { clearTimeout(idle); subs.set(topic, f); if (!off) off = tick((t, gap) => { if (gap > 4000) heard = t; if (ws && t - heard > 40000) return lost(); if (up && t - sent > 20000) raw(0xc0, []); if (ws && !up && t - heard > 15000) lost(); }); if (up) ask(topic); else open(); },
      unsub(topic) { if (!subs.delete(topic)) return; if (up) raw(0xa2, [++pid >> 8 & 255, pid & 255 || 1, ...str(ROOT + topic)]); if (!subs.size) idle = setTimeout(() => { if (subs.size) return; if (off) { off(); off = null; } clearTimeout(retry); retry = null; lost(); }, 3000); },
      pub(topic, body) { if (up) { const t = str(ROOT + topic), o = new Uint8Array(t.length + body.length); o.set(t); o.set(body, t.length); raw(0x30, o); } }
    };
    return me;
  }
  let all = null; const brokers = () => all || (all = URLS.map(Broker));
  /** Wartet, bis mindestens ein Verteiler steht */
  const ready = ms => new Promise((ok, no) => { const B = brokers(), end = f => { clearTimeout(t); B.forEach(b => b.ups.delete(good)); f(); }, good = () => end(ok), t = setTimeout(() => end(() => no(fail('net'))), ms || 12000); B.forEach(b => b.ups.add(good)); if (B.some(b => b.up)) good(); });

  // ---------- Schlüssel je Verbindung ----------
  const pair = () => crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']), pubOf = async k => hex(await crypto.subtle.exportKey('raw', k.publicKey));
  const secret = async (mine, pub) => { const bits = await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', unhex(pub), { name: 'ECDH', namedCurve: 'P-256' }, false, []) }, mine.privateKey, 256); return crypto.subtle.importKey('raw', await crypto.subtle.digest('SHA-256', bits), 'AES-GCM', false, ['encrypt', 'decrypt']); };

  // ---------- Eine Verbindung; nach aussen wie DataConnection von PeerJS ----------
  const TEXT = 0, LANE = 1, PING = 2, BYE = 3;
  function Link(broker, mine, other, key, done) {
    const L = {}, emit = (n, x) => (L[n] || []).slice().forEach(f => f(x)); let open = true, outQ = Promise.resolve(), inQ = Promise.resolve(), sent = performance.now(), heard = sent, cb = null, waiting = 0;
    const put = (kind, data) => { if (!open) return; sent = performance.now(); waiting++; outQ = outQ.then(async () => { const iv = crypto.getRandomValues(new Uint8Array(12)), p = new Uint8Array(1 + data.length); p[0] = kind; p.set(data, 1); const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, p)), o = new Uint8Array(21 + c.length); o[0] = 1; o.set(unhex(mine.slice(0, 16)), 1); o.set(iv, 9); o.set(c, 21); broker.pub('to/' + other, o); }).catch(() => {}).then(() => { waiting--; }); };
    const close = tell => { if (!open) return; if (tell) put(BYE, new Uint8Array(0)); open = false; stop(); broker.downs.delete(down); done && done(); emit('close'); }, down = () => close(false);
    const stop = tick((t, gap) => { if (gap > 4000) heard = Math.max(heard, t - 5000); if (t - heard > 20000) return close(true); if (t - sent > 2500) put(PING, new Uint8Array(0)); });
    broker.downs.add(down);
    const me = {
      relay: true, serialization: 'raw', get open() { return open; }, on(n, f) { (L[n] = L[n] || []).push(f); return me; }, send(t) { put(TEXT, enc.encode(t)); }, close() { close(true); },
      /** Schneller Kanal für die Lage: was sich staut, fällt weg */
      lane(f) { cb = f; return { get readyState() { return open ? 'open' : 'closed'; }, get bufferedAmount() { return waiting > 12 ? 1e9 : broker.backlog; }, send(b) { put(LANE, new Uint8Array(b)); } }; },
      recv(o) { inQ = inQ.then(async () => { const p = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: o.subarray(9, 21) }, key, o.subarray(21))); if (!open || !p.length) return; heard = performance.now(); if (p[0] === TEXT) emit('data', dec.decode(p.subarray(1))); else if (p[0] === LANE) cb && cb(p.slice(1).buffer); else if (p[0] === BYE) close(false); }).catch(() => { /* nicht für uns oder kaputt */ }); }
    };
    return me;
  }

  /** Host: unter id erreichbar sein. info() liefert den Aushang für die Lobbyliste, ohne info bleibt der Raum geheim */
  function serve(id, onconn, info) {
    const B = brokers(), links = new Map(); const last = new Map(); let closed = false;
    const shout = b => { if (closed || !info) return; const x = enc.encode(JSON.stringify(Object.assign({}, info(), { id }))); (b ? [b] : B).forEach(q => q.pub('offen', x)); };
    const take = (o, b) => {
      if (closed) return; if (o[0] === 1 && o.length > 37 && o.length < 4000) { const l = links.get(hex(o.subarray(1, 9))); if (l && l.b === b && l.link) l.link.recv(o); return; }
      const m = json(o); if (!m || m.t !== 'dial' || !isHex(m.from, 16, 16) || !isHex(m.pub, 130, 130)) return; const had = links.get(m.from); if (had) { if (had.b === b && had.ok) b.pub('to/' + m.from, had.ok); return; } if (links.size >= 24) return;
      const e = { b, link: null, ok: null }; links.set(m.from, e); (async () => { const k = await pair(), key = await secret(k, m.pub); if (closed || !b.up) { links.delete(m.from); return; } e.link = Link(b, id, m.from, key, () => links.delete(m.from)); e.ok = enc.encode(JSON.stringify({ t: 'ok', from: id, pub: await pubOf(k) })); onconn(e.link); b.pub('to/' + m.from, e.ok); })().catch(() => links.delete(m.from));
    };
    B.forEach(b => { b.sub('to/' + id, take); if (info) b.ups.add(b['_' + id] = () => shout(b)); }); const finds = info ? b => { const t = performance.now(); if (!(t - last.get(b) < 400)) { last.set(b, t); shout(b); } } : null; if (finds) asks.add(finds), B.forEach(b => b.sub('suche', (o, q) => asks.forEach(f => f(q))));
    shout(); let n = 0; const off = info ? tick(() => { if (++n % 3 === 0) shout(); }) : null;
    return { ready: ready(), poke: () => shout(), stop() { if (closed) return; closed = true; off && off(); [...links.values()].forEach(e => e.link && e.link.close()); if (finds) asks.delete(finds); B.forEach(b => { b.ups.delete(b['_' + id]); delete b['_' + id]; b.unsub('to/' + id); if (info && !asks.size) b.unsub('suche'); }); } };
  }
  const asks = new Set();

  /** Gast: laufend nach offenen Lobbys suchen. cb(Aushang) für jeden Ruf */
  function find(cb) {
    const B = brokers(), ask = b => b.pub('suche', enc.encode('{}')), ups = B.map(b => () => ask(b)); B.forEach((b, i) => { b.sub('offen', o => { const m = json(o); if (m && isHex(m.id, 16, 16)) cb(m); }); b.ups.add(ups[i]); if (b.up) ask(b); });
    return { ready: ready(), stop() { B.forEach((b, i) => { b.ups.delete(ups[i]); b.unsub('offen'); }); } };
  }

  /** Gast: Verbindung zu einem Host. Alle Verteiler gleichzeitig, der erste zählt */
  async function dial(id, ms) {
    const B = brokers(), from = rnd(8), k = await pair(), msg = enc.encode(JSON.stringify({ t: 'dial', from, pub: await pubOf(k) }));
    return new Promise((ok, no) => {
      let link = null, busy = false; const ring = () => { if (!busy) B.forEach(b => b.pub('to/' + id, msg)); }, free = keep => { clearTimeout(tm); clearInterval(iv); B.forEach(b => { b.ups.delete(ring); if (b !== keep) b.unsub('to/' + from); }); };
      const got = async (o, b) => {
        if (link) { if (o[0] === 1 && o.length > 37 && o.length < 4000) link.recv(o); return; } const m = json(o); if (busy || !m || m.t !== 'ok' || m.from !== id || !isHex(m.pub, 130, 130)) return; busy = true;
        try { const key = await secret(k, m.pub); if (!b.up) throw fail('lost'); link = Link(b, from, id, key, () => b.unsub('to/' + from)); free(b); ok(link); } catch (e) { busy = false; }
      };
      const tm = setTimeout(() => { if (link) return; busy = true; free(null); no(fail('time')); }, ms || 9000), iv = setInterval(ring, 1800); B.forEach(b => { b.sub('to/' + from, got); b.ups.add(ring); }); ring();
    });
  }

  return { serve, find, dial, get state() { return brokers().map(b => [b.url, b.up]); } };
})();

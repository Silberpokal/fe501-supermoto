/* =====================================================================
   Mit Freunden fahren: die anderen Motorräder im eigenen Spiel
   ---------------------------------------------------------------------
   Jeder rechnet nur seine eigene Fahrphysik und schickt rund 25 Mal pro
   Sekunde seine Lage (60 Byte). Die anderen Bikes laufen hier etwas
   verzögert und weich zwischen zwei Meldungen; der Weg während dieser
   Verzögerung wird vorausgerechnet, damit man wirklich nebeneinander
   fährt. Zwischen den Fahrern gibt es keine Kollision.
   Verkehr, Fussgänger und Kühe bestimmt der Host (js/ride/life.js).
   ===================================================================== */
window.RideFriends = function ({ THREE, H, scene, world, ph, st, fx, audio, camera, room, solid, geoOf, flash }) {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t, PI = Math.PI, wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const LEN = 60, COL = window.Bikes.riders, MAXR = window.Net.MAX - 1, S = ph.S, me = room.id;
  let life = null, live = true, sendT = 0, carT = 0, walkT = 0, lastFrame = performance.now(), losT = 0, listT = 0, back = null;

  // ---------- Lage packen: feste Stellen, begrenzte Zahlenbereiche ----------
  const FL = { crashed: 1, limiter: 2, onRoad: 4, cut: 8, wHold: 16, whe: 32, pause: 64, horn: 128, rear: 256, front: 512, full: 1024 };
  const i16 = v => clamp(Math.round(v) || 0, -32768, 32767), i8 = v => clamp(Math.round(v) || 0, -128, 127), u8 = v => clamp(Math.round(v) || 0, 0, 255);
  function pack(frozen, horn, full) {
    const b = new DataView(new ArrayBuffer(LEN)); let f = 0; const on = (k, v) => { if (v) f |= FL[k]; };
    on('crashed', S.crashed); on('limiter', S.limiter); on('onRoad', S.onRoad); on('cut', S.cutT > 0); on('wHold', S.wHold); on('whe', S.wheelie.on); on('pause', frozen); on('horn', horn); on('rear', S.NR > 1); on('front', S.NF > 1); on('full', full);
    b.setUint8(0, 1); b.setUint8(1, me); b.setUint32(2, room.now()); b.setFloat32(6, S.x); b.setFloat32(10, S.y); b.setFloat32(14, S.z);
    b.setInt16(18, i16(wrap(S.psi) / PI * 32767)); b.setInt16(20, i16(S.phi * 1e4)); b.setInt16(22, i16(S.th * 1e4)); b.setInt16(24, i16(S.gp * 1e4)); b.setInt16(26, i16(S.beta * 1e4)); b.setInt16(28, i16(S.v * 200)); b.setInt16(30, i16(S.vy * 200)); b.setInt16(32, i16(S.yawRate * 5000)); b.setUint16(34, clamp(Math.round(ph.rpm), 0, 15000)); b.setUint16(36, f);
    b.setInt8(38, i8(S.steerVis * 180)); b.setInt8(39, i8(S.cFv * 400)); b.setInt8(40, i8(S.cRv * 400)); b.setInt8(41, i8(S.body * 127)); b.setUint8(42, u8(S.thr * 255)); b.setUint8(43, u8(S.thrUse * 255)); b.setUint8(44, u8(S.bF * 255)); b.setUint8(45, u8(S.bR * 255)); b.setUint8(46, u8(S.bH * 255)); b.setUint8(47, u8(S.clutch * 255)); b.setUint8(48, u8(S.kn * 255)); b.setUint8(49, u8(S.su * 255)); b.setUint8(50, (S.gear & 7) | (S.legOut > 0 ? 8 : S.legOut < 0 ? 16 : 0)); b.setUint8(51, u8(S.airT * 50)); b.setInt8(52, i8(S.ax * 8)); b.setInt8(53, i8((S.wRate || 0) * 60)); b.setInt8(54, i8(S.slipR * 4)); b.setUint8(55, u8(S.slideR * 160)); b.setUint8(56, u8(S.tailN / 40)); b.setUint8(57, u8(S.tailV * 8)); b.setUint8(58, u8(S.crashT * 60)); b.setUint8(59, u8(S.slideF * 160));
    return b.buffer;
  }
  const NUM = ['x', 'y', 'z', 'phi', 'th', 'gp', 'beta', 'v', 'vy', 'yawRate', 'rpm', 'steerVis', 'cFv', 'cRv', 'body', 'thr', 'thrUse', 'bF', 'bR', 'bH', 'clutch', 'kn', 'su', 'airT', 'ax', 'wRate', 'slipR', 'slideR', 'slideF', 'tailN', 'tailV', 'crashT'], BD = world.bounds;
  function unpack(buf) {
    if (buf.byteLength !== LEN) return null; const b = new DataView(buf), x = b.getFloat32(6), y = b.getFloat32(10), z = b.getFloat32(14), f = b.getUint16(36);
    if (!(x > BD.x0 - 50 && x < BD.x1 + 50 && z > BD.z0 - 50 && z < BD.z1 + 50 && y > -200 && y < 1500)) return null;      // auch NaN fällt hier durch
    const g = b.getUint8(50), q = o => b.getUint8(o) / 255;
    return { t: b.getUint32(2), f, x, y, z, psi: b.getInt16(18) / 32767 * PI, phi: clamp(b.getInt16(20) / 1e4, -1.6, 1.6), th: clamp(b.getInt16(22) / 1e4, -2.2, 2.6), gp: clamp(b.getInt16(24) / 1e4, -1, 1), beta: clamp(b.getInt16(26) / 1e4, -1.6, 1.6), v: clamp(b.getInt16(28) / 200, -20, 90), vy: clamp(b.getInt16(30) / 200, -40, 40), yawRate: clamp(b.getInt16(32) / 5000, -4, 4), rpm: Math.min(12000, b.getUint16(34)),
      steerVis: b.getInt8(38) / 180, cFv: b.getInt8(39) / 400, cRv: b.getInt8(40) / 400, body: clamp(b.getInt8(41) / 127, -1, 1), thr: q(42), thrUse: q(43), bF: q(44), bR: q(45), bH: q(46), clutch: q(47), kn: q(48), su: q(49), gear: Math.min(6, g & 7), legOut: g & 8 ? 1 : g & 16 ? -1 : 0, airT: b.getUint8(51) / 50, ax: b.getInt8(52) / 8, wRate: b.getInt8(53) / 60, slipR: b.getInt8(54) / 4, slideR: b.getUint8(55) / 160, tailN: b.getUint8(56) * 40, tailV: b.getUint8(57) / 8, crashT: b.getUint8(58) / 60, slideF: b.getUint8(59) / 160 };
  }

  // ---------- Motorräder: leichter gebaut als das eigene und auf Vorrat, damit beim Dazukommen nichts ruckelt ----------
  const stock = {};
  function make(id) {
    const bike = window.Bikes.get(id), built = bike.build(THREE, H, { detail: 4 }), rig = window.RideRig.build(THREE, built, window.assembleBike(THREE, built), Object.assign({}, bike.ride.rig, { lite: 0.0025 })), sh = []; rig.root.traverse(m => { if (m.name === 'Schatten') sh.push(m); });
    rig.root.visible = false; scene.add(rig.root); return { bike, rig, sh, geo: geoOf(built, bike), tail: ((bike.ride.physics || {}).tail) || [-0.42, 0.86] };
  }
  const grab = id => (stock[id] && stock[id].pop()) || make(id), give = (id, b) => { b.rig.root.visible = false; (stock[id] = stock[id] || []).push(b); };

  // ---------- Mitfahrer ----------
  const R = new Map(), hud = document.querySelector('#hud'), listEl = document.querySelector('#mates');
  const tag = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  function add(m) {
    const b = grab(m.bike), plate = tag('div', 'plate'), dist = tag('span', 'mono'); plate.style.setProperty('--c', COL[m.id]); plate.append(tag('i'), tag('b', '', 'Fahrer ' + (m.id + 1)), dist); hud.append(plate);
    const Q = Object.assign({}, S, { ev: [], wheelie: { on: false, t: 0, d: 0 }, drift: { on: false }, stoppie: { on: false }, x: 0, z: 0, v: 0, rpm: 1800, thrUse: 0, limiter: false, crashed: false }), cg = b.geo.cg.slice();
    const r = { id: m.id, name: 'Fahrer ' + (m.id + 1), bikeId: m.bike, b, plate, dist, buf: [], late: 60, delay: 120, S: Q, cg, on: m.on, stat: m.stat, pause: false, shown: false, seen: -1e9, d: 1e9, dg: 0, skip: 0, spill: { last: {}, acc: 0 }, vis: true, snd: null, sndT: 0, pd: null, was: {} };
    r.ph = { S: Q, get cg() { return cg; }, get rpm() { return Q.rpm; }, get speedKmh() { return Math.abs(Q.v) * 3.6; }, P: ph.P }; R.set(m.id, r); return r;
  }
  function drop(r) { give(r.bikeId, r.b); r.plate.remove(); if (r.snd) r.snd.stop(); r.snd = null; R.delete(r.id); }
  function sync() {
    const ids = new Set(); room.members.forEach(m => {
      if (m.id === me) return; ids.add(m.id); let r = R.get(m.id); if (r && r.bikeId !== m.bike) { drop(r); r = null; } const was = r ? r.on && r.stat === 'fahrt' : false, had = !!r; if (!r) r = add(m); r.on = m.on; r.stat = m.stat; const is = r.on && r.stat === 'fahrt';
      if (!is) r.buf.length = 0; if (st.started && is && !was) flash(r.name, 'fährt mit · ' + r.b.bike.name, true, 1.8); else if (st.started && had && was && !r.on) flash(r.name, 'Verbindung unterbrochen', false, 1.8);
    });
    R.forEach(r => { if (!ids.has(r.id)) { if (st.started) flash(r.name, 'hat die Fahrt verlassen', false, 1.8); drop(r); } }); listT = 0; F.onChange && F.onChange();
  }
  room.on('room', sync);
  room.on('net', (ok, code) => { if (!st.started) return; if (ok) flash('Wieder verbunden', '', true, 1.4); else if (room.role === 'host') flash('Vermittler weg', 'Freunde können gerade nicht dazukommen. Du kannst weiterfahren.', false, 3); else { flash('Host nicht erreichbar', 'Du fährst weiter, die Verbindung wird neu gesucht', false, 3); R.forEach(r => { r.on = false; r.buf.length = 0; }); listT = 0; } });
  room.on('end', (code, text) => { live = false; [...R.values()].forEach(drop); listEl.textContent = ''; if (back) back.terminate(); if (st.started) flash('Ab jetzt alleine', text, false, 4); F.onChange && F.onChange(text); });
  room.on('lage', (id, buf) => {
    const k = new Uint8Array(buf)[0]; if (k >= 16) { if (id === 0 && me !== 0 && life && room.synced) life.apply(buf, room.now()); return; } if (k !== 1) return;
    const from = me === 0 ? id : new Uint8Array(buf)[1], r = R.get(from); if (!r || from === me) return; const q = unpack(buf), now = room.now(); if (!q || !room.synced || Math.abs(now - q.t) > 4000) return;
    const l = r.buf[r.buf.length - 1]; if (l && q.t <= l.t) { if (l.t - q.t > 1500) r.buf.length = 0; else return; }
    const late = clamp(now - q.t, 0, 400); r.late = Math.max(late, r.late - 0.6); if (r.buf.length > 40) r.buf.shift(); r.buf.push(q); r.seen = performance.now();
  });

  // ---------- Lage zum jetzigen Zeitpunkt ----------
  function pose(r, now, dt) {
    const b = r.buf, Q = r.S; if (!b.length) return false; r.delay += (clamp(r.late + 44, 60, 380) - r.delay) * Math.min(1, dt * 1.5); const tr = now - r.delay;
    while (b.length > 2 && b[1].t < tr - 150) b.shift(); let i = b.length - 1; while (i > 0 && b[i].t > tr) i--; const a = b[i], c = b[i + 1] || a; let f = 0;
    if (c !== a && tr > a.t) f = Math.hypot(c.x - a.x, c.z - a.z) > 4 + Math.max(Math.abs(a.v), Math.abs(c.v)) * (c.t - a.t) / 500 ? 0 : (tr - a.t) / (c.t - a.t);      // Sprung (zurückgesetzt): nicht dazwischen durchgleiten
    for (const k of NUM) Q[k] = lerp(a[k], c[k], f); Q.psi = a.psi + wrap(c.psi - a.psi) * f; const n = f > 0.5 ? c : a, fl = n.f; Q.gear = n.gear; Q.legOut = n.legOut;
    r.posed = true; r.pause = !!(fl & FL.pause); r.horn = !!(fl & FL.horn); Q.crashed = !!(fl & FL.crashed); Q.limiter = !!(fl & FL.limiter); Q.onRoad = !!(fl & FL.onRoad); Q.cutT = fl & FL.cut ? 0.05 : 0; Q.wHold = !!(fl & FL.wHold); Q.wheelie.on = !!(fl & FL.whe); Q.NR = fl & FL.rear ? 1500 : 0; Q.NF = fl & FL.front ? (Q.bF > 0.7 ? 2600 : 900) : 0; Q.bRUse = Q.bR; Q.bFUse = Q.bF;
    if (r.pause) { Q.v = Q.thr = Q.thrUse = 0; Q.rpm = 1800; }
    // Vorausrechnen: vom Zeitpunkt der Meldung bis jetzt auf dem Kreisbogen weiter
    const L = r.pause ? 0 : clamp(now - lerp(a.t, c.t, f), 0, 650) / 1000, m = Q.psi - Q.yawRate * L / 2, x0 = Q.x, z0 = Q.z, air = Q.airT > 0.07, G = world.ground; Q.x += Math.cos(m) * Q.v * L; Q.z -= Math.sin(m) * Q.v * L; Q.psi -= Q.yawRate * L;
    const g1 = G(Q.x, Q.z).h; if (air) Q.y = Math.max(Q.y + Q.vy * L - 4.9 * L * L, g1 + 0.6); else Q.y += g1 - G(x0, z0).h;
    const hx = Math.cos(Q.psi), hz = -Math.sin(Q.psi), ge = r.b.geo, xr = ge.rear[0] - ge.cg[0], xf = ge.front[0] - ge.cg[0]; Q.gR = G(Q.x + hx * xr, Q.z + hz * xr).h; Q.gF = G(Q.x + hx * xf, Q.z + hz * xf).h;
    r.dg += (clamp(Math.atan2(Q.gF - Q.gR, xf - xr) - Q.gp, -0.3, 0.3) - r.dg) * Math.min(1, dt * 12); Q.gp += r.dg; if (!air) Q.th += r.dg;
    Q.wR = (Q.v + Q.slipR) / ge.rR; Q.wF = Q.v / ge.rF; Q.we = Q.rpm * PI / 30; Q.aR += Q.wR * dt; Q.aF += Q.wF * dt; Q.chain += Q.wR * (ge.sprocket || 0.1264) * dt;
    const s3 = t => t * t * (3 - 2 * t), pY = Q.crashed ? 0 : 0.07 * s3(Q.kn) + 0.15 * s3(Q.su); r.cg[0] = ge.cg[0] + (Q.crashed ? 0 : Q.body * 0.085); r.cg[1] = ge.cg[1] - (Q.crashed ? 0 : Math.abs(Q.body) * 0.035) + pY;
    if (Q.tailN > 0) { const dx = ge.rear[0] + r.b.tail[0] - r.cg[0], dy = r.b.tail[1] - r.cg[1], q = dx * Math.cos(Q.th) - dy * Math.sin(Q.th); Q.tailP = [Q.x + hx * q, Q.gR, Q.z + hz * q]; } else Q.tailP = null;
    return true;
  }

  // ---------- Ton: der Motor des anderen, mit Abstand, Richtung und Doppler ----------
  function sound(r, dt, muted) {
    if (!r.posed) return;                                                                     // noch keine Lage angekommen
    const Q = r.S, L = F.ear, d = Math.max(1.5, Math.hypot(Q.x - L.x, Q.z - L.z)), side = clamp(((Q.x - L.x) * L.rx + (Q.z - L.z) * L.rz) / Math.max(3, d), -0.92, 0.92), cl = r.pd === null ? 0 : clamp((r.pd - d) / Math.max(dt, 1e-3), -60, 60); r.pd = d; r.cl = (r.cl || 0) + (cl - (r.cl || 0)) * Math.min(1, dt * 6);
    if (!r.snd && audio.modeled && performance.now() > r.sndT) { r.sndT = performance.now() + 5000; r.snd = { update() {}, stop() { this.off = true; } }; const hold = r.snd; audio.remote(r.b.bike.ride.audio).then(h => { if (!h) { if (r.snd === hold) r.snd = null; } else if (hold.off || r.snd !== hold) h.stop(); else r.snd = h; }).catch(e => { console.warn('Motorton Mitfahrer:', e); }); }
    const quiet = muted || !r.shown; if (r.snd) r.snd.update(Q, { d, side, cl: r.cl, mute: quiet || r.pause, tunnel: F.tunnel });
    if (!quiet) {
      const v = Math.min(1, 9 / (d + 5)); if (Q.crashed && !r.was.crashed) { audio.sfx('thud', { v: 0.45 * v }); fx.land(Q, 0.6); } if (r.horn && !r.was.horn && d < 220) audio.sfx('horn', { v: 0.3 * v, pan: side });
      if (!(Q.airT > 0) && r.was.air > 0.22) audio.sfx('thud', { v: 0.25 * v });
    }
    r.was.crashed = Q.crashed; r.was.horn = r.horn; r.was.air = Q.airT;
  }

  // ---------- Namensschild: gleiche Verzerrung wie das Bild ----------
  const pv = new THREE.Vector3(), pc = new THREE.Vector3();
  function clear(r) { const Q = r.S, c = camera.position, y1 = Q.y + 0.9, d = Math.hypot(Q.x - c.x, Q.z - c.z), n = Math.min(44, Math.ceil(d / 1.6)); for (let i = 2; i < n - 1; i++) { const t = i / n, x = lerp(c.x, Q.x, t), y = lerp(c.y, y1, t), z = lerp(c.z, Q.z, t); if (world.cover(x, z).tunnel > 0.4) continue; const h = world.terrainH(x, z); if (h > y + 0.3 || (y < h + 6 && solid(x, z))) return false; } return true; }
  function plates(fish) {
    const los = performance.now() > losT; if (los) losT = performance.now() + 220; const W = innerWidth, Hh = innerHeight, asp = W / Hh, RR = Math.hypot(asp, 1), tan = Math.tan(camera.fov * PI / 360), half = Math.atan(tan * RR), put = [];
    [...R.values()].sort((a, b) => a.d - b.d).forEach(r => {
      const Q = r.S; r.d = Math.hypot(Q.x - camera.position.x, Q.z - camera.position.z); let o = r.shown && r.d > 3 && r.d < 420 ? 1 : 0;
      if (o) { if (los) r.vis = clear(r); if (!r.vis) o = 0; }
      if (o) {
        pv.set(Q.x, (Q.crashed ? Q.gR + 1.1 : Q.y + 1.12 + 0.5 * Q.su + 0.15 * Q.kn), Q.z); pc.copy(pv).applyMatrix4(camera.matrixWorldInverse); if (pc.z > -0.5) o = 0; else {
          pv.project(camera); let px = pv.x * asp, py = pv.y; const rs = Math.hypot(px, py) / RR; if (rs > 1e-4) { let lo = 0, hi = 1.3; for (let i = 0; i < 14; i++) { const q = (lo + hi) / 2, s = q * half < 1.5 ? lerp(q, Math.tan(q * half) / (tan * RR), fish) : 9; if (s < rs) lo = q; else hi = q; } px *= lo / rs; py *= lo / rs; }
          let X = (px / asp * 0.5 + 0.5) * W, Y = (0.5 - py * 0.5) * Hh; const k = clamp(1.05 - r.d / 500, 0.8, 1), w = 74 * k, h = 30 * k, hit = b => X + w > b.left && X - w < b.right && Y > b.top && Y - h < b.bottom;
          for (const b of st.panes) if (hit(b)) { const l = b.left - w - 6, q = b.right + w + 6, n = X - l < q - X ? l : q; if (Math.abs(n - X) < 80) X = n; }   // neben die Anzeige rücken statt verschwinden
          for (const b of put) if (hit(b)) Y = b.top - 3;                                     // zwei Schilder übereinander stapeln
          if (X < -80 || X > W + 80 || Y < 0 || Y > Hh || st.panes.some(hit)) o = 0; else put.push({ left: X - w, right: X + w, top: Y - h, bottom: Y });
          if (o) r.plate.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) translate(-50%, -100%) scale(${k})`;
        }
      }
      r.plate.style.opacity = o ? clamp(1.4 - r.d / 380, 0.55, 1) : 0; if (o) { const t = r.pause ? 'Pause' : Math.round(r.d) + ' m'; if (r.dist.textContent !== t) r.dist.textContent = t; }
    });
    if (performance.now() > listT) { listT = performance.now() + 500; listEl.textContent = ''; R.forEach(r => { const d = tag('div'), i = tag('i'); i.style.background = COL[r.id]; d.append(i, tag('b', '', r.name), tag('span', '', word(r))); listEl.append(d); }); }
  }
  const word = r => !r.on ? 'getrennt' : r.stat !== 'fahrt' ? 'lädt' : r.pause ? 'Pause' : !r.shown ? '…' : r.S.crashed ? 'gestürzt' : r.d < 1000 ? Math.round(r.d) + ' m' : (r.d / 1000).toFixed(1) + ' km';

  const F = {
    max: MAXR, ear: { x: S.x, z: S.z, rx: 0, rz: 1 }, tunnel: 0, onChange: null, room,
    get live() { return live; }, get riders() { return [...R.values()]; }, word,
    /** Beim Laden: Bikes aller Bekannten und von jedem Modell eines auf Vorrat bauen */
    async prepare(tick) { const need = room.members.filter(m => m.id !== me).map(m => m.bike); window.Bikes.list.forEach(b => { if (!need.includes(b.id)) need.push(b.id); }); for (const id of need) { give(id, make(id)); await tick(); } sync(); },
    /** Alle Vorratsbikes einmal zeichnen lassen, damit Texturen und Shader schon auf der Grafikkarte liegen */
    warm(on) { Object.values(stock).flat().concat([...R.values()].map(r => r.b)).forEach((b, i) => { b.rig.root.visible = on; if (on) { const s = Object.assign({}, S, { x: S.x + Math.sin(S.psi) * (3 + i), z: S.z + Math.cos(S.psi) * (3 + i), ev: [] }); b.rig.update({ S: s, cg: b.geo.cg }, 1 / 60); } }); },
    setLife(l) { life = l; },
    /** Seitlich und hintereinander versetzt aufstellen */
    grid(sp) { const lat = me % 2 ? -1.3 : 0.7, bk = me > 1 ? 3.6 : 0; return { x: sp.x + Math.sin(sp.heading) * lat - Math.cos(sp.heading) * bk, z: sp.z + Math.cos(sp.heading) * lat + Math.sin(sp.heading) * bk, heading: sp.heading }; },
    /** Für die Verkehrslogik: wer gerade fährt, gemeinsame Uhr, wer bestimmt */
    world(active) { if (!live) return undefined; const t = performance.now(), who = active ? [S] : []; R.forEach(r => { if (r.shown && !r.pause && t - r.seen < 1500) who.push(r.S); }); return { who, T: room.now() / 1000, guest: me !== 0 }; },
    /** Pro Bild: eigene Lage senden, fremde nachführen. show = false: Clip läuft, die Bikes gehören der Wiedergabe */
    step(dt, { frozen, horn, full, show = true, muted }) {
      if (!live) return; lastFrame = performance.now(); const now = room.now();
      if (st.started && room.synced) {
        sendT += dt; if (sendT >= (frozen ? 0.2 : 0.039)) { sendT = frozen ? 0 : Math.min(sendT - 0.039, 0.02); room.cast(pack(frozen, horn, full)); }
      }
      if (me === 0 && life) { carT += dt; walkT += dt; if (carT > 0.1) { carT = 0; room.cast(life.packCars(now)); } if (walkT > 0.35) { walkT = 0; room.cast(life.packWalk(now)); } }
      R.forEach(r => {
        const fresh = performance.now() - r.seen < 6000, ok = r.on && r.stat === 'fahrt' && fresh && pose(r, now, dt); r.shown = ok; if (!show) { sound(r, dt, true); return; } const Q = r.S; r.b.rig.root.visible = ok; if (!ok) { sound(r, dt, true); return; }
        const d = Math.hypot(Q.x - camera.position.x, Q.z - camera.position.z); r.b.rig.root.visible = d < 900; r.skip += dt; if (d < 130 || r.skip > 0.045) { r.b.rig.update(r.ph, r.skip); r.skip = 0; } r.b.sh.forEach(m => { m.castShadow = d < 46; });
        if (d < 110 && !r.pause && !Q.crashed) fx.emit(dt, Q, r.spill); sound(r, dt, muted);
      });
    },
    plates,
    /** Punkte auf der Minimap; wer weiter weg ist, sitzt am Rand */
    map(c, W, k, al) { const cx = W / 2, cy = W * 0.62; R.forEach(r => { if (!r.shown) return; const dx = (r.S.x - S.x) * k, dz = (r.S.z - S.z) * k; let x = cx + dx * Math.cos(al) - dz * Math.sin(al), y = cy + dx * Math.sin(al) + dz * Math.cos(al); const l = Math.hypot(x - cx, y - W / 2), m = W / 2 - 15, far = l > m; if (far) { x = cx + (x - cx) * m / l; y = W / 2 + (y - W / 2) * m / l; } c.beginPath(); c.arc(x, y, far ? 7 : 10, 0, 7); c.fillStyle = COL[r.id]; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(10,10,11,.85)'; c.stroke(); }); },
    /** Schärfe: wer etwa gleich schnell mitfährt, verwischt nicht mit der Strasse */
    blur(U) { let i = 0; const c = camera.position, put = (Q) => { if (i >= MAXR) return; const vx = Math.cos(Q.psi) * Q.v - Math.cos(S.psi) * S.v, vz = Math.sin(S.psi) * S.v - Math.sin(Q.psi) * Q.v, rel = Math.hypot(vx, vz), t = clamp((rel - 7) / 16, 0, 1), sl = (Q.gF - Q.gR) / 1.48, n = Math.hypot(1, sl), hx = Math.cos(Q.psi), hz = -Math.sin(Q.psi), bx = Q.x - c.x, bz = Q.z - c.z, gy = (Q.gF + Q.gR) / 2 - c.y; U.uB2.value[i].set(bx, Q.y - c.y, bz, 1.4 + 0.45 * Q.su + 0.2 * Q.kn); const g = U.uG2.value[i]; g.set(-hx * sl / n, 1 / n, -hz * sl / n, 0); g.w = -(g.x * bx + g.y * gy + g.z * bz); U.uK2.value[i] = 1 - t * t * (3 - 2 * t); i++; }; R.forEach(r => { if (r.shown && r.d < 120) put(r.S); }); for (; i < MAXR; i++) U.uK2.value[i] = 0; },
    /** Clips: Lage je Platz für die Aufzeichnung, und zurück in die Wiedergabe */
    rec(i) { const id = i < me ? i : i + 1, r = R.get(id); return r && r.shown ? r : null; },
    play(list, dt) { for (let i = 0; i < MAXR; i++) { const r = R.get(i < me ? i : i + 1), f = list && list[i]; if (!r) continue; r.b.rig.root.visible = !!f; r.plate.style.opacity = 0; if (f) { r.b.rig.update(f, dt); r.b.sh.forEach(m => { m.castShadow = true; }); } } },
    /** Nächster Mitfahrer, zu dem man springen kann */
    nearest() { let b = null; R.forEach(r => { if (r.shown && (!b || r.d < b.d)) b = r; }); return b; },
    /** Im Hintergrund hält der Browser die Bilder an. Ein Helfer tickt weiter, damit Verkehr und Meldungen für die anderen weiterlaufen */
    background(fn) { try { const w = back = new Worker(URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 50)'], { type: 'text/javascript' }))); let t = performance.now(); w.onmessage = () => { const n = performance.now(), dt = Math.min(0.25, (n - t) / 1000); t = n; if (live && n - lastFrame > 200) { const q = lastFrame; fn(dt); lastFrame = q; } }; } catch (e) { /* ohne Helfer steht die Welt im Hintergrund still */ } },
    leave() { live = false; if (back) back.terminate(); room.leave(); }
  };
  return F;
};

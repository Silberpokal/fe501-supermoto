/* =====================================================================
   "Full Send": alles, was aus Fahren einen GoPro-Clip macht
   ---------------------------------------------------------------------
   RideTricks  Combo-Wertung, SEND-Anzeige, Aufträge
   RideFX      Reifenrauch, Staub, Funken, Bremsspuren
   RideClips   Fahrt laufend mitschneiden, beste Stellen als Clip
               wiedergeben (Schnitte, Zeitlupe) und als Video speichern
   ===================================================================== */
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const D = 180 / Math.PI;
  const num = v => Math.round(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '’');

  // ===================================================================
  window.RideTricks = function ({ world, life, on }) {
    const T = { score: 0, best: 0, send: 0, full: 0, near: 0, combo: null, goal: null, done: 0, leanT: 0, balT: 0, kneeD: 0, standD: 0 };
    try { T.best = +localStorage.getItem('fe501.best') || 0; } catch (e) { /* privat */ }
    const NAMES = { wheelie: 'Wheelie', drift: 'Drift', air: 'Airtime', stoppie: 'Stoppie', tail: 'Heck schleift', rail: 'Angeschrammt', near: 'Knapp', lean: 'Knie am Boden', speed: 'Vollgas', knee: 'Knee Knock', stand: 'Stand-Up' };
    const seen = new WeakMap(), cover = { g: -1, t: -1 };

    // ---------- Aufträge: immer genau einer, danach kommt der nächste ----------
    const g = (id, text, pts, test) => ({ id, text, pts, test });
    const easy = [
      g('w20', '20 m Wheelie', 500, (S, x) => S.wheelie.on && S.wheelie.d >= 20 && [S.wheelie.d, 20]),
      g('d12', 'Hinterrad quer: 12 m Drift', 700, (S) => S.drift.on && S.drift.d >= 12),
      g('hop', 'Über eine Kuppe springen', 700, (S) => S.airT > 0.35)
    ];
    const more = [
      g('w80', '80 m Wheelie am Stück', 2500, S => S.wheelie.on && S.wheelie.d >= 80),
      g('w200', '200 m Wheelie am Stück', 6000, S => S.wheelie.on && S.wheelie.d >= 200),
      g('bal', '3 Sekunden am Kipppunkt halten', 3000, (S, x) => x.balT > 3),
      g('tail', 'Heck über den Asphalt schleifen', 3000, S => S.tailN > 200 && S.tailV > 4),
      g('knee', '40 m Knee-Knock-Wheelie', 3000, (S, x) => x.kneeD > 40),
      g('stand', '40 m Stand-Up-Wheelie', 5000, (S, x) => x.standD > 40),
      g('sttail', 'Heck schleifen im Stand-Up', 7000, S => S.su > 0.9 && S.tailN > 200 && S.tailV > 4),
      g('d40', '40 m Drift am Stück', 3000, S => S.drift.on && S.drift.d >= 40),
      g('air', '0,9 Sekunden Luft', 2500, S => S.airT > 0.9),
      g('st', '10 m Stoppie', 1800, S => S.stoppie.on && S.stoppie.d >= 10),
      g('v', '150 km/h', 1500, S => S.v > 150 / 3.6),
      g('near', '3 × knapp am Verkehr vorbei in einer Combo', 3500, (S, x) => x.combo && x.combo.cnt.near >= 3),
      g('gal', 'Wheelie durch die ganze Galerie', 5000, (S, x) => x.passed === 'gallery'),
      g('tun', 'Wheelie durch den Tunnel', 6000, (S, x) => x.passed === 'tunnel'),
      g('lean', '2 Sekunden Knie am Boden', 1500, (S, x) => x.leanT > 2),
      g('x5', 'Combo mit 5 verschiedenen Tricks', 4000, (S, x) => x.combo && x.combo.list.length >= 5)
    ];
    const ohne = new Set((world.map && world.map.ohne) || []), da = l => l.filter(q => !ohne.has(q.id));           // Aufträge, die es auf dieser Karte nicht gibt, fallen weg
    let queue = da(easy).concat(da(more).sort(() => Math.random() - 0.5));
    const nextGoal = () => { if (!queue.length) queue = da(more).sort(() => Math.random() - 0.5); T.goal = queue.shift(); on.goal(T.goal, T.done); };

    const gain = (kind, pts, label) => {
      let c = T.combo; if (!c) c = T.combo = { base: 0, list: [], cnt: {}, t: 0, grace: 0, peak: 0, peakRate: 0, label: '' };
      if (!c.list.includes(kind)) { c.list.push(kind); on.chain && on.chain(kind, c.list.length); }
      c.base += pts; c.grace = 2.5; c.label = label || NAMES[kind]; c.kind = kind; return c;
    };
    const mult = () => T.combo ? Math.min(9, T.combo.list.length) * (T.full > 0 ? 2 : 1) : 1;

    T.update = (dt, S, now) => {
      const v = Math.abs(S.v), a = S.th - S.gp, W = S.wheelie, rate = {};
      if (S.crashed) { if (T.combo) { on.lost(T.combo.base * mult()); T.combo = null; } T.send = Math.max(0, T.send - dt * 40); T.full = 0; S.boost = 1; T.leanT = T.balT = T.kneeD = T.standD = 0; return; }
      // Dauer-Tricks geben Punkte pro Sekunde
      if (W.on && W.t > 0.35) rate.wheelie = v * (5 + 9 * sstep(0.35, 0.68, a)) + 20;
      if (S.tailN > 200 && S.tailV > 2) rate.tail = 260 + v * 14;
      // Posen: im Wheelie richtig wertvoll, sonst gibt nur das Stehen auf dem Sattel etwas
      const wh = W.on && W.t > 0.35, kn = S.kn > 0.9, su = S.su > 0.9; T.kneeD = wh && kn ? T.kneeD + v * dt : 0; T.standD = wh && su ? T.standD + v * dt : 0;
      if (kn && wh) rate.knee = v * 7 + 40; if (su && (wh || v > 5)) rate.stand = wh ? v * 14 + 90 : v * 2 + 15;
      if (S.drift.on && S.drift.t > 0.18) rate.drift = v * (8 + 14 * Math.abs(S.beta)) + 30;
      if (S.airT > 0.24) rate.air = 700 + 900 * Math.abs(S.beta);
      if (S.stoppie.on && S.stoppie.t > 0.25) rate.stoppie = v * 13 + 60;
      if (S.scrape > 0.2) rate.rail = 60 + v * 4;
      const lean = Math.abs(S.phi) * D; T.leanT = lean > 46 && v > 9 ? T.leanT + dt : 0; if (T.leanT > 0.4) rate.lean = v * 4;
      if (v > 36) rate.speed = v * 2.2;
      T.balT = W.on && Math.abs(a - (S.bpN || 0.67)) < 0.12 ? T.balT + dt : 0;
      const main = ['tail', 'air', wh ? 'stand' : '', 'knee', 'wheelie', 'stoppie', 'drift', 'rail', 'lean', 'speed', 'stand'].find(k => rate[k]);
      let sum = 0; for (const k in rate) { sum += rate[k]; gain(k, rate[k] * dt); }
      if (main) { const c = T.combo; c.kind = main; c.label = main === 'tail' && (su || kn) ? (su ? 'Stand-Up' : 'Knee Knock') + ' · Heck schleift' : (main === 'stand' || main === 'knee') && wh ? NAMES[main] + ' Wheelie' : NAMES[main]; if (sum > c.peakRate) { c.peakRate = sum; c.peak = now; }
        c.detail = main === 'wheelie' || main === 'tail' || ((main === 'stand' || main === 'knee') && wh) ? `${W.d.toFixed(0)} m · ${Math.round(a * D)}°` : main === 'drift' ? `${S.drift.d.toFixed(0)} m · ${Math.round(Math.abs(S.beta) * D)}°` : main === 'air' ? `${S.airT.toFixed(1)} s` : main === 'stoppie' ? `${S.stoppie.d.toFixed(0)} m` : main === 'lean' ? `${Math.round(lean)}°` : `${Math.round(v * 3.6)} km/h`; }
      // Knapp vorbei
      if (v > 9 && life.vehicles) for (const o of life.vehicles) {
        const dx = S.x - o.x, dz = S.z - o.z; if (dx * dx + dz * dz > 60) continue;
        const la = Math.abs(dx * o.fx + dz * o.fz), lt = Math.abs(-dx * o.fz + dz * o.fx), rel = Math.hypot(Math.cos(S.psi) * S.v - o.fx * o.v, -Math.sin(S.psi) * S.v - o.fz * o.v);
        if (la < o.hl + 0.4 && lt < o.hw + 1.25 && rel > 7 && now - (seen.get(o) || -9) > 4) { seen.set(o, now); const close = clamp(1 - (lt - o.hw - 0.2) / 1.05, 0, 1), c = gain('near', 350 + rel * 14 + close * 500, close > 0.6 ? 'Haarscharf' : 'Knapp vorbei'); c.cnt.near = (c.cnt.near || 0) + 1; c.detail = `${Math.max(0, lt - o.hw).toFixed(1)} m`; if (c.peakRate < 900 + 900 * close) { c.peakRate = 900 + 900 * close; c.peak = now; } T.send += 5; on.near(close, S, o); }
      }
      // Durchfahrten im Wheelie
      T.passed = null; const cv = world.cover(S.x, S.z), i = cv.i, trk = world.trk;
      [['g', trk.gallery, 'gallery'], ['t', trk.tunnel, 'tunnel']].forEach(([k, r, n]) => { const inside = i >= r.i0 && i <= r.i1; if (inside && W.on) { if (cover[k] < 0) cover[k] = Math.min(i - r.i0, r.i1 - i) < 14 ? i : -2; } else if (!inside) { if (cover[k] >= 0 && W.on && Math.abs(i - cover[k]) > (r.i1 - r.i0) * 0.75) T.passed = n; cover[k] = -1; } else cover[k] = -2; });
      // SEND-Anzeige
      if (sum) T.send += sum * dt / 62; else if (T.full <= 0) T.send = Math.max(0, T.send - dt * 2.2);
      if (T.full > 0) { T.full -= dt; T.send = Math.max(0, T.full / 12 * 100); if (T.full <= 0) { T.send = 0; on.full(false); } }
      else if (T.send >= 100) { T.full = 12; on.full(true); }
      T.send = clamp(T.send, 0, 100); S.boost = T.full > 0 ? 1.24 : 1;
      // Combo läuft aus -> gutschreiben
      const c = T.combo;
      if (c) { c.t += dt; if (!sum) c.grace -= dt; if (c.grace <= 0) { const m = mult(), p = Math.round(c.base * m / 10) * 10; T.combo = null; T.score += p; const rec = p > T.best; if (rec) { T.best = p; try { localStorage.setItem('fe501.best', p); } catch (e) { /* privat */ } } if (p >= 300) on.bank(p, c, m, rec, now); } }
      if (T.goal && T.goal.test(S, T)) { const q = T.goal; T.goal = null; T.done++; T.score += q.pts; T.send = Math.min(100, T.send + 18); on.goalDone(q); T.nextIn = 2.6; }
      if (!T.goal) { T.nextIn = (T.nextIn === undefined ? 5 : T.nextIn) - dt; if (T.nextIn <= 0) nextGoal(); }
    };
    T.mult = mult; T.num = num; T.names = NAMES;
    return T;
  };

  // ===================================================================
  window.RideFX = function (THREE, scene, world) {
    // ---------- Rauch und Staub: weiche Punktwolken ----------
    const N = 520, pos = new Float32Array(N * 3), dat = new Float32Array(N * 4), col = new Float32Array(N * 3), vel = new Float32Array(N * 3), life = new Float32Array(N), max = new Float32Array(N).fill(1), s0 = new Float32Array(N), s1 = new Float32Array(N), a0 = new Float32Array(N), grav = new Float32Array(N); let k = 0;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('dat', new THREE.BufferAttribute(dat, 4)); g.setAttribute('col', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uH: { value: 900 }, uL: { value: 1 } },
      vertexShader: 'attribute vec4 dat; attribute vec3 col; uniform float uH; varying vec4 vD; varying vec3 vC; void main(){ vD = dat; vC = col; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = min(900.0, dat.x * uH * projectionMatrix[1][1] / max(0.2, -p.z)); vD.w = smoothstep(0.5, 2.6, -p.z); }',
      fragmentShader: 'varying vec4 vD; varying vec3 vC; uniform float uL; float h(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); } void main(){ vec2 q = gl_PointCoord - 0.5; float r = length(q) * 2.0; float w = n(q * 5.0 + vD.z * 17.0) * 0.6 + n(q * 11.0 - vD.z * 9.0) * 0.4; float a = smoothstep(1.0, 0.15, r + (w - 0.5) * 0.55) * vD.y * vD.w; if (a < 0.004) discard; gl_FragColor = vec4(vC * uL * (0.8 + 0.4 * w - q.y * 0.35), a); }' });
    const pts = new THREE.Points(g, mat); pts.frustumCulled = false; pts.renderOrder = 5; scene.add(pts);
    const puff = (x, y, z, vx, vy, vz, L, from, to, alpha, c, gr = 0) => { const i = k++ % N; pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z; vel[i * 3] = vx; vel[i * 3 + 1] = vy; vel[i * 3 + 2] = vz; life[i] = max[i] = L; s0[i] = from; s1[i] = to; a0[i] = alpha; grav[i] = gr; col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; dat[i * 4 + 2] = Math.random(); };
    // ---------- Bremsspuren ----------
    const M = 1400, mp = new Float32Array(M * 12), ma = new Float32Array(M * 4), mi = new Uint32Array(M * 6); for (let i = 0; i < M; i++) mi.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    const mg = new THREE.BufferGeometry(); mg.setAttribute('position', new THREE.BufferAttribute(mp, 3)); mg.setAttribute('al', new THREE.BufferAttribute(ma, 1)); mg.setIndex(new THREE.BufferAttribute(mi, 1));
    const marks = new THREE.Mesh(mg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, side: THREE.DoubleSide, vertexShader: 'attribute float al; varying float vA; void main(){ vA = al; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying float vA; void main(){ gl_FragColor = vec4(0.012, 0.012, 0.014, vA); }' })); marks.frustumCulled = false; marks.renderOrder = 1; scene.add(marks); let mk = 0;
    const last = { R: null, F: null };                                    // wo die eigene Spur aufhörte; jedes weitere Bike hat seine eigene
    const trail = (last, key, x, y, z, a, w) => { const p = last[key]; if (a < 0.05) { last[key] = null; return; } if (p) { const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz); if (l < 0.12) return; if (l < 3) { const nx = -dz / l * w, nz = dx / l * w, i = mk++ % M; if (p.nx === undefined) { p.nx = nx; p.nz = nz; } mp.set([p.x - p.nx, p.y, p.z - p.nz, p.x + p.nx, p.y, p.z + p.nz, x - nx, y, z - nz, x + nx, y, z + nz], i * 12); ma.set([p.a, p.a, a, a], i * 4); mg.attributes.position.needsUpdate = mg.attributes.al.needsUpdate = true; last[key] = { x, y, z, a, nx, nz }; return; } } last[key] = { x, y, z, a }; };
    // ---------- Funken ----------
    const Q = 240, sp = new Float32Array(Q * 6), sv = new Float32Array(Q * 3), sl = new Float32Array(Q), sx = new Float32Array(Q * 3); let q = 0;
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); const sm = new THREE.LineBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }); sm.color.setRGB(6, 2.9, 0.9);
    const spark = new THREE.LineSegments(sg, sm); spark.frustumCulled = false; scene.add(spark);
    const sparks = (n, x, y, z, vx, vy, vz, spread) => { for (let j = 0; j < n; j++) { const i = q++ % Q; sl[i] = 0.18 + Math.random() * 0.4; sx[i * 3] = x; sx[i * 3 + 1] = y; sx[i * 3 + 2] = z; sv[i * 3] = vx * (0.45 + Math.random() * 0.6) + (Math.random() - 0.5) * spread; sv[i * 3 + 1] = vy + Math.random() * spread * 0.7; sv[i * 3 + 2] = vz * (0.45 + Math.random() * 0.6) + (Math.random() - 0.5) * spread; } };

    const OWN = { last, acc: 0 };
    const SMOKE = [0.86, 0.87, 0.9], DUST = [0.56, 0.46, 0.33], CLOD = [0.13, 0.10, 0.06];
    /** src: Merkzettel je Motorrad ({ last: {}, acc: 0 }), ohne Angabe das eigene */
    function emit(dt, S, src = OWN) {
      const hx = Math.cos(S.psi - S.beta), hz = -Math.sin(S.psi - S.beta), v = Math.abs(S.v), rx = S.x - hx * 0.64, rz = S.z - hz * 0.64, gy = S.gR, onR = S.NR > 30, fx = S.x + hx * 0.84, fz = S.z + hz * 0.84;
      const slide = clamp((Math.abs(S.beta) - 0.1) * 2.4, 0, 1) * sstep(3, 9, v), spin = clamp((Math.abs(S.slipR) - 1.6) / 6, 0, 1), sm2 = onR ? Math.max(slide, spin) : 0; src.acc += dt * 60;
      while (src.acc > 1) {
        src.acc -= 1; const sd = () => (Math.random() - 0.5);
        if (S.onRoad) { if (sm2 > 0.12 && Math.random() < 0.35 + sm2) puff(rx + sd() * 0.15, gy + 0.08, rz + sd() * 0.15, hx * v * 0.22 + sd() * 1.2, 0.5 + Math.random() * 0.8, hz * v * 0.22 + sd() * 1.2, 0.6 + Math.random() * 0.8, 0.16, 0.7 + sm2 * 1.0, 0.06 + sm2 * 0.15, SMOKE); }
        else if (onR && v > 2.5) {
          if (Math.random() < 0.25 + v / 40 + sm2) puff(rx + sd() * 0.2, gy + 0.1, rz + sd() * 0.2, hx * v * 0.12 + sd() * 1.6, 0.6 + Math.random(), hz * v * 0.12 + sd() * 1.6, 0.9 + Math.random() * 0.9, 0.2, 1.3 + sm2 * 0.6, 0.08 + 0.17 * Math.max(S.thrUse * 0.6, sm2), DUST);
          if (Math.random() < S.thrUse * 0.9 + sm2) puff(rx, gy + 0.1, rz, -hx * (2 + Math.random() * 5) + hx * v * 0.5 + sd() * 3, 2 + Math.random() * 3.4, -hz * (2 + Math.random() * 5) + hz * v * 0.5 + sd() * 3, 0.7, 0.05 + Math.random() * 0.05, 0.05, 0.95, CLOD, 9.8);
        }
      }
      trail(src.last, 'R', rx, gy + 0.02, rz, S.onRoad && onR ? Math.min(0.62, sm2 * 0.7 + (S.bRUse > 0.5 && v > 3 && Math.abs(S.wR) < 2 ? 0.4 : 0)) : 0, 0.07);
      trail(src.last, 'F', fx, S.gF + 0.02, fz, S.onRoad && S.NF > 2200 && S.bFUse > 0.7 && v > 4 ? 0.2 : 0, 0.05);
      if (S.tailN > 300 && S.tailV > 1.5 && S.tailP) sparks(Math.min(9, Math.ceil(S.tailV * 0.5 * (S.onRoad ? 1 : 0.15))), S.tailP[0], S.tailP[1] + 0.02, S.tailP[2], hx * S.v, 0.6, hz * S.v, 2.4);
      if (S.scrape > 0.15) { const sX = -hz * S.scrapeSide, sZ = hx * S.scrapeSide; sparks(4, S.x + sX * 0.42 + hx * 0.7, S.gR + 0.65, S.z + sZ * 0.42 + hz * 0.7, hx * S.v, 0.8, hz * S.v, 3); }
      const lean = Math.abs(S.phi); if (lean > 0.86 && v > 8 && S.NR > 1 && S.onRoad && Math.random() < 0.5) { const s = Math.sign(S.phi); sparks(2, S.x - hz * 0.36 * s, S.gR + 0.03, S.z + hx * 0.36 * s, hx * S.v, 0.3, hz * S.v, 1.4); }
    }
    return {
      emit, land(S, k2) { for (let j = 0; j < 8 + k2 * 12; j++) { const a = Math.random() * 6.3; puff(S.x + Math.cos(a) * 0.4, S.gR + 0.1, S.z + Math.sin(a) * 0.4, Math.cos(a) * 2.2 + Math.cos(S.psi) * S.v * 0.35, 0.4, Math.sin(a) * 2.2 - Math.sin(S.psi) * S.v * 0.35, 0.8, 0.3, 1.5 + k2, 0.12 + k2 * 0.16, S.onRoad ? SMOKE : DUST); } },
      sparks,
      light(l, h) { mat.uniforms.uL.value = l; mat.uniforms.uH.value = h; },
      step(dt) {
        for (let i = 0; i < N; i++) { if (life[i] <= 0) { dat[i * 4 + 1] = 0; dat[i * 4] = 0; continue; } life[i] -= dt; const t = 1 - life[i] / max[i], dr = grav[i] ? 1 : 1 - Math.min(1, dt * 2.2); vel[i * 3] *= dr; vel[i * 3 + 1] = vel[i * 3 + 1] * dr - grav[i] * dt; vel[i * 3 + 2] *= dr; pos[i * 3] += vel[i * 3] * dt; pos[i * 3 + 1] += vel[i * 3 + 1] * dt; pos[i * 3 + 2] += vel[i * 3 + 2] * dt; dat[i * 4] = lerp(s0[i], s1[i], Math.sqrt(t)); dat[i * 4 + 1] = a0[i] * (1 - t) * Math.min(1, t * 12 + 0.2); }
        g.attributes.position.needsUpdate = g.attributes.dat.needsUpdate = g.attributes.col.needsUpdate = true;
        for (let i = 0; i < Q; i++) { const o = i * 3, p = i * 6; if (sl[i] <= 0) { sp.fill(-9999, p, p + 6); continue; } sl[i] -= dt; sv[o + 1] -= 9.81 * dt; for (let j = 0; j < 3; j++) { sx[o + j] += sv[o + j] * dt; sp[p + j] = sx[o + j]; sp[p + 3 + j] = sx[o + j] - sv[o + j] * 0.022; } }
        sg.attributes.position.needsUpdate = true;
      }
    };
  };

  // ===================================================================
  window.RideClips = function ({ THREE, ph, life, world, mates }) {
    const F = ['x', 'y', 'z', 'psi', 'beta', 'phi', 'th', 'gR', 'gF', 'gp', 'steerVis', 'cFv', 'cRv', 'aF', 'aR', 'chain', 'bF', 'bFUse', 'bR', 'bRUse', 'clutch', 'body', 'v', 'vy', 'thr', 'thrUse', 'we', 'slideR', 'slideF', 'slipR', 'tailN', 'tailV', 'NR', 'NF', 'airT', 'ax', 'scrape', 'scrapeSide', 'wR', 'mu', 'kn', 'su', 'bH'];
    const STEP = ['legOut', 'gear', 'limiter', 'cutT', 'onRoad'];
    const V = life.vehicles, nv = V.length, nF = F.length, nS = STEP.length, nM = mates ? mates.max : 0, LM = 1 + nF + nS + 2, W = 1 + nF + nS + 2 + nv * 5 + nM * LM, CAP = 62 * 15, buf = new Float32Array(W * CAP);
    let head = 0, count = 0, acc = 0;
    const clips = [], C = { list: clips, active: null };
    C.record = (t, dt) => {
      acc += dt; if (acc < 1 / 61) return; acc = Math.min(acc - 1 / 61, 0.01);
      const o = (head % CAP) * W, S = ph.S; let k = o; buf[k++] = t; for (const f of F) buf[k++] = +S[f] || 0; for (const f of STEP) buf[k++] = +S[f] || 0; const cg = ph.cg; buf[k++] = cg[0]; buf[k++] = cg[1];
      for (const v of V) { const g = v.b.g; buf[k++] = g.position.x; buf[k++] = g.position.y; buf[k++] = g.position.z; buf[k++] = g.rotation.y; buf[k++] = g.rotation.z; }
      for (let i = 0; i < nM; i++) { const m = mates.rec(i), e = k + LM; buf[k++] = m ? 1 : 0; if (m) { for (const f of F) buf[k++] = +m.S[f] || 0; for (const f of STEP) buf[k++] = +m.S[f] || 0; buf[k++] = m.cg[0]; buf[k++] = m.cg[1]; } k = e; }      // Mitfahrer
      head++; count = Math.min(count + 1, CAP);
    };
    C.clear = () => { count = 0; };
    // Ausschnitt rund um den Höhepunkt sichern
    C.save = (peak, info) => {
      const rows = []; for (let i = head - count; i < head; i++) rows.push(((i % CAP) + CAP) % CAP); if (rows.length < 90) return null;
      const t = r => buf[r * W], sel = rows.filter(r => t(r) >= peak - 5.5 && t(r) <= peak + 3.6); if (sel.length < 90) return null;
      const d = new Float32Array(sel.length * W); sel.forEach((r, i) => d.set(buf.subarray(r * W, (r + 1) * W), i * W));
      const clip = Object.assign({ d, n: sel.length, t0: d[0], t1: d[(sel.length - 1) * W], peak: clamp(peak, d[0] + 0.5, d[(sel.length - 1) * W] - 0.5) }, info);
      clips.push(clip); clips.sort((a, b) => b.score - a.score); if (clips.length > 5) clips.pop(); return clips.includes(clip) ? clip : null;
    };
    const R = Object.assign({}, ph.S), cg = [0, 0];
    const fake = { S: R, get cg() { return cg; }, get rpm() { return R.we * 30 / Math.PI; }, get speedKmh() { return Math.abs(R.v) * 3.6; }, P: ph.P };
    const others = Array.from({ length: nM }, () => { const S = Object.assign({}, ph.S, { ev: [], tailP: null }), c = [0, 0]; return { S, get cg() { return c; }, c }; });
    const fields = (d, a, b, k, f, R, cg) => {
      for (const n of F) { let p = d[a + k], q = d[b + k]; if (n === 'psi') { while (q - p > Math.PI) q -= 2 * Math.PI; while (q - p < -Math.PI) q += 2 * Math.PI; } R[n] = lerp(p, q, f); k++; }
      for (const n of STEP) { R[n] = d[a + k]; k++; } R.limiter = !!R.limiter; R.onRoad = !!R.onRoad; R.crashed = false; R.ev = []; R.tailP = null;
      cg[0] = lerp(d[a + k], d[b + k], f); k++; cg[1] = lerp(d[a + k], d[b + k], f); return k + 1;
    };
    C.sample = (clip, t) => {
      let lo = 0, hi = clip.n - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (clip.d[m * W] <= t) lo = m; else hi = m; }
      const a = lo * W, b = hi * W, f = clamp((t - clip.d[a]) / ((clip.d[b] - clip.d[a]) || 1), 0, 1), d = clip.d; let k = fields(d, a, b, 1, f, R, cg);
      for (const v of V) { const g = v.b.g; if (Math.hypot(d[a + k] - d[b + k], d[a + k + 2] - d[b + k + 2]) < 6) g.position.set(lerp(d[a + k], d[b + k], f), lerp(d[a + k + 1], d[b + k + 1], f), lerp(d[a + k + 2], d[b + k + 2], f)); g.rotation.y = d[a + k + 3]; g.rotation.z = d[a + k + 4]; g.visible = Math.hypot(g.position.x - R.x, g.position.z - R.z) < 350; k += 5; }
      if (nM) fake.mates = others.map((o, i) => { const e = k + i * LM; if (!d[a + e] || !d[b + e]) return null; fields(d, a, b, e + 1, f, o.S, o.c); return o; });
      return fake;
    };
    // ---------- Schnittplan: Kamera und Tempo je Abschnitt ----------
    C.play = clip => {
      const pk = clip.peak, a = Math.max(clip.t0, pk - 5.2), b = Math.min(clip.t1, pk + 3.2), cuts = [], add = (t0, t1, cam, sp) => { if (t1 - t0 > 0.25) cuts.push({ t0, t1, cam, sp }); };
      add(a, pk - 3.1, 'track', 1); add(Math.max(a, pk - 3.1), pk - 1.5, 'low', 1); add(Math.max(a, pk - 1.5), pk - 0.45, 'front', 0.8); add(Math.max(a, pk - 0.45), Math.min(b, pk + 0.75), 'orbit', 0.24); add(pk + 0.75, Math.min(b, pk + 1.9), 'track', 1); add(pk + 1.9, b, 'heli', 1);
      C.active = { clip, cuts, i: 0, t: cuts[0].t0, cut: null, el: 0, cs: {} }; return C.active;
    };
    const p0 = new THREE.Vector3(), p1 = new THREE.Vector3();
    C.step = (dt, cam) => {
      const A = C.active, q = A.cuts[A.i]; A.speed = lerp(A.speed === undefined ? q.sp : A.speed, q.sp, 1 - Math.exp(-dt * 9)); A.t += dt * A.speed; A.el += dt;
      if (A.t >= q.t1) { A.i++; if (A.i >= A.cuts.length) { C.active = null; return null; } }
      const c = A.cuts[A.i], f = C.sample(A.clip, A.t), S = f.S, fresh = A.cut !== c; if (fresh) { A.cut = c; A.cs = { t: 0, side: Math.random() < 0.5 ? 1 : -1, a: Math.random() * 6.3 }; } const cs = A.cs; cs.t += dt;
      const hx = Math.cos(S.psi), hz = -Math.sin(S.psi), rx = -hz, rz = hx, by = S.y + 0.22 * (S.su || 0) + 0.08 * (S.kn || 0); let fov = 50; const safe = v => { v.y = Math.max(v.y, world.ground(v.x, v.z).h + 0.28); return v; };
      if (c.cam === 'track') {
        if (fresh) { const s = C.sample(A.clip, Math.min(c.t1, c.t0 + (c.t1 - c.t0) * 0.6)).S, X = -(-Math.sin(s.psi)), Z = Math.cos(s.psi), w = 4.9 * cs.side; cs.p = safe(new THREE.Vector3(s.x + X * w, 0, s.z + Z * w)); cs.p.y = Math.max(cs.p.y + 0.35, s.y - 0.25); C.sample(A.clip, A.t); }
        p0.copy(cs.p); p1.set(S.x, by + 0.1, S.z); fov = clamp(150 / Math.max(3, p0.distanceTo(p1)), 14, 74);
      } else if (c.cam === 'low') { p0.set(S.x - hx * 2.5 + rx * 0.75 * cs.side, by - 0.42, S.z - hz * 2.5 + rz * 0.75 * cs.side); safe(p0); p1.set(S.x + hx * 1.6, by + 0.15, S.z + hz * 1.6); fov = 78; }
      else if (c.cam === 'front') { p0.set(S.x + hx * 3.4 + rx * 1.1 * cs.side, by - 0.15, S.z + hz * 3.4 + rz * 1.1 * cs.side); safe(p0); p1.set(S.x, by + 0.12, S.z); fov = 62; }
      else if (c.cam === 'orbit') { const a = S.psi + (cs.side > 0 ? -0.35 : Math.PI + 0.35) + cs.side * cs.t * 0.42 + Math.PI / 2 * cs.side; p0.set(S.x + Math.cos(a) * 3.5, by - 0.1 + cs.t * 0.12, S.z - Math.sin(a) * 3.5); safe(p0); p1.set(S.x, by + 0.12, S.z); fov = 56; }
      else { p0.set(S.x - hx * 6 + rx * 5 * cs.side, by + 3.2 + cs.t * 1.1, S.z - hz * 6 + rz * 5 * cs.side); safe(p0); p1.set(S.x + hx * 2, by, S.z + hz * 2); fov = 58; }
      const sh = 0.012 + Math.abs(S.v) * 0.0009; p0.x += Math.sin(A.el * 21) * sh * 0.5; p0.y += Math.sin(A.el * 27 + 1) * sh; if (cam) { cam.position.copy(p0); cam.up.set(0, 1, 0); cam.lookAt(p1); cam.fov = fresh ? fov : lerp(cam.fov, fov, 1 - Math.exp(-dt * 8)); cam.near = 0.05; }
      A.fresh = fresh; return f;
    };
    // ---------- Als Videodatei speichern (nur lokal, beim Nutzer) ----------
    C.capture = (canvas, stream) => {
      if (!canvas.captureStream || !window.MediaRecorder) return null;
      const s = canvas.captureStream(60); if (stream) stream.getAudioTracks().forEach(t => s.addTrack(t));
      const type = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm'].find(t => MediaRecorder.isTypeSupported(t)); if (!type) return null;
      const r = new MediaRecorder(s, { mimeType: type, videoBitsPerSecond: 18e6 }), parts = []; r.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      const done = new Promise(res => { r.onstop = () => { const b = new Blob(parts, { type }), u = URL.createObjectURL(b), a = document.createElement('a'), n = window.Bikes.current().clip + new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-') + (type.includes('mp4') ? '.mp4' : '.webm'); a.href = u; a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); res({ n, size: b.size }); }; }); r.start(500); return { stop() { if (r.state !== 'inactive') r.stop(); return done; } };
    };
    return C;
  };
})();

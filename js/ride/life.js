/* =====================================================================
   Leben auf Strecke und im Dorf – jede Fahrt anders.
   Verkehr folgt dem ganzen Strassennetz (Rundkurs und Dorfgassen), bremst
   für Kurven, Vordermann, Kühe und dich, hupt. Dazu Fussgänger, Kuhherden,
   Gleitschirme, Vögel und zufällige Ereignisse: Kühe auf der Strasse,
   Rollsplitt, Zuschauer in einer Kehre, Baustelle, Blitzer im Dorf.

   Gezeichnet wird je Art EIN Netz mit vielen Kopien; Räder, Beine, Flügel
   bewegt die Grafikkarte. Die Logik schreibt nur Position und Phase.
   Modelle schauen nach +x, y zeigt nach oben, Boden bei y = 0.

   Mit Freunden: Alle bauen aus demselben Startwert dieselbe Welt. Danach
   bestimmt der Host, die anderen folgen seinen Meldungen (pack / apply)
   und rechnen dazwischen selbst weiter.
   ===================================================================== */
(function () {
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  let rnd = Math.random;                                                                     // mit Freunden beim Bauen: gemeinsame Zufallsfolge
  const seeded = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const pick = a => a[Math.floor(rnd() * a.length)];
  const rr = (a, b) => a + rnd() * (b - a);
  const PI = Math.PI;

  // ---------------------------------------------------------------------
  // Modellbau: sammelt Dreiecke mit Farbe, Oberfläche und Gelenk
  // Farbe: Zahl = fest, 'A' 'B' 'C' = je Kopie verschieden
  // Oberfläche m: [rauh, metall, leuchtet]; Gelenk l: [Art, x, y, z]
  // ---------------------------------------------------------------------
  function Model(THREE) {
    const p = [], n = [], c = [], m = [], l = [], col = new THREE.Color(), M = this;
    let X = null;                                                                            // laufende Umformung (Fahrerhaltung)
    const SLOT = { A: 1, B: 2, C: 3 };
    const vert = (P, N, o) => { let a = P, b = N; if (X) [a, b] = X(P, N); p.push(a[0], a[1], a[2]); n.push(b[0], b[1], b[2]); const s = SLOT[o.c] || 0; if (s) c.push(o.k || 1, o.k || 1, o.k || 1, s); else { col.set(o.c); c.push(col.r, col.g, col.b, 0); } const q = o.m || [0.6, 0, 0], g = o.l || [0, 0, 0, 0]; m.push(q[0], q[1], q[2]); l.push(g[0], g[1], g[2], g[3]); };
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], nrm = v => { const q = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / q, v[1] / q, v[2] / q]; };
    M.with = (fn, body) => { const o = X; X = fn; body(); X = o; };
    M.tri = (a, b, d, o, na, nb, nd) => { const f = nrm(crs(sub(b, a), sub(d, a))); vert(a, na || f, o); vert(b, nb || f, o); vert(d, nd || f, o); };
    M.quad = (a, b, d, e, o, N) => { M.tri(a, b, d, o, N && N[0], N && N[1], N && N[2]); M.tri(a, d, e, o, N && N[0], N && N[2], N && N[3]); };
    M.box = (x, y, z, sx, sy, sz, o, rz = 0) => { const C = Math.cos(rz), S = Math.sin(rz), a = sx / 2, b = sy / 2, d = sz / 2, T = (u, v, w) => [x + u * C - v * S, y + u * S + v * C, z + w], q = (...i) => M.quad(...i.map(k => T(k & 1 ? a : -a, k & 2 ? b : -b, k & 4 ? d : -d)), o); q(4, 5, 7, 6); q(1, 0, 2, 3); q(5, 1, 3, 7); q(0, 4, 6, 2); q(6, 7, 3, 2); q(0, 1, 5, 4); };
    // Haut über Querschnitte; rings[i] = Liste von Punkten; soft = weiche Kanten 0..1; mat(i,k) -> Oberfläche
    M.skin = (rings, mat, closed = true, soft = 0.6, caps = true) => {
      const R = rings.length, K = rings[0].length, KK = closed ? K : K - 1, F = [], V = rings.map(r => r.map(() => [0, 0, 0]));
      for (let i = 0; i < R - 1; i++) { F.push([]); for (let k = 0; k < KK; k++) { const a = rings[i][k], b = rings[i + 1][k], d = rings[i + 1][(k + 1) % K], e = rings[i][(k + 1) % K], f = crs(sub(d, a), sub(e, b)); F[i].push(nrm(f)); [[i, k], [i + 1, k], [i + 1, (k + 1) % K], [i, (k + 1) % K]].forEach(([u, v]) => { const q = V[u][v]; q[0] += f[0]; q[1] += f[1]; q[2] += f[2]; }); } }
      for (let i = 0; i < R - 1; i++) for (let k = 0; k < KK; k++) { const o = mat(i, k); if (!o) continue; const f = F[i][k], g = (u, v) => { const q = nrm(V[u][v]); return nrm([q[0] * soft + f[0] * (1 - soft), q[1] * soft + f[1] * (1 - soft), q[2] * soft + f[2] * (1 - soft)]); }, k2 = (k + 1) % K; M.quad(rings[i][k], rings[i + 1][k], rings[i + 1][k2], rings[i][k2], o, [g(i, k), g(i + 1, k), g(i + 1, k2), g(i, k2)]); }
      if (caps) [[0, 1], [R - 1, -1]].forEach(([i, s]) => { const r = rings[i], ce = r.reduce((a, b) => [a[0] + b[0] / K, a[1] + b[1] / K, a[2] + b[2] / K], [0, 0, 0]), o = mat(Math.min(i, R - 2), 0) || mat(Math.min(i, R - 2), 1); for (let k = 0; k < K; k++) { const a = r[k], b = r[(k + 1) % K]; s > 0 ? M.tri(ce, a, b, o) : M.tri(ce, b, a, o); } });
    };
    // Rohr entlang von Punkten: pts = [[x, y, z, Radius, Radius2?], …]
    M.tube = (pts, seg, o, caps = true) => { const rg = pts.map((q, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], t = nrm(sub(b, a)), u = Math.abs(t[2]) > 0.9 ? nrm(crs(t, [0, 1, 0])) : nrm(crs(t, [0, 0, 1])), v = crs(t, u); return Array.from({ length: seg }, (_, k) => { const w = k / seg * 2 * PI, cs = Math.cos(w) * q[3], sn = Math.sin(w) * (q[4] || q[3]); return [q[0] + u[0] * cs + v[0] * sn, q[1] + u[1] * cs + v[1] * sn, q[2] + u[2] * cs + v[2] * sn]; }); }); M.skin(rg, () => o, true, 1, caps); };
    M.ell = (x, y, z, rx, ry, rz, o, seg = 10, rows = 7) => { const rg = []; for (let i = 0; i <= rows; i++) { const a = i / rows * PI, s = Math.max(0.02, Math.sin(a)), yy = -Math.cos(a); rg.push(Array.from({ length: seg }, (_, k) => { const w = -k / seg * 2 * PI; return [x + Math.cos(w) * s * rx, y + yy * ry, z + Math.sin(w) * s * rz]; })); } M.skin(rg, () => o, true, 1, false); };
    M.disc = (x, y, z, r, side, seg, o, r0 = 0) => { for (let k = 0; k < seg; k++) { const a = k / seg * 2 * PI, b = (k + 1) / seg * 2 * PI, P = (w, q) => [x + Math.cos(w) * q, y + Math.sin(w) * q, z], oo = typeof o === 'function' ? o(k) : o; if (r0) side > 0 ? M.quad(P(a, r0), P(a, r), P(b, r), P(b, r0), oo) : M.quad(P(a, r0), P(b, r0), P(b, r), P(a, r), oo); else side > 0 ? M.tri([x, y, z], P(a, r), P(b, r), oo) : M.tri([x, y, z], P(b, r), P(a, r), oo); } };
    M.wheel = (x, y, z, r, w, o = {}) => {                                                 // Reifen mit Felge, dreht sich um seine Achse
      const j = [5, x, y, 0], ru = { c: 0x141416, m: [0.92, 0, 0], l: j }, al = { c: o.rim || 0x9ba1a6, m: [0.35, 0.7, 0], l: j }, dk = { c: 0x17191b, m: [0.8, 0, 0], l: j }, sg = o.seg || 16, h = w / 2, pr = [[r * 0.68, -h * 0.96], [r * 0.9, -h], [r, -h * 0.72], [r, h * 0.72], [r * 0.9, h], [r * 0.68, h * 0.96]];
      M.skin(pr.map(q => Array.from({ length: sg }, (_, k) => { const a = k / sg * 2 * PI; return [x + Math.cos(a) * q[0], y + Math.sin(a) * q[0], z + q[1]]; })), () => ru, true, 0.8, false);
      [-1, 1].forEach(s => { M.disc(x, y, z + h * 0.5 * s, r * 0.69, s, 10, dk); const n = o.spokes || 5; for (let k = 0; k < n; k++) { const a = k / n * 2 * PI, c1 = Math.cos(a), s1 = Math.sin(a), zz = z + h * 0.72 * s, q = (u, v) => [x + c1 * u - s1 * v, y + s1 * u + c1 * v, zz], g = r * 0.1, P = [q(0, -g), q(r * 0.68, -g * 0.8), q(r * 0.68, g * 0.8), q(0, g)]; s > 0 ? M.quad(P[0], P[1], P[2], P[3], al) : M.quad(P[3], P[2], P[1], P[0], al); } M.disc(x, y, z + h * 0.74 * s, r * 0.71, s, sg, al, r * 0.6); });
    };
    M.geo = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(c, 4)); g.setAttribute('aS', new THREE.Float32BufferAttribute(m, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(l, 4)); return g; };
    M.count = () => p.length / 9;
  }

  // ---------- Karosserien ----------
  const GLASS = { c: 0x11171b, m: [0.05, 0.25, 0] }, BLACK = { c: 0x131416, m: [0.7, 0, 0] }, CHROME = { c: 0xb9bec3, m: [0.25, 0.9, 0] }, LAMP = { c: 0xf6f3e6, m: [0.1, 0.1, 0.75] }, TAIL = { c: 0x8f0d0d, m: [0.2, 0.1, 0.5] }, AMBER = { c: 0xc7720f, m: [0.25, 0, 0.1] }, PLATE = { c: 0xeeeee8, m: [0.5, 0, 0] };
  // st: Längsschnitte [x, Unterkante, Gürtellinie, Dach, Breite unten, Breite Dach, Seitenfenster?, Scheibe oben?]
  function body(M, st, W, paint) {
    const ring = s => { const [x, y0, yb, yr, wb, wt] = s, w = W / 2 * wb, t = W / 2 * wt, ym = lerp(y0, yb, 0.55), half = [[y0, w * 0.86], [y0 + 0.1, w * 0.97], [ym, w], [yb - 0.03, w * 0.985], [yb, w * 0.95], [Math.max(yb, yr - 0.06), t], [yr, t * 0.86], [yr + 0.015, t * 0.4]]; return half.map(q => [x, q[0], q[1]]).concat(half.slice().reverse().map(q => [x, q[0], -q[1]])); };
    M.skin(st.map(ring), (i, k) => { const s = st[i], q = k > 7 ? 14 - k : k; if (q === 4 && s[6]) return GLASS; if ((q === 5 || q === 6 || q === 7) && s[7]) return GLASS; if (q === 0 || k === 15) return BLACK; return paint; }, true, 0.55);
  }
  const PAINT = { c: 'A', m: [0.26, 0.35, 0] };
  function car(M, est) {
    const W = 1.8, e = est ? 0.35 : 0;
    const st = [[-2.12 - e, 0.34, 0.72, 0.74, 0.86, 0.80], [-2.08 - e, 0.27, 0.93, 0.95, 0.95, 0.84], [-1.96 - e, 0.24, 0.98, 1.02, 0.985, 0.82, 0, 1], [-1.62 - e, 0.23, 0.98, 1.38, 1, 0.72], [-1.5 - e, 0.23, 0.98, 1.42, 1, 0.73, 1], [-0.62, 0.22, 0.965, 1.47, 1, 0.74], [-0.52, 0.22, 0.963, 1.475, 1, 0.74, 1], [0.28, 0.22, 0.95, 1.45, 1, 0.73], [0.36, 0.22, 0.95, 1.43, 1, 0.73, 1, 1], [1.02, 0.23, 0.93, 1.03, 1, 0.78, 0, 1], [1.16, 0.23, 0.92, 0.96, 0.995, 0.86], [1.8, 0.24, 0.82, 0.86, 0.97, 0.84], [2.02, 0.26, 0.70, 0.75, 0.91, 0.78], [2.12, 0.33, 0.58, 0.62, 0.82, 0.7]];
    body(M, st, W, PAINT);
    [1.32, -1.28].forEach(x => [-1, 1].forEach(s => { M.disc(x, 0.35, s * 0.893, 0.38, s, 18, BLACK); M.wheel(x, 0.32, s * 0.832, 0.32, 0.215); }));
    [-1, 1].forEach(s => {
      M.box(2.0, 0.66, s * 0.62, 0.16, 0.13, 0.36, LAMP, -0.35); M.box(-2.06 - e, 0.84, s * 0.68, 0.1, 0.16, 0.3, TAIL); M.box(-2.09 - e, 0.42, s * 0.6, 0.05, 0.06, 0.2, TAIL);
      M.box(0.52, 1.0, s * 0.965, 0.13, 0.13, 0.2, { c: 'A', m: [0.3, 0.3, 0] }); M.box(0.455, 1.0, s * 0.965, 0.012, 0.1, 0.17, CHROME);
      [-0.57, 0.62, -1.28].forEach(x => M.box(x, 0.66, s * 0.899, 0.012, 0.5, 0.008, { c: 0x101112, m: [0.9, 0, 0] })); [-0.42, 0.38].forEach((x, k) => M.box(k ? -0.4 : -1.12, 0.86, s * 0.905, 0.17, 0.028, 0.022, { c: 'A', m: [0.3, 0.3, 0] }));
      M.box(0, 0.25, s * 0.86, 2.0, 0.09, 0.06, BLACK);
    });
    M.box(2.09, 0.44, 0, 0.08, 0.15, 1.05, BLACK); M.box(2.135, 0.45, 0, 0.012, 0.1, 0.42, PLATE); M.box(-2.13 - e, 0.62, 0, 0.012, 0.11, 0.48, PLATE); M.box(-2.09 - e, 0.32, 0, 0.1, 0.12, 1.5, BLACK);
    M.box(0.5, 0.98, 0, 0.7, 0.02, 1.2, BLACK);
  }
  function van(M) {
    const W = 2.0, st = [[-2.52, 0.4, 1.2, 1.9, 0.94, 0.86], [-2.48, 0.32, 1.25, 1.99, 0.97, 0.88], [0.62, 0.3, 1.25, 2.02, 1, 0.88], [0.7, 0.3, 1.2, 2.01, 1, 0.88, 1], [1.42, 0.3, 1.12, 1.95, 1, 0.84, 1, 1], [2.02, 0.32, 1.06, 1.16, 0.98, 0.84], [2.42, 0.36, 0.92, 0.98, 0.93, 0.8], [2.52, 0.42, 0.72, 0.78, 0.86, 0.74]];
    body(M, st, W, PAINT);
    [1.62, -1.55].forEach(x => [-1, 1].forEach(s => { M.disc(x, 0.39, s * 0.99, 0.42, s, 18, BLACK); M.wheel(x, 0.35, s * 0.925, 0.35, 0.23, { rim: 0x7d8286 }); }));
    [-1, 1].forEach(s => { M.box(2.4, 0.84, s * 0.72, 0.16, 0.2, 0.34, LAMP, -0.3); M.box(-2.5, 1.0, s * 0.88, 0.06, 0.5, 0.12, TAIL); M.box(1.28, 1.24, s * 1.12, 0.14, 0.3, 0.16, BLACK); M.box(-0.6, 0.62, s * 1.0, 3.0, 0.1, 0.03, BLACK); M.box(0.6, 1.0, s * 1.0, 0.014, 1.0, 0.012, BLACK); });
    M.box(-2.525, 1.5, 0, 0.02, 0.5, 1.4, GLASS); M.box(-2.53, 1.1, 0, 0.02, 1.4, 0.014, BLACK); M.box(2.5, 0.5, 0, 0.1, 0.2, 1.4, BLACK); M.box(2.55, 0.52, 0, 0.012, 0.11, 0.5, PLATE); M.box(-2.54, 0.7, 0, 0.012, 0.11, 0.5, PLATE);
  }
  function bus(M) {
    const W = 2.5, st = [[-5.75, 0.4, 1.3, 2.9, 0.97, 0.92], [-5.68, 0.32, 1.32, 3.0, 1, 0.93]]; for (let k = 0; k < 7; k++) { const x = -5.5 + k * 1.5; st.push([x, 0.3, 1.32, 3.02, 1, 0.93, 1], [x + 1.38, 0.3, 1.32, 3.02, 1, 0.93]); } st.push([5.05, 0.3, 1.2, 3.0, 1, 0.93, 1], [5.55, 0.32, 1.12, 2.95, 0.99, 0.92, 0, 0], [5.75, 0.4, 1.0, 2.8, 0.95, 0.88]);
    body(M, st, W, { c: 'A', m: [0.35, 0.2, 0] }); M.box(5.72, 1.95, 0, 0.12, 1.5, 2.12, GLASS, 0.07); M.box(5.71, 2.78, 0, 0.13, 0.22, 1.5, { c: 0xe08a1a, m: [0.5, 0, 0.35] }); M.box(-5.74, 2.1, 0, 0.06, 1.0, 1.9, GLASS); M.box(0, 3.12, 0, 7, 0.22, 1.7, { c: 0xd9d9d4, m: [0.6, 0, 0] });
    [3.75, -2.95].forEach(x => [-1, 1].forEach(s => { M.disc(x, 0.52, s * 1.255, 0.58, s, 18, BLACK); M.wheel(x, 0.49, s * 1.18, 0.49, 0.3, { seg: 20, spokes: 8 }); }));
    [-1, 1].forEach(s => { M.box(5.73, 0.72, s * 0.92, 0.1, 0.2, 0.36, LAMP); M.box(-5.76, 0.9, s * 1.05, 0.06, 0.42, 0.18, TAIL); M.box(5.6, 2.3, s * 1.36, 0.16, 0.5, 0.1, BLACK); M.box(0, 0.62, s * 1.253, 9.6, 0.05, 0.01, BLACK); }); M.box(5.79, 0.55, 0, 0.012, 0.12, 0.5, PLATE); M.box(-5.79, 0.62, 0, 0.012, 0.12, 0.5, PLATE);
    [4.55, 0.4].forEach(x => { M.box(x, 1.5, 1.262, 1.1, 2.1, 0.012, GLASS); M.box(x, 1.5, 1.27, 0.03, 2.1, 0.012, BLACK); });
  }
  const riderPose = (hx, hy, o) => { const rot = (P, N, c, a) => { const C = Math.cos(a), S = Math.sin(a), x = P[0] - c[0], y = P[1] - c[1]; return [[c[0] + x * C - y * S, c[1] + x * S + y * C, P[2]], [N[0] * C - N[1] * S, N[0] * S + N[1] * C, N[2]]]; }; return { o, rot, hx, hy }; };
  // Mensch: 1,78 m, Hüfte 0,94; Gelenkarten 1/2 Beine, 3/4 Arme. pose = feste Haltung für Fahrer
  function person(M, opt = {}) {
    const S = opt.shirt || 'A', Pn = opt.pants || 'B', H = opt.hair || 'C', SK = { c: 0xc99372, m: [0.6, 0, 0] }, sh = { c: S, m: [0.85, 0, 0] }, pa = { c: Pn, m: [0.85, 0, 0] }, shoe = { c: 0x1d1c1b, m: [0.6, 0, 0] }, pose = opt.pose;
    const T = pose ? riderPose(pose.x, pose.y) : null, at = (fn) => (P, N) => { let r = fn(P, N); return [[r[0][0] + T.hx, r[0][1] + T.hy - 0.94, r[0][2]], r[1]]; };
    const upper = body => { if (!T) return body(); M.with(at((P, N) => T.rot(P, N, [0, 0.94], pose.torso)), body); };
    const leg = (s, body) => { if (!T) return body(); M.with(at((P, N) => { let r = [P, N]; const sp = pose.spread || 0; if (P[1] < 0.5) r = T.rot(r[0], r[1], [0, 0.5], pose.knee); r = T.rot(r[0], r[1], [0, 0.92], pose.hip); const d = clamp((0.95 - P[1]) / 0.45, 0, 1); r[0][2] += s * sp * d; return r; }), body); };
    const arm = (s, body) => { if (!T) return body(); M.with(at((P, N) => { let r = [P, N]; if (P[1] < 1.14) r = T.rot(r[0], r[1], [0, 1.14], pose.elbow); r = T.rot(r[0], r[1], [0, 1.42], pose.arm - pose.torso * 0); r[0][2] += s * (pose.wide || 0) * clamp((1.42 - P[1]) / 0.5, 0, 1); return T.rot(r[0], r[1], [0, 0.94], pose.torso); }), body); };
    const rg = (y, rx, rz, x = 0, z = 0, n = 10) => Array.from({ length: n }, (_, k) => { const w = -k / n * 2 * PI; return [x + Math.cos(w) * rx, y, z + Math.sin(w) * rz]; });
    upper(() => {
      M.skin([rg(0.86, 0.105, 0.15), rg(0.95, 0.125, 0.168), rg(1.03, 0.112, 0.152)], () => pa, true, 1, true);
      M.skin([rg(0.99, 0.122, 0.162), rg(1.1, 0.108, 0.148, 0.004), rg(1.28, 0.122, 0.178, 0.01), rg(1.4, 0.112, 0.196, 0), rg(1.46, 0.085, 0.165, -0.01), rg(1.5, 0.058, 0.08, -0.01)], () => sh, true, 1, true);
      M.skin([rg(1.47, 0.052, 0.054, -0.008, 0, 8), rg(1.6, 0.05, 0.052, 0.01, 0, 8)], () => SK, true, 1, false); M.with(T ? at((P, N) => { const r = T.rot(P, N, [0, 1.5], -pose.torso * 0.75); return T.rot(r[0], r[1], [0, 0.94], pose.torso); }) : null, () => {
        if (opt.helmet) { M.ell(0.01, 1.68, 0, 0.155, 0.15, 0.13, { c: opt.helmet, m: [0.2, 0.1, 0] }, 14, 9); M.box(0.128, 1.69, 0, 0.05, 0.085, 0.19, GLASS); M.box(0.125, 1.595, 0, 0.07, 0.07, 0.13, { c: opt.helmet, m: [0.2, 0.1, 0] }); }
        else if (opt.velo) { M.ell(0.02, 1.67, 0, 0.096, 0.122, 0.078, SK, 10, 7); M.ell(-0.005, 1.74, 0, 0.135, 0.075, 0.1, { c: opt.velo, m: [0.35, 0, 0] }, 10, 6); }
        else { M.ell(0.02, 1.665, 0, 0.094, 0.122, 0.078, SK, 12, 9); M.ell(-0.018, 1.712, 0, 0.106, 0.098, 0.09, { c: H, m: [0.9, 0, 0] }, 12, 8); M.box(0.112, 1.655, 0, 0.03, 0.035, 0.022, SK); }
      });
    });
    [1, -1].forEach(s => {
      const L = [s > 0 ? 1 : 2, 0, 0.92, 0.5], z = s * 0.088, ol = Object.assign({ l: L }, pa), os = Object.assign({ l: L }, shoe);
      leg(s, () => { M.skin([rg(0.07, 0.045, 0.045, -0.02, z, 8), rg(0.3, 0.058, 0.054, -0.018, z, 8), rg(0.48, 0.06, 0.058, 0.004, z, 8), rg(0.56, 0.066, 0.063, 0.006, z, 8), rg(0.78, 0.085, 0.08, 0, z, 8), rg(0.93, 0.095, 0.082, 0, z * 0.92, 8)], () => ol, true, 1, true); M.ell(0.045, 0.045, z, 0.142, 0.048, 0.05, os, 8, 5); });
      const A = [s > 0 ? 3 : 4, 0, 1.42, 1.14], az = s * 0.215, oa = Object.assign({ l: A }, sh), oh = Object.assign({ l: A }, SK);
      arm(s, () => { M.skin([rg(0.9, 0.032, 0.03, 0.02, az + s * 0.02, 7), rg(1.0, 0.038, 0.036, 0.01, az + s * 0.015, 7), rg(1.14, 0.042, 0.04, -0.005, az + s * 0.01, 7), rg(1.32, 0.052, 0.048, 0, az, 7), rg(1.42, 0.056, 0.05, 0, az - s * 0.012, 7), rg(1.46, 0.03, 0.03, 0, az - s * 0.03, 7)], () => oa, true, 1, true); M.ell(0.025, 0.84, az + s * 0.022, 0.036, 0.062, 0.022, oh, 7, 5); });
    });
  }
  function tractor(M) {
    const g = { c: 0x2f6b2c, m: [0.35, 0.1, 0] }, y = { c: 0xd9b21d, m: [0.5, 0, 0] };
    M.skin([[0.2, 0.42], [1.5, 0.4], [1.75, 0.34]].map(([x, w]) => { const h = x > 1.6 ? 1.2 : 1.42; return [[x, 0.75, w], [x, h - 0.1, w], [x, h, w * 0.7], [x, h, -w * 0.7], [x, h - 0.1, -w], [x, 0.75, -w]]; }), () => g, true, 0.3); M.box(1.77, 1.0, 0, 0.04, 0.42, 0.5, BLACK); [-1, 1].forEach(s => { M.box(1.79, 1.12, s * 0.2, 0.03, 0.12, 0.14, LAMP); M.box(0.9, 1.05, s * 0.425, 1.0, 0.24, 0.02, BLACK); });
    M.box(0.7, 0.7, 0, 2.0, 0.34, 0.5, { c: 0x2a2c2d, m: [0.7, 0.2, 0] }); M.box(-0.55, 0.95, 0, 1.15, 0.5, 1.0, { c: 0x26282a, m: [0.8, 0, 0] });
    [[0.02, 0.62], [-1.12, 0.62]].forEach(([x, z]) => [-1, 1].forEach(s => M.box(x, 1.85, s * z, 0.07, 1.35, 0.07, BLACK))); M.box(-0.55, 2.55, 0, 1.42, 0.12, 1.42, g); [-1, 1].forEach(s => { M.box(-0.55, 1.9, s * 0.625, 1.05, 1.15, 0.012, { c: 0x2a363b, m: [0.05, 0.2, 0] }); M.box(-0.62, 1.55, s * 0.86, 1.2, 0.07, 0.5, g); M.box(-1.2, 1.35, s * 0.86, 0.05, 0.42, 0.45, g); }); M.box(0.06, 1.9, 0, 0.012, 1.1, 1.15, { c: 0x2a363b, m: [0.05, 0.2, 0] }); M.tube([[1.0, 1.4, 0.3, 0.035], [1.0, 2.2, 0.3, 0.035]], 7, CHROME);
    [-1, 1].forEach(s => { M.wheel(-0.62, 0.8, s * 0.82, 0.8, 0.46, { seg: 22, rim: 0xd9b21d, spokes: 8 }); M.wheel(1.22, 0.5, s * 0.72, 0.5, 0.32, { seg: 18, rim: 0xd9b21d, spokes: 8 }); });
    M.box(-1.45, 0.7, 0, 0.5, 0.12, 0.7, BLACK); [-1, 1].forEach(s => M.box(-1.2, 1.62, s * 0.95, 0.05, 0.1, 0.16, TAIL)); M.box(-0.95, 2.72, 0.5, 0.12, 0.2, 0.12, { c: 0xe07a12, m: [0.3, 0, 0.5] });
  }
  function moto(M) {
    const r = 0.31, wb = 0.71, dk = { c: 0x232527, m: [0.45, 0.5, 0] }, wh = { spokes: 6, rim: 0x2a2c2e, seg: 18 };
    M.wheel(wb, r, 0, r, 0.12, wh); M.wheel(-wb, r, 0, r, 0.17, wh);
    M.skin([[-0.24, 0.84, 0.92, 0.09], [-0.1, 0.82, 1.0, 0.14], [0.14, 0.8, 1.06, 0.17], [0.34, 0.82, 1.03, 0.14], [0.44, 0.88, 0.98, 0.07]].map(([x, a, b, w]) => [[x, a, w * 0.8], [x, (a + b) / 2, w], [x, b, w * 0.5], [x, b, -w * 0.5], [x, (a + b) / 2, -w], [x, a, -w * 0.8]]), () => PAINT, true, 0.9);
    M.skin([[-0.92, 0.92, 0.98, 0.05], [-0.62, 0.86, 0.96, 0.1], [-0.3, 0.8, 0.86, 0.13], [-0.14, 0.82, 0.88, 0.1]].map(([x, a, b, w]) => [[x, a, w], [x, b, w * 0.8], [x, b, -w * 0.8], [x, a, -w]]), () => BLACK, true, 0.5);
    M.skin([[0.4, 0.62, 1.0, 0.16], [0.62, 0.78, 1.16, 0.17], [0.8, 0.9, 1.08, 0.1]].map(([x, a, b, w]) => [[x, a, w], [x, b, w * 0.6], [x, b, -w * 0.6], [x, a, -w]]), () => PAINT, true, 0.4); M.box(0.8, 0.97, 0, 0.05, 0.12, 0.2, LAMP); M.quad([0.7, 1.13, 0.09], [0.52, 1.34, 0.07], [0.52, 1.34, -0.07], [0.7, 1.13, -0.09], GLASS); M.quad([0.7, 1.13, -0.09], [0.52, 1.34, -0.07], [0.52, 1.34, 0.07], [0.7, 1.13, 0.09], GLASS);
    M.box(0.06, 0.52, 0, 0.52, 0.42, 0.3, dk); M.box(0.1, 0.36, 0.17, 0.26, 0.24, 0.06, CHROME); M.tube([[0.3, 0.42, 0.1, 0.03], [0.1, 0.24, 0.13, 0.03], [-0.4, 0.34, 0.18, 0.035], [-0.62, 0.5, 0.19, 0.055], [-0.95, 0.62, 0.19, 0.055]], 8, CHROME);
    [-1, 1].forEach(s => { M.tube([[wb, r, s * 0.1, 0.027], [0.46, 1.02, s * 0.1, 0.03]], 7, { c: 0x8d7a45, m: [0.3, 0.8, 0] }); M.tube([[-0.18, 0.46, s * 0.12, 0.032], [-wb, r, s * 0.12, 0.028]], 6, dk); M.tube([[0.44, 1.07, 0, 0.014], [0.36, 1.1, s * 0.37, 0.014]], 6, BLACK); M.tube([[0.4, 1.1, s * 0.3, 0.008], [0.42, 1.24, s * 0.36, 0.008]], 4, BLACK); M.box(0.42, 1.27, s * 0.38, 0.02, 0.07, 0.12, BLACK); M.disc(wb, r, s * 0.085, 0.15, s, 14, CHROME, 0.08); }); M.tube([[-0.8, 0.9, 0, 0.012], [-1.0, 0.72, 0, 0.012]], 4, BLACK); M.box(-0.95, 0.94, 0, 0.05, 0.05, 0.14, TAIL); M.box(-1.02, 0.7, 0, 0.01, 0.12, 0.16, PLATE);
    person(M, { shirt: 'B', pants: 0x17181a, helmet: 'C', pose: { x: -0.3, y: 0.92, torso: -0.42, hip: 1.02, knee: -1.5, spread: 0.1, arm: 1.2, elbow: 0.35, wide: 0.08 } });
  }
  function velo(M) {
    const r = 0.335, wb = 0.51, fr = { c: 'A', m: [0.3, 0.3, 0] }, tb = (a, b, q = 0.016) => M.tube([[...a, q], [...b, q]], 6, fr);
    [wb, -wb].forEach(x => { const j = [5, x, r, 0], ru = { c: 0x141416, m: [0.9, 0, 0], l: j }, al = { c: 0xa8adb2, m: [0.4, 0.7, 0], l: j }, sg = 22, ring = Array.from({ length: sg + 1 }, (_, k) => { const a = k / sg * 2 * PI; return [x + Math.cos(a) * r * 0.965, r + Math.sin(a) * r * 0.965, 0, 0.018]; }); M.tube(ring, 5, ru, false); for (let k = 0; k < 10; k++) { const a = k / 10 * PI; M.box(x, r, 0, r * 1.86, 0.004, 0.004, al, a); } });
    const bb = [0, 0.3, 0], se = [-0.14, 0.86, 0], hd = [0.37, 0.84, 0], hl = [0.4, 0.72, 0]; tb(bb, se); tb(bb, hl); tb([-0.12, 0.8, 0], hd); tb(bb, [-wb, r, 0], 0.011); tb([-0.1, 0.72, 0], [-wb, r, 0], 0.011); tb(hd, [wb, r, 0], 0.014); M.box(-0.17, 0.93, 0, 0.26, 0.04, 0.12, BLACK); M.tube([[0.4, 0.92, 0.21, 0.012], [0.38, 0.94, 0, 0.012], [0.4, 0.92, -0.21, 0.012]], 6, BLACK); M.disc(0, 0.3, 0.05, 0.09, 1, 12, CHROME); M.box(0, 0.3, 0.09, 0.02, 0.34, 0.015, BLACK, 0.5); M.box(0, 0.3, -0.09, 0.02, 0.34, 0.015, BLACK, 0.5 + PI);
    person(M, { shirt: 'B', pants: 0x141517, velo: 'C', pose: { x: -0.17, y: 1.0, torso: -0.86, hip: 1.05, knee: -1.2, spread: 0, arm: 1.62, elbow: 0.12, wide: -0.02 } });
  }
  // Kuh: Fellmuster kommt aus dem Shader (Farbe A Grund, B Flecken)
  function cow(M) {
    const f = { c: 'A', m: [0.85, 0, 0] }, neck = [6, 0.62, 1.2, 0], hd = { c: 'A', m: [0.85, 0, 0], l: neck }, rg = (x, y, ry, rz, n = 12) => Array.from({ length: n }, (_, k) => { const w = k / n * 2 * PI, s = Math.sin(w), c = Math.cos(w); return [x, y + s * ry * (s < 0 ? 1.08 : 0.92), c * rz * (1 - 0.18 * Math.max(0, s))]; }), rn = (x, y, a, b, n = 10) => Array.from({ length: n }, (_, k) => { const w = k / n * 2 * PI; return [x + Math.sin(w) * a * 0.55, y + Math.sin(w) * a, Math.cos(w) * b]; });
    M.skin([rg(-0.98, 1.12, 0.12, 0.12), rg(-0.9, 1.12, 0.27, 0.25), rg(-0.66, 1.08, 0.35, 0.31), rg(-0.2, 1.02, 0.4, 0.36), rg(0.25, 1.03, 0.38, 0.33), rg(0.55, 1.08, 0.34, 0.27), rg(0.76, 1.12, 0.22, 0.17)], () => f, true, 1);
    M.skin([rn(0.55, 1.18, 0.27, 0.17), rn(0.82, 1.33, 0.19, 0.12), rn(1.0, 1.42, 0.16, 0.105), rn(1.12, 1.43, 0.155, 0.115), rn(1.28, 1.36, 0.115, 0.09), rn(1.42, 1.27, 0.085, 0.075)], () => hd, true, 1); M.ell(1.46, 1.245, 0, 0.06, 0.07, 0.078, { c: 0xc8a093, m: [0.5, 0, 0], l: neck }, 8, 6);
    [-1, 1].forEach(s => { const o = { c: 0xd9cfb6, m: [0.5, 0, 0], l: neck }; M.tube([[1.04, 1.55, s * 0.07, 0.022], [1.05, 1.62, s * 0.15, 0.016], [1.09, 1.72, s * 0.17, 0.006]], 5, o); M.ell(1.0, 1.49, s * 0.17, 0.035, 0.045, 0.09, hd, 7, 5); M.ell(1.17, 1.44, s * 0.098, 0.018, 0.018, 0.012, { c: 0x0c0a09, m: [0.15, 0, 0], l: neck }, 6, 4); });
    M.tube([[0.98, 1.14, 0, 0.045], [0.99, 1.02, 0, 0.075]], 9, { c: 0xb58a35, m: [0.3, 0.8, 0], l: neck }); M.box(0.93, 1.27, 0, 0.05, 0.3, 0.27, { c: 0x4a2e1c, m: [0.7, 0, 0], l: neck }, 0.35);
    [[0.52, 0.18, 8], [0.52, -0.18, 9], [-0.68, 0.19, 10], [-0.68, -0.19, 11]].forEach(([x, z, j]) => { const L = [j, x, 0.86, 0.42], q = (y, a, b, dx = 0) => Array.from({ length: 7 }, (_, k) => { const w = -k / 7 * 2 * PI; return [x + dx + Math.cos(w) * a, y, z + Math.sin(w) * b]; }), o = { c: 'A', m: [0.85, 0, 0], l: L }, h = x < 0; M.skin([q(0.0, 0.055, 0.05), q(0.09, 0.05, 0.045)], () => ({ c: 0x2a221c, m: [0.6, 0, 0], l: L }), true, 1); M.skin([q(0.09, 0.043, 0.04), q(0.38, 0.045, 0.042, h ? -0.03 : 0), q(0.48, 0.058, 0.052, h ? -0.035 : 0), q(0.72, h ? 0.13 : 0.09, 0.08), q(0.98, h ? 0.18 : 0.12, 0.09)], () => o, true, 1); });
    M.tube([[-0.98, 1.24, 0, 0.026], [-1.05, 1.0, 0, 0.02], [-1.04, 0.62, 0, 0.015], [-1.04, 0.5, 0, 0.04], [-1.04, 0.36, 0, 0.012]], 6, f); M.ell(-0.36, 0.66, 0, 0.2, 0.13, 0.15, { c: 0xd2a79a, m: [0.6, 0, 0] }, 9, 6);
  }
  function glider(M) {
    const n = 22, R = 5.2, ch = 2.5, ce = []; for (let k = 0; k <= n; k++) { const a = lerp(-0.95, 0.95, k / n); ce.push([Math.cos(a) * R * 0.62 + 3.4, Math.sin(a) * R * 1.05, ch * Math.sqrt(1 - (k / n * 2 - 1) ** 2 * 0.72)]); }
    const sec = [[0.5, 0], [0.42, 0.11], [0.15, 0.17], [-0.2, 0.1], [-0.5, 0], [-0.15, -0.02], [0.3, -0.05]];
    M.skin(ce.map(([y, z, c]) => sec.map(q => [q[0] * c, y + q[1] * c * 1.1, z])), (i, k) => ({ c: (i < 4 || i > n - 5) ? 'B' : 'A', m: [0.75, 0, 0.12] }), true, 0.5);
    for (let k = 1; k < n; k += 2) [0.35, -0.25].forEach(u => { const [y, z, c] = ce[k]; M.tube([[0.05, 1.2, Math.sign(z) * 0.22, 0.006], [u * c, y, z, 0.006]], 3, { c: 0x55585a, m: [0.8, 0, 0] }, false); });
    person(M, { shirt: 'C', pants: 0x25282c, helmet: 0xe9e9e4, pose: { x: 0, y: 0.35, torso: 0.35, hip: 1.35, knee: -0.5, spread: 0.02, arm: 2.6, elbow: 0.2, wide: 0.05 } }); M.box(-0.1, 0.35, 0, 0.7, 0.3, 0.42, { c: 0x1d2024, m: [0.9, 0, 0] }, 0.35);
  }
  function bird(M) {
    const k = { c: 0x1c1b1a, m: [0.9, 0, 0] }; M.ell(0, 0, 0, 0.2, 0.045, 0.05, k, 7, 5); M.tri([-0.16, 0, 0], [-0.33, 0, 0.06], [-0.33, 0, -0.06], k); M.tri([-0.16, 0, 0], [-0.33, 0, -0.06], [-0.33, 0, 0.06], k);
    [-1, 1].forEach(s => { const o = { c: 0x1c1b1a, m: [0.9, 0, 0], l: [7, 0, 0, s] }, P = [[0.09, 0, 0.03 * s], [0.12, 0, 0.32 * s], [-0.03, 0, 0.68 * s], [-0.1, 0, 0.36 * s], [-0.09, 0, 0.03 * s]]; for (let i = 1; i < 4; i++) { M.tri(P[0], P[i], P[i + 1], o); M.tri(P[0], P[i + 1], P[i], o); } });
  }

  // Bewegung der Gelenke; gleiche Formel für Bild und Schatten. iAn: x Phase, y Weite, z Heben/Grasen, w Zusatz
  const G_ANIM = `
    attribute vec4 aC, aL, iAn; attribute vec3 aS, iA, iB, iC;
    void rotZ(inout vec3 p, inout vec3 n, vec2 c, float a) { float C = cos(a), S = sin(a); vec2 q = p.xy - c; p.xy = c + vec2(q.x * C - q.y * S, q.x * S + q.y * C); n.xy = vec2(n.x * C - n.y * S, n.x * S + n.y * C); }
    void rotX(inout vec3 p, inout vec3 n, vec2 c, float a) { float C = cos(a), S = sin(a); vec2 q = p.yz - c; p.yz = c + vec2(q.x * C - q.y * S, q.x * S + q.y * C); n.yz = vec2(n.y * C - n.z * S, n.y * S + n.z * C); }
    void anim(inout vec3 p, inout vec3 n) {
      float j = floor(aL.x + 0.5), ph = iAn.x, am = iAn.y;
      if (j < 0.5) return;
      if (j < 2.5) { float a = ph + (j < 1.5 ? 0.0 : 3.14159); if (p.y < aL.w) rotZ(p, n, vec2(aL.y, aL.w), -am * 1.5 * max(0.0, sin(a - 1.1)) - am * 0.12); rotZ(p, n, aL.yz, am * (sin(a) * 0.95 + 0.06)); }
      else if (j < 4.5) { float s = j < 3.5 ? 1.0 : -1.0, a = ph + (j < 3.5 ? 3.14159 : 0.0); if (p.y < aL.w) rotZ(p, n, vec2(aL.y, aL.w), 0.18 + am * 0.7 + iAn.z * 0.4); rotZ(p, n, aL.yz, am * sin(a) * 0.8); rotX(p, n, vec2(1.42, 0.2 * s), -s * (0.06 + iAn.z * (2.5 + 0.3 * sin(iAn.w + s)))); }
      else if (j < 5.5) rotZ(p, n, aL.yz, -ph);
      else if (j < 6.5) { rotZ(p, n, aL.yz, -iAn.z * 1.22 * smoothstep(0.55, 0.85, p.x) + sin(iAn.w) * 0.04); }
      else if (j < 7.5) { float a = aL.w * ph; rotX(p, n, vec2(0.0), -a * smoothstep(0.0, 0.3, abs(p.z))); }
      else { float a = ph + (j < 8.5 ? 0.0 : j < 9.5 ? 3.14159 : j < 10.5 ? 4.4 : 1.26); if (p.y < aL.w) rotZ(p, n, vec2(aL.y, aL.w), -am * 1.1 * max(0.0, sin(a - 1.2))); rotZ(p, n, aL.yz, am * sin(a) * 0.6); }
    }`;

  window.RideLife = {
    /** seed: gemeinsamer Startwert mit Freunden; ohne ist jede Fahrt anders */
    create(THREE, A, world, scene, hooks, seed) {
      rnd = seed ? seeded(seed) : Math.random;
      const root = new THREE.Group(); scene.add(root);
      const roads = world.roads, pass = roads[0], trk = world.trk, kit = world.kit, B = kit.B, SIGN = kit.SIGN;
      const NET = trk.netz || null;                                                          // echtes Strassennetz mit Kreuzungen; ohne: Rundkurs Pass und Dorf
      const town = NET ? [] : roads.filter(r => r.town), main = NET ? roads[NET.haupt] : town[0], side = town.slice(1);

      // ---------- Strassen: Bogenlänge + Position entlang der Strasse ----------
      roads.forEach((r, i) => { r.ri = i; r.cum = [0]; for (let k = 1; k < r.pts.length; k++) r.cum.push(r.cum[k - 1] + Math.hypot(r.pts[k].x - r.pts[k - 1].x, r.pts[k].z - r.pts[k - 1].z)); r.len = r.cum[r.cum.length - 1]; });
      function at(r, d, o) {
        d = clamp(d, 0, r.len); const n = r.pts.length;
        let i = o && o.i != null ? o.i : Math.floor(d / r.len * (n - 1)); if (!(i >= 0 && i <= n - 2)) i = Math.floor(d / r.len * (n - 1)); i = Math.max(0, Math.min(n - 2, i));
        while (i < n - 2 && r.cum[i + 1] < d) i++; while (i > 0 && r.cum[i] > d) i--;
        const a = r.pts[i], b = r.pts[Math.min(n - 1, i + 1)], f = clamp((d - r.cum[i]) / ((r.cum[i + 1] - r.cum[i]) || 1), 0, 1);
        let tx = lerp(a.tx, b.tx, f), tz = lerp(a.tz, b.tz, f); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l;
        const res = o || {}; res.i = i; res.x = lerp(a.x, b.x, f); res.z = lerp(a.z, b.z, f); res.h = lerp(a.h, b.h, f); res.tx = tx; res.tz = tz; if (a.b !== undefined) res.b = lerp(a.b, b.b, f); return res;
      }
      // Einmündungen: Ende einer Nebenstrasse -> Stelle auf der anderen Strasse
      const joints = NET ? NET.joints : [];
      side.forEach(r => [0, 1].forEach(e => { const p = r.pts[e ? r.pts.length - 1 : 0]; let b = null, bd = 11; town.forEach(q => { if (q !== r) q.pts.forEach((w, i) => { const d = Math.hypot(w.x - p.x, w.z - p.z); if (d < bd) { bd = d; b = { road: r, end: e, to: q, d: q.cum[i] }; } }); }); if (b) joints.push(b); }));
      const jointOf = (r, e) => joints.find(j => j.road === r && j.end === e);

      // ---------- Kehren der Passstrasse finden ----------
      const P = pass.pts, hp = [], T0 = trk.tunnel, G0 = trk.gallery;
      if (NET) roads.forEach(r => { if (r.rang > 2) return; const Q = r.pts; let last = null; for (let i = r.von + 26; i < r.bis - 26; i++) { const a = Q[i - 22], b = Q[i + 22], ang = Math.acos(clamp(a.tx * b.tx + a.tz * b.tz, -1, 1)); if (ang < 0.62 || Q[i].ort || joints.some(j => (j.to === r && Math.abs(j.d - r.cum[i]) < 24))) continue; if (last && i - last.i < 60) { if (ang > last.ang) { last.i = i; last.ang = ang; } } else hp.push(last = { i, ang, r }); } });
      else for (let i = 22; i < P.length - 22; i++) { const a = P[i - 22], b = P[i + 22], ang = Math.acos(clamp(a.tx * b.tx + a.tz * b.tz, -1, 1)); if (ang > 0.95) { const last = hp[hp.length - 1]; if (last && i - last.i < 60) { if (ang > last.ang) { last.i = i; last.ang = ang; } } else hp.push({ i, ang }); } }
      hp.forEach((k, n) => { const r = k.r = k.r || pass, P = r.pts, a = P[k.i - 22], b = P[k.i + 22], p = P[k.i], mx = (a.x + b.x) / 2 - p.x, mz = (a.z + b.z) / 2 - p.z, l = Math.hypot(mx, mz) || 1; k.ix = mx / l; k.iz = mz / l; k.no = n + 1; k.d = r.cum[k.i]; });
      const ortBei = p => NET.orte.reduce((a, b) => (b[1] - p.x) ** 2 + (b[2] - p.z) ** 2 < (a[1] - p.x) ** 2 + (a[2] - p.z) ** 2 ? b : a)[0], woK = (k, alt) => NET ? `bei ${ortBei(k.r.pts[k.i])}` : `${alt} Kehre ${k.no}`;
      // Faire Stelle: nicht im Tunnel, in der Galerie oder in der Landezone einer Sprungkuppe
      const fair = (d, r = pass) => { const i = at(r, d).i; if (NET) return i > r.von + 45 && i < r.bis - 45 && !r.pts[i].ort && !joints.some(j => j.to === r && Math.abs(j.d - d) < 32); if (d < 60 || d > pass.len - 60) return false; if ((i > T0.i0 - 45 && i < T0.i1 + 45) || (i > G0.i0 - 45 && i < G0.i1 + 45)) return false; return !trk.jumps.some(j => Math.abs(i - j.i) < 75); };
      const fairD = (a, b, r = pass) => { for (let k = 0; k < 60; k++) { const d = rr(a, b); if (fair(d, r)) return d; } return null; };

      // ---------- Zeichnen: je Art ein Netz mit Kopien ----------
      const U = kit.U, lifeMat = kit.patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), sh => {
        Object.assign(sh.uniforms, U);
        kit.rep(sh, 'vertexShader', '#include <common>', '#include <common>\n' + G_ANIM + '\nuniform sampler2D tM1; uniform vec4 uB; varying vec3 vCo, vSu, vLp; varying vec4 vSp;');
        kit.rep(sh, 'vertexShader', '#include <beginnormal_vertex>', 'vec3 aniP = position, objectNormal = normal; anim(aniP, objectNormal);');
        kit.rep(sh, 'vertexShader', '#include <begin_vertex>', `vec3 transformed = aniP; float sl = floor(aC.a + 0.5); vCo = sl < 0.5 ? aC.rgb : aC.rgb * (sl < 1.5 ? iA : sl < 2.5 ? iB : iC); vSu = aS; vLp = position; vec2 mu = (vec2(instanceMatrix[3].x, instanceMatrix[3].z) - uB.xy) * uB.zw; vSp = vec4(iB, step(0.5, iC.x) * step(iC.y, 0.01) * step(0.5, sl)); vLp.z += (iC.z) * 40.0; float vs = texture2D(tM1, mu).g; vSu.z = aS.z + (vs < 0.5 ? 10.0 : 0.0);`);
        kit.rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nvarying vec3 vCo, vSu, vLp; varying vec4 vSp; uniform sampler2D tNoise;');
        kit.rep(sh, 'fragmentShader', '#include <map_fragment>', 'float shd = vSu.z > 5.0 ? 0.0 : 1.0, glow = vSu.z > 5.0 ? vSu.z - 10.0 : vSu.z; vec3 lc = vCo; if (vSp.w > 0.5) { float sp = texture2D(tNoise, vec2(vLp.x * 0.115 + vLp.z * 0.05, vLp.y * 0.10 + vLp.z * 0.13)).r; lc = mix(lc, vSp.rgb, smoothstep(0.50, 0.53, sp)); lc *= 0.88 + 0.2 * texture2D(tNoise, vLp.xy * 1.7).b; } diffuseColor.rgb = lc;');
        kit.rep(sh, 'fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = vSu.x;'); kit.rep(sh, 'fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vSu.y;');
        kit.rep(sh, 'fragmentShader', '#include <emissivemap_fragment>', 'totalEmissiveRadiance += vCo * glow;');
        kit.rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= shd; reflectedLight.directSpecular *= shd;');
      }, 'leben');
      const lifeDepth = kit.patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), sh => { kit.rep(sh, 'vertexShader', '#include <common>', '#include <common>\n' + G_ANIM); kit.rep(sh, 'vertexShader', '#include <begin_vertex>', 'vec3 transformed = position, nn = normal; anim(transformed, nn);'); }, 'lebenS');
      const kinds = {}, _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _s = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3(), _c = new THREE.Color();
      function kind(name, build, cap, shadow = true) {
        const M = new Model(THREE); build(M); const g = M.geo(), mesh = new THREE.InstancedMesh(g, lifeMat, cap), at4 = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), mk = n => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3); g.setAttribute(n, a); return a; };
        g.setAttribute('iAn', at4); const K = { name, mesh, an: at4, a: mk('iA'), b: mk('iB'), c: mk('iC'), n: 0, cap, tris: M.count(), items: [] }; g.instanceCount = Infinity; [mesh.instanceMatrix, at4, K.a, K.b, K.c].forEach(x => x.setUsage(THREE.DynamicDrawUsage));
        mesh.onBeforeShadow = () => { K.nA = mesh.count; mesh.count = K.nS; }; mesh.onAfterShadow = () => { mesh.count = K.nA; }; mesh.count = 0; mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.customDepthMaterial = lifeDepth; root.add(mesh); kinds[name] = K; return K;
      }
      const rgb = c => { _c.set(c); return [_c.r, _c.g, _c.b]; };
      // it: { g: Position/Drehung/Sichtbarkeit, an: [4], ca, cb, cc: Farben, scale, lean }
      const item = (k, it) => { it.an = it.an || [0, 0, 0, 0]; ['ca', 'cb', 'cc'].forEach(q => { if (!Array.isArray(it[q])) it[q] = rgb(it[q] === undefined ? 0xffffff : it[q]); }); it.scale = it.scale || 1; it.far = it.far || 420; kinds[k].items.push(it); return it; };
      const holder = (x = 0, y = 0, z = 0, ry = 0) => { const g = new THREE.Object3D(); g.rotation.order = 'YXZ'; g.position.set(x, y, z); g.rotation.y = ry; return g; };
      const W = world.view; function sync(cx, cz) {
        const vl = Math.hypot(W.x, W.z);
        for (const nm in kinds) {
          const K = kinds[nm]; let n = 0, nS = 0;
          for (let pass2 = 0; pass2 < 2; pass2++) { for (const it of K.items) {                                     // zuerst die nahen (mit Schatten), dann die fernen im Blickfeld
            const g = it.g; if (!g.visible) continue; const dx = g.position.x - cx, dz = g.position.z - cz, d2 = dx * dx + dz * dz; if (d2 > it.far * it.far || n >= K.cap || (d2 < 2300) !== (pass2 === 0)) continue;
            if (pass2 && vl > 0.2 && (dx * W.x + dz * W.z) / vl < 0.42 * Math.sqrt(d2)) continue;
            _e.set(g.rotation.x + (it.lean || 0), g.rotation.y, g.rotation.z); _q.setFromEuler(_e); _s.setScalar(it.scale); _m.compose(g.position, _q, _s); _m.toArray(K.mesh.instanceMatrix.array, n * 16);
            K.an.array.set(it.an, n * 4); K.a.array.set(it.ca, n * 3); K.b.array.set(it.cb, n * 3); K.c.array.set(it.cc, n * 3); n++;
          } if (!pass2) nS = n; } K.nS = nS;
          K.mesh.count = n; K.mesh.visible = n > 0; if (n) [K.mesh.instanceMatrix, K.an, K.a, K.b, K.c].forEach(a => { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; });
        }
      }
      const baseUpdate = world.update; world.update = (x, z, t) => { baseUpdate(x, z, t); sync(x, z); };

      kind('car', M => car(M, false), 26); kind('kombi', M => car(M, true), 18); kind('van', van, 6); kind('bus', bus, 2); kind('tractor', tractor, 2); kind('moto', moto, 4); kind('velo', velo, 6); kind('mensch', M => person(M), 48); kind('kuh', cow, 44); kind('schirm', glider, 4, false); kind('vogel', bird, 12, false);

      const skinTone = 1, shirts = [0x8f2f28, 0x2c3e50, 0x3f6b4a, 0xb0683a, 0xd9d6cc, 0x5b4a66, 0x39618a, 0xb99a3a, 0x3c7a72, 0x4a5866, 0x23262a, 0x777d80, 0xc9bfa8], pantsC = [0x1f2a3a, 0x26282b, 0x4a3b2a, 0x3d4f5f, 0x5e5a54, 0x1a1b1d, 0x30415a], hairC = [0x2a1d14, 0x4a3426, 0x7a5a33, 0x15120f, 0x9a948a, 0x5a3a22];
      const carColors = [0x9ea3a7, 0x23292f, 0x6e1416, 0xd8d8d5, 0x2c3a30, 0x0d0e10, 0x2b4a72, 0x8d8268, 0x565b60, 0x3a3f45, 0xc9cacb, 0x1c2f4a];
      const human = (x, y, z, ry, o = {}) => item('mensch', Object.assign({ g: holder(x, y, z, ry), ca: pick(shirts), cb: pick(pantsC), cc: pick(hairC), scale: rr(0.92, 1.05), far: 170 }, o));

      // ---------- Fahrzeuge ----------
      const vehicles = [], dyn = [];
      const TYPES = {
        car: { len: 4.25, wid: 1.8, vmax: 15, aLat: 2.6, r: 0.32 }, van: { len: 5.05, wid: 2.0, vmax: 13, aLat: 2.1, r: 0.35 },
        bus: { len: 11.5, wid: 2.5, vmax: 11, aLat: 1.5, r: 0.49 }, tractor: { len: 3.4, wid: 2.0, vmax: 6.5, aLat: 1.5, r: 0.8 },
        cyclist: { len: 1.75, wid: 0.6, vmax: 6, aLat: 2.5, r: 0.335 }, moto: { len: 2.1, wid: 0.8, vmax: 21, aLat: 5.5, r: 0.31 }
      };
      function addVehicle(type, road, d, dir) {
        const T = TYPES[type], g = holder(), k = type === 'car' ? (rnd() < 0.45 ? 'kombi' : 'car') : type === 'cyclist' ? 'velo' : type;
        const it = item(k, { g, ca: type === 'bus' ? 0xd9a90b : type === 'van' ? pick([0xe4e4e0, 0xe4e4e0, 0x39424b, 0x8c1d1b]) : type === 'moto' ? pick([0xb5460b, 0x1d2731, 0x8e1a16, 0xd0d2d4, 0x24563a, 0x0f1012]) : type === 'cyclist' ? pick([0xb03024, 0x2a5f8c, 0xb99a1e, 0x141414, 0xd0d2d4]) : pick(carColors), cb: type === 'moto' ? pick([0x15161a, 0x2a333d, 0x5a1a18, 0x8a8c8e]) : pick([0xa83226, 0x2c5f8a, 0xc0a02a, 0x2e7a4a, 0xd9d9d4]), cc: pick([0xe4e4e0, 0x131416, 0x9a2018, 0xc09a1a, 0x2a5a8a]) });
        const v = { type, T, road, d, dir, v: T.vmax * 0.6, vmax: T.vmax * rr(0.85, 1.1), b: { g, it }, o: {}, wait: 0, honkT: 0, ignoreT: 0, x: 0, z: 0, fx: 1, fz: 0, hl: T.len / 2, hw: T.wid / 2, lean: 0, ph: 0, spin: 0, ox: 0, oz: 0, oa: 0, turned: 0 };
        vehicles.push(v); dyn.push(v); return v;
      }
      const farFrom = (r, S, minD) => { for (let k = 0; k < 30; k++) { const d = rr(5, r.len - 5), p = at(r, d); if (!S || (p.x - S.x) ** 2 + (p.z - S.z) ** 2 > minD * minD) return d; } return rr(5, r.len - 5); };
      const laneOf = (v, r) => v.type === 'cyclist' ? r.w / 2 - 0.7 : v.type === 'bus' ? r.w / 4 + 0.1 : r.w / 4 + 0.05;
      // Auf eine andere Strasse wechseln; der kleine Versatz wird weich ausgeglichen
      const _w = {};
      function route(v, road, d, dir) { v.road = road; v.d = clamp(d, 0.5, road.len - 0.5); v.dir = dir; v.o.i = null; const p = at(road, v.d, _w); _w.i = null; const fx = p.tx * dir, fz = p.tz * dir, l = laneOf(v, road), nx = p.x - fz * l, nz = p.z + fx * l; v.ox = v.x - nx; v.oz = v.z - nz; if (Math.hypot(v.ox, v.oz) > 14) v.ox = v.oz = 0; let da = Math.atan2(-v.fz, v.fx) - Math.atan2(-fz, fx); v.oa = Math.atan2(Math.sin(da), Math.cos(da)); v.turned = 3; }
      // Netz: Kreuzungen als Knoten, Strassenstücke als Kanten. Sackgassen fallen weg, am Kartenrand wird vor der Abschrankung gewendet
      const kanten = []; if (NET) {
        const Kn = [], st = roads.map(() => []), knoten = (x, z) => { let k = Kn.find(q => !q.wende && Math.hypot(q.x - x, q.z - z) < 7); if (!k) Kn.push(k = { x, z, aus: [] }); return k; };
        joints.forEach(j => { if (j.road.rang > 3 || j.to.rang > 3) return; const p = at(j.to, j.d, {}), k = knoten(p.x, p.z); st[j.to.ri].push({ k, d: j.d }); st[j.road.ri].push({ k, d: j.end ? j.road.len : 0 }); });
        roads.forEach(r => { const S = st[r.ri], a = r.von > 4, b = r.bis < r.pts.length - 5, da = r.cum[r.von], db = r.cum[r.bis]; if (r.rang > 3) return; if (r.rang < 2) [[a, da], [b, db]].forEach(([rand, d]) => { if (!rand) return; const p = at(r, d, {}), k = { x: p.x, z: p.z, aus: [], wende: true }; Kn.push(k); S.push({ k, d }); });
          const L = S.filter(q => (!a || q.d >= da) && (!b || q.d <= db)).sort((u, v) => u.d - v.d); for (let i = 1; i < L.length; i++) if (L[i].k !== L[i - 1].k) { const e = { road: r, a: L[i - 1], b: L[i], da: true }; kanten.push(e); e.a.k.aus.push(e); e.b.k.aus.push(e); } });
        for (let weg = true; weg;) { weg = false; kanten.forEach(e => { if (e.da) for (const k of [e.a.k, e.b.k]) if (!k.wende && k.aus.filter(q => q.da).length < 2) { e.da = false; weg = true; } }); }
        for (let i = kanten.length - 1; i >= 0; i--) if (!kanten[i].da) kanten.splice(i, 1); Kn.forEach(k => { k.aus = k.aus.filter(e => e.da); });
      }
      const kanteBei = (road, d) => { let b = null, bd = 1e9; for (const e of kanten) if (e.road === road) { const q = Math.max(e.a.d - d, d - e.b.d, 0); if (q < bd) { bd = q; b = e; } } return b; };
      /** Fahrzeug im Netz: nächste Kante wählen, an der Kreuzung abbiegen; gibt die erlaubte Geschwindigkeit zurück */
      function netzFahrt(v) {
        let e = v.kante; if (!e || e.road !== v.road || v.d < e.a.d - 2 || v.d > e.b.d + 2) { e = v.kante = kanteBei(v.road, v.d); v.next = null; } if (!e) return 3;
        const z = v.dir > 0 ? e.b : e.a, rest = (z.d - v.d) * v.dir;
        if (rest < 34 && (!v.next || v.next.dir0 !== v.dir)) {
          let O = z.k.aus.filter(q => q !== e && !(v.type === 'bus' && q.road.rang > 2)); if (!O.length || z.k.wende) O = [e];
          const g = O.map(q => [4, 3.4, 2.4, 0.5][q.road.rang] * (q.road === v.road ? 1.7 : 1)); let u = rnd() * g.reduce((a, b) => a + b, 0), i = 0; while (i < O.length - 1 && (u -= g[i]) > 0) i++;
          const q = O[i], ab = q === e ? (v.dir > 0 ? q.b : q.a) : q.a.k === z.k ? q.a : q.b; v.next = { e: q, d: ab.d, dir: q === e ? -v.dir : ab === q.a ? 1 : -1, dir0: v.dir };
        }
        if (rest < (v.next && v.next.e.road !== v.road ? 2.5 : 0.5) && v.next) { const q = v.next; v.next = null; v.kante = q.e; if (q.e.road !== v.road || q.dir !== v.dir) route(v, q.e.road, q.d + q.dir * (q.e.road !== v.road ? 2.5 : 1), q.dir); }
        else if (v.next && (v.next.e.road !== v.road || v.next.dir !== v.dir)) return Math.max(2.6, 3.4 + rest * 0.42);
        return 40;
      }
      const netzPlatz = (minD, max = 2) => { const L = kanten.filter(e => e.road.rang <= max), G = L.reduce((s, e) => s + e.b.d - e.a.d, 0); let b = null; for (let k = 0; k < 40; k++) { let u = rnd() * G, e = L[0]; for (const q of L) { e = q; if ((u -= q.b.d - q.a.d) <= 0) break; } const d = clamp(e.b.d + u, e.a.d + 1, e.b.d - 1), p = at(e.road, d); b = { road: e.road, d }; if ((p.x - world.spawn.x) ** 2 + (p.z - world.spawn.z) ** 2 > minD * minD && !vehicles.some(v => v.road === e.road && Math.abs(v.d - d) < 14)) break; } return b; };
      const setz = (v, minD, max) => { const p = netzPlatz(minD, max); v.road = p.road; v.d = p.d; return v; };
      // Innerorts-Abschnitt einer Strasse [von, bis] in Metern
      const innerorts = r => { let b = null; for (let i = r.von; i < r.bis;) { if (!r.pts[i].ort) { i++; continue; } let j = i; while (j < r.bis && r.pts[j].ort) j++; if (!b || j - i > b[1] - b[0]) b = [i, j]; i = j + 1; } return b && b[1] - b[0] > 60 ? [r.cum[b[0]] + 6, r.cum[b[1]] - 6] : null; };
      function atEnd(v) {
        if (NET) return;
        const e = v.dir > 0 ? 1 : 0;
        if (v.road === pass) return route(v, main, e ? 1 : main.len - 1, v.dir);                                    // Rundkurs: Pass -> Dorf -> Pass
        if (v.road === main) return v.dom === 'town' && rnd() < 0.7 ? route(v, main, e ? main.len - 1 : 1, -v.dir) : route(v, pass, e ? 1 : pass.len - 1, v.dir);
        const j = jointOf(v.road, e); if (j) return route(v, j.to, j.d, rnd() < 0.5 ? 1 : -1); route(v, v.road, e ? v.road.len - 1 : 1, -v.dir);
      }

      // ---------- Zufallsereignisse für diese Fahrt ----------
      const today = [], hpUse = shuffle(hp.slice());
      const ev = { cowsRoad: rnd() < 0.7, gravel: rnd() < 0.65, fans: rnd() < 0.8, works: rnd() < 0.5, bikes: rnd() < 0.75, bus: rnd() < 0.6, tractor: rnd() < 0.6, gliders: rnd() < 0.8, camera: rnd() < 0.85 };
      const passTraffic = ['car', 'car', 'car', 'car', 'van', 'moto', 'moto']; if (ev.bus) passTraffic.push('bus'); if (ev.tractor) passTraffic.push('tractor');
      if (NET) passTraffic.concat(['car', 'car', 'car', 'van', 'car', 'car']).forEach((t, k) => setz(addVehicle(t, pass, 0, rnd() < 0.5 ? 1 : -1), 90, k > 9 ? 3 : 2).dom = 'netz');
      else passTraffic.forEach(t => { const v = addVehicle(t, pass, 0, rnd() < 0.5 ? 1 : -1); v.dom = 'pass'; v.d = farFrom(pass, world.spawn, 120); });
      if (ev.bikes) { const n = 2 + Math.floor(rnd() * 3), d0 = NET ? rr(pass.cum[pass.von] + 80, pass.cum[pass.bis] - 80) : rr(500, pass.len * 0.45); for (let k = 0; k < n; k++) { const v = addVehicle('cyclist', pass, d0 - k * 4.5, 1); v.dom = NET ? 'netz' : 'pass'; v.group = true; } today.push(NET ? `${n} Velofahrer unterwegs` : `${n} Velofahrer am Aufstieg`); }
      if (ev.bus) today.push(NET ? 'Linienbus unterwegs' : 'Linienbus am Pass'); if (ev.tractor) today.push('Traktor unterwegs');
      if (!NET) ['car', 'car', 'car', 'car', 'van', 'car'].forEach((t, k) => { const r = k < 3 ? main : pick(side), v = addVehicle(t, r, 0, rnd() < 0.5 ? 1 : -1); v.dom = 'town'; v.vmax = Math.min(v.vmax, rr(10.5, 13)); v.d = farFrom(r, world.spawn, 40); });

      // ---------- Parkierte Autos: Dorfplatz, Garagenplätze, Berghaus, Gassenrand ----------
      const _yaw = p => Math.atan2(-p.tz, p.tx);
      const park = (x, z, yaw) => { if ((x - world.spawn.x) ** 2 + (z - world.spawn.z) ** 2 < 400) return; for (const o of dyn) if (o.type === 'parked' && (o.x - x) ** 2 + (o.z - z) ** 2 < 5) return; const q = world.nearRoad(x, z, 1); if (q && q.d < q.road.w / 2 + (NET ? 2.4 : 0.9)) return; const g = holder(x, world.ground(x, z).h, z, yaw), v = rnd() < 0.12; item(v ? 'van' : rnd() < 0.45 ? 'kombi' : 'car', { g, ca: v ? 0xe4e4e0 : pick(carColors), far: 300 }); dyn.push({ type: 'parked', x, z, fx: Math.cos(yaw), fz: -Math.sin(yaw), hl: v ? 2.5 : 2.1, hw: 0.9 }); };
      if (NET) NET.stell.forEach(p => { if (rnd() < 0.42 && !world.hitObstacle(p.x, p.z) && !world.ground(p.x, p.z).road && world.nearRoad(p.x, p.z, 1)) park(p.x, p.z, p.yaw + PI / 2 + (rnd() < 0.5 ? PI : 0)); });
      else for (let k = 0; k < 6; k++) if (rnd() < 0.7) park(world.plaza.x - 8 + k * 2.75, world.plaza.z + 7.2, PI / 2 + (rnd() < 0.3 ? PI : 0));
      kit.parking.forEach(p => { for (let k = 0; k < 5; k++) if (rnd() < 0.6) { const q = world.nearRoad(p.x, p.z, 4), t = q ? _yaw(q.p) : 0, dx = p.x - (q ? q.p.x : p.x), dz = p.z - (q ? q.p.z : p.z), l = Math.hypot(dx, dz) || 1, a = -9 + k * 3; park(p.x + dx / l * 3.5 + Math.cos(t) * a, p.z + dz / l * 3.5 - Math.sin(t) * a, Math.atan2(dz / l, -dx / l)); } });
      kit.houses.forEach(h => { if (h.type !== 'heim' || rnd() < 0.4) return; const c = Math.cos(h.yaw), s = Math.sin(h.yaw), u = -h.w / 2 - 1.9, w = h.d / 2 - 0.2, x = h.x + u * c + w * s, z = h.z - u * s + w * c; if (!world.hitObstacle(x + 2.4 * s, z + 2.4 * c)) park(x + 1.6 * s, z + 1.6 * c, h.yaw - PI / 2 + (rnd() < 0.5 ? PI : 0)); });
      side.forEach(r => { for (let k = 0; k < 3; k++) { const d = rr(22, r.len - 22), p = at(r, d), lat = -(r.w / 2 + 1.18), x = p.x - p.tz * lat, z = p.z + p.tx * lat; if (world.otherRoad(x, z, r.ri) > 9) park(x, z, _yaw(p) + PI); } });

      // ---------- Fussgänger ----------
      const peds = [];
      if (NET) { const G = roads.filter(r => r.rang <= 3).map(r => ({ r, b: innerorts(r) })).filter(g => g.b), H = G.filter(g => g.r === main || g.r.rang < 3); for (let k = 0; k < 24 && G.length; k++) { const g = rnd() < 0.6 && H.length ? pick(H) : pick(G); peds.push({ it: human(0, 0, 0, 0), r: g.r, lo: g.b[0], hi: g.b[1], d: rr(g.b[0], g.b[1]), dir: rnd() < 0.5 ? 1 : -1, side: g.r.geh[1] && !g.r.geh[-1] ? 1 : g.r.geh[-1] && !g.r.geh[1] ? -1 : rnd() < 0.5 ? 1 : -1, sp: rr(1.0, 1.5), stopT: 0, dodge: 0, dodgeV: 0, amp: 0, o: {}, off: rr(-0.2, 0.2) }); } }
      else for (let k = 0; k < 26; k++) { const r = rnd() < 0.6 ? main : pick(side); peds.push({ it: human(0, 0, 0, 0), r, d: rr(5, r.len - 5), dir: rnd() < 0.5 ? 1 : -1, side: r === main ? (rnd() < 0.5 ? 1 : -1) : 1, sp: rr(1.0, 1.5), stopT: 0, dodge: 0, dodgeV: 0, amp: 0, o: {}, off: rr(-0.35, 0.35) }); }
      // Leute auf dem Dorfplatz, die einfach dastehen und reden
      for (let g = 0; g < (NET ? 7 : 3); g++) { const st = NET && pick(NET.stell), x = NET ? st.x + rr(-4, 4) : world.plaza.x + rr(-11, 11), z = NET ? st.z + rr(-4, 4) : world.plaza.z + rr(-7, 3); if (world.hitObstacle(x, z)) continue; if (NET && (world.ground(x, z).road || dyn.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < 12))) continue; const n = 2 + Math.floor(rnd() * 2); for (let k = 0; k < n; k++) { const a = k / n * 2 * PI + rr(-0.3, 0.3), px = x + Math.cos(a) * 0.62, pz = z + Math.sin(a) * 0.62; human(px, world.terrainH(px, pz), pz, Math.atan2(Math.sin(a), -Math.cos(a)), { an: [0, 0, 0, rr(0, 6)] }); } }

      // ---------- Kühe ----------
      const cows = [], herdA = rnd() < 0.5;
      const meadowOK = (x, z) => { const gr = world.ground(x, z); if (gr.road || world.hitObstacle(x, z)) return false; const q = world.nearRoad(x, z, 1); if (q && q.d < q.road.w / 2 + 3) return false; return Math.abs(world.terrainH(x + 2, z) - world.terrainH(x - 2, z)) + Math.abs(world.terrainH(x, z + 2) - world.terrainH(x, z - 2)) < 1.7; };
      function cowAt(x, z, yaw) {
        const u = rnd(), spot = herdA ? u < 0.75 : u < 0.3, g = holder(x, world.terrainH(x, z), z, yaw);
        // C = [1, 0, Muster] schaltet im Shader das Fellmuster ein
        const it = item('kuh', { g, ca: spot ? 0xd9d2c4 : pick([0x6b4327, 0x7d5636, 0x5a4a3c, 0x8a6a48]), cb: spot ? pick([0x15130f, 0x4a2816]) : 0x3f2a1a, cc: spot ? [1, 0, rnd()] : [0, 0, 0], scale: rr(0.92, 1.06), far: 330, an: [0, 0, 1, rr(0, 6)] });
        const c = { g, it, x, z, yaw, t: rnd() * 10, state: 'graze', walkT: 0, type: 'cow', hl: 1.15, hw: 0.45, fx: Math.cos(yaw), fz: -Math.sin(yaw), amp: 0 }; cows.push(c); dyn.push(c); return c;
      }
      for (let h = 0; h < (NET ? 7 : 5); h++) {
        const w = NET ? pick(roads.filter(r => r.rang <= 5 && r.len > 300)) : pass, d = NET ? rr(w.cum[w.von] + 30, w.cum[w.bis] - 30) : h < 2 ? rr(60, 560) : rr(pass.len * 0.12, pass.len * 0.95), p = at(w, d), sd = rnd() < 0.5 ? 1 : -1, off = rr(18, 38); if (NET && p.i !== undefined && w.pts[p.i].ort) continue; const cx = p.x - p.tz * off * sd, cz = p.z + p.tx * off * sd, n = 4 + Math.floor(rnd() * 5);
        for (let k = 0; k < n; k++) { const x = cx + rr(-14, 14), z = cz + rr(-14, 14); if (meadowOK(x, z) && !(NET && NET.wald(x, z)) && !cows.some(c => (c.x - x) ** 2 + (c.z - z) ** 2 < 9)) cowAt(x, z, rr(0, 6.28)); }
      }
      let roadCows = null;
      if (ev.cowsRoad && hpUse.length > 2) {
        const k = hpUse.shift(), d = k.d + rr(45, 75), r = k.r;
        if (fair(d, r)) {
          const p = at(r, d); roadCows = { d, x: p.x, z: p.z, list: [] };
          for (let j = 0; j < 3 + Math.floor(rnd() * 2); j++) { const pp = at(r, d + j * 3.4), lat = rr(-2.2, 2.2), c = cowAt(pp.x - pp.tz * lat, pp.z + pp.tx * lat, _yaw(pp) + rr(1.1, 2.0) * (rnd() < 0.5 ? 1 : -1)); c.onRoad = true; c.g.position.y = world.ground(c.x, c.z).h; roadCows.list.push(c); }
          warn(d - 110, 1, SIGN.wCow, r); warn(d + 130, -1, SIGN.wCow, r); today.push(`Kühe auf der Strasse ${woK(k, 'nach')}`);
        }
      }
      // Warndreieck am Strassenrand; dir = Fahrtrichtung, für die es gilt
      function warn(d, dir, cell, r = pass) { const p = at(r, clamp(d, 5, r.len - 5)), l = (r.w / 2 + 1.0) * dir, x = p.x - p.tz * l, z = p.z + p.tx * l, y = Math.min(world.terrainH(x, z), p.h); B.at(x, z); B.post(x, y, z, p.h + 2.1 - y); B.sign([x - p.tx * 0.05 * dir, p.h + 1.8, z - p.tz * 0.05 * dir], _yaw(p) + (dir > 0 ? PI : 0), 0.95, 0.95, cell, 'tri'); }

      // ---------- Rollsplitt in einer Kehre ----------
      let gravel = null; const baseGround = world.ground;
      if (ev.gravel && hpUse.length) {
        const k = hpUse.shift(), r = k.r, P = r.pts, d0 = k.d - 28, d1 = k.d + 22; gravel = { road: r, P, i0: r.cum.findIndex(c => c >= d0), i1: r.cum.findIndex(c => c >= d1), k };
        const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d'); for (let n = 0; n < 3600; n++) { const s = rnd() * 2.4 + 0.6, u = 120 + rnd() * 70, x = rnd() * 256, y = rnd() * 256; g.fillStyle = 'rgba(20,18,16,.5)'; g.fillRect(x + 0.7, y + 0.8, s, s); g.fillStyle = `rgba(${u | 0},${u * 0.95 | 0},${u * 0.86 | 0},1)`; g.fillRect(x, y, s, s); }
        const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.anisotropy = 4;
        const pos = [], uv = [], idx = [], col = [], w = r.w * 0.42, prof = [[-1.15, 0], [-0.6, 0.85], [0, 0.4], [0.6, 0.85], [1.15, 0]];
        for (let i = gravel.i0; i <= gravel.i1; i++) { const p = P[i], off = Math.sin((i - gravel.i0) * 0.2) * 0.5, f = clamp(Math.min(i - gravel.i0, gravel.i1 - i) / 9, 0, 1); prof.forEach(([s, a]) => { pos.push(p.x - p.tz * (w * s + off), p.h + (NET ? p.b * (w * s + off) + 0.02 : 0) + 0.045, p.z + p.tx * (w * s + off)); uv.push(s * 2.1, i * 0.55); col.push(1, 1, 1, a * f); }); if (i > gravel.i0) for (let q = 0; q < 4; q++) { const b = (i - gravel.i0) * 5 + q, a = b - 5; idx.push(a, a + 1, b, b, a + 1, b + 1); } }
        const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); gg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); gg.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); gg.setIndex(idx); gg.computeVertexNormals();
        const gm = new THREE.Mesh(gg, new THREE.MeshStandardMaterial({ map: tex, transparent: true, vertexColors: true, roughness: 1, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); gm.receiveShadow = true; root.add(gm);
        warn(k.d - 80, 1, SIGN.wGravel, r); warn(k.d + 80, -1, SIGN.wGravel, r); today.push(`Rollsplitt ${woK(k, 'in')}`);
        world.ground = (x, z) => { const r = baseGround(x, z); if (r.road) { const P = gravel.P, a = P[gravel.i0], b = P[gravel.i1], m = P[gravel.k.i], cx = (a.x + b.x + 2 * m.x) / 4, cz = (a.z + b.z + 2 * m.z) / 4; if ((x - cx) ** 2 + (z - cz) ** 2 < 900) { const q = world.nearRoad(x, z, 1); if (q && q.road === gravel.road && q.pi >= gravel.i0 && q.pi <= gravel.i1) { r.mu = 0.74; r.gravel = true; } } } return r; };
      }

      // ---------- Zuschauer in einer Kehre ----------
      let fans = null;
      if (ev.fans && hpUse.length) {
        const k = hpUse.shift(), p = k.r.pts[k.i], pass = k.r; fans = { k, x: p.x, z: p.z, list: [], cheerT: 0 };
        for (let n = 0; n < 13; n++) { const along = rr(-10, 10), dist = -rr(pass.w / 2 + 2.4, pass.w / 2 + 5.5) * (rnd() < 0.25 ? -1 : 1), x = p.x + k.ix * dist + p.tx * along, z = p.z + k.iz * dist + p.tz * along; if (baseGround(x, z).road || world.hitObstacle(x, z)) continue; const it = human(x, world.terrainH(x, z), z, Math.atan2(z - p.z, p.x - x) + rr(-0.3, 0.3), { an: [0, 0, 0, n * 1.7] }); it.y0 = it.g.position.y; it.wave = 0; fans.list.push(it); }
        today.push(`Zuschauer ${woK(k, 'in')} – zeig einen Wheelie`);
      }

      // ---------- Baustelle neben der Strasse ----------
      const wr = NET ? roads[pick([0, 0, 1, 4])] : pass, dw = ev.works ? fairD(wr.len * 0.2, wr.len * 0.85, wr) : null;
      if (dw !== null) {
        const pass = wr, sd = rnd() < 0.5 ? 1 : -1, or = { l: 'lack', c: 0xd9480c, fine: true, cast: true }, wh = { l: 'lack', c: 0xf0f0ea, fine: true };
        for (let n = 0; n < 9; n++) { const p = at(pass, dw + n * 3), lat = (pass.w / 2 + 0.15) * sd, x = p.x - p.tz * lat, z = p.z + p.tx * lat; if (NET) p.h += p.b * lat; B.at(x, z); B.box(x, p.h + 0.02, z, 0.36, 0.04, 0.36, _yaw(p), or); B.cyl(x, p.h + 0.04, z, 0.135, 0.028, 0.5, 9, or); B.cyl(x, p.h + 0.22, z, 0.096, 0.071, 0.11, 9, wh); }
        const p = at(pass, dw + 13), lat = (pass.w / 2 + 3.2) * sd, x = p.x - p.tz * lat, z = p.z + p.tx * lat, y = world.terrainH(x, z), yel = { l: 'lack', c: 0xe0a008, cast: true }, dk = { l: 'gummi', c: 0x3a3b3d, cast: true };
        B.frame(x, y, z, _yaw(p)); [-0.85, 0.85].forEach(s => { B.box(0, 0.36, s, 2.7, 0.62, 0.42, 0, dk); B.cyl(0, 0, 0, 0.01, 0.01, 0.01, 3, dk); }); B.box(0, 0.8, 0, 1.3, 0.24, 1.3, 0, dk); B.box(-0.35, 1.35, 0, 2.1, 0.85, 1.9, 0, yel); B.box(0.35, 1.75, 0.5, 1.15, 1.6, 0.92, 0, { l: 'glas', c: 0x222b30, cast: true }); B.box(0.35, 2.58, 0.5, 1.22, 0.08, 1.0, 0, yel); [[-0.2, 0.06], [0.9, 0.06], [-0.2, 0.94], [0.9, 0.94]].forEach(([u, w]) => B.box(u, 1.75, w, 0.07, 1.6, 0.07, 0, yel));
        const bar = (a, b, w, o) => { const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w, h = 0.13, q = [[a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny], [a[0] + nx, a[1] + ny]]; B.poly(q.map(v => [v[0], v[1], -0.35 + h]), null, o); B.poly(q.slice().reverse().map(v => [v[0], v[1], -0.35 - h]), null, o); for (let k = 0; k < 4; k++) { const u = q[k], v = q[(k + 1) % 4]; B.poly([[u[0], u[1], -0.35 + h], [u[0], u[1], -0.35 - h], [v[0], v[1], -0.35 - h], [v[0], v[1], -0.35 + h]], null, o); } };
        bar([0.7, 1.4], [2.3, 3.3], 0.17, yel); bar([2.3, 3.3], [3.5, 1.5], 0.13, yel); bar([0.9, 1.5], [1.6, 2.9], 0.05, { l: 'stahl', c: 0xb9bec2 }); bar([3.5, 1.5], [3.25, 0.75], 0.3, dk);
        const wx = x - p.tx * 4.2, wz = z - p.tz * 4.2; human(wx, world.terrainH(wx, wz), wz, Math.atan2(p.tx * sd, p.tz * sd), { ca: 0xd9540a, cb: 0xb84a0c, cc: 0xe6e6e0, scale: 1, an: [0, 0, 0.12, 0] });
        warn(dw - 70, 1, SIGN.wWorks, wr); warn(dw + 95, -1, SIGN.wWorks, wr); dyn.push({ type: 'works', x, z, fx: p.tx, fz: p.tz, hl: 1.5, hw: 1.15 }); today.push(NET ? `Baustelle bei ${ortBei(p)}` : 'Baustelle am Pass');
      }

      // ---------- Blitzer an der Hauptstrasse ----------
      let radar = null;
      if (ev.camera) {
        const ib = NET && innerorts(main), d = NET ? rr(ib[0] + 20, ib[1] - 20) : rr(60, main.len - 60), p = at(main, d), s = rnd() < 0.5 ? 1 : -1, lat = (main.w / 2 + 1.75) * s, x = p.x - p.tz * lat, z = p.z + p.tx * lat, yw = _yaw(p), gy = { l: 'lack', c: 0x8f9498, cast: true };
        const ry = NET ? world.terrainH(x, z) : 0; B.at(x, z); B.cyl(x, ry, z, 0.07, 0.07, 1.5, 8, gy); B.box(x, ry + 1.85, z, 0.42, 0.72, 0.46, yw, gy); [-1, 1].forEach(q => { B.box(x + p.tx * 0.215 * q, ry + 1.98, z + p.tz * 0.215 * q, 0.02, 0.2, 0.3, yw, { l: 'glas', c: 0x15181a, fine: true }); B.box(x + p.tx * 0.215 * q, ry + 1.7, z + p.tz * 0.215 * q, 0.02, 0.16, 0.3, yw, { l: 'glas', c: 0x7a1510, fine: true }); });
        radar = { x, z, t: 0 }; today.push('Blitzer im Dorf (50 km/h)');
      }
      B.finish(kit.statMat);

      // ---------- Gleitschirme und Vögel ----------
      const gliders = [], birds = [];
      if (ev.gliders) { for (let n = 0; n < 1 + Math.floor(rnd() * 3); n++) { const g = holder(), c = at(pass, rr(pass.len * 0.3, pass.len * 0.7)); item('schirm', { g, ca: pick([0xc9bd1c, 0xa82c22, 0x2148a8, 0xd0560c, 0x6e3a86]), cb: pick([0xe8e8e2, 0x1b2733]), cc: 0x2a2d31, far: 2500 }); gliders.push({ g, cx: c.x + rr(-80, 80), cz: c.z + rr(-80, 80), R: rr(40, 85), a: rr(0, 6.28), w: rr(0.06, 0.1) * (rnd() < 0.5 ? 1 : -1), y: world.passTop + rr(50, 170), rnd: seed ? seeded(1 + Math.floor(rnd() * 1e9)) : Math.random }); } today.push(NET ? 'Gleitschirmflieger am Himmel' : 'Gleitschirmflieger über dem Pass'); }
      for (let n = 0; n < 11; n++) { const g = holder(), it = item('vogel', { g, scale: n >= 8 ? 2.4 : 1, far: n >= 8 ? 700 : 260 }), c = n < 5 ? NET ? { x: world.plaza.x + rr(-120, 120), z: world.plaza.z + rr(-90, 90), y: world.terrainH(world.plaza.x, world.plaza.z) + rr(20, 38) } : { x: rr(-120, 140), z: rr(350, 470), y: rr(20, 38) } : (() => { const p = at(pass, rr(0, pass.len)); return { x: p.x, z: p.z, y: p.h + rr(25, 70) }; })(); birds.push({ g, it, c, R: rr(12, 40), a: rr(0, 6.28), w: rr(0.25, 0.6) * (rnd() < 0.5 ? 1 : -1), f: rr(7, 11), big: n >= 8 }); }

      // ---------- Kollisionen für die Physik ----------
      const baseHit = world.hitObstacle; let lastHit = null;
      world.hitObstacle = (x, z) => {
        if (baseHit(x, z)) return true;
        for (const o of dyn) { const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > 64) continue; const la = dx * o.fx + dz * o.fz, lt = -dx * o.fz + dz * o.fx; if (Math.abs(la) < o.hl && Math.abs(lt) < o.hw - 0.08) { lastHit = o; return true; } }
        return false;
      };
      // Berührung mit einem Fahrzeug: seitlich streifen oder leicht auffahren wirft niemanden um
      world.brush = (x, z, vx, vz) => {
        for (const o of dyn) {
          const dx = x - o.x, dz = z - o.z; if (dx * dx + dz * dz > 64) continue;
          const la = dx * o.fx + dz * o.fz, lt = -dx * o.fz + dz * o.fx, pLa = o.hl - Math.abs(la), pLt = o.hw - 0.08 - Math.abs(lt); if (pLa <= 0 || pLt <= 0) continue;
          lastHit = o; const ov = o.v || 0, rx = vx - o.fx * ov, rz = vz - o.fz * ov, sL = Math.sign(lt) || 1, sA = Math.sign(la) || 1, sd = pLt < 0.42 || pLt < pLa, nx = sd ? -o.fz * sL : o.fx * sA, nz = sd ? o.fx * sL : o.fz * sA;
          return { side: sd, nx, nz, pen: sd ? pLt : pLa, close: Math.max(0, -(rx * nx + rz * nz)), fx: o.fx, fz: o.fz, v: ov };
        }
        return null;
      };
      const hitNames = { car: 'Auto', van: 'Lieferwagen', bus: 'Bus', tractor: 'Traktor', cyclist: 'Velofahrer', moto: 'Töff', parked: 'parkiertem Auto', cow: 'Kuh', works: 'Bagger' };

      // ---------- Aktualisierung ----------
      const tp = {}, tq = {}, tr = {}; let cheerCool = 0, skyT = 0, followT = -1e9;
      /** mp (mit Freunden): { who: alle, die gerade fahren, T: gemeinsame Zeit in s, guest: der Host bestimmt } */
      function update(dt, S, mp) {
        const t = performance.now() / 1000, who = mp ? mp.who : [S], follow = !!mp && mp.guest && t - followT < 1.5;
        const near2 = (x, z) => { let d = S ? (x - S.x) ** 2 + (z - S.z) ** 2 : 1e9; for (const p of who) if (p !== S) d = Math.min(d, (x - p.x) ** 2 + (z - p.z) ** 2); return d; };
        for (const v of vehicles) {
          const T = v.T; v.turned -= dt;
          // Abzweigung an einer Einmündung, sonst weiter; am Ende auf die Anschlussstrasse
          if (!follow && v.road.town && v.turned <= 0 && v.dom === 'town') for (const j of joints) if (j.to === v.road && Math.abs(j.d - v.d) < Math.max(0.5, v.v * dt)) { v.turned = 1.5; if (rnd() < 0.35 && v.v < 9) route(v, j.road, j.end ? j.road.len - 1 : 1, j.end ? -1 : 1); break; }
          const vN = NET && !follow ? netzFahrt(v) : 40;
          if (!follow && (v.d < 0.9 || v.d > v.road.len - 0.9)) { if (v.dir > 0 ? v.d > 5 : v.d < 5) atEnd(v); }
          const r = v.road, p = at(r, v.d, v.o), fx = p.tx * v.dir, fz = p.tz * v.dir, q = at(r, v.d + v.dir * 22, tq), dAng = Math.acos(clamp(p.tx * q.tx + p.tz * q.tz, -1, 1));
          let vT = Math.min(v.vmax, Math.sqrt(T.aLat * 22 / Math.max(dAng, 0.02)));                                              // Kurventempo
          if (NET) { vT = Math.min(vT * (r.rang === 0 && !r.pts[p.i].ort ? 1.25 : 1), vN); if (r.pts[p.i].ort) vT = Math.min(vT, r.rang > 2 ? 8 : 12.8); else if (r.rang > 2) vT = Math.min(vT, 9); }
          if (r.town) { vT = Math.min(vT, 13.2); const rest = v.dir > 0 ? r.len - v.d : v.d; if (r !== main && rest < 18) vT = Math.min(vT, 3.2 + rest * 0.35); if (r === main && v.dom === 'town') for (const j of joints) if (j.to === main && (j.d - v.d) * v.dir > 0 && (j.d - v.d) * v.dir < 16 && Math.sin(j.d * 9 + v.vmax * 50) > 0.2) vT = Math.min(vT, 8.4); }
          if (v.type === 'cyclist') vT = (q.h - p.h) * v.dir > 0.5 ? 4.3 : Math.min(11, vT * 1.6);                                 // bergauf langsam
          v.ignoreT -= dt; let block = 1e9, isPlayer = false;
          const check = (ox, oz, ofx, ofz, ohl, ohw, pl) => {                                                                    // Hindernisse voraus
            const dx = ox - v.x, dz = oz - v.z, along = dx * fx + dz * fz; if (along <= 0 || along > 14 + v.v * 1.6) return;
            const lat = -dx * fz + dz * fx, cross = Math.abs(ofx * fz - ofz * fx) > 0.7, zone = cross ? (lat > -0.5 ? 4.5 : 2.0) : T.wid / 2 + ohw + 0.35; if (Math.abs(lat) < zone) { const gap = along - v.hl - ohl; if (gap < block) { block = gap; isPlayer = pl; } }
          };
          if (v.ignoreT <= 0) { for (const o of dyn) if (o !== v && o.type !== 'works' && o.type !== 'parked') check(o.x, o.z, o.fx, o.fz, o.hl, o.hw, false); if (S) for (const p of who) check(p.x, p.z, Math.cos(p.psi), -Math.sin(p.psi), 1.0, 0.5, true); }
          if (block < 1e8) vT = Math.min(vT, Math.max(0, (block - 2.2) * 0.9));
          if (v.v < 0.3 && vT < 0.3) { v.wait += dt; if (v.wait > 3.5 && !isPlayer) { v.ignoreT = 2.2; v.wait = 0; } } else v.wait = 0;
          v.honkT -= dt;
          if (isPlayer && block < 10 && v.v < 2 && v.honkT <= 0 && v.type !== 'cyclist' && v.type !== 'tractor') { v.honkT = rr(3, 6); hooks.onEvent && hooks.onEvent('horn', { v, x: v.x, z: v.z, bus: v.type === 'bus' }); }
          if (follow) v.v += (v.nv - v.v) * Math.min(1, dt * 8); else v.v += clamp(vT - v.v, -7 * dt, (v.type === 'moto' ? 4 : 1.8) * dt); v.d += v.dir * v.v * dt;
          if (v.corr) { const c = v.corr * (1 - Math.exp(-dt * 5)); v.d = clamp(v.d + c, 0.5, r.len - 0.5); v.corr = Math.abs(v.corr - c) < 0.005 ? 0 : v.corr - c; }      // sanft auf die Meldung des Hosts einschwenken
          const k = Math.exp(-dt * 1.9); v.ox *= k; v.oz *= k; v.oa *= k; const lane = laneOf(v, r), ca = Math.cos(v.oa), sa = Math.sin(v.oa);
          v.x = p.x - fz * lane + v.ox; v.z = p.z + fx * lane + v.oz; v.fx = fx * ca + fz * sa; v.fz = fz * ca - fx * sa;
          const dist2 = S ? (v.x - S.x) ** 2 + (v.z - S.z) ** 2 : 0, vis = dist2 < 420 * 420; v.b.g.visible = vis; if (!vis) continue;
          const g = v.b.g, it = v.b.it, h = lerp(p.h, at(r, v.d, tp).h, 0.5), hA = at(r, v.d + v.dir * v.hl, tp).h, hB = at(r, v.d - v.dir * v.hl, tr).h;
          g.position.set(v.x, h + 0.02 + (NET ? p.b * lane * v.dir : 0), v.z); if (NET) g.rotation.x = -Math.atan(p.b * v.dir); g.rotation.y = Math.atan2(-v.fz, v.fx); g.rotation.z = Math.atan2(hA - hB, v.hl * 2); v.spin = (v.spin + v.v * dt / T.r) % (2 * PI); it.an[0] = v.spin;
          const turn = Math.sign((p.tx * q.tz - p.tz * q.tx) * v.dir);
          if (v.type === 'moto' || v.type === 'cyclist') { const lt = clamp(Math.atan(v.v * v.v * dAng / 22 / 9.81) * turn, -0.8, 0.8) * (v.type === 'moto' ? 1 : 0.6); v.lean += (lt - v.lean) * Math.min(1, dt * 3); it.lean = v.lean; }
          else { const lt = clamp(-v.v * v.v * dAng / 22 / 9.81 * turn * 0.16, -0.05, 0.05); v.lean += (lt - v.lean) * Math.min(1, dt * 3); it.lean = v.lean; }                      // Aufbau neigt sich nach aussen
          if (hooks.onVehicle) hooks.onVehicle(v, dist2);
        }
        // Fussgänger
        for (const f of peds) {
          const g = f.it.g, dist2 = S ? (g.position.x - S.x) ** 2 + (g.position.z - S.z) ** 2 : 0;
          if (f.stopT > 0) f.stopT -= dt; else if (!follow && rnd() < dt * 0.04) f.stopT = rr(2, 8);
          if (f.corr) { const c = f.corr * (1 - Math.exp(-dt * 3)); f.d += c; f.corr = Math.abs(f.corr - c) < 0.01 ? 0 : f.corr - c; }
          const sp = f.stopT > 0 ? 0 : f.sp; f.d += f.dir * sp * dt; const lo = f.lo || 9, hi = f.hi || f.r.len - 9; if (f.d < lo || f.d > hi) { f.dir *= -1; f.d = clamp(f.d, lo, hi); }
          if (dist2 > 190 * 190) { g.visible = false; const p = at(f.r, f.d, f.o); g.position.set(p.x, 0, p.z); continue; } g.visible = true;
          const p = at(f.r, f.d, f.o); if (S) for (const o of who) if ((g.position.x - o.x) ** 2 + (g.position.z - o.z) ** 2 < 16 && Math.abs(o.v) > 2) f.dodgeV = 3.2;                                                                                  // zur Seite springen
          f.dodge += f.dodgeV * dt; f.dodgeV *= 1 - Math.min(1, dt * 3); f.dodge *= 1 - Math.min(1, dt * 0.4);
          const lat = (f.r.w / 2 + (NET ? (f.r.geh[f.side] && f.r.geh[f.side][p.i] ? 0.85 : 0.35) : 1.25) + f.off + f.dodge) * f.side, x = p.x - p.tz * lat, z = p.z + p.tx * lat, w = sp + Math.abs(f.dodgeV) * 0.5; f.amp += (Math.min(0.55, w * 0.36) - f.amp) * Math.min(1, dt * 6); f.it.an[0] = (f.it.an[0] + w * dt * 4.6 / f.it.scale) % (2 * PI); f.it.an[1] = f.amp;
          g.position.set(x, world.ground(x, z).h + (Math.abs(f.dodgeV) > 1 ? 0.06 : 0) + Math.abs(Math.cos(f.it.an[0])) * 0.03 * f.amp - 0.012, z); g.rotation.y = Math.atan2(-p.tz * f.dir, p.tx * f.dir);
        }
        // Kühe: grasen, ab und zu ein paar Schritte, Strassenkühe trotten langsam weg
        let bell = 0;
        for (const c of cows) {
          const dist2 = S ? (c.x - S.x) ** 2 + (c.z - S.z) ** 2 : 1e9, an = c.it.an; if (dist2 < 3600) bell = Math.max(bell, 1 - Math.sqrt(dist2) / 60);
          if (dist2 > 340 * 340 && (!mp || near2(c.x, c.z) > 340 * 340)) { c.g.visible = false; continue; } c.g.visible = true;
          if (c.ex || c.ez) { const k = 1 - Math.exp(-dt * 3); c.x += c.ex * k; c.z += c.ez * k; c.ex *= 1 - k; c.ez *= 1 - k; if (Math.abs(c.ex) + Math.abs(c.ez) < 0.01) c.ex = c.ez = 0; } c.t += dt; let amp = 0;
          if (c.state === 'graze') { an[2] += ((c.onRoad ? 0.15 : 1) - an[2]) * Math.min(1, dt * 1.5); an[3] = c.t * 0.9; if (!follow && rnd() < dt * (c.onRoad ? 0.25 : 0.05)) { c.state = 'walk'; c.walkT = rr(2, 5); if (!c.onRoad) c.yaw += rr(-0.8, 0.8); } }
          else {
            an[2] += (0.12 - an[2]) * Math.min(1, dt * 2); amp = 0.5; const sp = 0.7, nx = c.x + Math.cos(c.yaw) * sp * dt, nz = c.z - Math.sin(c.yaw) * sp * dt, roadNow = baseGround(nx, nz).road;
            if (c.onRoad || !roadNow) { c.x = nx; c.z = nz; } else c.yaw += 1.5; c.walkT -= dt; if (c.walkT <= 0) { c.state = 'graze'; if (c.onRoad && !baseGround(c.x, c.z).road) c.onRoad = false; } an[0] = (an[0] + dt * 3.6) % (2 * PI);
          }
          c.amp += (amp - c.amp) * Math.min(1, dt * 4); an[1] = c.amp;
          if (S && c.state === 'graze') for (const p of who) if ((c.x - p.x) ** 2 + (c.z - p.z) ** 2 < 64 && Math.abs(p.v) > 3) { c.state = 'walk'; c.walkT = 3; c.yaw = Math.atan2(-(c.z - p.z), c.x - p.x); break; }                                // aufgeschreckt: weg von dir
          c.fx = Math.cos(c.yaw); c.fz = -Math.sin(c.yaw); let da = c.yaw - c.g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); c.g.rotation.y += da * Math.min(1, dt * 2.5);
          const on = c.onRoad || baseGround(c.x, c.z).road, hh = (x, z) => on ? baseGround(x, z).h : world.terrainH(x, z); c.g.position.set(c.x, hh(c.x, c.z) - 0.02, c.z); c.g.rotation.z = Math.atan2(hh(c.x + c.fx * 0.6, c.z + c.fz * 0.6) - hh(c.x - c.fx * 0.6, c.z - c.fz * 0.6), 1.2);
        }
        // Zuschauer
        if (fans && S) {
          const d2 = (fans.x - S.x) ** 2 + (fans.z - S.z) ** 2, near = d2 < 55 * 55, wheelie = S.wheelie && S.wheelie.on && S.th > 0.25; cheerCool -= dt;
          if (near && d2 < 32 * 32 && wheelie && cheerCool <= 0) { cheerCool = 8; fans.cheerT = 3.5; hooks.onEvent && hooks.onEvent('cheer', { big: S.th > 0.45 }); }
          for (const p of who) if (p !== S && p.th > 0.25 && p.wheelie && p.wheelie.on && (fans.x - p.x) ** 2 + (fans.z - p.z) ** 2 < 32 * 32) fans.cheerT = Math.max(fans.cheerT, 1.5);      // jubeln auch für Freunde
          fans.cheerT -= dt; const ex = fans.cheerT > 0;
          fans.list.forEach((f, n) => { const w = ex ? 1 : near ? 0.62 + 0.38 * Math.sin(n * 2.1) : 0; f.wave += (w - f.wave) * Math.min(1, dt * 5); f.an[2] = f.wave; f.an[3] = t * (ex ? 14 : 5) + n * 1.7; f.g.position.y = f.y0 + (ex ? Math.max(0, Math.sin(t * 9 + n * 1.7)) * 0.28 : 0); });
        }
        if (radar && S) { radar.t -= dt; const d2 = (radar.x - S.x) ** 2 + (radar.z - S.z) ** 2; if (d2 < 14 * 14 && Math.abs(S.v) * 3.6 > 55 && radar.t <= 0) { radar.t = 8; hooks.onEvent && hooks.onEvent('radar', { kmh: Math.abs(S.v) * 3.6 }); } }
        let sky = dt; if (mp) { sky = Math.max(0, mp.T - skyT); skyT = Math.max(skyT, mp.T); }                                                       // am Himmel zählt nur die gemeinsame Uhr
        gliders.forEach(g => { g.a += g.w * sky; const low = world.terrainH(g.cx, g.cz) + 25; for (let q = sky; q > 0; q -= 0.5) { g.y -= 0.9 * Math.min(q, 0.5); if (g.y < low) g.y = world.passTop + 110 + g.rnd() * 80; } g.g.position.set(g.cx + Math.cos(g.a) * g.R, g.y, g.cz + Math.sin(g.a) * g.R); g.g.rotation.set(Math.sign(g.w) * 0.25, -g.a - Math.sign(g.w) * PI / 2, 0); });
        birds.forEach(b => { b.a += b.w * sky * (b.big ? 0.4 : 1); b.g.position.set(b.c.x + Math.cos(b.a) * b.R, b.c.y + Math.sin(b.a * 0.7) * 3, b.c.z + Math.sin(b.a) * b.R); b.g.rotation.y = -b.a - Math.sign(b.w) * PI / 2; b.it.an[0] = b.big ? 0.12 + Math.sin(t * 1.6) * 0.1 : Math.sin(t * b.f) * 0.75; });
        return { bell, gravel: false };
      }

      // ---------- Abgleich mit Freunden: der Host meldet, die anderen folgen ----------
      const TAU = 2 * PI;
      function packCars(T) { const n = vehicles.length, b = new DataView(new ArrayBuffer(6 + n * 4)); b.setUint8(0, 16); b.setUint8(1, n); b.setUint32(2, T); vehicles.forEach((v, i) => { const o = 6 + i * 4; b.setUint8(o, v.road.ri | (v.dir > 0 ? 128 : 0)); b.setUint16(o + 1, clamp(Math.round(v.d * 10), 0, 65535)); b.setUint8(o + 3, clamp(Math.round(v.v * 6), 0, 255)); }); return b.buffer; }
      const WK = NET ? 25 : 40;                                        // Schritte je Meter; grosse Karten brauchen mehr Reichweite
      function packWalk(T) { const c = cows.length, p = peds.length, b = new DataView(new ArrayBuffer(7 + c * 6 + p * 3)); b.setUint8(0, 17); b.setUint8(1, c); b.setUint8(2, p); b.setUint32(3, T); let o = 7; cows.forEach(q => { b.setInt16(o, clamp(Math.round(q.x * WK), -32768, 32767)); b.setInt16(o + 2, clamp(Math.round(q.z * WK), -32768, 32767)); b.setUint8(o + 4, Math.round(((q.yaw % TAU) + TAU) % TAU / TAU * 256) & 255); b.setUint8(o + 5, (q.state === 'walk' ? 1 : 0) | (q.onRoad ? 2 : 0)); o += 6; }); peds.forEach(q => { b.setUint16(o, clamp(Math.round(q.d * 20), 0, 65535)); b.setUint8(o + 2, (q.dir > 0 ? 1 : 0) | (q.stopT > 0 ? 2 : 0)); o += 3; }); return b.buffer; }
      /** Meldung des Hosts übernehmen; now = gemeinsame Zeit in ms. Passt etwas nicht, bleibt alles, wie es ist */
      function apply(buf, now) {
        const b = new DataView(buf), k = b.getUint8(0);
        if (k === 16) {
          const n = b.byteLength > 6 ? b.getUint8(1) : -1; if (n !== vehicles.length || b.byteLength !== 6 + n * 4) return false; const age = clamp((now - b.getUint32(2)) / 1000, 0, 1);
          for (let i = 0; i < n; i++) if (!roads[b.getUint8(6 + i * 4) & 127]) return false;
          vehicles.forEach((v, i) => { const o = 6 + i * 4, q = b.getUint8(o), r = roads[q & 127], dir = q & 128 ? 1 : -1, sp = b.getUint8(o + 3) / 6, d = clamp(b.getUint16(o + 1) / 10 + dir * sp * age, 0.5, r.len - 0.5); v.nv = sp; if (v.road !== r || v.dir !== dir) { route(v, r, d, dir); v.v = sp; v.corr = 0; } else { const e = d - v.d; if (Math.abs(e) > 12) { v.d = d; v.o.i = null; v.corr = 0; } else v.corr = e; } });
          followT = performance.now() / 1000; return true;
        }
        if (k === 17) {
          const c = b.byteLength > 7 ? b.getUint8(1) : -1, p = c < 0 ? -1 : b.getUint8(2); if (c !== cows.length || p !== peds.length || b.byteLength !== 7 + c * 6 + p * 3) return false; let o = 7;
          cows.forEach(q => { const x = clamp(b.getInt16(o) / WK, world.bounds.x0, world.bounds.x1), z = clamp(b.getInt16(o + 2) / WK, world.bounds.z0, world.bounds.z1), f = b.getUint8(o + 5); q.yaw = b.getUint8(o + 4) / 256 * TAU; q.onRoad = !!(f & 2); if (f & 1) { q.state = 'walk'; q.walkT = Math.max(q.walkT, 0.8); } else q.state = 'graze'; if (Math.hypot(x - q.x, z - q.z) > 6) { q.x = x; q.z = z; q.ex = q.ez = 0; } else { q.ex = x - q.x; q.ez = z - q.z; } o += 6; });
          peds.forEach(q => { const d = clamp(b.getUint16(o) / 20, 0, q.r.len), f = b.getUint8(o + 2); q.dir = f & 1 ? 1 : -1; q.stopT = f & 2 ? 1 : 0; const e = d - q.d; if (Math.abs(e) > 6) { q.d = d; q.corr = 0; } else q.corr = e; o += 3; }); return true;
        }
        return false;
      }
      rnd = Math.random;                                                                      // ab jetzt läuft jede Welt für sich weiter

      return {
        update, today, packCars, packWalk, apply, hairpins: hp, vehicles, kanten, dbg: () => ({ fans, roadCows, gravel, cows, peds, kinds, joints, dw, radar }),
        hitName() { const o = lastHit; lastHit = null; return o ? hitNames[o.type] || null : null; },
        nearestVehicles(S, n = 2) { return vehicles.map(v => ({ v, d: Math.hypot(v.x - S.x, v.z - S.z) })).sort((a, b) => a.d - b.d).slice(0, n); },
        inTown(S) { return world.townMask(S.x, S.z) > 0.5; }
      };
    }
  };
})();

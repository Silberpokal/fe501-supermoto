/* =====================================================================
   Baukasten für weitere Motorräder: Materialien, Räder, Kette, Dekor.
   ---------------------------------------------------------------------
   Die FE 501 (js/bike.js) trägt ihre Bausteine selbst und bleibt davon
   unberührt. Neue Modelle holen sich hier, was an jedem Bike gleich
   funktioniert, und bestimmen Masse, Farben und Formen selbst.
   Koordinaten: x vorne, y oben, z rechts, Meter.
   ===================================================================== */
window.bikeKit = function (THREE, H, opt = {}) {
  const D = Math.PI / 180, V3 = THREE.Vector3, S = [1, -1], K = { D, S };
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (p, q, t) => p + (q - p) * t;
  K.lerp = lerp; K.clamp = clamp; K.ax = s => (s > 0 ? 'z+' : 'z-'); K.side = s => (s > 0 ? 'rechts' : 'links');
  K.mir = (pts, s) => pts.map(p => [p[0], p[1], p[2] * s]);

  // ---------- Materialien ----------
  const mk = K.mk = o => new THREE.MeshPhysicalMaterial(Object.assign({ side: THREE.DoubleSide }, o));
  const tex = K.tex = (w, h, draw, rep) => { const t = H.canvasTex(w, h, draw); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
  const bumpTex = K.bumpTex = (w, h, draw, rep) => { const t = tex(w, h, draw, rep || [1, 1]); t.colorSpace = THREE.NoColorSpace; return t; };
  const noise = K.noise = (c, w, h, lo, hi) => { const im = c.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = lo + Math.random() * (hi - lo); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } c.putImageData(im, 0, 0); };
  K.gloss = (o = {}) => mk(Object.assign({ color: 0x060607, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.0 }, o));
  /** Lack mit Dekor, Zeichenkoordinaten = Meter im Seitenprofil */
  K.deco = (bounds, draw, o = {}, px = 1400) => K.gloss(Object.assign({ color: 0xffffff, map: H.decal(bounds, draw, px) }, o));
  /** Durchsichtiger Aufdruck */
  K.print = (t, o) => mk(Object.assign({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }, o));
  K.castB = bumpTex(128, 128, (c, w, h) => { noise(c, w, h, 90, 165); c.globalAlpha = 0.5; c.filter = 'blur(1px)'; c.drawImage(c.canvas, 0, 0); }, [28, 28]);
  K.leatherB = bumpTex(64, 64, (c, w, h) => { noise(c, w, h, 100, 160); }, [40, 40]);
  /** Köpergewebe (Carbon): UV in Metern, ein Feld = pitch */
  K.carbon = (pitch = 0.0075, o = {}) => {
    const n = 8, px = 512, q = px / n, draw = bump => (c, w) => {
      c.fillStyle = bump ? '#555' : '#060708'; c.fillRect(0, 0, w, w);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const up = ((x + y) % 4) < 2, g = up ? c.createLinearGradient(x * q, 0, x * q + q, 0) : c.createLinearGradient(0, y * q, 0, y * q + q);
        const a = bump ? (up ? '#8a8a8a' : '#4a4a4a') : up ? '#33373b' : '#0e0f11', b = bump ? (up ? '#ffffff' : '#7a7a7a') : up ? '#6d747b' : '#1c1f22';
        g.addColorStop(0, a); g.addColorStop(0.5, b); g.addColorStop(1, a); c.fillStyle = g; c.fillRect(x * q + 1, y * q + 1, q - 2, q - 2);
      }
    }, r = 1 / (pitch * n);
    return K.gloss(Object.assign({ color: 0xffffff, map: tex(px, px, draw(false), [r, r]), roughness: 0.42, metalness: 0.15 }, o));
  };
  /** UV für Gewebe auf Körpern: Seiten zählen y, Oberseiten z, ohne Sprung an der Kante */
  K.weaveUV = g => { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i), p.getY(i) - Math.abs(p.getZ(i))); return g; };

  // ---------- kleine Teile ----------
  const bolt = K.bolt = (x, y, z, s, r, m, h = 0.005) => [H.cyl([x, y, z], [x, y, z + h * s], r, r * 0.92, 10), m];
  K.boltHex = (x, y, z, s, r, m, h = 0.005) => [H.cyl([x, y, z], [x, y, z + h * s], r, r, 6), m];
  K.ringBolts = (n, r, z0, z1, rad, rot, m) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2 + rot; return [H.cyl([Math.cos(a) * r, Math.sin(a) * r, z0], [Math.cos(a) * r, Math.sin(a) * r, z1], rad, rad, 10), m]; });
  K.shp = (pts, r) => H.poly(H.rpoly(pts, r));
  /** Schale mit Umlaufsinn passend zu den Normalen, entartete Dreiecke entfallen */
  K.shell = (...q) => {
    const g = H.shell(...q), P = g.attributes.position.array, N = g.attributes.normal.array, I = g.index.array, out = [], gr = g.groups.slice(); g.clearGroups();
    gr.forEach(({ start, count, materialIndex }) => {
      const o = out.length;
      for (let k = start; k < start + count; k += 3) {
        const a = I[k] * 3, b = I[k + 1] * 3, c = I[k + 2] * 3, e = [0, 1, 2].map(i => P[b + i] - P[a + i]), f = [0, 1, 2].map(i => P[c + i] - P[a + i]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        if (Math.hypot(...n) < 1e-13) continue; const d = [0, 1, 2].reduce((t, i) => t + n[i] * (N[a + i] + N[b + i] + N[c + i]), 0); d < 0 ? out.push(I[k], I[k + 2], I[k + 1]) : out.push(I[k], I[k + 1], I[k + 2]);
      }
      g.addGroup(o, out.length - o, materialIndex);
    });
    g.setIndex(out); return g;
  };

  // ---------- Räder ----------
  const RIM17 = K.RIM17 = 0.2159;
  /** Reifen: runde Supermoto-Kontur. grooves(gr) zeichnet die Rillen, gr(Punkte, Breite) in Bruchteilen von Umfangsfeld / Querschnitt */
  K.tire = (outer, w, n, grooves, col = '#262627') => {
    const hw = w / 2, h = outer - RIM17, prof = [[RIM17 + 0.002, -hw * 0.62], [RIM17 + 0.010, -hw * 0.80], [RIM17 + h * 0.22, -hw * 0.95], [RIM17 + h * 0.40, -hw], [RIM17 + h * 0.56, -hw * 0.985]], rs = RIM17 + h * 0.56, zs = hw * 0.985;
    for (let i = 1; i <= 14; i++) { const a = i / 15 * Math.PI / 2; prof.push([rs + (outer - rs) * Math.pow(Math.sin(a), 0.92), -zs * Math.pow(Math.cos(a), 0.86)]); }
    prof.push([outer, 0]); const full = [...prof, ...prof.slice(0, -1).reverse().map(q => [q[0], -q[1]])], g = H.lathe(full, 180), cum = [0];
    for (let i = 1; i < full.length; i++) cum.push(cum[i - 1] + Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]));
    const L = cum[cum.length - 1], uvA = g.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setY(i, cum[i % full.length] / L);
    const W = 512, Hh = 1024, draw = bump => c => {
      c.fillStyle = bump ? '#a0a0a0' : col; c.fillRect(0, 0, W, Hh);
      const im = c.getImageData(0, 0, W, Hh); for (let i = 0; i < W * Hh; i++) { const v = (Math.random() - 0.5) * (bump ? 20 : 9), y = Math.floor(i / W) / Hh, worn = bump ? 0 : 17 * Math.exp(-Math.pow((y - 0.5) / 0.18, 2)); for (let k = 0; k < 3; k++) im.data[i * 4 + k] += v + worn; } c.putImageData(im, 0, 0);
      c.strokeStyle = bump ? '#000' : '#0a0a0a'; c.lineCap = 'round';
      grooves((pts, lw) => { [-W, 0, W].forEach(o => { c.lineWidth = lw; c.beginPath(); pts.forEach((q, i) => i ? c.quadraticCurveTo(q[2] * W + o, q[3] * Hh, q[0] * W + o, q[1] * Hh) : c.moveTo(q[0] * W + o, q[1] * Hh)); c.stroke(); }); });
      c.lineWidth = 2; c.strokeStyle = bump ? '#d8d8d8' : '#313132'; [0.045, 0.06, 0.155, 0.165, 0.835, 0.845, 0.94, 0.955].forEach(y => { c.beginPath(); c.moveTo(0, y * Hh); c.lineTo(W, y * Hh); c.stroke(); });
    };
    return [g, mk({ map: tex(W, Hh, draw(false), [n, 1]), bumpMap: bumpTex(W, Hh, draw(true), [n, 1]), bumpScale: 5, roughness: 0.88, envMapIntensity: 0.55 })];
  };
  /** Schrift auf Flanke oder Felge, auf beiden Seiten richtig lesbar */
  K.ringText = (r0, r1, z, s, m) => {
    const g = new THREE.RingGeometry(r0, r1, 180, 1), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const th = i % 181 / 180, r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, s > 0 ? 1 - th : th, (r - r0) / (r1 - r0)); }
    if (s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } for (let i = 0; i < p.count; i++) g.attributes.normal.setZ(i, -1); }
    g.translate(0, 0, z * s); return [g, m];
  };
  K.ringTex = (txt, col, font) => tex(4096, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.font = font; c.fillStyle = col; c.textBaseline = 'middle'; txt.forEach(([t, x]) => c.fillText(t, x * w, h / 2)); });
  K.rimGeo = (r, w) => { const hw = w / 2; return H.lathe([[r - 0.021, -hw + 0.005], [r - 0.006, -hw - 0.0005], [r + 0.0065, -hw], [r + 0.008, -hw + 0.003], [r + 0.002, -hw + 0.008], [r - 0.003, -hw * 0.45], [r - 0.012, -hw * 0.25], [r - 0.012, hw * 0.25], [r - 0.003, hw * 0.45], [r + 0.002, hw - 0.008], [r + 0.008, hw - 0.003], [r + 0.0065, hw], [r - 0.006, hw + 0.0005], [r - 0.021, hw - 0.005], [r - 0.024, hw * 0.55], [r - 0.034, hw * 0.12], [r - 0.034, -hw * 0.12], [r - 0.024, -hw * 0.55], [r - 0.021, -hw + 0.005]], 180); };
  K.spokes = (hubR, zl, zr, rimR, n, mS, mN) => {
    const segs = [], nip = [], st = Math.PI * 2 / n;
    for (let i = 0; i < n; i++) {
      const sd = i % 2 ? 1 : -1, ah = i * st, dir = Math.floor(i / 2) % 2 ? 1 : -1, ar = ah + dir * 0.8, zh = sd > 0 ? zr + dir * 0.003 : zl + dir * 0.003;
      const a = [Math.cos(ah) * hubR, Math.sin(ah) * hubR, zh], b = [Math.cos(ar) * rimR, Math.sin(ar) * rimR, 0.007 * sd]; segs.push([a, b]);
      const t = 0.022 / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); nip.push([a.map((q, j) => b[j] + (q - b[j]) * t), b]);
    }
    return [H.instRods(segs, 0.00195, mS, 8), H.instRods(nip, 0.0033, mN, 8)];
  };
  /** Wave-Scheibe: tief gewellter Rand, schräge Langlöcher */
  K.waveRotor = (rOut, rIn, waves, amp, slots) => {
    const s = new THREE.Shape(), N = waves * 18;
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, q = (waves * a / (Math.PI * 2)) % 1, r = rOut - amp * Math.pow(Math.abs(Math.cos(Math.PI * q)), 5) - amp * 0.18 * Math.sin(2 * Math.PI * q); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    s.holes.push(H.circlePath(0, 0, rIn));
    for (let k = 0; k < slots; k++) {
      const a = (k + 0.5) / slots * Math.PI * 2, r0 = rIn + (rOut - amp - rIn) * 0.22, r1 = rIn + (rOut - amp - rIn) * 0.8, h = new THREE.Path(), w = 0.0024, a2 = a + (k % 2 ? 0.11 : -0.03), P0 = [Math.cos(a) * r0, Math.sin(a) * r0], P1 = [Math.cos(a2) * r1, Math.sin(a2) * r1], t = Math.atan2(P1[1] - P0[1], P1[0] - P0[0]);
      h.absarc(P0[0], P0[1], w, t + Math.PI * 1.5, t + Math.PI / 2, true); h.absarc(P1[0], P1[1], w, t + Math.PI / 2, t - Math.PI / 2, true); h.closePath(); s.holes.push(h);
    }
    return s;
  };
  K.carrier = (rOut, rIn, arms, thick = 0.012) => { const s = new THREE.Shape(); s.absarc(0, 0, rOut, 0, Math.PI * 2, false); s.holes.push(H.circlePath(0, 0, rIn)); for (let k = 0; k < arms; k++) { const a0 = k / arms * Math.PI * 2 + 0.13, a1 = (k + 1) / arms * Math.PI * 2 - 0.13, h = new THREE.Path(), ro = rOut - thick, ri = rIn + 0.016, m = (a0 + a1) / 2; h.moveTo(Math.cos(a0) * ro, Math.sin(a0) * ro); h.absarc(0, 0, ro, a0, a1, false); h.lineTo(Math.cos(m + 0.2) * ri, Math.sin(m + 0.2) * ri); h.lineTo(Math.cos(m - 0.2) * ri, Math.sin(m - 0.2) * ri); h.closePath(); s.holes.push(h); } return s; };
  K.gear = (rpitch, teeth, rHole, pk) => {
    const s = new THREE.Shape(), st = Math.PI * 2 / teeth, rr = rpitch - 0.0048, rt = rpitch + 0.0046, pts = [];
    for (let k = 0; k < teeth; k++) { const a0 = k * st; [[0, rr], [0.2, rr], [0.38, rt], [0.62, rt], [0.8, rr]].forEach(([f, r]) => pts.push([Math.cos(a0 + f * st) * r, Math.sin(a0 + f * st) * r])); }
    s.moveTo(...pts[0]); pts.slice(1).forEach(q => s.lineTo(...q)); s.holes.push(H.circlePath(0, 0, rHole));
    if (pk) for (let k = 0; k < pk.n; k++) { const a0 = (k + 0.5) / pk.n * Math.PI * 2 - pk.w / 2, a1 = a0 + pk.w, h = new THREE.Path(); h.moveTo(Math.cos(a0) * pk.r1, Math.sin(a0) * pk.r1); h.absarc(0, 0, pk.r1, a0, a1, false); h.absarc(0, 0, pk.r0, a1 - pk.w * 0.18, a0 + pk.w * 0.3, true); h.closePath(); s.holes.push(h); } return s;
  };

  // ---------- Kette: jedes Glied mit Laschen und Bolzen ----------
  K.chain = (c1, r1, c2, r2, z, mO, mI) => {
    const dx = c2[0] - c1[0], dy = c2[1] - c1[1], Dd = Math.hypot(dx, dy), u = [dx / Dd, dy / Dd], w = [-u[1], u[0]], sb = (r1 - r2) / Dd, cb = Math.sqrt(1 - sb * sb), mA = [sb * u[0] + cb * w[0], sb * u[1] + cb * w[1]], mB = [sb * u[0] - cb * w[0], sb * u[1] - cb * w[1]], top = mA[1] > mB[1] ? mA : mB, bot = top === mA ? mB : mA, pts = [];
    const arc = (c, r, m0, m1, th0, n) => { const a0 = Math.atan2(m0[1], m0[0]), a1 = Math.atan2(m1[1], m1[0]); let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; const alt = d > 0 ? d - 2 * Math.PI : d + 2 * Math.PI, th = Math.atan2(th0[1], th0[0]); if (Math.cos(a0 + alt / 2 - th) > Math.cos(a0 + d / 2 - th)) d = alt; for (let i = 1; i <= n; i++) { const a = a0 + d * i / n; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } };
    const sag = (a, b, s) => { for (let i = 1; i < 14; i++) { const t = i / 14; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s * 4 * t * (1 - t)]); } }, on = (c, r, m) => [c[0] + r * m[0], c[1] + r * m[1]];
    pts.push(on(c1, r1, top)); sag(pts[0], on(c2, r2, top), 0.004); pts.push(on(c2, r2, top)); arc(c2, r2, top, bot, u, 60); sag(on(c2, r2, bot), on(c1, r1, bot), 0.013); pts.push(on(c1, r1, bot)); arc(c1, r1, bot, top, [-u[0], -u[1]], 20);
    const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const L = cum[cum.length - 1], N = Math.round(L / 0.015875 / 2) * 2, pitch = L / N, pl = new THREE.Shape(), r = 0.0066, hp = pitch / 2;
    pl.moveTo(-hp, -r); pl.quadraticCurveTo(0, -r * 0.62, hp, -r); pl.absarc(hp, 0, r, -Math.PI / 2, Math.PI / 2, false); pl.quadraticCurveTo(0, r * 0.62, -hp, r); pl.absarc(-hp, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    const flat = g => g.index ? g.toNonIndexed() : g, plate = (zz, t) => { const g = new THREE.ExtrudeGeometry(pl, { depth: t, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, zz - t / 2); return flat(g); }, pin = (x, l, rad) => { const g = new THREE.CylinderGeometry(rad, rad, l, 8, 1); g.rotateX(Math.PI / 2); g.translate(x, 0, 0); return flat(g); };
    const merge = gs => { const p = [], n = []; gs.forEach(g => { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; };
    const ims = [new THREE.InstancedMesh(merge([plate(0.0072, 0.0018), plate(-0.0072, 0.0018), pin(-hp, 0.0185, 0.0024), pin(hp, 0.0185, 0.0024)]), mO, N / 2), new THREE.InstancedMesh(merge([plate(0.0049, 0.0018), plate(-0.0049, 0.0018), pin(-hp, 0.0085, 0.0048), pin(hp, 0.0085, 0.0048)]), mI, N / 2)];
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), zAx = new V3(0, 0, 1), one = new V3(1, 1, 1), pv = new V3(); let seg = 0;
    const at = s => { s = ((s % L) + L) % L; if (s < cum[seg] || s > cum[seg + 1]) { seg = 0; while (seg < cum.length - 2 && cum[seg + 1] < s) seg++; } const t = (s - cum[seg]) / (cum[seg + 1] - cum[seg] || 1), a = pts[seg], b = pts[seg + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const update = off => { for (let i = 0; i < N; i++) { const a = at(i * pitch + off), b = at((i + 1) * pitch + off); q.setFromAxisAngle(zAx, Math.atan2(b[1] - a[1], b[0] - a[0])); m.compose(pv.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, z), q, one); ims[i % 2].setMatrixAt(i >> 1, m); } ims.forEach(i => { i.instanceMatrix.needsUpdate = true; }); };
    update(0); ims.forEach(i => i.computeBoundingSphere()); return { ims, update, N };
  };

  // ---------- Dekor-Zeichnungen (alles selbst gezeichnet) ----------
  const G = K.art = {};
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  G.poly = (c, pts, fill, stroke, lw) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.stroke(); } };
  /** Rose als Strichzeichnung: gewellte Blütenblätter in drei Ringen, Spirale in der Mitte, zwei Laubblätter */
  G.rose = (c, x, y, r, o = {}) => {
    const line = o.line || '#101113', fill = o.fill || '#dfe3e7', mid = o.mid || '#a9afb5'; seed = 11 + (o.seed || 0) * 97; c.save(); c.translate(x, y); c.rotate(o.rot || 0); if (o.flip) c.scale(-1, 1); c.lineJoin = c.lineCap = 'round'; c.lineWidth = r * (o.lw || 0.05); c.strokeStyle = line;
    if (o.leaves !== false) [2.5, 0.35, 4.5].forEach((a, i) => { c.save(); c.rotate(a); c.translate(r * 0.85, 0); c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(r * 0.35, -r * 0.34, r * 0.8, 0); c.quadraticCurveTo(r * 0.35, r * 0.34, 0, 0); c.fillStyle = i % 2 ? mid : fill; c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, 0); c.lineTo(r * 0.7, 0); for (let k = 1; k < 4; k++) { c.moveTo(r * 0.17 * k, 0); c.lineTo(r * (0.17 * k + 0.12), -r * 0.12); c.moveTo(r * 0.17 * k, 0); c.lineTo(r * (0.17 * k + 0.12), r * 0.12); } c.lineWidth *= 0.6; c.stroke(); c.restore(); });
    [[1, 6, 0.6], [0.72, 5, 0.52], [0.46, 4, 0.36]].forEach(([q, n, w], ring) => {
      for (let i = 0; i < n; i++) {
        const a = i / n * Math.PI * 2 + ring * 0.6 + rnd() * 0.25; c.save(); c.rotate(a); const R = r * q, W = r * w; c.beginPath(); c.moveTo(R * 0.15, -W * 0.5); c.bezierCurveTo(R * 0.5, -W * 1.25, R * 1.0, -W * 0.95, R, -W * 0.15); c.bezierCurveTo(R * 0.97, W * 0.05, R * 1.03, W * 0.2, R * 0.94, W * 0.45); c.bezierCurveTo(R * 0.8, W * 1.15, R * 0.4, W * 1.0, R * 0.15, W * 0.5); c.closePath();
        const g = c.createRadialGradient(0, 0, R * 0.1, 0, 0, R); g.addColorStop(0, ring === 2 ? '#5b6066' : mid); g.addColorStop(0.75, fill); g.addColorStop(1, '#ffffff'); c.fillStyle = o.hollow ? 'rgba(20,21,23,.55)' : g; c.fill(); c.strokeStyle = o.hollow ? fill : line; c.stroke();
        c.beginPath(); c.moveTo(R * 0.35, W * 0.1); c.quadraticCurveTo(R * 0.65, -W * 0.1, R * 0.82, W * 0.05); c.lineWidth *= 0.6; c.stroke(); c.restore();
      }
    });
    c.beginPath(); for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 9, q = r * 0.27 * (1 - t * 0.9); i ? c.lineTo(Math.cos(a) * q, Math.sin(a) * q) : c.moveTo(q, 0); } c.fillStyle = o.hollow ? 'rgba(20,21,23,.6)' : fill; c.fill(); c.strokeStyle = o.hollow ? fill : line; c.stroke(); c.restore();
  };
  /** Kantige Umriss-Schrift mit Doppellinie, Mitte bei (x, y), Schrifthöhe px */
  G.outline = (c, txt, x, y, px, o = {}) => {
    c.save(); c.translate(x, y); c.rotate(o.rot || 0); if (o.flip) c.scale(-1, 1); c.transform(o.sx || 1, 0, o.skew === undefined ? -0.28 : o.skew, 1, 0, 0); c.font = `900 ${px * 1.36}px "Arial Black", "Archivo", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'miter'; c.miterLimit = 3;
    if (o.back) { c.lineWidth = px * (o.lw || 0.1) * 2.6; c.strokeStyle = o.back; c.strokeText(txt, 0, 0); }
    c.lineWidth = px * (o.lw || 0.1); c.strokeStyle = o.col || '#eef1f4'; c.strokeText(txt, 0, 0); c.fillStyle = o.fill || '#121315'; c.fillText(txt, 0, 0);
    if (o.inner) { c.save(); c.scale(0.84, 0.72); c.lineWidth = px * 0.035; c.strokeStyle = o.inner; c.strokeText(txt, 0, 0); c.restore(); } c.restore();
  };
  /** Startnummer mit gezacktem Rand: schwarze Ziffern, graue Fläche, weisse Kante */
  G.jagged = (c, txt, x, y, w, h, o = {}) => {
    c.save(); c.translate(x, y); c.rotate(o.rot || 0); if (o.flip) c.scale(-1, 1);
    const z = [[-0.56, 0.30], [-0.41, 0.02], [-0.47, 0.0], [-0.36, -0.22], [-0.41, -0.24], [-0.29, -0.47], [-0.05, -0.47], [-0.07, -0.60], [0.06, -0.46], [0.27, -0.46], [0.25, -0.58], [0.38, -0.43], [0.54, -0.40], [0.43, -0.12], [0.50, -0.13], [0.40, 0.10], [0.45, 0.10], [0.32, 0.36], [0.17, 0.36], [0.18, 0.52], [0.05, 0.38], [-0.14, 0.38], [-0.13, 0.54], [-0.27, 0.39], [-0.44, 0.38], [-0.45, 0.50]].map(p => [p[0] * w, p[1] * h]);
    if (o.edge) G.poly(c, z, null, o.edge, h * 0.09); const g = c.createLinearGradient(-w / 2, 0, w / 2, 0); (o.grad || ['#7f868d', '#2a2d30', '#3a3e42', '#8d949b']).forEach((q, i, A) => g.addColorStop(i / (A.length - 1), q)); G.poly(c, z, g, o.rim || '#0c0d0e', h * 0.018);
    c.save(); c.beginPath(); z.forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.clip(); c.strokeStyle = 'rgba(255,255,255,.16)'; c.lineWidth = h * 0.03; for (let i = -9; i < 10; i++) { c.beginPath(); c.moveTo(i * w * 0.075 - h * 0.35, h * 0.6); c.lineTo(i * w * 0.075 + h * 0.35, -h * 0.6); c.stroke(); } c.restore();
    c.transform(1, 0, -0.5, 1, 0, 0); c.font = `900 ${h * 1.02}px "Arial Black", "Archivo", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'miter'; c.miterLimit = 4; const m = w * 0.8 / c.measureText(txt).width; c.scale(m, 1);
    c.lineWidth = h * 0.13; c.strokeStyle = '#0a0b0c'; c.strokeText(txt, 0, -h * 0.03); c.lineWidth = h * 0.055; c.strokeStyle = o.line || '#f2f5f8'; c.strokeText(txt, 0, -h * 0.03); c.fillStyle = o.fill || '#17191b'; c.fillText(txt, 0, -h * 0.03); c.restore();
  };
  /** Buchstaben als kantige Polygone im Feld 0…1 (t = 0 unten), Löcher als weitere Polygone, w = Breite */
  const GL = {
    A: [[[0, 0], [.28, 0], [.28, .26], [.72, .26], [.72, 0], [1, 0], [1, .85], [.85, 1], [.15, 1], [0, .85]], [[.28, .46], [.72, .46], [.72, .78], [.28, .78]]],
    C: [[[0, .12], [.12, 0], [1, 0], [.94, .24], [.28, .24], [.28, .76], [1, .76], [.94, 1], [.12, 1], [0, .88]]],
    D: [[[0, 0], [.8, 0], [1, .2], [1, .8], [.8, 1], [0, 1]], [[.28, .24], [.72, .24], [.72, .76], [.28, .76]]],
    E: [[[0, 0], [1, 0], [.94, .22], [.28, .22], [.28, .4], [.85, .4], [.85, .6], [.28, .6], [.28, .78], [1, .78], [.94, 1], [0, 1]]],
    F: [[[0, 0], [.28, 0], [.28, .36], [.8, .36], [.8, .58], [.28, .58], [.28, .78], [1, .78], [.94, 1], [0, 1]]],
    G: [[[0, .12], [.12, 0], [1, 0], [1, .54], [.55, .54], [.55, .36], [.72, .36], [.72, .22], [.28, .22], [.28, .78], [1, .78], [.94, 1], [.12, 1], [0, .88]]],
    H: [[[0, 0], [.28, 0], [.28, .38], [.72, .38], [.72, 0], [1, 0], [1, 1], [.72, 1], [.72, .6], [.28, .6], [.28, 1], [0, 1]]],
    I: [[[0, 0], [.34, 0], [.34, 1], [0, 1]]],
    K: [[[0, 0], [.28, 0], [.28, .36], [.4, .36], [.68, 0], [1, 0], [.66, .5], [1, 1], [.68, 1], [.4, .62], [.28, .62], [.28, 1], [0, 1]]],
    L: [[[0, 0], [1, 0], [.94, .24], [.28, .24], [.28, 1], [0, 1]]],
    N: [[[0, 0], [.28, 0], [.28, .56], [.7, 0], [1, 0], [1, 1], [.72, 1], [.72, .44], [.3, 1], [0, 1]]],
    R: [[[0, 0], [.28, 0], [.28, .34], [.46, .34], [.7, 0], [1, 0], [.76, .36], [1, .5], [1, .86], [.86, 1], [0, 1]], [[.28, .56], [.72, .56], [.72, .78], [.28, .78]]],
    S: [[[0, 0], [.88, 0], [1, .12], [1, .6], [.28, .6], [.28, .78], [1, .78], [.94, 1], [.12, 1], [0, .88], [0, .4], [.72, .4], [.72, .22], [.06, .22]]],
    U: [[[0, 1], [.28, 1], [.28, .24], [.72, .24], [.72, 1], [1, 1], [1, .12], [.88, 0], [.12, 0], [0, .12]]],
    V: [[[0, 1], [.28, 1], [.5, .3], [.72, 1], [1, 1], [.66, 0], [.34, 0]]]
  }, gW = ch => ch === ' ' ? 0.42 : ch === 'I' ? 0.34 : 1;
  /** Länge einer Zeile in Buchstabenbreiten */
  G.blockLen = (txt, gap = 0.16) => [...txt].reduce((a, ch) => a + gW(ch) + gap, -gap);
  /** Kantige Umriss-Schrift: map(s, t) → Bildpunkt, s entlang der Zeile (0…blockLen), t = Höhe 0…1. w = Strichbreite in Bildpunkten */
  G.block = (c, txt, map, o = {}) => {
    const gap = 0.16, w = o.w || 4; let s0 = 0; c.save(); c.lineJoin = 'miter'; c.miterLimit = 3;
    [...txt].forEach(ch => {
      if (GL[ch]) {
        const p = new Path2D(); GL[ch].forEach(q => { q.forEach((a, i) => { const b = q[(i + 1) % q.length]; for (let k = 0; k < 4; k++) { const m = map(s0 + a[0] + (b[0] - a[0]) * k / 4, a[1] + (b[1] - a[1]) * k / 4); i || k ? p.lineTo(m[0], m[1]) : p.moveTo(m[0], m[1]); } }); p.closePath(); });
        if (o.back) { c.lineWidth = w * 3.4; c.strokeStyle = o.back; c.stroke(p); } c.fillStyle = o.fill || '#0c0d0f'; c.fill(p, 'evenodd');
        if (o.inner) { c.save(); c.clip(p, 'evenodd'); c.lineWidth = w * 6.6; c.strokeStyle = o.inner; c.stroke(p); c.lineWidth = w * 5.4; c.strokeStyle = o.fill || '#0c0d0f'; c.stroke(p); c.restore(); }
        c.lineWidth = w; c.strokeStyle = o.col || '#eef1f4'; c.stroke(p);
      }
      s0 += gW(ch) + gap;
    }); c.restore();
  };
  G.text = (c, txt, x, y, px, o = {}) => { c.save(); c.translate(x, y); c.rotate(o.rot || 0); if (o.flip) c.scale(-1, 1); c.scale(o.sx || 1, 1); c.font = `${o.style || 'italic 900'} ${px}px ${o.font || '"Arial Black", "Archivo", Arial, sans-serif'}`; c.textAlign = o.align || 'center'; c.textBaseline = 'middle'; if (o.stroke) { c.lineWidth = px * (o.lw || 0.14); c.strokeStyle = o.stroke; c.lineJoin = 'round'; c.strokeText(txt, 0, 0); } if (o.col !== null) { c.fillStyle = o.col || '#eef1f4'; c.fillText(txt, 0, 0); } c.restore(); };
  return K;
};

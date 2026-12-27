/* =====================================================================
   Die Strecke: Linienführung, Höhenprofil und alles, was daran steht
   ---------------------------------------------------------------------
   Rundkurs um den Berg: Dorf – lange Talgerade – zwei Kehren – Galerie –
   Passhöhe – Tunnel – schnelle Abfahrt in weiten Bögen – zurück ins Dorf.
   Fünf Sprungkuppen. Dazu ein Trainingsplatz mit Rampen am Dorfrand.
   Leitplanken, Leitpfosten, Kurventafeln, Tunnel und Galerie werden über
   den Bausatz aus world.js (B = StaticBuilder) zu wenigen Netzen gebündelt.
   Koordinaten: x = Osten, z = Süden, y = Höhe (Meter)
   ===================================================================== */
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const lerp = (a, b, t) => a + (b - a) * t;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  const LOT = { x0: -64, x1: 64, z0: 530, z1: 606 };                 // Trainingsplatz
  // Rampen: x, z = Anfang; a = Richtung (0 = Osten, π/2 = Norden); L = Anlauf, D = Rückseite, B = Breite, H = Höhe
  const RAMPS = [
    { x: -46, z: 548, a: 0, L: 8, D: 4.5, B: 3.6, H: 1.25 },
    { x: 48, z: 588, a: Math.PI, L: 9.5, D: 5, B: 4.2, H: 1.9 }
  ];
  const rampH = (x, z) => {
    let h = 0;
    for (const r of RAMPS) {
      const dx = x - r.x, dz = z - r.z; if (dx * dx + dz * dz > 420) continue;
      const c = Math.cos(r.a), s = -Math.sin(r.a), u = dx * c + dz * s, w = Math.abs(-dx * s + dz * c);
      if (u <= 0 || u >= r.L + r.D || w > r.B / 2 + 0.7) continue;
      const up = u < r.L ? Math.pow(u / r.L, 1.55) : 1 - sstep(0, r.D, u - r.L);
      h = Math.max(h, r.H * up * (1 - sstep(r.B / 2, r.B / 2 + 0.7, w)));
    }
    return h;
  };

  window.RideTrack = {
    LOT, RAMPS, rampH,

    // ---------- Linie und Höhen ----------
    layout(THREE) {
      const C = [], knots = [], PI = Math.PI;
      const P = (x, z, h) => { if (h !== undefined) knots.push([C.length, h]); C.push([x, z]); };
      const arc = (cx, cz, R, a0, a1, n) => { for (let k = 1; k < n; k++) { const a = lerp(a0, a1, k / n); C.push([cx + Math.cos(a) * R, cz + Math.sin(a) * R]); } };
      // Dorfausgang Ost, langer Linksbogen auf die Talgerade
      P(215, 452, 0); P(262, 474); P(318, 484, 0.6); P(374, 470); P(416, 432, 1.6); P(438, 376);
      P(445, 300, 2.4); P(446, 200); P(447, 100, 3.6); P(447, 0); P(447, -100, 5.5); P(445, -186, 8);     // 560 m geradeaus
      // Bogen nach Westen, Aufstieg Nordflanke
      P(434, -256); P(398, -314, 13.5); P(338, -346); P(268, -354, 21.5); P(190, -342); P(112, -336); P(44, -346, 38);
      P(-20, -350, 43); arc(-20, -327, 23, -PI / 2, -PI * 1.5, 9); P(-20, -304, 46.5);                    // Kehre 1 (links)
      P(52, -298); P(124, -288); P(200, -294, 61); arc(200, -270, 24, -PI / 2, PI / 2, 9); P(200, -246, 65);   // Kehre 2 (rechts)
      P(130, -240); P(60, -250); P(-10, -246, 79); P(-90, -236); P(-170, -238, 90.5);                      // Galerie unter der Felswand
      P(-240, -228); P(-298, -196); P(-322, -148, 104); P(-304, -106); P(-258, -88, 109.5);                // Passhöhe
      P(-196, -82); P(-128, -66, 107); P(-60, -40); P(10, -22, 98);                                       // Tunnel durch den Sporn
      // Abfahrt Südflanke: grosse Bögen, zwei Geraden mit Kuppen
      P(90, -16); P(170, -8); P(246, 4, 83); P(304, 30); P(328, 72, 75); P(304, 112); P(250, 128, 66.5);
      P(180, 122); P(100, 114); P(20, 120, 49); P(-60, 132); P(-140, 132); P(-220, 128, 30); P(-288, 142);
      P(-332, 182, 19); P(-338, 232); P(-308, 278, 7.5); P(-264, 312); P(-215, 350, 0);

      const curve = new THREE.CatmullRomCurve3(C.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal', 0.5);
      curve.arcLengthDivisions = 5000;
      const len = curve.getLength(), raw = curve.getSpacedPoints(Math.round(len)), n = raw.length, ds = len / (n - 1);
      const near = (x, z, from = 0) => { let b = from, bd = 1e9; for (let i = from; i < n; i++) { const d = (raw[i].x - x) ** 2 + (raw[i].z - z) ** 2; if (d < bd) { bd = d; b = i; } else if (bd < 9 && d > 900) break; } return b; };
      // Höhen: monotone kubische Interpolation (PCHIP) zwischen den Fixpunkten
      let at = 0; const K = knots.map(([ci, h]) => { at = near(C[ci][0], C[ci][1], at); return [at, h]; }); K[0][0] = 0; K[K.length - 1][0] = n - 1;
      const dl = [], m = []; for (let k = 0; k < K.length - 1; k++) dl.push((K[k + 1][1] - K[k][1]) / (K[k + 1][0] - K[k][0]));
      for (let k = 0; k < K.length; k++) m.push(k === 0 ? 0 : k === K.length - 1 ? 0 : dl[k - 1] * dl[k] <= 0 ? 0 : 2 * dl[k - 1] * dl[k] / (dl[k - 1] + dl[k]));
      let H = new Float32Array(n);
      for (let i = 0, k = 0; i < n; i++) { while (k < K.length - 2 && i > K[k + 1][0]) k++; const w = K[k + 1][0] - K[k][0], t = (i - K[k][0]) / w, t2 = t * t, t3 = t2 * t; H[i] = (2 * t3 - 3 * t2 + 1) * K[k][1] + (t3 - 2 * t2 + t) * w * m[k] + (-2 * t3 + 3 * t2) * K[k + 1][1] + (t3 - t2) * w * m[k + 1]; }
      { const S = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let k = -18; k <= 18; k++) { const j = clamp(i + k, 0, n - 1); s += H[j]; c++; } S[i] = s / c; } S[0] = 0; S[n - 1] = 0; H = S; }
      // Sprungkuppen: kurze Auffahrt, dann fällt die Strasse unter dir weg
      const jumps = [[447, 40, 1.1], [100, -337, 1.0], [128, -12, 1.0], [140, 118, 1.05], [-100, 132, 1.0]].map(([x, z, A]) => {
        const i0 = near(x, z);
        for (let s = -19; s <= 30; s++) { const i = i0 + s; if (i > 0 && i < n) H[i] += s <= 0 ? A * Math.pow((s + 19) / 19, 2) : A * (1 - sstep(0, 27, s)); }
        return { i: i0, A };
      });
      const pts = raw.map((p, i) => ({ x: p.x, z: p.z, h: H[i] }));
      // Richtungsabhängige Krümmung (positiv = Rechtskurve in Zählrichtung), geglättet
      const kap = new Float32Array(n);
      for (let i = 4; i < n - 4; i++) { const a = raw[i - 4], b = raw[i], c = raw[i + 4], ax = b.x - a.x, az = b.z - a.z, bx = c.x - b.x, bz = c.z - b.z; kap[i] = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / (4 * ds); }
      const tunnel = { i0: near(-214, -84), i1: near(-106, -58) }, gallery = { i0: near(46, -251), i1: near(-84, -237), side: -1 };
      const a = pts[tunnel.i0], b = pts[tunnel.i1], cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, tl = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / tl, uz = (b.z - a.z) / tl;
      // Felssporn, durch den der Tunnel führt
      const hill = (x, z) => { const u = Math.abs((x - cx) * ux + (z - cz) * uz), l = Math.abs(-(x - cx) * uz + (z - cz) * ux); return 38 * sstep(tl / 2 + 17, tl / 2 - 24, u) * (1 - sstep(46, 120, l)); };
      return { w: 8.4, pts, kap, len, ds, jumps, tunnel, gallery, hill, top: H[near(-258, -88)], near };
    },

    // ---------- Bauwerke, Schilder, Randstreifen ----------
    dress(o) {
      const { THREE, trk, world, terrainH, natH, N, B, L, landMat, conMat, wireMat, treeHash, hkey, rail, nearRoad, SIGN } = o;
      const pts = trk.pts, hw = trk.w / 2, out = { tiles: [], lamps: [] }, T = trk.tunnel, Gl = trk.gallery;
      const frame = i => { const p = pts[clamp(i, 0, pts.length - 1)]; return { p, rx: -p.tz, rz: p.tx }; };       // rechts der Fahrtrichtung
      const yawOf = p => Math.atan2(-p.tz, p.tx);
      const covered = (i, m = 0) => (i > T.i0 - m && i < T.i1 + m) || (i > Gl.i0 - m && i < Gl.i1 + m);
      const geom = (pos, ind, col, uv) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); if (uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ind); g.computeVertexNormals(); return g; };
      const add = (g, m, cs = true, rs = true) => { const q = new THREE.Mesh(g, m); q.castShadow = cs; q.receiveShadow = rs; world.add(q); return q; };
      // Streifen aus Querschnitten entlang der Strasse; prof(i) -> [[seitlich, Höhe], …]
      const sweep = (i0, i1, step, prof, colFn, uvs = 0.25) => {
        const pos = [], ind = [], col = [], uv = []; let n = 0, m = 0;
        for (let i = i0; ; i = Math.min(i1, i + step)) {
          const f = frame(i), pr = prof(i, f); m = pr.length; let v = 0;
          pr.forEach((q, k) => { if (k) v += Math.hypot(q[0] - pr[k - 1][0], q[1] - pr[k - 1][1]); pos.push(f.p.x + f.rx * q[0], f.p.h + q[1], f.p.z + f.rz * q[0]); uv.push((i - i0) * uvs, v * uvs); if (colFn) { const c = colFn(i, q, k); col.push(c[0], c[1], c[2]); } });
          if (n) for (let k = 0; k < m - 1; k++) { const a = (n - 1) * m + k, b = n * m + k; ind.push(a, b, a + 1, a + 1, b, b + 1); }
          n++; if (i >= i1) break;
        }
        return geom(pos, ind, colFn ? col : null, uv);
      };
      // dasselbe in den Bausatz (gebündelt, mit Fototextur)
      const bsweep = (i0, i1, step, prof, opt) => {
        for (let i = i0; i < i1;) {
          const j = Math.min(i1, i + step), fa = frame(i), fb = frame(j), a = prof(i, fa), b = prof(j, fb); let v = 0;
          B.at(fa.p.x, fa.p.z, opt.fine);
          for (let k = 0; k < a.length - 1; k++) {
            const w = Math.hypot(a[k + 1][0] - a[k][0], a[k + 1][1] - a[k][1]), q = (f, s) => [f.p.x + f.rx * s[0], f.p.h + s[1], f.p.z + f.rz * s[0]], u0 = i * trk.ds, u1 = j * trk.ds, sc = opt.uv || 0.4;
            B.quad(q(fa, a[k]), q(fb, b[k]), q(fb, b[k + 1]), q(fa, a[k + 1]), [[u0 * sc, v * sc], [u1 * sc, v * sc], [u1 * sc, (v + w) * sc], [u0 * sc, (v + w) * sc]], opt);
            v += w;
          }
          i = j;
        }
      };

      // ---- Tunnel ----
      const tun = new THREE.Group(); world.add(tun); out.tunnelGroup = tun;
      { const A1 = 5.15, Y0 = 2.3, YR = 4.0, lampStep = 13;
        const archY = l => Math.abs(l) >= A1 ? 0 : Y0 + YR * Math.sqrt(1 - (l / A1) ** 2);
        const prof = []; prof.push([-A1, -0.1], [-A1, 1.15], [-A1, Y0]); for (let k = 1; k < 16; k++) { const a = Math.PI - k / 16 * Math.PI; prof.push([Math.cos(a) * A1, Y0 + Math.sin(a) * YR]); } prof.push([A1, Y0], [A1, 1.15], [A1, -0.1]);
        // Licht fest eingerechnet: Natriumlampen am Scheitel, Tageslicht an den Portalen
        const lit = (i, q) => {
          const s = (i - T.i0) % lampStep - lampStep / 2, y = q[1], day = Math.exp(-(i - T.i0) / 8) + Math.exp(-(T.i1 - i) / 8);
          const l = Math.exp(-(s * s) / 17) * (0.42 + 0.5 * y / 6) + 0.055, tile = y > 0.4 && y < 1.3 ? 1.25 : 1;
          return [(l * 0.74 + day * 0.42) * tile, (l * 0.5 + day * 0.43) * tile, (l * 0.25 + day * 0.45) * tile];
        };
        const tadd = (g, m) => { const q = new THREE.Mesh(g, m); q.castShadow = q.receiveShadow = false; tun.add(q); return q; };
        const inMat = new THREE.MeshBasicMaterial({ map: conMat.map, vertexColors: true, side: THREE.DoubleSide, fog: false });
        tadd(sweep(T.i0, T.i1, 1, () => prof, lit), inMat);
        const fl = []; for (let k = 0; k <= 12; k++) fl.push([-A1 + k / 12 * A1 * 2, Math.abs(-A1 + k / 12 * A1 * 2) > hw + 0.1 ? 0.12 : 0.045]);
        tadd(sweep(T.i0, T.i1, 1, () => fl, (i, q) => { const c = lit(i, [0, 1.6]), k = Math.abs(q[0]) > hw + 0.1 ? 1.5 : 1.25; return [c[0] * k, c[1] * k, c[2] * k]; }, 0.42), new THREE.MeshBasicMaterial({ vertexColors: true, map: o.asphalt || conMat.map, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
        // Markierung im Tunnel: Randlinien durchgezogen, Mitte gestrichelt
        const lineMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }), bright = i => { const c = lit(i, [0, 1.6]); return [c[0] * 0.8, c[1] * 0.8, c[2] * 0.8]; };
        [-hw + 0.36, hw - 0.36].forEach(l => tadd(sweep(T.i0, T.i1, 1, () => [[l - 0.075, 0.062], [l + 0.075, 0.062]], bright), lineMat));
        { const lp = [], lc = [], li = []; for (let i = T.i0 + 2; i < T.i1 - 3; i += 9) for (let k = 0; k < 3; k++) { const b = lp.length / 3; [[i + k, -0.065], [i + k, 0.065], [i + k + 1, 0.065], [i + k + 1, -0.065]].forEach(([j, l]) => { const f = frame(j); lp.push(f.p.x + f.rx * l, f.p.h + 0.062, f.p.z + f.rz * l); lc.push(...bright(j)); }); li.push(b, b + 1, b + 2, b, b + 2, b + 3); } tadd(geom(lp, li, lc), lineMat); }
        const lm = new THREE.MeshBasicMaterial({ fog: false }); lm.color.setRGB(5, 3.2, 1.3);
        { const lp = [], li = []; for (let i = T.i0 + Math.round(lampStep / 2); i < T.i1; i += lampStep) { const f = frame(i), y = f.p.h + Y0 + YR - 0.12, b = lp.length / 3; [[-0.75, -0.17], [0.75, -0.17], [0.75, 0.17], [-0.75, 0.17]].forEach(([u, v]) => lp.push(f.p.x + f.p.tx * u + f.rx * v, y, f.p.z + f.p.tz * u + f.rz * v)); li.push(b, b + 1, b + 2, b, b + 2, b + 3); out.lamps.push({ i, x: f.p.x, y: f.p.h + 5.6, z: f.p.z }); }
          lm.side = THREE.DoubleSide; tadd(geom(lp, li), lm); }
        // Berg über der Röhre: gleiches Material wie das Gelände, darum ohne sichtbare Naht
        const lats = []; for (let l = 24; l >= -24; l -= 3) lats.push(l);
        const capH = (i, l) => { const f = frame(i), x = f.p.x + f.rx * l, z = f.p.z + f.rz * l, e = Math.min(i - T.i0, T.i1 - i), nat = natH(x, z) + 0.15, th = terrainH(x, z) + 0.1; return lerp(Math.max(7.4, Math.min(nat - f.p.h, 7.9 + e * 0.95)) + f.p.h, Math.max(nat, th), sstep(15, 21.5, Math.abs(l))); };
        add(sweep(T.i0, T.i1, 2, (i, f) => lats.map(l => [l, capH(i, l) - f.p.h])), landMat);
        // Portale aus Naturstein mit Beton-Bogen
        [[T.i0, -1], [T.i1, 1]].forEach(([i, sg]) => {
          const f = frame(i), ls = []; for (let l = -24; l < -A1; l += 2) ls.push(l); for (let k = 0; k <= 24; k++) ls.push(-A1 * Math.cos(k / 24 * Math.PI)); for (let l = Math.ceil(A1); l <= 24; l += 2) ls.push(l);
          const ox = f.p.tx * sg * 0.35, oz = f.p.tz * sg * 0.35, w = (l, y, d = 0) => [f.p.x + f.rx * l + ox + f.p.tx * sg * d, f.p.h + y, f.p.z + f.rz * l + oz + f.p.tz * sg * d];
          const col = ls.map(l => { const x = f.p.x + f.rx * l, z = f.p.z + f.rz * l, bot = Math.abs(l) < A1 - 0.001 ? archY(l) : Math.min(-0.3, terrainH(x, z) - f.p.h - 1), top = Math.max(bot, capH(i, l) - f.p.h + 0.55); return [l, bot, top]; });
          B.at(f.p.x, f.p.z);
          for (let k = 1; k < col.length; k++) {
            const a = col[k - 1], b = col[k], uv = (l, y) => [l * 0.42, y * 0.42];
            B.quad(w(a[0], a[1]), w(b[0], b[1]), w(b[0], b[2]), w(a[0], a[2]), [uv(a[0], a[1]), uv(b[0], b[1]), uv(b[0], b[2]), uv(a[0], a[2])], { l: L.mauer, c: 0xd8d4cc, two: true, cast: true });
            // Mauerkrone
            const h0 = a[2], h1 = b[2]; B.quad(w(a[0], h0 - 0.3, 0.18), w(b[0], h1 - 0.3, 0.18), w(b[0], h1 + 0.08, 0.18), w(a[0], h0 + 0.08, 0.18), null, { l: L.beton, c: 0xe8e5dd, two: true }); B.quad(w(a[0], h0 + 0.08, 0.18), w(b[0], h1 + 0.08, 0.18), w(b[0], h1 + 0.08, -0.5), w(a[0], h0 + 0.08, -0.5), null, { l: L.beton, c: 0xe8e5dd, two: true });
          }
          const ring = k => { const a = Math.PI - k / 30 * Math.PI, c = Math.cos(a), s = Math.sin(a), y = r => k === 0 || k === 30 ? 0 : Y0 + s * r; return [w(c * (A1 - 0.02), y(YR - 0.02), 0.1), w(c * (A1 + 0.62), y(YR + 0.62), 0.1), w(c * (A1 + 0.62), y(YR + 0.62), -0.25), w(c * (A1 - 0.02), y(YR - 0.02), -0.6)]; };
          for (let k = 0; k < 30; k++) { const a = ring(k), b = ring(k + 1); for (let j = 0; j < 4; j++) { const j2 = (j + 1) % 4; B.quad(a[j], b[j], b[j2], a[j2], [[k * 0.18, 0], [k * 0.18 + 0.18, 0], [k * 0.18 + 0.18, 0.25], [k * 0.18, 0.25]], { l: L.beton, c: 0xf0ede6, two: true }); } }
          // Portaltafel
          const yw = Math.atan2(-f.p.tz * sg, f.p.tx * sg); B.sign(w(0, 7.5, 0.12), yw, 4.2, 0.8, SIGN.tunnelName);
          // Tunnelschild und Ampelmast vor der Einfahrt
          const q = frame(i + sg * 34), s = sg; B.post(q.p.x + q.rx * (hw + 1.15) * -s, terrainH(q.p.x + q.rx * (hw + 1.15) * -s, q.p.z + q.rz * (hw + 1.15) * -s), q.p.z + q.rz * (hw + 1.15) * -s, 2.9); B.sign([q.p.x + q.rx * (hw + 1.15) * -s + q.p.tx * sg * 0.05, q.p.h + 2.55, q.p.z + q.rz * (hw + 1.15) * -s + q.p.tz * sg * 0.05], yw, 0.8, 0.8, SIGN.tunnel);
        });
      }

      // ---- Lawinengalerie: Dach auf Pfeilern, Talseite offen (Licht-Schatten-Takt) ----
      { const s = Gl.side, yR = 5.1, con = { l: L.beton, c: 0xdedad0, two: true, cast: true };
        bsweep(Gl.i0, Gl.i1, 4, () => [[5.05 * s, -0.4], [5.05 * s, yR]], con);
        bsweep(Gl.i0, Gl.i1, 4, () => [[5.6 * s, yR], [-5.4 * s, yR], [-5.4 * s, yR + 0.7], [5.6 * s, yR + 0.9]], con);
        bsweep(Gl.i0, Gl.i1, 4, () => [[-4.95 * s, -0.3], [-4.95 * s, 0.8], [-5.25 * s, 0.8], [-5.25 * s, -1.5]], con);
        add(sweep(Gl.i0, Gl.i1, 3, (i, f) => [[-5.3 * s, yR + 0.72], [5 * s, yR + 1.0], [12 * s, Math.max(yR + 1.15, lerp(yR + 1.2, terrainH(f.p.x + f.rx * 21 * s, f.p.z + f.rz * 21 * s) - f.p.h, 0.4))], [21 * s, Math.max(yR + 1.3, terrainH(f.p.x + f.rx * 21 * s, f.p.z + f.rz * 21 * s) - f.p.h + 0.12)]]), landMat, false);
        for (let i = Gl.i0 + 1; i <= Gl.i1; i += 6) { const f = frame(i); B.box(f.p.x - f.rx * 5.1 * s, f.p.h + yR / 2, f.p.z - f.rz * 5.1 * s, 0.75, yR, 0.6, yawOf(f.p), con); }
        [Gl.i0, Gl.i1].forEach(i => { const f = frame(i); B.box(f.p.x, f.p.h + yR + 0.55, f.p.z, 0.5, 1.5, 11.6, yawOf(f.p), con); });
      }

      // ---- Leitplanken: W-Profil auf Pfosten ----
      { const steel = { l: L.stahl, c: 0xc3c8cc, two: true };
        [-1, 1].forEach((sg, k) => {
          const arr = rail[k], off = hw + 0.55, st = 3;
          const pr = [[0.02, 0.47], [-0.05, 0.53], [-0.05, 0.6], [0.02, 0.64], [-0.05, 0.68], [-0.05, 0.75], [0.02, 0.81]].map(q => [(off + q[0]) * sg, q[1]]);
          for (let i = 0; i < arr.length - 1;) {
            if (!arr[i]) { i++; continue; }
            let j = i; while (j < arr.length - 1 && arr[j + 1]) j++;
            for (let a = i; a < j; a += st) {
              const b = Math.min(j, a + st), A0 = a === i ? 0.42 : 0, B0 = b === j ? 0.42 : 0;                    // Enden abgesenkt
              bsweep(a, b, st, m => pr.map(q => [q[0], q[1] - (m === a ? A0 : B0)]), Object.assign({ uv: 1 }, steel));
              const f = frame(a), x = f.p.x + f.rx * (off + 0.07) * sg, z = f.p.z + f.rz * (off + 0.07) * sg; B.box(x, f.p.h + 0.3 - A0 / 2, z, 0.06, 0.85 - A0, 0.1, yawOf(f.p), steel);
            }
            i = j + 1;
          }
        });
      }

      // ---- Leitpfosten (schwarzes Band, rechts ein weisser Rückstrahler, links zwei runde) ----
      for (let i = 14, last = 0; i < pts.length - 14; i++) {
        const gap = Math.abs(trk.kap[i]) > 1 / 90 ? 17 : Math.abs(trk.kap[i]) > 1 / 220 ? 30 : 50; if (i - last < gap) continue; last = i;
        [-1, 1].forEach((sg, k) => {
          if (rail[k][i] || rail[k][Math.max(0, i - 3)] || covered(i, 2)) return;
          const f = frame(i), l = (hw + 0.85) * sg, x = f.p.x + f.rx * l, z = f.p.z + f.rz * l, q = nearRoad(x, z, 1); if (q && q.ri !== 0 && q.d < q.road.w / 2 + 1) return;
          const y = f.p.h - 0.08, yw = yawOf(f.p), wh = { l: L.lack, c: 0xeeeeea, fine: true };
          B.box(x, y + 0.5, z, 0.09, 1.0, 0.13, yw, wh); B.box(x, y + 0.8, z, 0.094, 0.2, 0.134, yw, { l: L.lack, c: 0x141414, fine: true });
          [-1, 1].forEach(d => { const own = d * sg < 0; B.box(x + f.p.tx * 0.047 * d, y + 0.81, z + f.p.tz * 0.047 * d, 0.012, own ? 0.13 : 0.05, own ? 0.05 : 0.05, yw, { l: L.lack, c: own ? 0xf8f6ea : 0xf2c14a, fine: true }); });
        });
      }

      // ---- Kurventafeln aussen in engen Bögen ----
      for (let i = 20; i < pts.length - 40; i += 9) {
        const k = trk.kap[i]; if (Math.abs(k) < 1 / 62 || covered(i, 12)) continue;
        const f = frame(i), s = -Math.sign(k), l = (hw + 1.9) * s, x = f.p.x + f.rx * l, z = f.p.z + f.rz * l, q = nearRoad(x, z, 1); if (q && q.ri !== 0) continue;
        const y = Math.min(terrainH(x, z), f.p.h), yw = yawOf(f.p); B.post(x, y, z, f.p.h + 1.75 - y);
        B.sign([x - f.p.tx * 0.05, f.p.h + 1.38, z - f.p.tz * 0.05], yw + Math.PI, 0.72, 0.72, k > 0 ? SIGN.arrowR : SIGN.arrowL);
        B.sign([x + f.p.tx * 0.05, f.p.h + 1.38, z + f.p.tz * 0.05], yw, 0.72, 0.72, k > 0 ? SIGN.arrowL : SIGN.arrowR);
      }
      // ---- Einzelne Schilder am Pass: Tempo, Doppelkurve, Passtafel, Ortstafeln ----
      const plate = (i, dir, cell, w = 0.8, h = 0.8, shape, dy = 2.35, lat = 1.25) => { const f = frame(i), l = (hw + lat) * dir, x = f.p.x + f.rx * l, z = f.p.z + f.rz * l, y = Math.min(terrainH(x, z), f.p.h); B.post(x, y, z, f.p.h + dy + h / 2 - y); const yw = yawOf(f.p) + (dir > 0 ? Math.PI : 0); B.sign([x - f.p.tx * 0.06 * dir, f.p.h + dy, z - f.p.tz * 0.06 * dir], yw, w, h, cell, shape); };
      const nP = pts.length;
      plate(16, 1, SIGN.townEnd, 1.5, 0.8); plate(16, -1, SIGN.town, 1.5, 0.8); plate(nP - 18, 1, SIGN.town, 1.5, 0.8); plate(nP - 18, -1, SIGN.townEnd, 1.5, 0.8);
      plate(26, 1, SIGN.v80, 0.75, 0.75, 'round'); plate(26, -1, SIGN.v50, 0.75, 0.75, 'round'); plate(nP - 30, 1, SIGN.v50, 0.75, 0.75, 'round'); plate(nP - 30, -1, SIGN.v80, 0.75, 0.75, 'round');
      plate(trk.near(434, -200), 1, SIGN.bends, 0.95, 0.95, 'tri'); plate(trk.near(-240, 128), -1, SIGN.bends, 0.95, 0.95, 'tri'); plate(trk.near(120, -336), 1, SIGN.bends, 0.95, 0.95, 'tri');
      plate(T.i0 - 58, 1, SIGN.pass, 2.2, 1.1, null, 2.2, 1.9); plate(T.i0 - 50, -1, SIGN.pass, 2.2, 1.1, null, 2.2, 1.9);

      // ---- Strommasten mit Drähten: machen das Tempo sichtbar ----
      { const line = []; let prev = null;
        for (let i = 60; i < pts.length - 90; i += 42) {
          const s = -1, f = frame(i), x = f.p.x + f.rx * 9.6 * s, z = f.p.z + f.rz * 9.6 * s; let ok = !covered(i, 24) && Math.abs(trk.kap[i]) < 1 / 60; if (ok) { const q = nearRoad(x, z, 1); if (q && q.d < q.road.w / 2 + 4) ok = false; }
          if (!ok) { prev = null; continue; }
          const y = terrainH(x, z); if (prev && Math.abs(y - prev.y) > 14) prev = null;
          const wood = { l: L.rinde, c: 0xa8927a, cast: true }; B.cyl(x, y - 0.5, z, 0.15, 0.1, 8.4, 7, wood); B.box(x, y + 7.4, z, 0.12, 0.14, 2.0, yawOf(f.p), wood);
          [-0.85, 0, 0.85].forEach(d => B.box(x + f.rx * d, y + 7.55, z + f.rz * d, 0.07, 0.18, 0.07, 0, { l: L.lack, c: 0x5b4334 }));
          const kk = hkey(Math.floor(x / 10), Math.floor(z / 10)); let a = treeHash.get(kk); if (!a) treeHash.set(kk, a = []); a.push(x, z, 0.16);
          const top = [-0.85, 0, 0.85].map(d => [x + f.rx * d, y + 7.65, z + f.rz * d]); top.y = y;
          if (prev) top.forEach((b, k) => { const c = prev[k]; for (let j = 0; j < 10; j++) [j, j + 1].forEach(e => { const t = e / 10; line.push(lerp(c[0], b[0], t), lerp(c[1], b[1], t) - 0.9 * 4 * t * (1 - t), lerp(c[2], b[2], t)); }); });
          prev = top;
        }
        const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(line, 3)); world.add(new THREE.LineSegments(lg, wireMat));
      }

      // ---- Trainingsplatz am Dorfrand: Asphalt, Rampen, Reifenstapel, Hütchen ----
      { const cx = (LOT.x0 + LOT.x1) / 2, wood = { l: L.holz, c: 0xe8d9c4, two: true, cast: true };
        RAMPS.forEach(r => {
          const c = Math.cos(r.a), s = -Math.sin(r.a), n = 20, Tt = r.L + r.D, row = k => { const u = clamp(k / n * Tt, 0.01, Tt - 0.01), x = r.x + c * u, z = r.z + s * u, h = rampH(x, z) + 0.045; return [[-1, 0], [-1, 1], [1, 1], [1, 0]].map(([w, t]) => [x - s * w * r.B / 2, t ? h : -0.1, z + c * w * r.B / 2]).concat([[u * 0.45]]); };
          B.at(r.x, r.z); for (let k = 0; k < n; k++) { const a = row(k), b = row(k + 1), ua = a[4][0], ub = b[4][0]; for (let j = 0; j < 3; j++) { const v = j === 1 ? r.B * 0.45 : 0.4; B.quad(a[j], b[j], b[j + 1], a[j + 1], j === 1 ? [[0, ua], [0, ub], [v, ub], [v, ua]] : [[ua, 0], [ub, 0], [ub, v], [ua, v]], wood); } }
        });
        const rub = { l: L.gummi, c: 0x2a2a2c, cast: true }; for (let x = LOT.x0 + 4; x <= LOT.x1 - 4; x += 0.72) if (Math.floor((x + 200) / 9) % 3 === 0) for (let j = 0; j < 3; j++) B.cyl(x, 0.02 + j * 0.2, LOT.z1 - 1.2, 0.33, 0.33, 0.185, 10, rub);
        for (let k = 0; k < 9; k++) { const x = -32 + k * 8, z = 568; B.box(x, 0.05, z, 0.34, 0.03, 0.34, 0, { l: L.lack, c: 0xe2500f, fine: true }); B.cyl(x, 0.05, z, 0.13, 0.03, 0.46, 9, { l: L.lack, c: 0xf05a12, fine: true, cast: true }); B.cyl(x, 0.24, z, 0.088, 0.066, 0.1, 9, { l: L.lack, c: 0xf4f4f0, fine: true }); }
      }

      // ---- Abfragen ----
      const echo = new Float32Array(pts.length);
      pts.forEach((p, i) => { let e = 0; [-1, 1].forEach(s => { const x = p.x - p.tz * 10 * s, z = p.z + p.tx * 10 * s; e += 0.5 * sstep(1.2, 4.5, terrainH(x, z) - p.h); }); echo[i] = e; });
      out.cover = (x, z) => { const q = nearRoad(x, z, 1); if (!q || q.ri !== 0) return { tunnel: 0, dark: 0, walls: 0, i: -1 }; const i = q.pi, inT = q.d < 6 ? sstep(-4, 5, Math.min(i - T.i0, T.i1 - i)) : 0, inG = q.d < 6 ? sstep(-2, 5, Math.min(i - Gl.i0, Gl.i1 - i)) : 0; return { tunnel: Math.max(inT, inG * 0.42), dark: inT, walls: echo[i], i }; };
      out.wall = (x, z, y) => {
        const q = nearRoad(x, z, 1); if (!q || q.ri !== 0) return null;
        const i = q.pi, p = q.p, s = Math.sign(q.lat) || 1, k = s > 0 ? 1 : 0; if (y > p.h + 1.5) return null;
        let lim = 0, tn = false; if ((i >= T.i0 && i <= T.i1) || (i >= Gl.i0 && i <= Gl.i1)) { lim = 4.55; tn = true; } else if (rail[k][i]) lim = hw + 0.2;
        if (!lim || q.d <= lim || q.d > lim + 1.7) return null;
        return { nx: p.tz * s, nz: -p.tx * s, tx: p.tx, tz: p.tz, pen: q.d - lim, tunnel: tn };
      };
      out.flow = (x, z, hx, hz, v) => {
        const q = nearRoad(x, z, 1); if (!q || q.d > q.road.w / 2 + 1.2) return null;
        const p = q.p, dir = p.tx * hx + p.tz * hz >= 0 ? 1 : -1, tx = p.tx * dir, tz = p.tz * dir, kp = q.road.kap, n = q.road.pts.length - 1; let k = 0;
        if (kp) { const a = clamp(q.pi + dir * Math.round(v * 0.16), 0, n), b = clamp(q.pi + dir * Math.round(v * 0.42), 0, n); k = (kp[a] * 0.65 + kp[b] * 0.35) * dir; }
        return { k, he: Math.asin(clamp(-tz * hx + tx * hz, -1, 1)), lat: q.lat * dir, w: q.road.w };
      };
      out.update = (x, z) => { const a = pts[T.i0], b = pts[T.i1]; tun.visible = Math.min((a.x - x) ** 2 + (a.z - z) ** 2, (b.x - x) ** 2 + (b.z - z) ** 2) < 260 * 260; };
      return out;
    }
  };
})();

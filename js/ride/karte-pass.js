/* =====================================================================
   Karte «Bergpass»: das erfundene Tal mit Dorf, Passstrasse und Alpen
   ---------------------------------------------------------------------
   Linie, Tunnel, Galerie und Passausstattung stehen in track.js. Hier steht,
   was der Weltmotor (world.js) von einer Karte wissen will: Strassen, Höhen,
   Häuser, Pflanzen, Bodenkarten, Möblierung, Untergrund.
   Was eine Karte liefern muss, steht oben in js/maps.js.
   Die Reihenfolge der Zufallszahlen (K.R) nicht ändern: Jeder zusätzliche
   Aufruf verschiebt alles, was danach gebaut wird.
   ===================================================================== */
(function () {
  const { clamp, sstep, lerp, tick, PI } = window.RideWorld.tools, T = window.RideTrack, LOT = T.LOT;
  const townMask = (x, z) => 1 - sstep(0, 55, Math.max(-222 - x, x - 226, 0) + Math.max(332 - z, z - 612, 0));
  // Weideland im Tal: flacher, sanfter
  const valley = (x, z) => Math.max(sstep(330, 420, x), sstep(300, 380, z));

  window.RideMaps.get('pass').build = {
    area: { x0: -560, z0: -470, cell: 2.5, nx: 449, nz: 449, rand: 15 },
    bilder: ['berge_n'], ring: { r0: 790, r1: 6900 },
    async laden() { this.bergeBuf = await fetch('textures/berge_h.bin').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null); },
    maske: townMask,

    // ---------- 1. Strassennetz ----------
    strassen(K) {
      const { THREE } = K;
      const trk = T.layout(THREE), roads = [];
      roads.push({ name: 'Passstrasse', w: trk.w, pts: trk.pts, pass: true, kap: trk.kap });
      const townDef = [
        ['Hauptstrasse', 8.0, [[-215, 350], [-182, 366], [-128, 390], [-62, 404], [4, 406], [66, 402], [120, 408], [168, 430], [215, 452]]],
        ['Bahnhofstrasse', 6.8, [[2, 406], [4, 436], [1, 470], [0, 502], [0, 534]]],
        ['Kirchgasse', 6.2, [[-66, 403], [-70, 372], [-52, 346], [-10, 336], [34, 338], [62, 356], [68, 402]]],
        ['Mühleweg', 6.2, [[-150, 380], [-154, 420], [-140, 462], [-104, 486], [-52, 492], [0, 490]]],
        ['Sonnenrain', 6.2, [[2, 452], [44, 458], [92, 462], [132, 452], [150, 422]]]
      ];
      townDef.forEach(([name, w, L]) => {
        const c = new THREE.CatmullRomCurve3(L.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal', 0.5); c.arcLengthDivisions = 800;
        const n = Math.round(c.getLength()), pts = c.getSpacedPoints(n).map(p => ({ x: p.x, z: p.z, h: 0 })), kap = new Float32Array(pts.length);
        for (let i = 4; i < pts.length - 4; i++) { const a = pts[i - 4], b = pts[i], e = pts[i + 4], ax = b.x - a.x, az = b.z - a.z, bx = e.x - b.x, bz = e.z - b.z; kap[i] = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / 4; }
        roads.push({ name, w, pts, town: true, kap });
      });
      return { trk, roads };
    },

    // ---------- 2. Geländehöhen ----------
    ferne(K) {                                                                              // Alpenkranz aus der Erosionsrechnung
      const { N } = K, bergeBuf = this.bergeBuf, BH = bergeBuf && bergeBuf.byteLength === 2097152 ? new Uint16Array(bergeBuf) : null, BN = 1024, BS = 14336, BC = BS / BN;
      return (x, z) => {
        if (!BH) { const r = Math.hypot(Math.max(Math.abs(x) - 560, 0), Math.max(Math.abs(z - 90) - 560, 0)); return sstep(40, 2600, r) * 1500 * N.ridge(x / 2600, z / 2600, 6); }
        const fx = clamp((x + BS / 2) / BC - 0.5, 0, BN - 1.001), fz = clamp((z - 90 + BS / 2) / BC - 0.5, 0, BN - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * BN + i;
        return (lerp(lerp(BH[o], BH[o + 1], u), lerp(BH[o + BN], BH[o + BN + 1], u), v)) / 20 - 100;
      };
    },
    async hoehen(K) {
      const { N, roads, trk, farH, nearRoad, nF, hF, dF, progress, X0, Z0, X1, Z1, SX, CELL, NX, NZ } = K;
      const CC = 10, CN = Math.ceil(SX / CC) + 1, cH = new Float32Array(CN * CN), cD = new Float32Array(CN * CN);
      const dec = []; roads.forEach(r => { for (let i = 0; i < r.pts.length; i += 6) dec.push(r.pts[i].x, r.pts[i].z, r.pts[i].h); });
      for (let j = 0; j < CN; j++) {
        for (let i = 0; i < CN; i++) {
          const x = X0 + i * CC, z = Z0 + j * CC; let sw = 0, sh = 0, dm = 1e9;
          for (let k = 0; k < dec.length; k += 3) { const dx = dec[k] - x, dz = dec[k + 1] - z, d2 = dx * dx + dz * dz; if (d2 < dm) dm = d2; const w = 1 / ((d2 + 700) * (d2 + 700)); sw += w; sh += w * dec[k + 2]; }
          cH[j * CN + i] = sh / sw; cD[j * CN + i] = Math.sqrt(dm);
        }
        if (j % 40 === 0) { progress(0.15 + 0.06 * j / CN); await tick(); }
      }
      const coarse = (a, x, z) => { const fx = clamp((x - X0) / CC, 0, CN - 1.001), fz = clamp((z - Z0) / CC, 0, CN - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * CN + i; return (a[o] * (1 - u) + a[o + 1] * u) * (1 - v) + (a[o + CN] * (1 - u) + a[o + CN + 1] * u) * v; };
      const portals = [[trk.tunnel.i0, 1], [trk.tunnel.i1, -1]].map(([i, s]) => { const p = trk.pts[i]; return { x: p.x, z: p.z, h: p.h, tx: p.tx * s, tz: p.tz * s }; });
      const crestZ = x => -128 + 20 * Math.sin(x / 70) + 10 * Math.sin(x / 31);
      for (let j = 0; j < NZ; j++) {
        for (let i = 0; i < NX; i++) {
          const x = X0 + i * CELL, z = Z0 + j * CELL, o = j * NX + i, dC = coarse(cD, x, z), q = dC < 34 ? nearRoad(x, z, 3) : null;
          const d = q ? Math.min(q.d + Math.max(0, q.dist - q.d - 1.5), dC) : dC, va = valley(x, z), mt = 1 - va;
          let h = coarse(cH, x, z);
          // Felsgrat zwischen Nord- und Südflanke
          const cz = crestZ(x), cr = Math.exp(-(((z - cz) / (z < cz ? 46 : 62)) ** 2)) * sstep(-268, -150, x) * (1 - sstep(215, 335, x));
          h += cr * (52 + 66 * N.ridge(x / 235 + 7, z / 165 + 3, 5)) * sstep(14, 62, d);
          h += mt * sstep(9, 60, d) * (N.ridge(x / 86, z / 86, 5) - 0.45) * 17;
          h += N.fbm(x / 74, z / 74, 4) * lerp(5.5, 1.5, va) * sstep(8, 60, d) + N.fbm(x / 17, z / 17, 3) * lerp(0.9, 0.22, va) * sstep(5, 18, d);
          h += trk.hill(x, z);
          const e = Math.min(x - X0, X1 - x, z - Z0, Z1 - z); h = lerp(farH(x, z), h, sstep(0, x > 440 ? 90 : 190, e));   // Übergang in den Alpenkranz
          for (const P of portals) { const s = (x - P.x) * P.tx + (z - P.z) * P.tz, l = Math.abs((x - P.x) * -P.tz + (z - P.z) * P.tx); if (s > -90 && s < 60 && l < 80) h = Math.min(h, P.h + 8 * clamp(1 + s / 45, 0.1, 1) + Math.max(0, s) * 0.95 + Math.max(0, l - 8) * 0.8 + Math.max(0, -s - 30) * 0.8); }
          nF[o] = h;
          if (q) {
            const hw = q.road.w / 2, qd = q.dist > q.d + 1.5 ? q.dist : q.d, tn = q.ri === 0 && q.pi > trk.tunnel.i0 - 1 && q.pi < trk.tunnel.i1 + 1 ? 3.4 : 0;
            h = qd < hw + 1.7 + tn ? q.h - 0.12 - (tn ? 0.25 : 0) - 0.05 * sstep(hw + 0.4, hw + 1.7, qd) : lerp(q.h - 0.17, h, sstep(hw + 1.7 + tn, hw + 17, qd));
          }
          const tm = townMask(x, z); if (tm > 0) h = lerp(h, q && q.dist < q.road.w / 2 + 3.2 ? -0.12 : N.fbm(x / 40, z / 40, 2) * 0.12 - 0.02, tm);
          if (x > LOT.x0 - 4 && x < LOT.x1 + 4 && z > LOT.z0 - 4 && z < LOT.z1 + 4) h = -0.1;
          hF[o] = h; dF[o] = d;
        }
        if (j % 60 === 0) { progress(0.21 + 0.1 * j / NZ); await tick(); }
      }
    },

    // ---------- 5. Dorf: Häuser stehen entlang der Strassen ----------
    bauen(K) {
      const { B, R, rr, pick, roads, trk, nearRoad, terrainH, nyAt, hF, dF, X0, X1, Z0, Z1, NX, NZ, CELL, houses, yards, parking, addCollider, putHouse, onWall, walls, roofGable, gables, door, house, WIN } = K;
      const free = (x, z, yaw, w, d, m) => { const c = Math.cos(yaw), s = Math.sin(yaw); for (const h of houses) if (Math.hypot(h.x - x, h.z - z) < h.r + Math.hypot(w, d) / 2 + 0.5) { // Trennachsen-Test
          const ax = [[c, -s], [s, c], [Math.cos(h.yaw), -Math.sin(h.yaw)], [Math.sin(h.yaw), Math.cos(h.yaw)]], ext = (cc, ss, a, b, q) => Math.abs((cc * q[0] - ss * q[1]) * a) + Math.abs((ss * q[0] + cc * q[1]) * b); let sep = false; for (const q of ax) if (Math.abs((h.x - x) * q[0] + (h.z - z) * q[1]) > ext(c, s, w / 2, d / 2, q) + ext(Math.cos(h.yaw), Math.sin(h.yaw), h.w / 2, h.d / 2, q) + m) { sep = true; break; } if (!sep) return false; }
        for (let i = -1; i <= 1; i += 0.25) for (const [u, v] of [[i * w / 2, d / 2], [i * w / 2, -d / 2], [w / 2, i * d / 2], [-w / 2, i * d / 2]]) { const px = x + u * c + v * s, pz = z - u * s + v * c, q = nearRoad(px, pz, 2); if (q && q.dist < q.road.w / 2 + 2.7) return false; if (px > LOT.x0 - 6 && px < LOT.x1 + 6 && pz > LOT.z0 - 5 && pz < LOT.z1 + 6) return false; if (px < X0 + 40 || px > X1 - 40 || pz > Z1 - 40) return false; } return true; };
      // Kirche mit Zwiebelturm am Dorfplatz
      { const x = 8, z = 366, yaw = PI; B.frame(x, 0, z, yaw); const w = 12, d = 23, h = 8.6, c = 0xf3efe6; walls(w, d, -0.5, h, 'verputz', c); const g = roofGable(w, d, h, 0.82, 0.55, 0.35, 'ziegel', 0xf2ddcc, false); gables(w, d, h, g.rise, 'verputz', c, false); [1, 3].forEach(s => { for (let k = 0; k < 4; k++) { const q = onWall(s, w, d, -7.6 + k * 5, 0.03); B.panel(q[0], 2.6, q[1], q[2], 1.15, 3.9, WIN.türG, { l: 'fenster' }); } }); door(0, w, d, 0, WIN.torH, 2.2, 3.2);
        B.frame(x + 8.6, 0, z + 6.5, yaw); const t = 5.4, H = 24; walls(t, t, -0.5, H, 'verputz', c); B.box(0, 0.5, 0, t + 0.2, 1.4, t + 0.2, 0, { l: 'mauer', c: 0xd9d3c8 }); [8, 16, H].forEach(y => B.box(0, y, 0, t + 0.4, 0.3, t + 0.4, 0, { l: 'beton', c: 0xdcd5c8 })); for (let s = 0; s < 4; s++) { const q = onWall(s, t, t, 0, 0.06); B.panel(q[0], 17.2, q[1], q[2], 2.6, 2.6, WIN.uhr, { l: 'fenster' }); B.panel(q[0], 21, q[1], q[2], 1.5, 2.3, WIN.torH, { l: 'fenster', c: 0x8a7a6a }); }
        const pr = [[3.0, 0], [2.9, 0.9], [3.15, 2.0], [2.6, 3.4], [1.3, 4.6], [0.85, 5.6], [1.15, 6.3], [0.75, 7.2], [0.16, 8.6], [0.07, 11]]; for (let k = 1; k < pr.length; k++) B.cyl(0, H + 0.15 + pr[k - 1][1], 0, pr[k - 1][0], pr[k][0], pr[k][1] - pr[k - 1][1], 12, { l: 'stahl', c: 0x51705f, cast: true });
        houses.push({ x, z, yaw, w, d, r: 14, h: 14, type: 'kirche' }, { x: x + 8.6, z: z + 6.5, yaw, w: t, d: t, r: 4, h: 30, type: 'turm' }); addCollider(x, z, yaw, w, d); addCollider(x + 8.6, z + 6.5, yaw, t, t); }
      // Dorfplatz mit Brunnen (südlich der Hauptstrasse)
      const plaza = K.plaza = { x: 30, z: 424 }; houses.push({ x: plaza.x, z: plaza.z, yaw: 0, w: 30, d: 21, r: 18, h: 0, type: 'platz' });
      { B.at(plaza.x, plaza.z); const st = { l: 'mauer', c: 0xdad6cd, cast: true }; B.box(plaza.x, 0.35, plaza.z - 1.25, 3.4, 0.8, 0.3, 0, st); B.box(plaza.x, 0.35, plaza.z + 1.25, 3.4, 0.8, 0.3, 0, st); B.box(plaza.x - 1.6, 0.35, plaza.z, 0.3, 0.8, 2.3, 0, st); B.box(plaza.x + 1.6, 0.35, plaza.z, 0.3, 0.8, 2.3, 0, st); B.box(plaza.x, 0.55, plaza.z, 3, 0.06, 2.4, 0, { l: 'glas', c: 0x32454a }); B.box(plaza.x, 1.3, plaza.z - 1.3, 0.5, 2.4, 0.5, 0, st); B.box(plaza.x, 2.6, plaza.z - 1.3, 0.75, 0.2, 0.75, 0, { l: 'beton', c: 0xcfcabd }); addCollider(plaza.x, plaza.z, 0, 3.6, 2.9);
        [[-9, 4], [-9, -3], [9, 5]].forEach(([dx, dz]) => { const x = plaza.x + dx, z = plaza.z + dz; B.box(x, 0.48, z, 1.8, 0.07, 0.42, PI / 2, { l: 'holz', c: 0xd8bd9c, fine: true, bottom: true }); [-0.7, 0.7].forEach(k => B.box(x, 0.23, z + k, 0.08, 0.46, 0.38, PI / 2, { l: 'stahl', c: 0x3c4043, fine: true })); }); }
      // Häuserzeilen: jede Strasse, beide Seiten
      roads.forEach((r, ri) => {
        if (!r.town) return; const main = ri === 1;
        [1, -1].forEach(sg => {
          for (let s = 11; s < r.pts.length - 9;) {
            const type = main ? (R() < 0.68 ? 'stadt' : 'chalet') : pick(['chalet', 'chalet', 'heim', 'stadt', 'heim']), blk = !main && R() < 0.1, ty = blk ? 'block' : type;
            const w = ty === 'block' ? 20 : ty === 'stadt' ? rr(10.5, 16) : ty === 'chalet' ? rr(9.5, 13) : rr(9, 11), d = ty === 'block' ? 11 : rr(9, 12), i = Math.min(r.pts.length - 1, Math.round(s + w / 2)), p = r.pts[i], back = r.w / 2 + 2.35 + (main ? rr(0.5, 1.6) : rr(3, 6)) + (ty === 'chalet' ? 1 : 0) + (ty === 'block' ? 2 : 0), nx = p.tz * sg, nz = -p.tx * sg;   // nx,nz: vom Haus zur Strasse
            const x = p.x - nx * (back + d / 2), z = p.z - nz * (back + d / 2), yaw = Math.atan2(nx, nz) + (main ? 0 : rr(-0.05, 0.05)), ew = ty === 'heim' ? w + 7.5 : w + (ty === 'chalet' ? 1.6 : 0.6), ed = d + (ty === 'chalet' ? 2.4 : 0.6);
            if (townMask(x, z) > 0.97 && free(x, z, yaw, ew, ed, main ? 1.4 : 3)) { putHouse(ty, x, z, yaw, w, d); yards.push({ x: p.x - nx * (r.w / 2 + 2), z: p.z - nz * (r.w / 2 + 2), x2: x + nx * d / 2, z2: z + nz * d / 2, w: main ? w : 3.4 }); s += w + (main ? rr(1.6, 5) : rr(6, 12)); } else s += 3;
          }
        });
      });
      // Höfe und Ställe draussen, Berghaus an der Passhöhe
      const outside = [['chalet', 396, 262, 1.2], ['stall', 384, 292, 1.35], ['stall', 492, 150, -1.6], ['chalet', 497, 122, -1.4], ['stall', 498, -78, -1.7], ['stall', 404, 28, 1.5], ['chalet', -86, 214, 0.3], ['stall', -112, 226, 0.4], ['stall', 96, 196, -0.2], ['chalet', 128, 236, 0.1], ['stall', -262, 208, 2.0], ['heim', 300, 540, 2.6], ['chalet', 262, 520, 3.0], ['stall', 356, 536, 3.3]];
      outside.forEach(([ty, x, z, yaw]) => { const w = ty === 'stall' ? rr(9, 12) : rr(9.5, 12), d = rr(9, 12); if (nyAt(x, z) < 0.86 || !free(x, z, yaw, w + 3, d + 3, 2)) return; putHouse(ty, x, z, yaw, w, d, terrainH(x, z) + 0.25); });
      { const i = trk.near(-262, -90), p = trk.pts[i], nx = p.tz, nz = -p.tx, sg = -1, x = p.x - nx * 24 * sg, z = p.z - nz * 24 * sg; const y = p.h + 0.05; B.frame(x, y, z, Math.atan2(nx * sg, nz * sg)); house.chalet(17, 12.5); houses.push({ x, z, yaw: Math.atan2(nx * sg, nz * sg), w: 17, d: 12.5, r: 12, h: 11, type: 'berghaus' }); addCollider(x, z, Math.atan2(nx * sg, nz * sg), 17, 12.5); parking.push({ x: p.x - nx * 10.5 * sg, z: p.z - nz * 10.5 * sg, r: 17, y });
        // Gelände unter Berghaus und Parkplatz einebnen
        for (let j = 0; j < NZ; j++) for (let k = 0; k < NX; k++) { const X = X0 + k * CELL, Z = Z0 + j * CELL, D = Math.hypot(X - (p.x - nx * 15 * sg), Z - (p.z - nz * 15 * sg)); if (D < 44) { const o = j * NX + k, t = 1 - sstep(20, 44, D); if (dF[o] > trk.w / 2 + 3.8) hF[o] = lerp(hF[o], y - 0.15, t); } } }
    },

    // ---------- 6. Wald, Büsche, Felsblöcke ----------
    pflanzen(K) {
      const { THREE, N, B, R, rr, pick, trk, nearRoad, terrainH, nyAt, dRoad, veg, addVeg, houseFree, addCollider, X0, Z0, SX, SZ } = K;
      const forest = (x, z) => { const f = N.fbm(x / 105 + 3, z / 105, 3) * 0.5 + 0.5, va = valley(x, z); return clamp((f - lerp(0.33, 0.68, va)) * 5, 0, 1); };
      for (let k = 0; k < 46000 && veg.length < 7200 * 8; k++) {
        const x = X0 + 6 + R() * (SX - 12), z = Z0 + 6 + R() * (SZ - 12), d = dRoad(x, z); if (d < 11 || townMask(x, z) > 0.02) continue;
        const h = terrainH(x, z), ny = nyAt(x, z); if (ny < 0.66) continue; const f = forest(x, z); if (R() > f * (1 - 0.75 * sstep(120, 165, h))) continue; if (!houseFree(x, z, 6)) continue;
        const edge = f < 0.8; addVeg(x, z, rr(0.72, 1.28), edge && R() < 0.35 && h < 90 ? pick([2, 3]) : pick([0, 0, 1])); if (edge && R() < 0.4) addVeg(x + rr(-3, 3), z + rr(-3, 3), rr(0.8, 1.5), 5);
      }
      // Einzelbäume auf Wiesen, Obstbäume, Allee an der Geraden, Gärten im Dorf
      for (let k = 0; k < 420; k++) { const x = X0 + 20 + R() * (SX - 40), z = Z0 + 20 + R() * (SZ - 40), d = dRoad(x, z); if (d < 13 || townMask(x, z) > 0.02 || nyAt(x, z) < 0.84 || terrainH(x, z) > 105 || !houseFree(x, z, 7)) continue; addVeg(x, z, rr(0.6, 1.1), pick([2, 3])); if (R() < 0.5) addVeg(x + rr(-4, 4), z + rr(-4, 4), rr(0.8, 1.6), 5); }
      trk.pts.forEach((p, i) => { if (p.x < 444 || p.z > 330 || p.z < -170 || i % 26) return; const x = p.x + p.tz * 14.5, z = p.z - p.tx * 14.5; if (houseFree(x, z, 5)) addVeg(x, z, rr(0.85, 1.08), 3, 0.35 + R() * 0.2); });
      for (let k = 0; k < 900; k++) { const x = -225 + R() * 455, z = 332 + R() * 185, q = nearRoad(x, z, 2); if (q && q.dist < q.road.w / 2 + 3.6 || !houseFree(x, z, 1.5) || (x > LOT.x0 - 7 && x < LOT.x1 + 7 && z > LOT.z0 - 8)) continue; const u = R(); if (u < 0.16) addVeg(x, z, rr(0.45, 0.85), pick([2, 3])); else if (u < 0.2) addVeg(x, z, rr(0.4, 0.7), 1); else if (u < 0.62) addVeg(x, z, rr(0.7, 1.25), 5); }
      // Felsblöcke an steilen Hängen
      { const ico = new THREE.IcosahedronGeometry(1, 1), P = ico.attributes.position; let n = 0; for (let k = 0; k < 9000 && n < 330; k++) { const x = X0 + 30 + R() * (SX - 60), z = Z0 + 30 + R() * (SZ - 60), d = dRoad(x, z), ny = nyAt(x, z); if (d < 9.5 || ny > 0.86 || townMask(x, z) > 0) continue; n++; const s = Math.pow(R(), 2) * 2.4 + 0.5, y = terrainH(x, z), sd = R() * 50, sy = rr(0.55, 0.85), off = (a, b, c) => 1 + 0.34 * N.n2(a * 1.3 + sd, b * 1.3 + c); B.frame(x, y + s * 0.12, z, R() * 6.3); const c = pick([0xf4efe6, 0xe0dbd2, 0xffffff]);
          for (let t = 0; t < P.count; t += 3) { const q = [0, 1, 2].map(j => { const a = P.getX(t + j), b = P.getY(t + j), e = P.getZ(t + j), f = off(a, b, e) * s; return [a * f, b * f * sy, e * f]; }); if (q[0][1] + q[1][1] + q[2][1] < -s * 0.9) continue; B.poly(q, q.map(v => [(v[0] + v[2]) * 0.3 + sd, (v[1] + v[2] * 0.5) * 0.3]), { l: 'fels', c, cast: true }); } if (s > 1.2) addCollider(x, z, 0, s * 1.3, s * 1.3); } }
    },

    // ---------- 7. Bodenkarten: Kies, Grashöhe, Wiesenfarbe ----------
    malen(K) {
      const { roads, trk, houses, yards, parking, path, rect, fillP, rr, R } = K;
      const gravel = g => { g.lineJoin = g.lineCap = 'round'; roads.forEach(r => { if (r.town) return; g.strokeStyle = '#fff'; g.lineWidth = r.w + 2.0; path(g, r); g.stroke(); }); g.lineCap = 'butt'; g.strokeStyle = '#000'; g.lineWidth = 16; path(g, { pts: trk.pts.slice(trk.tunnel.i0, trk.tunnel.i1 + 1) }); g.stroke(); g.lineCap = 'round'; g.fillStyle = '#fff'; parking.forEach(p => { g.beginPath(); g.arc(p.x, p.z, p.r, 0, 7); g.fill(); }); g.lineCap = 'butt'; yards.forEach(y => { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = y.w; g.beginPath(); g.moveTo(y.x, y.z); g.lineTo(y.x2, y.z2); g.stroke(); }); g.fillStyle = '#fff'; houses.forEach(h => fillP(g, rect(g, h, h.type === 'platz' ? 0 : 0.7))); g.fillRect(LOT.x0 - 3, LOT.z0 - 3, LOT.x1 - LOT.x0 + 6, LOT.z1 - LOT.z0 + 6); };
      const grass = g => {
        g.fillStyle = 'rgb(46,46,46)'; g.fillRect(-228, 330, 458, 200); g.lineJoin = 'round'; const pass = roads[0];                    // gemähter Dorfrasen
        g.strokeStyle = 'rgb(215,215,215)'; g.lineWidth = pass.w + 8.4; path(g, pass); g.stroke(); roads.forEach(r => { g.strokeStyle = '#000'; g.lineWidth = r.w + (r.town ? 5.2 : 2.5); path(g, r); g.stroke(); }); g.lineCap = 'butt'; g.strokeStyle = '#000'; g.lineWidth = 17; path(g, { pts: trk.pts.slice(trk.tunnel.i0, trk.tunnel.i1 + 1) }); g.stroke(); g.fillStyle = '#000'; houses.forEach(h => fillP(g, rect(g, h, 0.8))); parking.forEach(p => { g.beginPath(); g.arc(p.x, p.z, p.r, 0, 7); g.fill(); }); yards.forEach(y => { g.strokeStyle = '#000'; g.lineWidth = y.w; g.beginPath(); g.moveTo(y.x, y.z); g.lineTo(y.x2, y.z2); g.stroke(); }); g.fillRect(LOT.x0 - 3.5, LOT.z0 - 3.5, LOT.x1 - LOT.x0 + 7, LOT.z1 - LOT.z0 + 7);
      };
      const fields = K.fields = []; [[398, 170, 60, 150, 0.02], [398, 20, 62, 120, 0], [400, -110, 58, 110, 0.05], [505, 230, 86, 130, 0.03], [505, 60, 84, 150, -0.02], [506, -110, 84, 150, 0], [300, 400, 120, 86, 0.2], [330, 560, 170, 110, -0.05], [150, 575, 130, 80, 0], [-170, 575, 170, 90, 0.05], [500, 420, 90, 190, 0.02], [470, 580, 130, 110, 0], [-360, 420, 170, 120, 0.3], [-400, 560, 200, 110, 0.1], [10, 230, 130, 90, -0.1], [-170, 270, 110, 80, 0.25]].forEach(([x, z, w, h, a]) => fields.push({ x, z, w, d: h, yaw: a, v: rr(0.3, 0.72), stripe: R() < 0.6 }));
      const tone = g => { fields.forEach(f => { const v = Math.round(f.v * 255), P = rect(g, f); g.fillStyle = `rgb(${v},${v},${v})`; fillP(g, P); if (f.stripe) { g.save(); g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.clip(); g.translate(f.x, f.z); g.rotate(-f.yaw); g.fillStyle = 'rgba(255,255,255,.13)'; for (let x = -f.w / 2; x < f.w / 2; x += 6.4) g.fillRect(x, -f.d / 2, 3.2, f.d); g.restore(); } }); };
      return { gravel, grass, tone };
    },
    alm: h => sstep(35, 150, h) * 0.75,                                                       // Anteil magerer Alpweide nach Höhe

    // ---------- 9. Fahrbahnen, Trainingsplatz, wo Leitplanken stehen ----------
    belag(K) {
      const { THREE, world, roads, trk, roadMat, otherRoad, terrainH, parking } = K;
      roads.forEach((r, ri) => {
        let s = 0; const cum = r.pts.map((p, i) => i ? s += Math.hypot(p.x - r.pts[i - 1].x, p.z - r.pts[i - 1].z) : 0), y0 = r.town ? 0.022 + ri * 0.004 : 0.03, K = r.kap, seg = 400;
        for (let a = 0; a < r.pts.length - 1; a += seg) {
          const pos = [], aR = [], aQ = [], ind = [], nor = [], b = Math.min(r.pts.length - 1, a + seg);
          for (let i = a; i <= b; i++) {
            const p = r.pts[i], hw = r.w / 2, tight = Math.max(...[-30, -15, 0, 15, 30].map(o => Math.abs(K[clamp(i + o, 0, K.length - 1)]))), jn = otherRoad(p.x, p.z, ri), fade = r.pass ? 1 : sstep(1.5, 4, jn), code = r.pass ? (tight > 1 / 75 ? 2 : 1) : ri === 1 ? 3 : 0, q = r.pts[Math.min(r.pts.length - 1, i + 1)], o = r.pts[Math.max(0, i - 1)], sl = (q.h - o.h) / (Math.hypot(q.x - o.x, q.z - o.z) || 1), nl = Math.hypot(1, sl);
            [-1, 1].forEach(sd => { pos.push(p.x - p.tz * hw * sd, p.h + y0, p.z + p.tx * hw * sd); aR.push(hw * sd, cum[i], code, fade); aQ.push(hw, r.pass || ri === 1 ? 1 : 0, r.pass ? sstep(-3, 5, Math.min(i - trk.gallery.i0, trk.gallery.i1 - i)) : 0); nor.push(-p.tx * sl / nl, 1 / nl, -p.tz * sl / nl); });
            if (i > a) { const k = (i - a - 1) * 2; ind.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
          }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(aQ, 3)); g.setIndex(ind);
          const m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; m.renderOrder = -1; world.add(m);
        }
      });
      // Trainingsplatz: gleicher Belag
      { const w = LOT.x1 - LOT.x0, d = LOT.z1 - LOT.z0, g = new THREE.PlaneGeometry(w, d); g.rotateX(-PI / 2); g.translate((LOT.x0 + LOT.x1) / 2, 0.02, (LOT.z0 + LOT.z1) / 2); const n = g.attributes.position.count, aR = [], aQ = []; for (let i = 0; i < n; i++) { const x = g.attributes.position.getX(i), z = g.attributes.position.getZ(i); aR.push(x, z, 0, 0); aQ.push(400, 0, 0); } g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(aQ, 3)); const m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; m.renderOrder = -1; world.add(m); }

      // Leitplanken stehen, wo es talseitig abfällt
      const pass = roads[0], rail = [[], []];
      pass.pts.forEach((p, i) => [-1, 1].forEach((sg, k) => { const off = pass.w / 2 + 6, th = terrainH(p.x - p.tz * off * sg, p.z + p.tx * off * sg), th2 = terrainH(p.x - p.tz * 13 * sg, p.z + p.tx * 13 * sg), cv = (i >= trk.tunnel.i0 - 1 && i <= trk.tunnel.i1 + 1) || (i >= trk.gallery.i0 - 1 && i <= trk.gallery.i1 + 1), pk = parking.some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 4); rail[k][i] = !cv && !pk && i > 40 && i < pass.pts.length - 40 && (th < p.h - 0.55 && th2 < p.h - 2.6); }));
      rail.forEach(a => { for (let i = 0; i < a.length; i++) if (!a[i]) { let j = i; while (j < a.length && !a[j]) j++; if (j - i < 14 && i > 0 && j < a.length && !(i <= trk.tunnel.i1 && j >= trk.tunnel.i0) && !(i <= trk.gallery.i1 && j >= trk.gallery.i0)) for (let k = i; k < j; k++) a[k] = true; i = j; } for (let i = 0; i < a.length; i++) if (a[i]) { let j = i; while (j < a.length && a[j]) j++; if (j - i < 16) for (let k = i; k < j; k++) a[k] = false; i = j; } });
      K.rail = rail; K.pass = pass;
    },

    // ---------- 10. Strassenbild: Trottoir, Laternen, Zebrastreifen, Zäune, Bauwerke ----------
    moebel(K) {
      const { THREE, world, B, L, N, R, rr, pick, roads, trk, rail, pass, fields, otherRoad, nearRoad, terrainH, natH, nyAt, dRoad, houseFree, addCollider, decals, decalMesh, SIGN, progress, tex, landMat, treeHash, hkey, tAsph } = K;
      const lampsT = [];
      roads.forEach((r, ri) => { if (!r.town) return; [1, -1].forEach(sg => {
          const hw = r.w / 2, ok = i => { const p = r.pts[i], x = p.x - p.tz * (hw + 1) * sg, z = p.z + p.tx * (hw + 1) * sg; return otherRoad(x, z, ri) > 0.35; }; let run = 0;
          for (let i = 1; i < r.pts.length - 2; i += 2) {
            const j = Math.min(r.pts.length - 1, i + 2); if (!ok(i) || !ok(j)) { run = 0; continue; } const a = r.pts[i], b = r.pts[j], P = (p, l, y) => [p.x - p.tz * l * sg, y, p.z + p.tx * l * sg], end = !ok(Math.min(r.pts.length - 1, j + 2)) || !run; B.at();
            const y = 0.115, g = { l: 'beton', c: 0xc7c4bc }, wk = { l: 'asphalt', c: 0xb9b7b2 }, Q = (l0, y0, l1, y1, o, sc) => { const c = [P(a, l0, y0), P(b, l0, y0), P(b, l1, y1), P(a, l1, y1)]; if (sg < 0) { B.quad(c[1], c[0], c[3], c[2], [[0, 0], [2 * sc, 0], [2 * sc, 0.4], [0, 0.4]], o); } else B.quad(c[0], c[1], c[2], c[3], [[i * sc, 0], [i * sc + 2 * sc, 0], [i * sc + 2 * sc, (l1 - l0) * sc], [i * sc, (l1 - l0) * sc]], o); };
            Q(hw - 0.02, 0.0, hw + 0.02, y, g, 0.5); Q(hw + 0.02, y, hw + 0.2, y, g, 0.5); Q(hw + 0.2, y, hw + 2.05, y, wk, 0.35); Q(hw + 2.05, y, hw + 2.07, -0.12, g, 0.5); if (end) [[a, i], [b, j]].forEach(([p]) => { const c = [P(p, hw, -0.02), P(p, hw + 2.05, -0.02), P(p, hw + 2.05, y), P(p, hw, y)]; B.quad(c[0], c[1], c[2], c[3], null, g); });
            if (run % 13 === 6 && sg === (ri % 2 ? 1 : -1)) lampsT.push([...P(a, hw + 1.8, 0), Math.atan2(a.tz * sg * -1 * -1, a.tx) , a, sg]); run++;
          } }); });
      lampsT.forEach(([x, y, z, , p, sg]) => { const st = { l: 'stahl', c: 0x7c8387, cast: true }, ax = p.tz * sg, az = -p.tx * sg, yw = Math.atan2(-az, ax); B.cyl(x, 0, z, 0.075, 0.05, 6.2, 7, st); B.box(x + ax * 0.65, 6.2, z + az * 0.65, 1.4, 0.06, 0.07, yw, { l: 'stahl', c: 0x7c8387 }); B.box(x + ax * 1.35, 6.17, z + az * 1.35, 0.62, 0.075, 0.24, yw, { l: 'stahl', c: 0x4a4f53, bottom: true }); });
      // Fussgängerstreifen (in der Schweiz gelb) mit blauer Tafel, Wartelinien an den Einmündungen
      const zebra = (ri, i) => { const r = roads[ri], p = r.pts[i], n = Math.floor(r.w / 1.0); for (let k = 0; k < n; k++) { const l = -r.w / 2 + (k + 0.5) * r.w / n; decals.push([p.x - p.tz * l, p.z + p.tx * l, p, 3.4, 0.5, 0xe9b412]); } [1, -1].forEach(sg => { const l = (r.w / 2 + 0.5) * sg, x = p.x - p.tz * l + p.tx * -2.2 * sg, z = p.z + p.tx * l + p.tz * -2.2 * sg; B.post(x, 0.1, z, 2.9); B.sign([x - p.tx * 0.05 * sg, 2.6, z - p.tz * 0.05 * sg], Math.atan2(-p.tz, p.tx) + (sg > 0 ? PI : 0), 0.62, 0.62, SIGN.cross); }); };
      [[1, 96], [1, 205], [1, 262], [1, 330], [2, 60], [3, 78], [4, 120], [5, 74]].forEach(([ri, i]) => { if (i < roads[ri].pts.length - 6 && otherRoad(roads[ri].pts[i].x, roads[ri].pts[i].z, ri) > 4) zebra(ri, i); });
      roads.forEach((r, ri) => { if (!r.town || ri === 1) return; [0, r.pts.length - 1].forEach((e, k) => { for (let s = 0; s < 16; s++) { const i = k ? e - s : e + s, p = r.pts[i]; if (!p) return; if (otherRoad(p.x, p.z, ri) > 0.9) { if (s < 1) return; const sg = k ? 1 : -1; for (let q = 0; q < 4; q++) { const l = (0.5 + q * 0.75) * sg; decals.push([p.x - p.tz * l, p.z + p.tx * l, p, 0.5, 0.42, 0xe8e6df]); } return; } } }); });
      // Trainingsplatz: Felder am Westrand, Kreis und Startlinie
      { const ax = { tx: 1, tz: 0 }, wt = 0xdcdad2; for (let k = 0; k <= 12; k++) decals.push([LOT.x0 + 5, LOT.z0 + 8 + k * 5, ax, 6, 0.12, wt]); decals.push([LOT.x0 + 8, LOT.z0 + 38, { tx: 0, tz: 1 }, 60, 0.12, wt]);
        for (let k = 0; k < 44; k++) { const a = k / 44 * PI * 2; decals.push([-24 + Math.cos(a) * 11, 586 + Math.sin(a) * 11, { tx: -Math.sin(a), tz: Math.cos(a) }, 1.0, 0.14, 0xe2b213]); } for (let k = 0; k < 10; k++) for (let j = 0; j < 2; j++) decals.push([-4.5 + k, 548 + j, ax, 1, 1, (k + j) % 2 ? 0x1c1d1f : wt]); }
      decalMesh(decals);

      // Weidezäune entlang der Geraden und der unteren Abfahrt, Siloballen
      const wires = [];
      { const fence = (i0, i1, sg, off) => { let prev = null; for (let i = i0; i < i1; i += 4) { const p = pass.pts[i]; if (!p) break; const x = p.x - p.tz * off * sg, z = p.z + p.tx * off * sg, q = nearRoad(x, z, 1); if (!houseFree(x, z, 2.5) || (q && q.dist < off - 1.5) || rail[sg > 0 ? 1 : 0][i]) { prev = null; continue; } const y = terrainH(x, z); B.cyl(x, y - 0.2, z, 0.06, 0.05, 1.35, 5, { l: 'rinde', c: 0xe0c8a8, fine: true, cast: true }); const c = [x, y, z]; if (prev && Math.abs(prev[1] - y) < 2.5) [0.55, 1.0].forEach(h => wires.push(prev[0], prev[1] + h, prev[2], x, y + h, z)); prev = c; } };
        const a = trk.near(441, 350), b = trk.near(446, -170), c = trk.near(230, 126), d = trk.near(-215, 128), e = trk.near(-335, 200), f = trk.near(-280, 300); fence(a, b, 1, 9.2); fence(a, b, -1, 11.4); fence(c, d, -1, 9.5); fence(c, d, 1, 9); fence(e, f, 1, 9);
        fields.forEach(f => { if (R() < 0.55) return; for (let k = 0; k < 7; k++) { const x = f.x + rr(-0.4, 0.4) * f.w, z = f.z + rr(-0.4, 0.4) * f.d; if (dRoad(x, z) < 13 || !houseFree(x, z, 3) || nyAt(x, z) < 0.94 || townMask(x, z) > 0.1) continue; const y = terrainH(x, z); B.cyl(x, y - 0.05, z, 0.66, 0.66, 1.22, 14, { l: 'lack', c: pick([0xe4e6df, 0xb9cbb4, 0xe4e6df]), cast: true }); addCollider(x, z, 0, 1.1, 1.1); } }); }
      const wireMat = new THREE.LineBasicMaterial({ color: 0x3a3d40, transparent: true, opacity: 0.75 });
      { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(wires, 3)); world.add(new THREE.LineSegments(g, wireMat)); }

      // Bauwerke und Ausstattung der Passstrasse
      progress(0.76, 'Tunnel wird gebohrt');
      const conMat = new THREE.MeshStandardMaterial({ map: tex('beton'), roughness: 0.9 });
      return T.dress({ THREE, trk, world, terrainH, natH, N, B, L, landMat, conMat, wireMat, treeHash, hkey, rail, nearRoad, SIGN, asphalt: tAsph });
    },

    // ---------- 12. Baumgruppen auf den Hängen ringsum ----------
    fernwald(K) {
      const { R, rr, farH, noiseAt, X0, X1, Z0, Z1 } = K;
      const hills = []; { const ny = (x, z) => { const e = 16, a = (farH(x - e, z) - farH(x + e, z)) / (2 * e), b = (farH(x, z - e) - farH(x, z + e)) / (2 * e); return 1 / Math.hypot(a, 1, b); };
        for (let k = 0; k < 60000 && hills.length < 6200 * 8; k++) { const r = 540 + 1900 * Math.pow(R(), 1.35), a = R() * PI * 2, x = Math.cos(a) * r, z = 90 + Math.sin(a) * r; if (x > X0 - 8 && x < X1 + 8 && z > Z0 - 8 && z < Z1 + 8) continue; const h = farH(x, z), f = noiseAt(x / 1500, z / 1500, 0) + (noiseAt(x / 400, z / 400, 1) - 0.5) * 0.5; if (h < 6 + 26 * f && R() > 0.1) continue; if (h > 560 + 240 * f || f < 0.36 || ny(x, z) < 0.6) continue; hills.push(x, h - 1.5, z, rr(0.75, 1.15), R() * 6.28, 4, R(), R()); } }
      return hills;
    },

    // ---------- 14. Untergrund für Räder, Startplatz, Orte im Pausenmenü ----------
    boden(K) {
      const { N, nearRoad, terrainH } = K, rampH = T.rampH;
      return (x, z) => {
        const q = nearRoad(x, z, 1);
        if (q && q.dist < q.d + 1.0) {
          const r = q.road, hw = r.w / 2;
          if (q.d < hw + (r.town ? 2.05 : 1.7)) {
            const a = r.pts[q.pi], along = (x - a.x) * a.tx + (z - a.z) * a.tz, b = r.pts[clamp(q.pi + (along >= 0 ? 1 : -1), 0, r.pts.length - 1)], seg = Math.hypot(b.x - a.x, b.z - a.z) || 1, h = lerp(a.h, b.h, clamp(Math.abs(along) / seg, 0, 1));
            if (q.d < hw + 0.35) return { h, mu: 1.15, road: true, kerb: false };
            if (r.town) return { h: h + 0.10 * sstep(hw + 0.1, hw + 0.6, q.d), mu: 1.1, road: true, kerb: true };      // Trottoir, Kante weich
            return { h: h - 0.02 - 0.09 * sstep(hw + 0.35, hw + 1.7, q.d), mu: 0.95, road: false, off: true };                     // Bankett
          }
        }
        const rh = rampH(x, z);
        if (x > LOT.x0 && x < LOT.x1 && z > LOT.z0 && z < LOT.z1) return { h: 0.02 + rh, mu: 1.12, road: true, kerb: false };
        const rough = N.n2(x / 2.2, z / 2.2) * 0.035 + N.n2(x / 0.9, z / 0.9) * 0.012;
        return { h: terrainH(x, z) + rough, mu: townMask(x, z) > 0.5 ? 0.92 : 0.86, road: false, off: true };
      };
    },
    start(K) { const sp = K.roads[1].pts[150]; return { x: sp.x - sp.tz * 1.9, z: sp.z + sp.tx * 1.9, heading: Math.atan2(-sp.tz, sp.tx) }; }
  };
})();

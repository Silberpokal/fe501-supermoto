/* =====================================================================
   Karte «Wolfertswil»: echtes Strassennetz im Kanton St. Gallen, 1:1
   ---------------------------------------------------------------------
   Lage, Höhen, Grundrisse, Bäume und Horizont stehen fertig gerechnet in
   maps/wolfertswil.bin (Erzeuger: tools/karte-wolfertswil.js).
   Hier wird daraus die Welt: Fahrbahnen, Häuser, Wiesen, Möblierung.
   Belag, Gelände und Physik teilen sich EINE Höhenformel (flaeche.js).
   Höhe 0 im Spiel = 760 m ü. M.
   Daten: © OpenStreetMap-Mitwirkende (ODbL), © swisstopo
   Was eine Karte liefern muss, steht oben in js/maps.js.
   ===================================================================== */
(function () {
  const { clamp, sstep, lerp, tick, PI } = window.RideWorld.tools;
  // Gebiet: Westrand, Nordrand, Ostrand, Südrand (m), Seiten = Vielfache von 140 m; Waldkarte mit 5 m Raster
  const GX = -940, GZ = -1060, GX1 = 740, GZ1 = 760, WX = (GX1 - GX) / 5 + 1, WZ = (GZ1 - GZ) / 5 + 1;
  const RAND = 17;                                                  // so weit vom Kartenrand steht der Weidezaun
  const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
  // Tafeln dieser Karte: eigenes Bild (1024 x 1024). Texte nur, wo belegt: OpenStreetMap, amtliches Strassenverzeichnis; Aussehen nach der Signalisationsverordnung
  const feld = (x, y, w, h) => [x / 1024, 1 - (y + h) / 1024, (x + w) / 1024, 1 - y / 1024];
  const ZIELE = [['Flawil', 1], ['Degersheim', 1], ['Wolfertswil', 0], ['Magdenau', 0], ['Alterschwil', 0]];                                    // Name, 1 = über Hauptstrassen (blau)
  const TF = { ort: feld(0, 0, 512, 200), v50: feld(512, 0, 170, 170), aus50: feld(682, 0, 170, 170), v60: feld(852, 0, 170, 170), aus60: feld(900, 200, 120, 120), ende: [0, 1, 2].map(k => feld(k * 300, 200, 300, 120)), arm: ZIELE.map((_, k) => [1, -1].map((_, s) => { const n = k * 2 + s; return feld((n % 3) * 341, 320 + Math.floor(n / 3) * 76, 340, 76); })), name: k => feld((k % 4) * 256, 624 + Math.floor(k / 4) * 40, 256, 40) };
  // Beschriftungen an Häusern und Haltestellen, im gemeinsamen Tafelbild über Feldern, die es hier nicht braucht
  const SCHRIFT = { kreuz: [0, 512, 512, 68, 'Restaurant Kreuzstrasse', '#f1ece0', '#3a2a1c'], kaese: [512, 512, 512, 68, 'Käserei Kreuzstrasse', '#f1ece0', '#2b3a2a'], loewen: [0, 580, 300, 68, 'Löwen', '#e9e2cf', '#4a2a16'], bofrost: [300, 580, 300, 68, 'bofrost', '#f4f4f2', '#1d3f77'], bad: [600, 580, 424, 68, 'Freibad Flawil', '#f4f6f6', '#17607a'], post: [0, 648, 480, 80, 'Wolfertswil, alte Post', '#f6c500', '#111'], halt: [480, 648, 544, 80, 'Degersheim, Kreuzstrasse', '#f6c500', '#111'] };
  const schrift = k => feld(...SCHRIFT[k].slice(0, 4)), AMHAUS = [['kreuz', 378, 597, 4.6, [1, 3], 2.85, 0], ['kaese', 430, 565, 4.2, [0, 3], 2.62, 3, 1.05], ['loewen', -435, 179, 2.6, [0], 2.85, 0], ['bofrost', -322, -10, 4.4, [0, 1], 4.2, 0], ['bad', 187, -871, 6.2, [0], 3.75, -7]];
  let D = null, fl = null, dorf = null, eck = null;                 // Daten, Belagfläche, Dorfraster, Eckausrundungen

  const imWald = (x, z) => !!D.waldkarte[clamp(Math.round((z - GZ) / 5), 0, WZ - 1) * WX + clamp(Math.round((x - GX) / 5), 0, WX - 1)];

  async function lesen() {
    const r = await fetch('maps/wolfertswil.bin'); if (!r.ok) throw new Error('maps/wolfertswil.bin fehlt');
    const buf = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), v = new DataView(buf); if (v.getUint32(0, true) !== 0x574b4631) throw new Error('maps/wolfertswil.bin ist beschädigt');
    const n = v.getUint32(4, true), kopf = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, n))), off = Math.ceil((8 + n) / 8) * 8, T = { Int32Array, Int16Array, Uint16Array, Uint8Array, Float32Array };
    const o = { kopf }; for (const k in kopf.blk) { const [t, a, l] = kopf.blk[k]; o[k] = new T[t](buf, off + a, l); } return o;
  }

  const karte = window.RideMaps.get('wolfertswil').build = {
    area: { x0: GX, z0: GZ, cell: 2.5, nx: (GX1 - GX) / 2.5 + 1, nz: (GZ1 - GZ) / 2.5 + 1, rand: 11 }, kartePx: 2560,
    ring: { r0: 1000, r1: 7200, netz: true, hoehe: '(vWP.y * 0.9 + 95.0)', wald: { r: 4000, bild(THREE) { const { n } = D.kopf.fernwald, t = new THREE.DataTexture(D.fernwald.map(v => v * 255), n, n, THREE.RedFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.unpackAlignment = 1; t.needsUpdate = true; return t; } } },
    kieswege: true,
    baeumeNah: 96, fels: ['0.40, 0.56', '0.0'],                   // Böschungen sind hier Wiese; Fels erst ab rund 55 Grad                                                  // so viele ausgeformte Bäume je Art dürfen gleichzeitig nah sein
    // Detailstufe des Geländes: Strassen brauchen das feine Netz weiter hinaus als Wiesen
    stufe: (d, strasse) => strasse ? (d < 200 ? 0 : d < 480 ? 1 : 2) : d < 70 ? 0 : d < 260 ? 1 : d < 520 ? 2 : 3,
    ohne: ['hop', 'gal', 'tun'],                                    // Aufträge, die es hier nicht gibt
    async laden() { if (!D) D = await lesen(); },
    maske: (x, z) => { const u = clamp((x - GX) / 5, 0, WX - 1.01), v = clamp((z - GZ) / 5, 0, WZ - 1.01), i = u | 0, j = v | 0, o = j * WX + i; return lerp(lerp(dorf[o], dorf[o + 1], u - i), lerp(dorf[o + WX], dorf[o + WX + 1], u - i), v - j); },

    // ---------- 1. Strassennetz ----------
    strassen(K) {
      const k = D.kopf, roads = []; let o = 0;
      k.roads.forEach((r, ri) => { let x = 0, z = 0; const pts = []; for (let i = 0; i < r.n; i++, o++) { x += D.lage[o * 2]; z += D.lage[o * 2 + 1]; pts.push({ x: x / 1000, z: z / 1000, h: D.hoehe[o] / 1000, b: D.quer[o] / 1e4 }); } roads.push({ name: r.name, kl: r.kl, w: r.w, rang: r.rang, kies: !!r.kies, linie: !!r.linie, randlinie: !!r.rand, hell: ri < 9 && ri !== 5, pts, bruecke: r.bruecke, geh: { 1: null, '-1': null } }); });
      (k.gehsteig || []).forEach(([ri, a, b, s]) => { const r = roads[ri]; r.geh[s] = r.geh[s] || new Uint8Array(r.pts.length); r.geh[s].fill(1, a, b + 1); });
      fl = window.RideFlaeche(roads);
      // Krümmung wie auf dem Bergpass: positiv = Rechtskurve in Zählrichtung
      roads.forEach(r => { const P = r.pts, q = r.kap = new Float32Array(P.length); for (let i = 4; i < P.length - 4; i++) { const a = P[i - 4], b = P[i], c = P[i + 4], ax = b.x - a.x, az = b.z - a.z, bx = c.x - b.x, bz = c.z - b.z; q[i] = Math.atan2(ax * bz - az * bx, ax * bx + az * bz) / 4; } });
      // Dorfraster aus den Siedlungsflächen, weich auslaufend
      let R0 = new Float32Array(WX * WZ); const Z = k.zonen.filter(z => z.art === 'residential'); for (let j = 0; j < WZ; j++) for (let i = 0; i < WX; i++) if (Z.some(q => inPoly(q.P, GX + i * 5, GZ + j * 5))) R0[j * WX + i] = 1;
      for (let p = 0; p < 6; p++) { const R1 = new Float32Array(R0.length); for (let j = 0; j < WZ; j++) for (let i = 0; i < WX; i++) { let s = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) s += R0[clamp(j + b, 0, WZ - 1) * WX + clamp(i + a, 0, WX - 1)]; R1[j * WX + i] = s / 5; } R0 = R1; } dorf = R0;
      roads.forEach(r => { r.pts.forEach(p => { p.ort = this.maske(p.x, p.z) > 0.42; }); r.dorf = r.pts.filter(p => p.ort).length > r.pts.length * 0.6; });
      // Eckausrundungen: Zellen von 0,5 m merken, damit die Räder dort Asphalt finden
      eck = new Set(); { let a = 0, t = 0; k.ecken.forEach(e => { const V = D.eckV.subarray(a, a + e.nv * 2), T = D.eckT.subarray(t, t + e.nt); a += e.nv * 2; t += e.nt; for (let i = 0; i < T.length; i += 3) { let x = 0, z = 0; for (let q = 0; q < 3; q++) { x += V[T[i + q] * 2] / 3; z += V[T[i + q] * 2 + 1] / 3; } eck.add(Math.floor(x * 2) * 65536 + Math.floor(z * 2)); } }); }
      // Was Verkehr, Karte und Menü über das Netz wissen müssen
      const ab = roads.map(r => { let s = 0; return r.pts.map((p, i) => i ? s += Math.hypot(p.x - r.pts[i - 1].x, p.z - r.pts[i - 1].z) : 0); }), im = (ri, s) => { const a = ab[ri], i = Math.min(a.length - 2, Math.floor(s)); return a[i] + (a[i + 1] - a[i]) * (s - i); };
      const nie = { i0: 1e9, i1: -1e9 }, M = roads[0];
      const trk = { w: M.w, pts: M.pts, kap: M.kap, jumps: [], tunnel: nie, gallery: nie, top: Math.max(...M.pts.map(p => p.h)),
        netz: { joints: k.joints.map(([road, end, to, s]) => ({ road: roads[road], end, to: roads[to], d: im(to, s) })), haupt: 1, stell: [], wald: imWald, dorf: { x: -400, z: 225 }, orte: [['Raaschberg', -110, -205], ['Kreuzstrasse', 378, 614], ['Waldtobel', 60, -120], ['Sägen', 600, -480], ['Grüenau', 500, -440], ['Badi Flawil', 200, -860], ['Grobenentschwil', 330, 90], ['Wolfertswil', -440, 230], ['Wolfertswilerstrasse', 0, 470]] } };
      // Vor dem Kartenrand ist Schluss: so weit darf man beim Zurücksetzen landen
      roads.forEach(r => { const ok = p => Math.min(p.x - GX, GX1 - p.x, p.z - GZ, GZ1 - p.z) > RAND + 12; let a = 3, b = r.pts.length - 4; while (a < b && !ok(r.pts[a])) a++; while (b > a && !ok(r.pts[b])) b--; r.von = a; r.bis = b; });
      K.fl = fl; return { trk, roads };
    },

    // ---------- 2. Höhen: alles fertig aus der Datei ----------
    ferne(K) {
      const F = D.kopf.fern, H = D.fern; const pol = (x, z) => { const dx = x - F.cx, dz = z - F.cz, r = Math.hypot(dx, dz), w = ((Math.atan2(dz, dx) / (2 * PI)) % 1 + 1) % 1 * F.na, i = Math.floor(w) % F.na, u = w - Math.floor(w), q = F.radien; let k = 0; while (k < q.length - 2 && q[k + 1] < r) k++; const t = clamp((r - q[k]) / (q[k + 1] - q[k]), 0, 1), n = q.length, h = (a, b) => H[(a % F.na) * n + b]; return lerp(lerp(h(i, k), h(i + 1, k), u), lerp(h(i, k + 1), h(i + 1, k + 1), u), t) / 10; };
      const { X0, X1, Z0, Z1, N } = K;
      return (x, z) => { const e = Math.hypot(Math.max(X0 - x, x - X1, 0), Math.max(Z0 - z, z - Z1, 0)), r = Math.hypot(x, z), h = pol(x, z) + N.fbm(x / 210, z / 210, 3) * 9 * sstep(100, 500, e) * (1 - sstep(4500, 6500, r)); return e > 260 ? h : lerp(K.sample ? K.sample(K.hF, clamp(x, X0, X1), clamp(z, Z0, Z1)) : h, h, sstep(0, 260, e)); };
    },
    async hoehen(K) {
      const { nF, hF, dF, NX } = K, d = D.boden, a = D.abstand;
      for (let k = 0; k < hF.length; k++) { const i = k % NX, j = (k / NX) | 0, l = i ? hF[k - 1] : 0, t = j ? hF[k - NX] : 0; hF[k] = d[k] + (i && j ? l + t - hF[k - NX - 1] : l + t); }
      let v = 0; for (let k = 0; k < hF.length; k++) { hF[k] /= 100; nF[k] = hF[k]; v = k % NX ? (v + a[k]) & 255 : a[k]; dF[k] = v / 4; }
    },

    // ---------- 5. Gebäude auf den echten Grundrissen ----------
    bauen(K) {
      const { B, R, rr, pick, houses, yards, addCollider, walls, roofGable, gables, roofHip, chimney, rowWin, window_, fit, balcony, door, onWall, PLASTER, SHUT, ROOFT, DARKW, WIN, nearRoad, trk } = K;
      D.kopf.haus.forEach(q => {
        let [x, z, yaw, w, d, y, tief, tr, fi, dach, quer, art, vorn, teil] = q; if (vorn % 2) { [w, d] = [d, w]; quer = quer ? 0 : 1; } yaw += vorn * PI / 2;   // ab hier zeigt die Strassenseite nach vorn (+z)
        B.frame(x, y, z, yaw); const y0 = -tief - 0.7, h = tr, span = quer ? w : d, rise = Math.max(0.5, fi - tr - 0.3), pitch = Math.atan(rise / (span / 2)), fl0 = Math.max(1, Math.floor((h + 0.3) / 2.5)), gst = Math.min(2.7, h / fl0);
        const dachziegel = pick(['ziegel', 'ziegel', 'ziegel', 'schiefer']), rc = pick(ROOFT), auf = (kind, c, oe, og) => { if (dach === 'flach') { B.box(0, h + 0.1, 0, w + 0.3, 0.32, d + 0.3, 0, { l: 'beton', c: 0xb9b5ab, cast: true }); return h; } if (dach === 'walm') return roofHip(w, d, h, Math.atan(rise / (Math.min(w, d) / 2)), oe, dachziegel, rc).yR; const g = roofGable(w, d, h, pitch, oe, og, dachziegel, rc, !quer); gables(w, d, h, g.rise, kind, c, !quer); return g.yR; };
        if (art === 'haus' || art === 'bauernhaus') {
          const holz = art === 'bauernhaus' ? R() < 0.55 : R() < 0.22, c = pick(PLASTER), wc = pick(DARKW), sh = R() < 0.6 ? pick(SHUT) : undefined, uv = [WIN.flügel, WIN.flügel, WIN.store, WIN.warm];
          walls(w, d, y0, holz ? Math.min(2.7, h) : h, 'verputz', c); if (holz && h > 2.9) walls(w + 0.1, d + 0.1, 2.7, h, 'holz', wc); const yR = auf(holz ? 'holz' : 'verputz', holz ? wc : c, 0.75, 0.6);
          for (let f = 0; f < fl0; f++) for (let s = 0; s < 4; s++) { const len = s % 2 ? d : w; if (len < 3.2) continue; const n = fit(len - (s === 0 && !f ? 3.4 : 1.2), art === 'bauernhaus' && s === 0 ? 2.0 : 2.8); if (n > 0) rowWin(s, w + 0.1, d + 0.1, f * gst + 0.95, n, 1.05, 1.25, uv, sh, s === 0 && !f ? 1.7 : 0.6); }
          if (dach === 'giebel' && rise > 2.4 && span > 5) (quer ? [0, 2] : [1, 3]).forEach(s => rowWin(s, w + 0.1, d + 0.1, h + 0.35, span > 8 ? 2 : 1, 0.95, 1.1, uv, sh, span * 0.28));
          if (!teil) { door(0, w, d, w / 2 - 1.0, WIN.türH); if (h > 4.6 && w > 7 && R() < 0.5) balcony(w, d, gst + 0.1, w * 0.45, 1.25, holz); if (dach !== 'flach') chimney(w * 0.17, yR - 0.9, d * 0.1, 1.2); }
        } else if (art === 'scheune') {
          const wc = pick([0xb8a690, 0xa59a8a, 0xb09478, 0xc2b19a]), so = Math.min(1.3, h * 0.35); walls(w, d, y0, so, 'mauer', 0xd9d3c8); walls(w, d, so, h, 'holz', wc); auf('holz', wc, 1.0, 0.8);
          const tw = Math.min(3.6, w * 0.4), th = Math.min(3.6, h - 0.4); if (th > 2) for (let k = 0; k < (w > 18 ? 2 : 1); k++) B.panel(w > 18 ? (k - 0.5) * w * 0.45 : w * 0.1, 0, d / 2 + 0.04, 0, tw, th, WIN.torH, { l: 'fenster' }); [1, 3].forEach(s => { if (d > 6) rowWin(s, w, d, so + 0.15, fit(d - 2, 3.4), 0.9, 0.6, [WIN.chalet]); });
        } else if (art === 'gewerbe') {
          const c = pick([0xc9cdd0, 0xb7bdc1, 0xd6d6d0]); walls(w, d, y0, 0.5, 'beton', 0xbab6ac); walls(w, d, 0.5, h, 'lack', c); if (dach === 'flach') { B.box(0, h + 0.2, 0, w + 0.24, 0.7, d + 0.24, 0, { l: 'stahl', c: 0x6b7074, cast: true }); B.box(w * 0.2, h + 0.9, -d * 0.15, 4, 1.3, 3, 0, { l: 'stahl', c: 0x9aa0a4, cast: true }); } else auf('lack', c, 0.5, 0.4);
          const g = Math.max(1, Math.floor(h / 3.6)); for (let f = 0; f < g; f++) for (let s = 0; s < 4; s++) { const len = s % 2 ? d : w, n = Math.floor((len - 2) / 5); for (let k = 0; k < n; k++) { const u = -(len - 2) / 2 + (len - 2) / n * (k + 0.5), p = onWall(s, w, d, u, 0.04), tor = !f && s === 0 && k % 3 === 1; tor ? B.panel(p[0], 0, p[1], p[2], 3.4, Math.min(3.2, h - 0.5), WIN.garage, { l: 'fenster' }) : B.panel(p[0], f * 3.6 + 1.1, p[1], p[2], 4.2, 1.4, WIN.modern, { l: 'fenster' }); } } if (!teil) door(0, w, d, w / 2 - 1.8, WIN.türG, 1.6, 2.3);
        } else if (art === 'kirche') {
          const c = 0xf3efe6; walls(w, d, y0, h, 'verputz', c); const yR = auf('verputz', c, 0.45, 0.35); [0, 1, 2, 3].forEach(s => { const len = s % 2 ? d : w, n = fit(len - 3, 3.6); if ((quer ? s % 2 : !(s % 2))) for (let k = 0; k < n; k++) { const u = -(len - 3) / 2 + (len - 3) / n * (k + 0.5), p = onWall(s, w, d, u, 0.03); B.panel(p[0], 1.6, p[1], p[2], 1.0, Math.min(2.8, h - 2), WIN.türG, { l: 'fenster' }); } });
          const e = (quer ? d : w) * 0.36, tx = quer ? 0 : -e, tz = quer ? e : 0; B.box(tx, yR + 0.8, tz, 1.9, 3.4, 1.9, 0, { l: 'schiefer', c: 0xd8d8d8, cast: true }); B.cyl(tx, yR + 2.5, tz, 1.5, 0.05, 4.2, 4, { l: 'stahl', c: 0x51705f, cast: true });
        } else {                                                                              // Garage, Schopf
          const g = w > 2.6 && R() < 0.6, c = pick(PLASTER), wc = pick(DARKW); walls(w, d, y0, h, g ? 'verputz' : 'holz', g ? c : wc); auf(g ? 'verputz' : 'holz', g ? c : wc, 0.35, 0.3); if (w > 2.4 && h > 2) { const n = g ? Math.max(1, Math.floor(w / 3)) : 1; for (let k = 0; k < n; k++) B.panel(-w / 2 + w / n * (k + 0.5), 0, d / 2 + 0.03, 0, Math.min(2.5, w / n - 0.3), Math.min(2.1, h - 0.2), g ? WIN.garage : WIN.torH, { l: 'fenster' }); }
        }
        { const s = AMHAUS.find(a => Math.hypot(a[1] - x, a[2] - z) < 2.5); if (s) s[4].forEach(k => { const q = k % 2, t = (q ? w : d) / 2 + (s[7] || 0.12), b = Math.min(s[3], (q ? d : w) * 0.8), c = SCHRIFT[s[0]], v = Math.min(s[6], (q ? d : w) / 2 - b / 2 - 0.3), m = k > 1 ? -1 : 1; B.sign(q ? [t * m, s[5], v] : [v, s[5], t * m], [-PI / 2, 0, PI / 2, PI][k], b, b * c[3] / c[2], schrift(s[0])); }); }
        houses.push({ x, z, yaw, w, d, r: Math.hypot(w, d) / 2, h: Math.max(tr, fi * 0.85) + 0.5, type: art }); addCollider(x, z, yaw, w, d);
        // Zufahrt und Abstellplatz vor dem Haus
        const nx = Math.sin(yaw), nz = Math.cos(yaw), fx = x + nx * d / 2, fz = z + nz * d / 2, n = nearRoad(fx, fz, 3); if (teil || !n) return;
        if (n.dist < 26 && n.dist > n.road.w / 2 + 0.5) yards.push({ x: n.p.x, z: n.p.z, x2: fx, z2: fz, w: art === 'haus' ? 2.8 : Math.min(9, w * 0.6) });
        if (art !== 'kirche' && n.dist > n.road.w / 2 + 6) for (let k = 0; k < (art === 'gewerbe' ? 5 : 1); k++) { const u = art === 'gewerbe' ? (k - 2) * 3 : -w * 0.22; trk.netz.stell.push({ x: fx + nx * 3.4 + nz * u, z: fz + nz * 3.4 - nx * u, yaw: yaw + (art === 'gewerbe' ? PI / 2 : 0) }); }
      });
      K.plaza = { x: trk.netz.dorf.x, z: trk.netz.dorf.z };
    },

    // ---------- 6. Bäume an ihren echten Plätzen ----------
    pflanzen(K) {
      const { R, rr, addVeg, dRoad, inCollider, X0, Z0 } = K, n = D.baumA.length;
      for (let k = 0; k < n; k++) { const a = D.baumA[k], h = D.baumH[k] / 5; addVeg(D.baumXZ[k * 2] / 25, D.baumXZ[k * 2 + 1] / 25, a < 2 ? clamp(h / 18.6, 0.3, 2.1) : a < 4 ? clamp(h / 11.4, 0.28, 2.5) : clamp(h / 1.5, 0.6, 2.2), a); }
      const W = D.waldkarte; for (let k = 0; k < 42000; k++) { const i = 2 + Math.floor(R() * (WX - 4)), j = 2 + Math.floor(R() * (WZ - 4)), o = j * WX + i; if (!W[o] || (W[o - 2] && W[o + 2] && W[o - 2 * WX] && W[o + 2 * WX]) || R() > 0.35) continue; const x = X0 + i * 5 + rr(-3, 3), z = Z0 + j * 5 + rr(-3, 3); if (dRoad(x, z) > 2.2 && !inCollider(x, z, 1)) addVeg(x, z, rr(0.7, 1.6), 5); }
      { const r = K.roads[8], P = r.pts; for (let i = 560; i < P.length - 6; i++) for (const s of [1, -1]) { if (R() > 0.34) continue; const p = P[i], l = (r.w / 2 + rr(1.5, 9)) * s, x = p.x - p.tz * l, z = p.z + p.tx * l; if (imWald(x, z) && dRoad(x, z) > 1.2 && !inCollider(x, z, 1)) addVeg(x, z, rr(0.3, 0.75), 5); } }
    },

    // ---------- 7. Bodenkarten ----------
    malen(K) {
      const { roads, houses, yards, path, rect, fillP, rr, R, terrainH, X0, Z0 } = K, pl = (g, P) => { g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); };
      const hof = houses.filter(h => h.type === 'scheune' || h.type === 'gewerbe' || h.type === 'bauernhaus'), zuf = g => { g.lineCap = 'butt'; yards.forEach(y => { g.lineWidth = y.w; g.beginPath(); g.moveTo(y.x, y.z); g.lineTo(y.x2, y.z2); g.stroke(); }); };
      const gravel = g => { g.lineJoin = g.lineCap = 'round'; g.strokeStyle = g.fillStyle = '#fff'; roads.forEach(r => { g.lineWidth = r.w + (r.kies ? 0.2 : r.rang < 2 ? 1.5 : 0.9); path(g, r); g.stroke(); }); hof.forEach(h => fillP(g, rect(g, h, h.type === 'gewerbe' ? 7 : 3.6))); houses.forEach(h => fillP(g, rect(g, h, 0.6))); zuf(g); g.lineCap = 'round'; { const e = roads[8].pts[roads[8].pts.length - 1]; g.beginPath(); g.arc(e.x, e.z, 6.5, 0, 7); g.fill(); } D.kopf.bad.platz.forEach(P => { pl(g, P); g.fill(); }); D.kopf.bach.forEach(P => { g.strokeStyle = 'rgba(255,255,255,.8)'; g.lineWidth = 2.6; pl(g, P); g.stroke(); }); };
      const grass = g => {
        const Z = D.kopf.zonen; g.fillStyle = 'rgb(52,52,52)'; Z.filter(z => z.art === 'residential').forEach(z => { pl(g, z.P); g.fill(); }); g.fillStyle = 'rgb(38,38,38)'; D.kopf.bad.wiese.forEach(P => { pl(g, P); g.fill(); });                       // gemähter Rasen im Dorf
        g.lineJoin = g.lineCap = 'round'; roads.forEach(r => { if (r.rang > 4) return; g.strokeStyle = 'rgb(205,205,205)'; g.lineWidth = r.w + 5; if (!r.dorf) { path(g, r); g.stroke(); } }); D.kopf.bach.forEach(P => { g.strokeStyle = 'rgb(225,225,225)'; g.lineWidth = 9; pl(g, P); g.stroke(); g.strokeStyle = '#000'; g.lineWidth = 2.6; g.stroke(); });
        g.strokeStyle = g.fillStyle = '#000'; D.kopf.bad.becken.concat(D.kopf.bad.platz).forEach(P => { pl(g, P); g.closePath(); g.lineWidth = 5; g.fill(); g.stroke(); }); { const e = roads[8].pts[roads[8].pts.length - 1]; g.beginPath(); g.arc(e.x, e.z, 6, 0, 7); g.fill(); } roads.forEach(r => { g.lineWidth = r.w + (r.kies ? 0.6 : 1.4); path(g, r); g.stroke(); }); hof.forEach(h => fillP(g, rect(g, h, h.type === 'gewerbe' ? 7 : 3.6))); houses.forEach(h => fillP(g, rect(g, h, 0.7))); zuf(g); g.lineWidth = 2.6; g.lineCap = 'butt'; roads.forEach(r => [1, -1].forEach(s => { const G = r.geh[s]; if (!G) return; let an = false; g.beginPath(); r.pts.forEach((p, i) => { if (!G[i]) { an = false; return; } const l = (r.w / 2 + 1.1) * s, x = p.x - p.tz * l, z = p.z + p.tx * l; an ? g.lineTo(x, z) : g.moveTo(x, z); an = true; }); g.stroke(); })); D.kopf.teich.forEach(P => { pl(g, P); g.fill(); });
      };
      // Wiesen und Äcker: Parzellen unterschiedlich grün, manche frisch gemäht mit Bahnen
      const fields = K.fields = []; for (let k = 0; k < 90; k++) { const r = roads[Math.floor(R() * 9)], p = r.pts[Math.floor(R() * r.pts.length)], o = rr(30, 190) * (R() < 0.5 ? 1 : -1); fields.push({ x: p.x - p.tz * o, z: p.z + p.tx * o, w: rr(60, 150), d: rr(45, 110), yaw: Math.atan2(-p.tz, p.tx) + rr(-0.1, 0.1), v: rr(0.22, 0.8), stripe: R() < 0.45 }); }
      const tone = g => { fields.forEach(f => { const v = Math.round(f.v * 255), P = rect(g, f); g.fillStyle = `rgba(${v},${v},${v},.9)`; fillP(g, P); if (f.stripe) { g.save(); g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.clip(); g.translate(f.x, f.z); g.rotate(-f.yaw); g.fillStyle = 'rgba(255,255,255,.13)'; for (let x = -f.w / 2; x < f.w / 2; x += 6.4) g.fillRect(x, -f.d / 2, 3.2, f.d); g.restore(); } }); };
      return { gravel, grass, tone };
    },
    alm: () => 0.1,

    // ---------- 9. Fahrbahnen: Bänder je Strasse, an Einmündungen zugeschnitten, dazu die Eckausrundungen ----------
    belag(K) {
      const { THREE, world, roads, roadMat } = K, Y = r => 0.030 - r.rang * 0.0025;
      const netz = (pos, aR, aQ, ind) => { if (!ind.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(aQ, 3)); g.setIndex(ind); g.computeVertexNormals(); const m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; m.renderOrder = -1; world.add(m); };
      // Abstand eines Punkts zur nächsten ANDEREN Strasse; vor = nur solche mit Vortritt
      const andere = (x, z, ri, i, vor) => { let b = 1e9; for (const f of fl.nahe(x, z)) { if (f.ri === ri && Math.abs(f.pi - i) < 14) continue; if (vor && !(f.road.rang < roads[ri].rang || (f.road.rang === roads[ri].rang && f.ri < ri) || f.ri === ri)) continue; const e = f.over > 0.02 ? f.dist - f.road.w / 2 : Math.abs(f.lat) - f.road.w / 2; if (e < b) b = e; } return b; };
      roads.forEach((r, ri) => {
        const n = r.pts.length, hw = r.w / 2, LA = [-hw - 0.28, -hw, -hw / 2, 0, hw / 2, hw, hw + 0.28], reihen = []; let s = 0; const cum = r.pts.map((p, i) => i ? s += Math.hypot(p.x - r.pts[i - 1].x, p.z - r.pts[i - 1].z) : 0);
        for (let i = 0, letzte = -9; i < n; i++) { const p = r.pts[i], nah = andere(p.x, p.z, ri, i), kr = Math.max(Math.abs(r.kap[i]), Math.abs(r.kap[Math.min(n - 1, i + 2)])); if (i < n - 1 && i - letzte < (nah < 7 || kr > 1 / 40 ? 1 : kr > 1 / 120 ? 2 : 3)) continue; letzte = i; reihen.push([i, nah]); }
        for (let a = 0; a < reihen.length - 1; a += 60) {
          const pos = [], aR = [], aQ = [], ind = [], C = LA.length, weg = [], b = Math.min(reihen.length - 1, a + 60);
          for (let k = a; k <= b; k++) {
            const [i, nah] = reihen[k], p = r.pts[i], eng = Math.max(...[-24, -12, 0, 12, 24].map(o => Math.abs(r.kap[clamp(i + o, 0, n - 1)]))), code = r.kies ? 4 : r.linie ? (eng > 1 / 55 ? 2 : 1) : 0, offen = sstep(1.5, 5, nah), vor = nah < 9;
            LA.forEach((l, c) => { const x = p.x - p.tz * l, z = p.z + p.tx * l, aus = Math.abs(l) > hw + 0.01, e = vor ? andere(x, z, ri, i) : 9, ev = vor ? andere(x, z, ri, i, true) : 9; pos.push(x, fl.S(x, z) + (aus ? (e < 1.2 ? 0 : -0.16) : Y(r)), z); aR.push(clamp(l, -hw, hw), cum[i], code, offen); aQ.push(hw, r.randlinie ? sstep(1.5, 4, e) : 0, 0); weg.push(ev < -0.35); });
            if (k > a) for (let c = 0; c < C - 1; c++) { const q = (k - a - 1) * C + c, w = q + C; if (weg[q] && weg[q + 1] && weg[w] && weg[w + 1]) continue; ind.push(q, q + 1, w, q + 1, w + 1, w); }
          }
          netz(pos, aR, aQ, ind);
        }
      });
      // Eckausrundungen gebündelt je 250 m
      const T = new Map(); let a = 0, t = 0; D.kopf.ecken.forEach(e => { const V = D.eckV.subarray(a, a + e.nv * 2), I = D.eckT.subarray(t, t + e.nt); a += e.nv * 2; t += e.nt; const k = Math.floor(e.x / 250) + ':' + Math.floor(e.z / 250); if (!T.has(k)) T.set(k, [[], [], [], []]); const [pos, aR, aQ, ind] = T.get(k), o = pos.length / 3; const f = fl.nahe(e.x, e.z), kies = f.length && f.every(q => q.road.kies || q.dist > 9); for (let i = 0; i < V.length; i += 2) { pos.push(V[i], fl.S(V[i], V[i + 1]) + 0.012, V[i + 1]); aR.push(0, V[i] + V[i + 1], kies ? 4 : 0, 0); aQ.push(400, 0, 0); } for (let i = 0; i < I.length; i += 3) { const [p, q, r] = [I[i], I[i + 1], I[i + 2]], cr = (V[q * 2] - V[p * 2]) * (V[r * 2 + 1] - V[p * 2 + 1]) - (V[q * 2 + 1] - V[p * 2 + 1]) * (V[r * 2] - V[p * 2]); cr < 0 ? ind.push(p + o, q + o, r + o) : ind.push(p + o, r + o, q + o); } });
      T.forEach(q => netz(...q));

      // Leitplanken: Kantons- und Hauptstrasse, wo es daneben tief hinuntergeht; auf Brücken beidseits
      const { terrainH } = K; roads.forEach((r, ri) => { r.rail = { 1: new Uint8Array(r.pts.length), '-1': new Uint8Array(r.pts.length) }; if (r.rang > 2) return; [1, -1].forEach(sg => { const a = r.rail[sg], n = a.length, hw = r.w / 2; r.pts.forEach((p, i) => { const T2 = l => terrainH(p.x - p.tz * (hw + l) * sg, p.z + p.tx * (hw + l) * sg) - p.h; if (!p.ort && i > 14 && i < n - 14) a[i] = (T2(6) < -2.3 && T2(10) < -4.2) || (r.bruecke || []).some(b => i > b[0] - 3 && i < b[1] + 3) ? 1 : 0; });
          const zu = (v, len) => { for (let i = 0; i < n;) { if (a[i] === v) { let j = i; while (j < n && a[j] === v) j++; if (j - i < len && i > 0 && j < n) a.fill(1 - v, i, j); i = j; } else i++; } }; zu(0, 14); zu(1, 18); r.pts.forEach((p, i) => { if (a[i] && andere(p.x - p.tz * (hw + 0.6) * sg, p.z + p.tx * (hw + 0.6) * sg, ri, i) < 6) a[i] = 0; }); }); });
      K.andere = andere;
    },

    // ---------- 10. Strassenbild ----------
    moebel(K) {
      const { THREE, world, B, L, R, rr, pick, roads, trk, terrainH, dRoad, nyAt, inCollider, addCollider, treeHash, hkey, SIGN, decals, decalMesh, andere, fields, progress, X0, X1, Z0, Z1, houseFree } = K, k0 = D.kopf;
      const yawOf = p => Math.atan2(-p.tz, p.tx), S = (x, z) => fl.S(x, z), an = (r, i, l) => { const p = r.pts[clamp(Math.round(i), 0, r.pts.length - 1)]; return { p, x: p.x - p.tz * l, z: p.z + p.tx * l }; };
      // Tafel am Strassenrand; dir = Fahrtrichtung, für die sie gilt
      const tafel = (r, i, dir, cell, w = 0.7, h = 0.7, form, dy = 2.2, lat = 1.0, bild) => { const q = an(r, i, (r.w / 2 + lat) * dir), p = q.p, y0 = S(p.x - p.tz * r.w / 2 * dir, p.z + p.tx * r.w / 2 * dir), y = Math.min(y0, terrainH(q.x, q.z)); if (andere(q.x, q.z, roads.indexOf(r), i) < 0.6 || inCollider(q.x, q.z, 0.4)) return; B.at(); B.post(q.x, y - 0.2, q.z, y0 + dy + h / 2 - y + 0.2); B.sign([q.x - p.tx * 0.06 * dir, y0 + dy, q.z - p.tz * 0.06 * dir], yawOf(p) + (dir > 0 ? PI : 0), w, h, cell, form, bild); };

      // Trottoirs, wo sie wirklich sind
      roads.forEach((r, ri) => [1, -1].forEach(sg => { const G = r.geh[sg]; if (!G) return; const hw = r.w / 2, C = [[0, -0.05], [0.02, 0.1], [0.18, 0.1], [1.55, 0.1], [1.57, -0.35]], ok = i => i >= 0 && i < G.length && G[i] && andere(...(q => [q.x, q.z])(an(r, i, (hw + 0.8) * sg)), ri, i) > 0.5; for (let i = 0; i < G.length - 2; i += 2) { if (!ok(i) || !ok(i + 2)) { G[i] = 0; if (!ok(i + 1)) G[i + 1] = 0; continue; } const P = (j, c) => { const q = an(r, j, (hw + c[0]) * sg); return [q.x, S(...(e => [e.x, e.z])(an(r, j, (hw + Math.min(c[0], 1.2)) * sg))) + c[1], q.z]; }; B.at(); for (let c = 0; c < 4; c++) { const Q = [P(i, C[c]), P(i + 2, C[c]), P(i + 2, C[c + 1]), P(i, C[c + 1])], o = c === 2 ? { l: 'asphalt', c: 0xb9b7b2 } : { l: 'beton', c: 0xc7c4bc }, u = [[i * 0.35, c * 0.5], [i * 0.35 + 0.7, c * 0.5], [i * 0.35 + 0.7, c * 0.5 + 0.48], [i * 0.35, c * 0.5 + 0.48]]; sg > 0 ? B.quad(Q[0], Q[1], Q[2], Q[3], u, o) : B.quad(Q[1], Q[0], Q[3], Q[2], u, o); } } }));

      // Leitplanken mit abgesenkten Enden, Leitpfosten, Kurventafeln
      const stahl = { l: L.stahl, c: 0xc3c8cc };
      roads.forEach((r, ri) => {
        const hw = r.w / 2, n = r.pts.length; if (r.rang > 2) return;
        [1, -1].forEach(sg => { const a = r.rail[sg], pr = [[0.02, 0.47], [-0.05, 0.53], [-0.05, 0.6], [0.02, 0.64], [-0.05, 0.68], [-0.05, 0.75], [0.02, 0.81]]; for (let i = 0; i < n - 1; i++) { if (!a[i]) continue; let j = i; while (j < n - 1 && a[j + 1]) j++; for (let m = i; m < j; m += 3) { const e = Math.min(j, m + 3), P = (t, q) => { const v = an(r, t, (hw + 0.55 + q[0]) * sg); return [v.x, S(v.x, v.z) + q[1] - (t === i || t === j ? 0.42 : 0), v.z]; }; B.at(); for (let c = 0; c < 6; c++) B.quad(P(m, pr[c]), P(e, pr[c]), P(e, pr[c + 1]), P(m, pr[c + 1]), null, stahl); const v = an(r, m, (hw + 0.62) * sg); B.box(v.x, S(v.x, v.z) + 0.25 - (m === i ? 0.2 : 0), v.z, 0.06, 0.95, 0.1, yawOf(v.p), stahl); } i = j; } });
        if (r.rang < 2) for (let i = 14, last = 0; i < n - 14; i++) { const k = Math.abs(r.kap[i]); if (i - last < (k > 1 / 90 ? 17 : k > 1 / 220 ? 30 : 48) || r.pts[i].ort) continue; last = i; [-1, 1].forEach(sg => { if (r.rail[sg][i]) return; const q = an(r, i, (hw + 0.8) * sg); if (andere(q.x, q.z, ri, i) < 2.5 || inCollider(q.x, q.z, 0.5)) return; const y = S(q.x, q.z) - 0.1, yw = yawOf(q.p), t = q.p; B.at(); B.box(q.x, y + 0.5, q.z, 0.09, 1.0, 0.13, yw, { l: L.lack, c: 0xeeeeea, fine: true }); B.box(q.x, y + 0.8, q.z, 0.094, 0.2, 0.134, yw, { l: L.lack, c: 0x141414, fine: true }); [-1, 1].forEach(d => { const own = d * sg < 0; B.box(q.x + t.tx * 0.047 * d, y + 0.81, q.z + t.tz * 0.047 * d, 0.012, own ? 0.13 : 0.05, 0.05, yw, { l: L.lack, c: own ? 0xf8f6ea : 0xf2c14a, fine: true }); }); }); }
        for (let i = 12; i < n - 12; i += 7) { const k = r.kap[i]; if (Math.abs(k) < 1 / 34 || r.pts[i].ort) continue; const s = -Math.sign(k), q = an(r, i, (hw + 1.7) * s), p = q.p; if (andere(q.x, q.z, ri, i) < 4 || inCollider(q.x, q.z, 0.5)) continue; const y0 = S(q.x, q.z), y = Math.min(terrainH(q.x, q.z), y0), yw = yawOf(p); B.at(); B.post(q.x, y, q.z, y0 + 1.6 - y); B.sign([q.x - p.tx * 0.05, y0 + 1.25, q.z - p.tz * 0.05], yw + PI, 0.6, 0.6, k > 0 ? SIGN.arrowR : SIGN.arrowL); B.sign([q.x + p.tx * 0.05, y0 + 1.25, q.z + p.tz * 0.05], yw, 0.6, 0.6, k > 0 ? SIGN.arrowL : SIGN.arrowR); }
        // Übrige Strassen ins Dorf: Tempotafel am Siedlungsrand
        if (ri !== 1 && ri !== 4)
        for (let i = 20; i < n - 20; i++) { const a = r.pts[i - 1].ort, b = r.pts[i].ort; if (a === b) continue; let gleich = true; for (let q = 1; q < 18; q++) if (r.pts[i - 1 - q].ort !== a || r.pts[i + q].ort !== b) gleich = false; if (!gleich) continue; const rein = b ? 1 : -1; tafel(r, i, rein, TF.v50, 0.6, 0.6, 'round', 2.2, 1.0, 'tafel'); tafel(r, i, -rein, TF.aus50, 0.6, 0.6, 'round', 2.2, 1.0, 'tafel'); }
      });

      // Ortstafeln und Tempo dort, wo in OpenStreetMap das Tempolimit wechselt; hinten steht die nächste Ortschaft
      const bei = (r, x, z) => r.pts.reduce((b, p, k) => (p.x - x) ** 2 + (p.z - z) ** 2 < (r.pts[b].x - x) ** 2 + (r.pts[b].z - z) ** 2 ? k : b, 0);
      [[1, -207, 437, 1], [1, -553, 63, 0], [4, -184, -82, 2]].forEach(([ri, x, z, e]) => { const r = roads[ri], i = bei(r, x, z), weit = k => Math.hypot(r.pts[k].x + 460, r.pts[k].z - 230), rein = weit(i + 20) < weit(i - 20) ? 1 : -1; tafel(r, i - 4 * rein, rein, TF.ort, 1.4, 0.55, null, 2.1, 1.35, 'tafel'); tafel(r, i, rein, TF.v50, 0.6, 0.6, 'round', 2.2, 1.0, 'tafel'); tafel(r, i, -rein, TF.aus50, 0.6, 0.6, 'round', 2.2, 1.0, 'tafel'); tafel(r, i - 4 * rein, -rein, TF.ende[e], 1.4, 0.56, null, 2.1, 1.35, 'tafel'); });
      { const r = roads[0], i = bei(r, 547, 174) + 6, d = r.pts[i + 20].z > r.pts[i].z ? 1 : -1; tafel(r, i, d, TF.v60, 0.6, 0.6, 'round', 2.2, 1.0, 'tafel'); tafel(r, i, -d, TF.aus60, 0.6, 0.6, 'round', 2.2, 1.0, 'tafel'); }

      // Wegweiser: Arme zeigen dorthin, wo das Ziel liegt; beidseitig beschriftet
      const arm = (x, y, z, dx, dz, k) => { const w = 1.45, h = 0.324, l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, cx = x + ux * (w / 2 + 0.06), cz = z + uz * (w / 2 + 0.06), yw = Math.atan2(-ux, -uz), c = Math.cos(yw) * 0.016, s = -Math.sin(yw) * 0.016; B.sign([cx + c, y, cz + s], yw, w, h, TF.arm[k][0], 'armR', 'tafel'); B.sign([cx - c, y, cz - s], yw + PI, w, h, TF.arm[k][1], 'armL', 'tafel'); };
      const pfosten = (x, z, H) => { const y = terrainH(x, z); B.at(); B.cyl(x, y - 0.3, z, 0.045, 0.045, H + 0.3, 8, { l: 'stahl', c: 0xa9afb4, cast: true }); addCollider(x, z, 0, 0.12, 0.12); return y; };
      // Standort [x, z], Arme [Ziel, Richtung x, z]; der Pfosten rückt nötigenfalls von der Fahrbahn weg
      [[[288, -176], [[0, 291, -203], [1, 310, -160], [2, 231, -127]]], [[376, 590], [[0, 411, 513], [1, 347, 760], [2, 250, 545], [4, 520, 600]]], [[556, 170], [[4, 641, 226]]], [[-470, 246], [[0, -430, 190], [1, -400, 290], [3, -524, 148]]]].forEach(([[x, z], A]) => {
        let b = null; for (let k = 0; k < 1500 && !b; k++) { const a = k * 2.4, d = 0.45 * Math.sqrt(k), u = x + Math.cos(a) * d, v = z + Math.sin(a) * d, e = fl.rand(u, v); if (e > 1.1 && e < 2.6 && !inCollider(u, v, 0.8) && houseFree(u, v, 0.8)) b = [u, v]; } if (!b) return;
        const y = pfosten(b[0], b[1], 2.35 + A.length * 0.36); A.forEach(([k, tx, tz], n) => arm(b[0], y + 2.3 + (A.length - 1 - n) * 0.36, b[1], tx - b[0], tz - b[1], k)); });

      // Strassennamen an den Einmündungen, Tafel gleichlaufend mit ihrer Strasse
      const gesetzt = []; (k0.strn || []).forEach(([jk, a, b]) => { const [ri, end, zu, sj] = k0.joints[jk], r = roads[ri], q = roads[zu], n = r.pts.length, dorf = q.pts[clamp(Math.round(sj), 0, q.pts.length - 1)].ort; let P = null; for (const m of [3, 5, 7]) for (const s of [1, -1]) { if (P) continue; const i = Math.round(q.w / 2 + m), v = an(r, end ? n - 1 - i : i, (r.w / 2 + (r.geh[s] ? 1.9 : 0.8)) * s); if (fl.rand(v.x, v.z) > 0.6 && !inCollider(v.x, v.z, 0.5) && houseFree(v.x, v.z, 0.4) && !gesetzt.some(g => Math.hypot(g[0] - v.x, g[1] - v.z) < 9)) P = v; } if (!P) return; gesetzt.push([P.x, P.z]);
        const T = [[a, P.p]]; if (b >= 0 && (dorf || r.rang <= 3)) T.push([b, q.pts[clamp(Math.round(sj), 0, q.pts.length - 1)]]); const y = terrainH(P.x, P.z); B.at(); B.post(P.x, y - 0.2, P.z, 2.45 + T.length * 0.16); T.forEach(([k, p], h) => { const yw = yawOf(p) + PI / 2, w = 0.96; [0, PI].forEach(o => B.sign([P.x + Math.cos(yw + o) * 0.045, y + 2.32 + h * 0.17, P.z - Math.sin(yw + o) * 0.045], yw + o, w, 0.15, TF.name(k), null, 'tafel')); }); });

      // Freibad: Becken mit Rand; Wasser liegt über dem höchsten Bodenpunkt darunter
      { const wm = new THREE.MeshStandardMaterial({ color: 0x3aa7bd, roughness: 0.07, metalness: 0, envMapIntensity: 0.9 }), pos = [], ind = []; (k0.bad ? k0.bad.becken : []).forEach(Q => { const P = Q.slice(0, -1), V = P.map(p => new THREE.Vector2(p[0], p[1])); let y = -1e9, y0 = 1e9; P.forEach(p => { const h = terrainH(p[0], p[1]); y = Math.max(y, h); y0 = Math.min(y0, h); }); const cx = P.reduce((s, p) => s + p[0], 0) / P.length, cz = P.reduce((s, p) => s + p[1], 0) / P.length; P.forEach(p => { for (let t = 0; t < 1; t += 0.25) y = Math.max(y, terrainH(lerp(p[0], cx, t), lerp(p[1], cz, t))); }); y += 0.06; const o = pos.length / 3; P.forEach(p => pos.push(p[0], y, p[1])); THREE.ShapeUtils.triangulateShape(V, []).forEach(t => ind.push(t[0] + o, t[2] + o, t[1] + o));
          const aus = P.reduce((s, p, i) => { const n = P[(i + 1) % P.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) > 0 ? 1 : -1; B.at(); P.forEach((p, i) => { const n = P[(i + 1) % P.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]); if (l < 0.3) return; const ux = (n[0] - p[0]) / l, uz = (n[1] - p[1]) / l, nx = uz * aus, nz = -ux * aus; B.box((p[0] + n[0]) / 2 + nx * 0.75, (y + y0) / 2 - 0.2, (p[1] + n[1]) / 2 + nz * 0.75, l + 1.4, y - y0 + 0.64, 1.5, Math.atan2(-uz, ux), { l: 'beton', c: 0xd9d6cc }); });
          // Hindernis: Rechteck um das Becken, nach der längsten Kante gerichtet
          let L = 0, yw = 0; P.forEach((p, i) => { const n = P[(i + 1) % P.length], l = Math.hypot(n[0] - p[0], n[1] - p[1]); if (l > L) { L = l; yw = Math.atan2(-(n[1] - p[1]), n[0] - p[0]); } }); const c = Math.cos(yw), s = Math.sin(yw), U = P.map(p => p[0] * c - p[1] * s), W2 = P.map(p => p[0] * s + p[1] * c), u0 = Math.min(...U), u1 = Math.max(...U), w0 = Math.min(...W2), w1 = Math.max(...W2), u = (u0 + u1) / 2, w = (w0 + w1) / 2; addCollider(u * c + w * s, -u * s + w * c, yw, u1 - u0, w1 - w0); });
        if (ind.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); wm.side = THREE.DoubleSide; const m = new THREE.Mesh(g, wm); m.receiveShadow = true; world.add(m); } }

      // Holzstösse am Waldweg und am Wendeplatz
      const stamm = (a, b, r, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l], h = Math.hypot(d[0], d[2]), s = [-d[2] / h, 0, d[0] / h], u = [s[1] * d[2] - s[2] * d[1], s[2] * d[0] - s[0] * d[2], s[0] * d[1] - s[1] * d[0]], N = 7, K1 = (p, k) => { const w = k / N * 2 * PI, x = Math.cos(w) * r, y = Math.sin(w) * r; return [p[0] + s[0] * x + u[0] * y, p[1] + u[1] * y, p[2] + s[2] * x + u[2] * y]; }; for (let k = 0; k < N; k++) B.poly([K1(b, k), K1(b, k + 1), K1(a, k + 1), K1(a, k)], [[k * 0.2, l * 0.7], [k * 0.2 + 0.2, l * 0.7], [k * 0.2 + 0.2, 0], [k * 0.2, 0]], { l: 'rinde', c, cast: true }); const S1 = (p, um) => { const Q = Array.from({ length: N }, (_, k) => K1(p, k)); B.poly(um ? Q.reverse() : Q, null, { l: 'matt', c: 0xd3b184 }); }; S1(b, false); S1(a, true); };
      const stoss = (i, sg, ab, len) => { const r = roads[8], v = an(r, i, (r.w / 2 + ab) * sg), p = v.p, m = 7; for (let t = -len / 2; t <= len / 2; t += len / 2) if (inCollider(v.x + p.tx * t, v.z + p.tz * t, 0.8) || treeNah(v.x + p.tx * t, v.z + p.tz * t)) return false; B.at(); for (let e = 0; e < 4; e++) for (let k = 0; k < m - e; k++) { const rad = 0.2 + R() * 0.06, l = (k - (m - e - 1) / 2) * 0.47, x = v.x - p.tz * l, z = v.z + p.tx * l, o = rr(-0.25, 0.25), A = [x - p.tx * (len / 2 + o), 0, z - p.tz * (len / 2 + o)], C = [x + p.tx * (len / 2 - o), 0, z + p.tz * (len / 2 - o)]; A[1] = terrainH(v.x - p.tx * len / 2, v.z - p.tz * len / 2) + 0.2 + e * 0.38; C[1] = terrainH(v.x + p.tx * len / 2, v.z + p.tz * len / 2) + 0.2 + e * 0.38; stamm(A, C, rad, pick([0xc9b29a, 0xb59c84, 0xd6c2ab])); } addCollider(v.x, v.z, yawOf(p), len + 0.4, 3.4); return true; };
      const treeNah = (x, z) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const t = treeHash.get(hkey(Math.floor(x / 10) + a, Math.floor(z / 10) + b)); if (t) for (let k = 0; k < t.length; k += 3) if (Math.hypot(t[k] - x, t[k + 1] - z) < 2.1) return true; } return false; };
      { const n = roads[8].pts.length; for (const [von, sg] of [[590, -1], [650, 1], [700, -1], [n - 14, 1], [n - 10, -1]]) for (let i = von; i < Math.min(n - 5, von + 30); i += 3) if (stoss(i, sg, 2.9, 4.5)) break; }

      // Einmündungen: Wartelinie (Haifischzähne) auf der Nebenstrasse
      const auf = (x, z) => S(x, z) + 0.045, weiss = 0xe8e6df;
      k0.joints.forEach(([a, end, b]) => { const r = roads[a], q = roads[b]; if (r.rang > 3 || r.kies || q.rang > 2 || q.rang >= r.rang && r.rang > 1) return; const n = r.pts.length; for (let s = 0; s < 22; s++) { const i = end ? n - 1 - s : s, p = r.pts[i]; if (!p) return; if (andere(p.x, p.z, a, i, true) < 1.1) continue; const sg = end ? 1 : -1; for (let l = 0.45; l < r.w / 2 - 0.2; l += 0.62) { const v = an(r, i, l * sg); decals.push([v.x, v.z, p, 0.55, 0.36, weiss, auf]); } return; } });
      // Fussgängerstreifen, wo sie wirklich sind (gelb)
      (k0.zebra || []).forEach(([ri, i]) => { const r = roads[ri], n = Math.floor(r.w), p = r.pts[Math.round(i)]; if (!p || r.kies) return; for (let k = 0; k < n; k++) { const v = an(r, i, -r.w / 2 + (k + 0.5) * r.w / n); decals.push([v.x, v.z, p, 3.2, 0.5, 0xe9b412, auf]); } [1, -1].forEach(d => tafel(r, i - 2.3 * d, d, SIGN.cross, 0.6, 0.6, null, 2.3, r.geh[d] ? 1.9 : 0.8)); });
      if (decals.length) decalMesh(decals);

      // Haltestellen
      (k0.halt || []).forEach(([x, z]) => { const nam = schrift(x < 0 ? 'post' : 'halt'); const q = fl.naechste(x, z, 2); if (!q) return; const sg = Math.sign(q.lat) || 1, r = q.road, v = an(r, q.pi, (r.w / 2 + (r.geh[sg] ? 1.8 : 1.0)) * sg), y = terrainH(v.x, v.z); if (inCollider(v.x, v.z, 0.6)) return; B.at(); B.post(v.x, y - 0.2, v.z, 2.9); [0, PI].forEach(w => B.sign([v.x + Math.cos(yawOf(v.p) + w) * 0.04, y + 2.35, v.z - Math.sin(yawOf(v.p) + w) * 0.04], yawOf(v.p) + w, 1.5, 0.24, nam)); B.box(v.x, y + 1.35, v.z, 0.05, 0.6, 0.42, yawOf(v.p), { l: 'lack', c: 0xe4e6e6, fine: true }); });

      progress(0.76, 'Zäune und Leitungen');
      // Weidezäune: am Rand der Karte rundum, dazu ein paar Stücke entlang der Strassen
      const draht = [], pf = (x, z) => { const y = terrainH(x, z); B.at(); B.cyl(x, y - 0.25, z, 0.06, 0.05, 1.4, 5, { l: 'rinde', c: 0xe0c8a8, fine: true, cast: true }); return [x, y, z]; }, zieh = (a, b) => { if (a && b && Math.abs(a[1] - b[1]) < 4) [0.5, 0.78, 1.05].forEach(h => draht.push(a[0], a[1] + h, a[2], b[0], b[1] + h, b[2])); };
      { const e = RAND - 1, E = [[X0 + e, Z0 + e], [X1 - e, Z0 + e], [X1 - e, Z1 - e], [X0 + e, Z1 - e]]; E.forEach((a, k) => { const b = E[(k + 1) % 4], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l / 4.5); let prev = null; for (let i = 0; i <= n; i++) { const x = lerp(a[0], b[0], i / n), z = lerp(a[1], b[1], i / n), q = fl.naechste(x, z); if (q && q.dist < q.road.w / 2 + 0.4) { prev = null; continue; } const c = pf(x, z); zieh(prev, c); prev = c; } }); }
      roads.forEach((r, ri) => { if (r.rang > 3) return; for (let i = 20; i < r.pts.length - 60; i += 160 + Math.floor(R() * 260)) { const sg = R() < 0.5 ? 1 : -1; let prev = null; for (let m = i, e = i + 40 + R() * 90; m < Math.min(e, r.pts.length - 6); m += 4) { const v = an(r, m, (r.w / 2 + 3.4) * sg), w = imWald(v.x, v.z); if (r.pts[m].ort || w || andere(v.x, v.z, ri, m) < 3 || !houseFree(v.x, v.z, 2) || r.rail[sg][m] || Math.min(v.x - X0, X1 - v.x, v.z - Z0, Z1 - v.z) < RAND + 3) { prev = null; continue; } const c = pf(v.x, v.z); zieh(prev, c); prev = c; } } });
      // Strassen am Kartenrand: Baustellen-Abschrankung quer über die Fahrbahn
      const sperr = []; roads.forEach(r => [[r.von, 1], [r.bis, -1]].forEach(([i, dir]) => { const am = dir > 0 ? i > 4 : i < r.pts.length - 5; if (!am) return; const j = i - dir * 9, q = r.pts[clamp(j, 0, r.pts.length - 1)]; for (let l = -r.w / 2 + 0.9; l < r.w / 2; l += 2.05) { const v = an(r, j, l), y = S(v.x, v.z), yw = yawOf(q) + PI / 2; B.at(); B.box(v.x, y + 0.95, v.z, 1.95, 0.26, 0.05, yw, { l: 'lack', c: 0xf2f1ec, cast: true }); for (let c = -2; c <= 2; c += 2) B.box(v.x + q.tz * -c * 0.36, y + 0.95, v.z + q.tx * c * 0.36, 0.34, 0.265, 0.056, yw, { l: 'lack', c: 0xc4201d }); [-0.85, 0.85].forEach(c => { B.box(v.x - q.tz * c, y + 0.5, v.z + q.tx * c, 0.06, 1.0, 0.06, yw, { l: 'stahl', c: 0x8b9094 }); B.box(v.x - q.tz * c, y + 0.05, v.z + q.tx * c, 0.12, 0.08, 0.9, yw, { l: 'gummi', c: 0x2a2a2c }); }); sperr.push([v.x, v.z, yw]); } const y = S(q.x, q.z); B.at(); B.post(q.x + q.tx * 0.1 * dir, y, q.z + q.tz * 0.1 * dir, 2.0); B.sign([q.x + q.tx * 0.16 * dir, y + 1.75, q.z + q.tz * 0.16 * dir], yawOf(q) + (dir > 0 ? 0 : PI), 0.75, 0.75, SIGN.tunnel, 'round'); })); sperr.forEach(([x, z, y]) => addCollider(x, z, y, 2.1, 0.3));

      // Freileitungen auf Holzmasten
      const lin = []; k0.leitung.forEach(P => { let prev = null; P.forEach((p, k) => { const [x, z] = p; if (x < X0 + 4 || x > X1 - 4 || z < Z0 + 4 || z > Z1 - 4) { prev = null; return; } const y = terrainH(x, z), a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, rx = -(b[1] - a[1]) / l, rz = (b[0] - a[0]) / l, wd = { l: L.rinde, c: 0xa8927a, cast: true }; if (dRoad(x, z) > 0.8 && !inCollider(x, z, 0.3)) { B.at(); B.cyl(x, y - 0.5, z, 0.16, 0.11, 10.2, 7, wd); B.box(x, y + 9.2, z, 0.12, 0.14, 2.2, Math.atan2(-(b[1] - a[1]), b[0] - a[0]), wd); const kk = hkey(Math.floor(x / 10), Math.floor(z / 10)); if (!treeHash.has(kk)) treeHash.set(kk, []); treeHash.get(kk).push(x, z, 0.16); } const top = [-0.95, 0, 0.95].map(d => [x + rx * d, y + 9.45, z + rz * d]); if (prev) top.forEach((e, q) => { const c = prev[q], sp = Math.hypot(e[0] - c[0], e[2] - c[2]), sag = Math.min(2.2, sp * sp * 0.0004 + 0.2); for (let j = 0; j < 10; j++) [j, j + 1].forEach(u => { const t = u / 10; lin.push(lerp(c[0], e[0], t), lerp(c[1], e[1], t) - sag * 4 * t * (1 - t), lerp(c[2], e[2], t)); }); }); prev = top; }); });
      { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(draht.concat(lin), 3)); world.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x3a3d40, transparent: true, opacity: 0.75 }))); }

      // Bäche und Weiher
      { const pos = [], ind = [], um = new THREE.MeshStandardMaterial({ color: 0x26332f, roughness: 0.08, metalness: 0, envMapIntensity: 1.1, side: THREE.DoubleSide });
        k0.bach.forEach(P => { const Q = []; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.max(1, Math.round(l / 3)); for (let i = 0; i < m; i++) Q.push([lerp(a[0], b[0], i / m), lerp(a[1], b[1], i / m)]); } let last = -1; Q.forEach(([x, z], i) => { const a = Q[Math.max(0, i - 1)], b = Q[Math.min(Q.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l * 0.75, nz = (b[0] - a[0]) / l * 0.75; if (x < X0 + 2 || x > X1 - 2 || z < Z0 + 2 || z > Z1 - 2 || dRoad(x, z) < 2.6) { last = -1; return; } const o = pos.length / 3; [-1, 1].forEach(s => pos.push(x + nx * s, Math.max(terrainH(x + nx * s, z + nz * s), terrainH(x, z)) + 0.05, z + nz * s)); if (last >= 0) ind.push(last, last + 1, o, last + 1, o + 1, o); last = o; }); });
        k0.teich.forEach(P => { const y = Math.min(...P.map(p => terrainH(p[0], p[1]))) + 0.12, V = P.slice(0, -1).map(p => new THREE.Vector2(p[0], p[1])), o = pos.length / 3; V.forEach(p => pos.push(p.x, y, p.y)); THREE.ShapeUtils.triangulateShape(V, []).forEach(t => ind.push(t[0] + o, t[1] + o, t[2] + o)); });
        if (ind.length) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ind); g.computeVertexNormals(); const m = new THREE.Mesh(g, um); m.receiveShadow = true; world.add(m); } }
      // Siloballen auf den Wiesen
      fields.forEach(f => { if (R() < 0.8) return; for (let k = 0; k < 6; k++) { const x = f.x + rr(-0.3, 0.3) * f.w, z = f.z + rr(-0.3, 0.3) * f.d; if (x < X0 + 30 || x > X1 - 30 || z < Z0 + 30 || z > Z1 - 30 || dRoad(x, z) < 8 || !houseFree(x, z, 3) || nyAt(x, z) < 0.96 || imWald(x, z)) continue; const y = terrainH(x, z); B.at(); B.cyl(x, y - 0.05, z, 0.66, 0.66, 1.22, 14, { l: 'lack', c: pick([0xe4e6df, 0xb9cbb4, 0xe4e6df]), cast: true }); addCollider(x, z, 0, 1.1, 1.1); } });

      // ---- Abfragen ----
      const leer = { tunnel: 0, dark: 0, walls: 0, i: -1 };
      return {
        lamps: [], cover: () => leer, update() {},
        wall(x, z, y) {
          let b = null; const e = [[x - X0, 1, 0], [X1 - x, -1, 0], [z - Z0, 0, 1], [Z1 - z, 0, -1]]; for (const [d, nx, nz] of e) if (d < RAND + 0.6 && (!b || RAND + 0.6 - d > b.pen)) b = { nx, nz, tx: -nz, tz: nx, pen: RAND + 0.6 - d, tunnel: false, msg: 'In den Weidezaun' };
          if (b) return b.pen < 6 ? b : null; if (dRoad(x, z) > 4) return null;
          const q = fl.naechste(x, z); if (!q || !q.road.rail || q.over > 0.5) return null; const s = Math.sign(q.lat) || 1, lim = q.road.w / 2 + 0.25; if (!q.road.rail[s][q.pi] || q.d <= lim || q.d > lim + 1.4 || y > q.h + 1.6) return null; return { nx: q.tz * s, nz: -q.tx * s, tx: q.tx, tz: q.tz, pen: q.d - lim, tunnel: false };
        },
        flow(x, z, hx, hz, v) {
          if (dRoad(x, z) > 4) return null; const q = fl.naechste(x, z); if (!q || q.over > 1 || q.d > q.road.w / 2 + 1.2) return null; const r = q.road, dir = q.tx * hx + q.tz * hz >= 0 ? 1 : -1, n = r.pts.length - 1, a = clamp(q.pi + dir * Math.round(v * 0.16), 0, n), b = clamp(q.pi + dir * Math.round(v * 0.42), 0, n);
          return { k: (r.kap[a] * 0.65 + r.kap[b] * 0.35) * dir, he: Math.asin(clamp(-q.tz * dir * hx + q.tx * dir * hz, -1, 1)), lat: q.lat * dir, w: r.w };
        }
      };
    },

    // ---------- 12. Waldstücke auf den Hügeln ringsum ----------
    fernwald(K) {
      const { R, rr, farH, X0, X1, Z0, Z1 } = K, hills = [], F = D.kopf.fernwald, G = D.fernwald;
      // Baumgruppen dort, wo auf der Karte wirklich Wald steht; nah dichter als fern
      for (let j = 0; j < F.n; j++) for (let i = 0; i < F.n; i++) { if (!G[j * F.n + i]) continue; const cx = -F.r + (i + 0.5) * F.c, cz = -F.r + (j + 0.5) * F.c, e = Math.hypot(Math.max(X0 - cx, cx - X1, 0), Math.max(Z0 - cz, cz - Z1, 0)), n = e < 500 ? 3 : e < 1300 ? 2 : e < 2700 ? 1 : 0; for (let k = 0; k < n; k++) { const x = cx + rr(-25, 25), z = cz + rr(-25, 25); if (x > X0 - 10 && x < X1 + 10 && z > Z0 - 10 && z < Z1 + 10) continue; hills.push(x, farH(x, z) - 1.5, z, rr(0.75, 1.15), R() * 6.28, 4, R(), R()); } }
      return hills;
    },

    // ---------- 14. Untergrund, Startplatz, Orte ----------
    boden(K) {
      const { N, terrainH, dRoad } = K, maske = this.maske;
      return (x, z) => {
        if (dRoad(x, z) < 6) {
          const Q = fl.nahe(x, z); let f = null, b = 1e9; for (const q of Q) { const e = q.over > 0.02 ? q.dist - q.road.w / 2 : Math.abs(q.lat) - q.road.w / 2; if (e < b) { b = e; f = q; } }
          if (f && b < 2.2) {
            const h = fl.S(x, z, Q), ecke = b > 0 && eck.has(Math.floor(x * 2) * 65536 + Math.floor(z * 2));
            if (b < 0.3 || ecke) return f.road.kies ? { h: h + N.n2(x / 1.7, z / 1.7) * 0.012, mu: 0.95, road: false, off: true } : { h, mu: 1.15, road: true, kerb: false };
            const g = f.road.geh[f.lat > 0 ? 1 : -1]; if (g && g[f.pi] && b < 1.6) return { h: h + 0.1 * sstep(0.05, 0.5, b), mu: 1.1, road: true, kerb: true };                 // Trottoir, Kante weich
            return { h: lerp(h - 0.02, terrainH(x, z), sstep(0.3, 1.9, b)), mu: 0.95, road: false, off: true };                                                              // Bankett
          }
        }
        return { h: terrainH(x, z) + N.n2(x / 2.2, z / 2.2) * 0.035 + N.n2(x / 0.9, z / 0.9) * 0.012, mu: maske(x, z) > 0.5 ? 0.92 : 0.86, road: false, off: true };
      };
    },
    start(K) { const r = K.roads[4], i = r.pts.length - 62, p = r.pts[i]; return { x: p.x + p.tz * 1.35, z: p.z - p.tx * 1.35, heading: Math.atan2(p.tz, -p.tx) }; },
    /** Ziele im Pausenmenü: [Kennung, Name, Zusatz, Strasse, Punkt, Richtung] */
    ziele(W) { return [['z1', 'Raaschberg', 'Weiler oben', 7, 26, -350, 1], ['z2', 'Kreuzstrasse', 'Restaurant, Kreuzung', 0, 411, 560, 1], ['z3', 'Badi Flawil', 'unten, vor dem Anstieg', 0, 40, -950, 1]].map(([a, t, v, ri, X, Z, d]) => { const r = W.roads[ri], i = r.pts.reduce((b, p, k) => (p.x - X) ** 2 + (p.z - Z) ** 2 < (r.pts[b].x - X) ** 2 + (r.pts[b].z - Z) ** 2 ? k : b, 0), p = r.pts[clamp(i, r.von, r.bis)]; return { a, t, v, x: p.x - p.tz * 1.3 * d, z: p.z + p.tx * 1.3 * d, psi: Math.atan2(-p.tz * d, p.tx * d) }; }); },

    // Tafeln dieser Gegend, über die gemeinsamen gemalt
    schilder(c) {
      const T = (t, x, y, s, f = '#111', w = 700) => { c.fillStyle = f; c.font = `${w} ${s}px Arial, Helvetica, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); };
      Object.values(SCHRIFT).forEach(([x, y, w, h, t, bg, fg]) => { c.fillStyle = bg; c.fillRect(x, y, w, h); let s = h * 0.62; c.font = `700 ${s}px Arial, Helvetica, sans-serif`; s *= Math.min(1, (w - 34) / c.measureText(t).width); T(t, x + w / 2, y + h / 2 + 3, s, fg); });
      c.fillStyle = '#f7f6f1'; c.fillRect(256, 256, 256, 256); c.fillStyle = '#c9181f'; c.beginPath(); c.arc(384, 384, 128, 0, 7); c.fill(); c.fillStyle = '#f7f6f1'; c.beginPath(); c.arc(384, 384, 96, 0, 7); c.fill();                       // allgemeines Fahrverbot
    },
    // Eigenes Tafelbild: Ortstafeln, Tempo, Wegweiser, Strassennamen
    tafeln(c) {
      const T = (t, x, y, s, f = '#111', w = 700, max) => { c.fillStyle = f; c.font = `${w} ${s}px Arial, Helvetica, sans-serif`; if (max) { const m = c.measureText(t).width; if (m > max) c.font = `${w} ${s * max / m}px Arial, Helvetica, sans-serif`; } c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x, y); };
      const W = '#f7f6f1', blau = '#1d4f9e', rahmen = (x, y, w, h, bg, fg, b) => { c.fillStyle = bg; c.fillRect(x, y, w, h); c.strokeStyle = fg; c.lineWidth = b; c.strokeRect(x + b * 1.4, y + b * 1.4, w - b * 2.8, h - b * 2.8); };
      c.fillStyle = W; c.fillRect(0, 0, 1024, 1024);
      rahmen(0, 0, 512, 200, W, '#111', 7); T('Wolfertswil', 256, 104, 82); ['Magdenau', 'Degersheim', 'Flawil'].forEach((t, k) => { rahmen(k * 300, 200, 300, 120, W, '#111', 4.5); T(t, k * 300 + 150, 263, 46); });
      const rund = (x, y, d, t, gen, aus) => { const m = d / 2; c.fillStyle = aus ? '#111' : '#c9181f'; c.beginPath(); c.arc(x + m, y + m, m, 0, 7); c.fill(); c.fillStyle = W; c.beginPath(); c.arc(x + m, y + m, m * (aus ? 0.94 : 0.77), 0, 7); c.fill(); T(t, x + m, y + m * (gen ? 0.9 : 1.05), d * (gen ? 0.42 : 0.48), aus ? '#77797b' : '#111'); if (gen) T('GENERELL', x + m, y + m * 1.34, d * 0.1, aus ? '#77797b' : '#111'); if (aus) { c.save(); c.beginPath(); c.arc(x + m, y + m, m * 0.94, 0, 7); c.clip(); c.strokeStyle = '#111'; c.lineWidth = d * 0.028; for (let k = -2; k <= 2; k++) { const o = k * d * 0.055; c.beginPath(); c.moveTo(x + o + d * 0.06, y + d + o - d * 0.06); c.lineTo(x + d + o - d * 0.06, y + o + d * 0.06); c.stroke(); } c.restore(); } };
      rund(512, 0, 170, '50', true); rund(682, 0, 170, '50', true, true); rund(852, 0, 170, '60'); rund(900, 200, 120, '60', false, true);
      ZIELE.forEach(([t, b], k) => [1, -1].forEach((dir, s) => { const n = k * 2 + s, x = (n % 3) * 341, y = 320 + Math.floor(n / 3) * 76, fg = b ? W : '#111'; c.fillStyle = b ? blau : W; c.fillRect(x, y, 340, 76); const P = [[4, 4], [340 - 40, 4], [340 - 6, 38], [340 - 40, 72], [4, 72]].map(q => [x + (dir > 0 ? q[0] : 340 - q[0]), y + q[1]]); c.strokeStyle = fg; c.lineWidth = 3.5; c.beginPath(); P.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.stroke(); T(t, x + 170 - dir * 14, y + 40, 44, fg, 700, 262); }));
      D.kopf.namen.slice(0, 40).forEach((t, k) => { const x = (k % 4) * 256, y = 624 + Math.floor(k / 4) * 40; c.fillStyle = blau; c.fillRect(x, y, 256, 40); T(t, x + 128, y + 21, 27, W, 700, 236); });
    }
  };
  Object.defineProperty(karte, 'daten', { get: () => D });
})();

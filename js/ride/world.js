/* =====================================================================
   Fahrwelt: Dorf, Talgerade, Pass, Wald, Wiesen, Alpenkranz, Himmel
   ---------------------------------------------------------------------
   Linie, Tunnel, Galerie und Strassenausstattung: track.js
   Verkehr, Menschen, Tiere:                       life.js
   Fototexturen (CC0) und Bergdaten:               textures/ (QUELLEN.txt)

   Damit es flüssig bleibt:
   - Gelände in 64 Kacheln mit drei Detailstufen
   - alles Gebaute landet im Bausatz (B) und wird je Gebiet EIN Netz,
     alle Oberflächen teilen sich ein Material mit Textur-Stapel
   - Bäume: nah echte Zweige, fern Bilder, die beim Laden aus denselben
     Bäumen fotografiert werden; Gras folgt der Kamera auf der Grafikkarte
   - Baum- und Hausschatten in der Ferne sind in eine Karte gerechnet
   Koordinaten: x = Osten, z = Süden, y = Höhe (Meter)
   ===================================================================== */
(function () {
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const tick = () => new Promise(r => setTimeout(r, 0));
  const PI = Math.PI;

  // ---------- Simplex-Rauschen 2D und Zufall mit festem Startwert ----------
  function makeNoise(seed) {
    const p = new Uint8Array(512), perm = new Uint8Array(256);
    let s = seed >>> 0;
    const rnd = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
    for (let i = 0; i < 256; i++) perm[i] = i;
    for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
    for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
    const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
    function n2(x, y) {
      const sk = (x + y) * F2, i = Math.floor(x + sk), j = Math.floor(y + sk);
      const t = (i + j) * G2, x0 = x - (i - t), y0 = y - (j - t);
      const i1 = x0 > y0 ? 1 : 0, j1 = 1 - i1;
      const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
      const ii = i & 255, jj = j & 255;
      let n = 0, t0 = 0.5 - x0 * x0 - y0 * y0, t1 = 0.5 - x1 * x1 - y1 * y1, t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t0 > 0) { const g = G[p[ii + p[jj]] & 7]; t0 *= t0; n += t0 * t0 * (g[0] * x0 + g[1] * y0); }
      if (t1 > 0) { const g = G[p[ii + i1 + p[jj + j1]] & 7]; t1 *= t1; n += t1 * t1 * (g[0] * x1 + g[1] * y1); }
      if (t2 > 0) { const g = G[p[ii + 1 + p[jj + 1]] & 7]; t2 *= t2; n += t2 * t2 * (g[0] * x2 + g[1] * y2); }
      return 70 * n;
    }
    const fbm = (x, y, o = 5) => { let a = 1, f = 1, sum = 0, nrm = 0; for (let k = 0; k < o; k++) { sum += a * n2(x * f, y * f); nrm += a; a *= 0.5; f *= 2.03; } return sum / nrm; };
    const ridge = (x, y, o = 5) => { let a = 1, f = 1, sum = 0, nrm = 0, w = 1; for (let k = 0; k < o; k++) { let v = 1 - Math.abs(n2(x * f, y * f)); v *= v; sum += a * v * w; nrm += a; w = clamp(v * 1.6, 0, 1); a *= 0.5; f *= 2.03; } return sum / nrm; };
    return { n2, fbm, ridge, rnd };
  }

  // ---------- Bilder laden (fehlt eins, springt ein gerechneter Ersatz ein) ----------
  const FALL = { asphalt: '#46474a', wiese: '#7d8358', alp: '#76704a', fels: '#85776a', waldboden: '#6d6a4c', kies: '#97938a', verputz: '#8d8980', ziegel: '#96614a', schiefer: '#75777a', holz: '#6b5344', beton: '#8d8a78', mauer: '#76716c', rinde: '#453c33', tanne: '#4b5a33', laub: '#54703c', gras: '#66743c', busch: '#5a6b42', himmel: '#7d9cc4' };
  function loadImg(name) {
    return new Promise(res => {
      const im = new Image(); im.onload = () => res(im);
      im.onerror = () => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = name.endsWith('_n') ? '#8080ff' : name.endsWith('_a') ? '#ffffff' : FALL[name] || '#808080'; g.fillRect(0, 0, 256, 256); if (!name.endsWith('_n') && !name.endsWith('_a')) for (let k = 0; k < 9000; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 255},${Math.random() < 0.5 ? 0 : 255},0,.05)`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); } res(c); };
      im.src = 'textures/' + name + '.jpg';
    });
  }
  const pixels = (img, w, h, sx = 0, sy = 0, sw, sh) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, sx, sy, sw || img.width, sh || img.height, 0, 0, w, h); return g.getImageData(0, 0, w, h); };
  const lin = v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  const avgOf = img => { const d = pixels(img, 16, 16).data; let r = 0, g = 0, b = 0; for (let k = 0; k < 256; k++) { r += lin(d[k * 4] / 255); g += lin(d[k * 4 + 1] / 255); b += lin(d[k * 4 + 2] / 255); } return [r / 256, g / 256, b / 256]; };
  function canvas2d(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d', { willReadFrequently: true }), w, h); return c; }
  // Farbe in durchsichtige Bildteile hinein ausbreiten, sonst gibt es dunkle Säume
  function dilate(d, w, h, passes = 12) {
    let A = new Uint8Array(w * h); for (let k = 0; k < w * h; k++) A[k] = d[k * 4 + 3] > 90 ? 1 : 0;
    for (let p = 0; p < passes; p++) { const B = A.slice(), st = 1; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const o = y * w + x; if (A[o]) continue; let r = 0, g = 0, b = 0, n = 0; for (const q of [o - st, o + st, o - w * st, o + w * st]) if (A[q]) { r += d[q * 4]; g += d[q * 4 + 1]; b += d[q * 4 + 2]; n++; } if (n) { d[o * 4] = r / n; d[o * 4 + 1] = g / n; d[o * 4 + 2] = b / n; B[o] = 1; } } A = B; }
    let r = 0, g = 0, b = 0, n = 0; for (let k = 0; k < w * h; k += 7) if (A[k]) { r += d[k * 4]; g += d[k * 4 + 1]; b += d[k * 4 + 2]; n++; } if (n) for (let k = 0; k < w * h; k++) if (!A[k]) { d[k * 4] = r / n; d[k * 4 + 1] = g / n; d[k * 4 + 2] = b / n; }
  }

  window.RideWorld = {
    async build(THREE, A, progress = () => {}) {
      const N = makeNoise(501), R = N.rnd, world = new THREE.Group();
      const rr = (a, b) => a + R() * (b - a), pick = a => a[Math.floor(R() * a.length)];

      // =================================================================
      // 0. BILDER UND GEMEINSAME WERTE
      // =================================================================
      progress(0.02, 'Fotos werden geladen');
      const names = 'asphalt asphalt_n wiese wiese_n alp fels fels_n waldboden kies verputz verputz_n ziegel ziegel_n schiefer schiefer_n holz holz_n beton beton_n mauer mauer_n rinde tanne tanne_a laub laub_a gras gras_a busch busch_a himmel berge_n'.split(' ');
      const IMG = {}; let nLoaded = 0;
      const bergeP = fetch('textures/berge_h.bin').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
      await Promise.all(names.map(n => loadImg(n).then(i => { IMG[n] = i; progress(0.02 + 0.1 * ++nLoaded / names.length); })));
      const bergeBuf = await bergeP, BH = bergeBuf && bergeBuf.byteLength === 2097152 ? new Uint16Array(bergeBuf) : null;
      const tex = (name, o = {}) => { const t = new THREE.Texture(IMG[name] || name); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = o.an || 4; if (!o.raw) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
      const AVG = {}; ['asphalt', 'wiese', 'alp', 'fels', 'waldboden', 'kies'].forEach(n => { AVG[n] = new THREE.Vector3(...avgOf(IMG[n])); });

      // Rauschtextur, kachelbar: R grosse Flecken, G kleine Flecken, B feines Korn, A Adern
      const NT = 256, nData = new Uint8Array(NT * NT * 4);
      { const per = (seed, cells) => { const v = new Float32Array(cells * cells), q = makeNoise(seed); for (let k = 0; k < v.length; k++) v[k] = q.rnd(); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy), g = (i, j) => v[((j % cells) + cells) % cells * cells + ((i % cells) + cells) % cells]; return lerp(lerp(g(X, Y), g(X + 1, Y), u), lerp(g(X, Y + 1), g(X + 1, Y + 1), u), w); }; };
        const mk = (seed, c0, oct, f) => { const L = []; for (let o = 0; o < oct; o++) L.push(per(seed + o * 7, c0 << o)); const a = new Float32Array(NT * NT); let mn = 9, mx = -9; for (let y = 0; y < NT; y++) for (let x = 0; x < NT; x++) { let s = 0, w = 0.5; for (let o = 0; o < oct; o++) { const c = c0 << o; let v = L[o](x / NT * c, y / NT * c); if (f) v = 1 - Math.abs(v * 2 - 1); s += v * w; w *= 0.5; } a[y * NT + x] = s; mn = Math.min(mn, s); mx = Math.max(mx, s); } for (let k = 0; k < a.length; k++) a[k] = (a[k] - mn) / (mx - mn); return a; };
        const c = [mk(11, 4, 5), mk(31, 16, 4), mk(51, 64, 2), mk(71, 8, 4, true)]; for (let k = 0; k < NT * NT; k++) for (let j = 0; j < 4; j++) nData[k * 4 + j] = c[j][k] * 255; }
      const tNoise = new THREE.DataTexture(nData, NT, NT); tNoise.wrapS = tNoise.wrapT = THREE.RepeatWrapping; tNoise.magFilter = THREE.LinearFilter; tNoise.minFilter = THREE.LinearMipmapLinearFilter; tNoise.generateMipmaps = true; tNoise.needsUpdate = true;
      const noiseAt = (u, v, ch) => { u = (u - Math.floor(u)) * NT - 0.5; v = (v - Math.floor(v)) * NT - 0.5; const i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, q = (a, b) => nData[(((b + NT) % NT) * NT + (a + NT) % NT) * 4 + ch] / 255; return lerp(lerp(q(i, j), q(i + 1, j), f), lerp(q(i, j + 1), q(i + 1, j + 1), f), g); };

      // Sonne: passt zur Stelle im Himmelsfoto (48° hoch), Schatten fallen nach Nordosten
      const EL = 48 * PI / 180, sunDir = new THREE.Vector3(-0.742 * Math.cos(EL), Math.sin(EL), 0.670 * Math.cos(EL)).normalize();
      const X0 = -560, Z0 = -470, CELL = 2.5, NX = 449, NZ = 449, SX = (NX - 1) * CELL, SZ = (NZ - 1) * CELL, X1 = X0 + SX, Z1 = Z0 + SZ;
      const U = { tNoise: { value: tNoise }, uB: { value: new THREE.Vector4(X0, Z0, 1 / SX, 1 / SZ) }, tM1: { value: null }, tM2: { value: null }, tH: { value: null }, uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uSunH: { value: new THREE.Vector2(sunDir.x, sunDir.z).normalize() } };
      const G_MAP = `
        uniform sampler2D tM1, tM2, tNoise; uniform vec4 uB; uniform vec3 uCam;
        vec2 mapUv(vec2 p) { return (p - uB.xy) * uB.zw; }`;
      // Wiesenfarbe: von der Mähwiese im Tal bis zur mageren Alpweide; auch das 3D-Gras benutzt sie
      const G_GREEN = `
        vec3 meadow(vec2 p, vec4 m2, vec4 n1, vec4 n2) {
          float k = n1.r * 0.65 + n2.r * 0.35;
          vec3 c = mix(vec3(0.054, 0.082, 0.029), vec3(0.102, 0.126, 0.049), k);
          c = mix(c, vec3(0.158, 0.142, 0.072), clamp(m2.g * (0.55 + 0.9 * n1.g), 0.0, 1.0));
          return c * (0.62 + 0.76 * m2.b); }`;
      const patch = (m, fn, key) => { m.onBeforeCompile = sh => { fn(sh); }; m.customProgramCacheKey = () => key; return m; };
      const rep = (sh, w, a, b) => { sh[w] = sh[w].replace(a, b); };
      const V_WP = sh => { rep(sh, 'vertexShader', '#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;'); rep(sh, 'vertexShader', '#include <fog_vertex>', '#include <fog_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);'); };
      // In der Nähe zählt der echte Schatten, in der Ferne der eingerechnete
      const F_VIS = dist => `{ vec2 mu = mapUv(vWP.xz); vec4 vm = texture2D(tM1, mu); float inM = step(0.0, mu.x) * step(mu.x, 1.0) * step(0.0, mu.y) * step(mu.y, 1.0);
        float vv = mix(1.0, mix(vm.g, vm.r, smoothstep(22.0, 38.0, ${dist})), inM); reflectedLight.directDiffuse *= vv; reflectedLight.directSpecular *= vv; }`;

      // =================================================================
      // 1. STRASSENNETZ
      // =================================================================
      progress(0.13, 'Strassen werden vermessen');
      const trk = window.RideTrack.layout(THREE), LOT = window.RideTrack.LOT, hTop = trk.top, roads = [];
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
      roads.forEach(r => r.pts.forEach((p, i) => { const a = r.pts[Math.max(0, i - 1)], b = r.pts[Math.min(r.pts.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; }));
      // Raster-Index für schnelle Abfragen "nächster Strassenpunkt"
      const HC = 8, hash = new Map(), hkey = (ix, iz) => ix * 73856 + iz;
      roads.forEach((r, ri) => r.pts.forEach((p, pi) => { const k = hkey(Math.floor(p.x / HC), Math.floor(p.z / HC)); let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(ri, pi); }));
      const nearRoad = (x, z, rad = 2) => {
        const cx = Math.floor(x / HC), cz = Math.floor(z / HC); let bd = 1e9, br = -1, bp = -1;
        for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) { const a = hash.get(hkey(cx + i, cz + j)); if (!a) continue; for (let k = 0; k < a.length; k += 2) { const p = roads[a[k]].pts[a[k + 1]], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; br = a[k]; bp = a[k + 1]; } } }
        if (br < 0) return null;
        const r = roads[br], p = r.pts[bp], lat = (x - p.x) * -p.tz + (z - p.z) * p.tx;       // seitlicher Abstand zur Mittellinie
        return { d: Math.abs(lat), dist: Math.sqrt(bd), lat, h: p.h, road: r, ri: br, pi: bp, p };
      };
      // Abstand eines Strassenpunkts zu allen ANDEREN Strassen (für Einmündungen)
      const otherRoad = (x, z, ri) => { let b = 1e9; const cx = Math.floor(x / HC), cz = Math.floor(z / HC); for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const a = hash.get(hkey(cx + i, cz + j)); if (a) for (let k = 0; k < a.length; k += 2) if (a[k] !== ri) { const r = roads[a[k]], p = r.pts[a[k + 1]]; b = Math.min(b, Math.hypot(p.x - x, p.z - z) - r.w / 2); } } return b; };
      await tick();

      // =================================================================
      // 2. GELÄNDEHÖHEN
      // =================================================================
      progress(0.15, 'Gelände wird modelliert');
      const BN = 1024, BS = 14336, BC = BS / BN;
      const farH = (x, z) => {                                                              // Alpenkranz aus der Erosionsrechnung
        if (!BH) { const r = Math.hypot(Math.max(Math.abs(x) - 560, 0), Math.max(Math.abs(z - 90) - 560, 0)); return sstep(40, 2600, r) * 1500 * N.ridge(x / 2600, z / 2600, 6); }
        const fx = clamp((x + BS / 2) / BC - 0.5, 0, BN - 1.001), fz = clamp((z - 90 + BS / 2) / BC - 0.5, 0, BN - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * BN + i;
        return (lerp(lerp(BH[o], BH[o + 1], u), lerp(BH[o + BN], BH[o + BN + 1], u), v)) / 20 - 100;
      };
      const nF = new Float32Array(NX * NZ), hF = new Float32Array(NX * NZ), dF = new Float32Array(NX * NZ);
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
      const townMask = (x, z) => 1 - sstep(0, 55, Math.max(-222 - x, x - 226, 0) + Math.max(332 - z, z - 612, 0));
      // Weideland im Tal: flacher, sanfter
      const valley = (x, z) => Math.max(sstep(330, 420, x), sstep(300, 380, z));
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
      const sample = (F, x, z) => {                                                         // gleiche Dreiecksteilung wie das Netz (Diagonale a–d)
        const fx = clamp((x - X0) / CELL, 0, NX - 1.001), fz = clamp((z - Z0) / CELL, 0, NZ - 1.001), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, o = j * NX + i, a = F[o], b = F[o + 1], c = F[o + NX], d = F[o + NX + 1];
        return u > v ? a + (b - a) * u + (d - b) * v : a + (c - a) * v + (d - c) * u;
      };
      const terrainH = (x, z) => sample(hF, x, z), natH = (x, z) => sample(nF, x, z);
      const nrmF = new Float32Array(NX * NZ * 3);
      for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const o = j * NX + i, l = hF[o - (i > 0 ? 1 : 0)], r = hF[o + (i < NX - 1 ? 1 : 0)], t = hF[o - (j > 0 ? NX : 0)], b = hF[o + (j < NZ - 1 ? NX : 0)], x = (l - r) / (2 * CELL), z = (t - b) / (2 * CELL), n = Math.hypot(x, 1, z); nrmF[o * 3] = x / n; nrmF[o * 3 + 1] = 1 / n; nrmF[o * 3 + 2] = z / n; }
      const nyAt = (x, z) => { const i = clamp(Math.round((x - X0) / CELL), 0, NX - 1), j = clamp(Math.round((z - Z0) / CELL), 0, NZ - 1); return nrmF[(j * NX + i) * 3 + 1]; };
      const dRoad = (x, z) => dF[clamp(Math.round((z - Z0) / CELL), 0, NZ - 1) * NX + clamp(Math.round((x - X0) / CELL), 0, NX - 1)];
      await tick();

      // =================================================================
      // 3. BAUSATZ: alles Gebaute wird hier gesammelt und je Gebiet ein Netz
      // =================================================================
      // Oberfläche -> [Bild im Stapel, Rauheit, Metall, Wiederholungen je Meter]
      const KIND = { verputz: [0, 0.93, 0, 0.3], holz: [1, 0.82, 0, 0.5], ziegel: [2, 0.86, 0, 0.44], schiefer: [3, 0.72, 0, 0.2], beton: [4, 0.9, 0, 0.2], mauer: [5, 0.93, 0, 0.42], lack: [6, 0.45, 0, 1], stahl: [6, 0.42, 0.75, 1], gummi: [6, 0.95, 0, 1], glas: [6, 0.06, 0.1, 1], matt: [6, 0.92, 0, 1], fenster: [7, 0.6, 0, 1], schild: [8, 0.42, 0, 1], asphalt: [9, 0.93, 0, 0.35], rinde: [10, 0.95, 0, 0.7], fels: [11, 0.95, 0, 0.22] };
      const L = {}; Object.keys(KIND).forEach(k => { L[k] = k; });
      const cell = (x, y, w, h) => [x / 1024, 1 - (y + h) / 1024, (x + w) / 1024, 1 - y / 1024];
      const SIGN = { arrowR: cell(0, 0, 256, 256), arrowL: cell(256, 0, 256, 256), v50: cell(512, 0, 256, 256), v80: cell(768, 0, 256, 256), bends: cell(0, 256, 256, 256), tunnel: cell(256, 256, 256, 256), cross: cell(512, 256, 256, 256), wGravel: cell(768, 256, 128, 128), wWorks: cell(896, 256, 128, 128), wCow: cell(768, 384, 128, 128), wCurve: cell(896, 384, 128, 128), town: cell(0, 512, 512, 272), townEnd: cell(512, 512, 512, 272), pass: cell(0, 784, 480, 240), tunnelName: cell(480, 784, 544, 104), shop: [0, 1, 2, 3].map(k => cell(480 + (k % 2) * 272, 888 + (k >> 1) * 68, 272, 68)) };
      const WIN = { flügel: cell(0, 0, 256, 256), store: cell(256, 0, 256, 256), chalet: cell(512, 0, 256, 256), warm: cell(768, 0, 256, 256), laden: cell(0, 256, 128, 256), türH: cell(128, 256, 128, 256), türG: cell(256, 256, 128, 256), blumen: cell(384, 256, 256, 64), geländer: cell(384, 320, 256, 128), uhr: cell(640, 256, 192, 192), torH: cell(832, 256, 192, 192), schauf: cell(0, 512, 512, 300), garage: cell(512, 512, 384, 256), modern: cell(0, 812, 340, 212), stäbe: cell(384, 448, 256, 64) };
      const B = (() => {
        const CH = 150, chunks = new Map(); let cur = null, F = [1, 0, 0, 0, 0], colr = new THREE.Color();
        const get = (x, z, fine) => { const k = Math.floor(x / CH) + ':' + Math.floor(z / CH) + (fine ? 'f' : ''); let c = chunks.get(k); if (!c) chunks.set(k, c = { fine, p: [], n: [], u: [], c: [], m: [], i: [], ic: [] }); return c; };
        let fixed = null;
        const colCache = new Map(), col = c => { let v = colCache.get(c); if (!v) { colr.set(c); v = [colr.r * 255, colr.g * 255, colr.b * 255]; colCache.set(c, v); } return v; };
        const wx = p => [F[2] + p[0] * F[0] + p[2] * F[1], F[3] + p[1], F[4] - p[0] * F[1] + p[2] * F[0]];
        const poly = (P, uv, o, nor) => {                                                   // ebenes Vieleck, Punkte im Gegenuhrzeigersinn von aussen
          const Q = P.map(wx), k = KIND[o.l], c = col(o.c === undefined ? 0xffffff : o.c), e = fixed && !!o.fine === !!fixed.fine ? fixed.c : get(Q[0][0], Q[0][2], o.fine), b = e.p.length / 3;
          let nx, ny, nz; if (nor) { nx = nor[0] * F[0] + nor[2] * F[1]; ny = nor[1]; nz = -nor[0] * F[1] + nor[2] * F[0]; } else { const a = Q[0], q = Q[1], r = Q[Q.length - 1], ux = q[0] - a[0], uy = q[1] - a[1], uz = q[2] - a[2], vx = r[0] - a[0], vy = r[1] - a[1], vz = r[2] - a[2]; nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; }
          Q.forEach((q, i) => { e.p.push(q[0], q[1], q[2]); e.n.push(nx * 127, ny * 127, nz * 127); e.u.push(uv ? uv[i][0] : 0, uv ? uv[i][1] : 0); e.c.push(c[0], c[1], c[2], k[0]); e.m.push((o.r === undefined ? k[1] : o.r) * 255, k[2] * 255, (o.ao === undefined ? 1 : Array.isArray(o.ao) ? o.ao[i] : o.ao) * 255, 0); });
          const t = o.cast ? e.ic : e.i; for (let i = 1; i < Q.length - 1; i++) t.push(b, b + i, b + i + 1);
        };
        const api = {
          at(x, z, fine) { F = [1, 0, 0, 0, 0]; fixed = null; },
          frame(x, y, z, yaw) { F = [Math.cos(yaw), Math.sin(yaw), x, y, z]; fixed = { fine: false, c: get(x, z, false) }; },
          poly,
          quad(a, b, c, d, uv, o) { poly([a, b, c, d], uv, o); },
          // Wandfläche: Mitte unten, Richtung rechts (von aussen gesehen), Breite, Höhe
          panel(x, y, z, yaw, w, h, uv, o) { const rx = Math.cos(yaw), rz = -Math.sin(yaw), a = w / 2; poly([[x - rx * a, y, z - rz * a], [x + rx * a, y, z + rz * a], [x + rx * a, y + h, z + rz * a], [x - rx * a, y + h, z - rz * a]], [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]], o); },
          box(x, y, z, sx, sy, sz, yaw, o) {
            const c = Math.cos(yaw), s = Math.sin(yaw), a = sx / 2, b = sy / 2, d = sz / 2, T = (u, v, w) => [x + u * c + w * s, y + v, z - u * s + w * c], sc = o.uv || KIND[o.l][3], q = (P, uw, vh) => poly(P, [[0, 0], [uw * sc, 0], [uw * sc, vh * sc], [0, vh * sc]], o);
            q([T(-a, -b, d), T(a, -b, d), T(a, b, d), T(-a, b, d)], sx, sy); q([T(a, -b, -d), T(-a, -b, -d), T(-a, b, -d), T(a, b, -d)], sx, sy);
            q([T(a, -b, d), T(a, -b, -d), T(a, b, -d), T(a, b, d)], sz, sy); q([T(-a, -b, -d), T(-a, -b, d), T(-a, b, d), T(-a, b, -d)], sz, sy);
            q([T(-a, b, d), T(a, b, d), T(a, b, -d), T(-a, b, -d)], sx, sz); if (o.bottom) q([T(-a, -b, -d), T(a, -b, -d), T(a, -b, d), T(-a, -b, d)], sx, sz);
          },
          cyl(x, y, z, r0, r1, h, n, o) { const sc = KIND[o.l][3]; for (let k = 0; k < n; k++) { const a = k / n * PI * 2, b = (k + 1) / n * PI * 2, m = (a + b) / 2; poly([[x + Math.cos(b) * r0, y, z + Math.sin(b) * r0], [x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1], [x + Math.cos(b) * r1, y + h, z + Math.sin(b) * r1]], [[-b * r0 * sc, 0], [-a * r0 * sc, 0], [-a * r0 * sc, h * sc], [-b * r0 * sc, h * sc]], o, [Math.cos(m), (r0 - r1) / h, Math.sin(m)]); } if (r1 > 0.02) { const P = [], u = []; for (let k = n - 1; k >= 0; k--) { const a = k / n * PI * 2; P.push([x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1]); u.push([Math.cos(a) * r1 * sc, Math.sin(a) * r1 * sc]); } poly(P, u, o, [0, 1, 0]); } },
          post(x, y, z, h) { api.cyl(x, y, z, 0.032, 0.032, h, 6, { l: 'stahl', c: 0xa9afb4, fine: true }); },
          sign(p, yaw, w, h, uv, shape) {                                                   // Tafel; yaw = Richtung, in die sie schaut
            const nx = Math.cos(yaw), nz = -Math.sin(yaw), rx = nz, rz = -nx, ring = shape === 'round' ? 14 : 0, pts = ring ? Array.from({ length: ring }, (_, k) => [Math.cos(k / ring * 2 * PI) / 2, Math.sin(k / ring * 2 * PI) / 2]) : shape === 'tri' ? [[-0.5, -0.43], [0.5, -0.43], [0, 0.45]] : [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
            const at = (q, d) => [p[0] + rx * q[0] * w + nx * d, p[1] + q[1] * h, p[2] + rz * q[0] * w + nz * d], uvs = pts.map(q => [lerp(uv[0], uv[2], q[0] + 0.5), lerp(uv[1], uv[3], q[1] + 0.5)]);
            poly(pts.map(q => at(q, 0.012)), uvs, { l: 'schild', fine: true }, [nx, 0, nz]); poly(pts.slice().reverse().map(q => at(q, -0.012)), null, { l: 'stahl', c: 0x8d9398, fine: true }, [-nx, 0, -nz]);
          },
          scale: l => KIND[l][3], chunks,
          finish(mat, depthMat) {
            const list = [];
            chunks.forEach(e => {
              if (!e.p.length) return; const g = new THREE.BufferGeometry(), nc = e.ic.length, idx = new Uint32Array(nc + e.i.length); idx.set(e.ic); idx.set(e.i, nc);
              g.setAttribute('position', new THREE.Float32BufferAttribute(e.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(e.n), 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(e.u, 2)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(e.c), 4, true)); g.setAttribute('aMat', new THREE.BufferAttribute(new Uint8Array(e.m), 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
              const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.castShadow = nc > 0; m.matrixAutoUpdate = false;
              m.onBeforeShadow = () => { g.setDrawRange(0, nc); }; m.onAfterShadow = () => { g.setDrawRange(0, Infinity); };       // nur die grossen Teile werfen Schatten
              m.userData.fine = e.fine; m.userData.far = e.fine ? 170 : 1500; world.add(m); list.push(m);
            });
            chunks.clear(); return list;
          }
        };
        return api;
      })();

      // =================================================================
      // 4. BÄUME: Zweigbilder, Nahmodelle, fotografierte Fernbilder
      // =================================================================
      progress(0.33, 'Bäume wachsen');
      const FW = 2048, FH = 1024, folC = document.createElement('canvas'); folC.width = FW; folC.height = FH;
      const folData = (() => {
        // links Tannenzweige, rechts oben zwei Laubbüschel, rechts unten Buschbüschel und Gras
        const out = new ImageData(FW, FH), O = out.data;
        const t = pixels(IMG.tanne, 1024, 1024).data, ta = pixels(IMG.tanne_a, 1024, 1024).data;
        for (let k = 0; k < 1024 * 1024; k++) { const y = Math.floor(k / 1024), x = k % 1024, o = (y * FW + x) * 4; O[o] = Math.min(255, t[k * 4] * 1.12); O[o + 1] = Math.min(255, t[k * 4 + 1] * 1.14); O[o + 2] = Math.min(255, t[k * 4 + 2] * 1.1); O[o + 3] = ta[k * 4]; }
        const leafC = (img, al) => { const d = pixels(img, 1024, 1024), a = pixels(al, 1024, 1024).data; for (let k = 0; k < 1024 * 1024; k++) d.data[k * 4 + 3] = a[k * 4]; const c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').putImageData(d, 0, 0); return c; };
        const LC = leafC(IMG.laub, IMG.laub_a), BC2 = leafC(IMG.busch, IMG.busch_a), GC = leafC(IMG.gras, IMG.gras_a);
        const leavesL = [[30, 170, 176, 126], [40, 296, 150, 110], [50, 562, 160, 150], [250, 412, 186, 118], [270, 296, 120, 90], [262, 544, 160, 100], [300, 744, 150, 104], [690, 20, 90, 150], [742, 160, 120, 150], [560, 436, 130, 96]].map(q => q), leavesB = [[140, 100, 80, 220], [560, 90, 60, 210], [430, 400, 110, 240], [614, 380, 84, 200], [240, 640, 96, 270], [380, 700, 110, 230], [560, 690, 90, 200]];
        const cluster = (src, rects, n, seed, sz, twig, vert) => canvas2d(512, 512, (c) => {
          const q = makeNoise(seed), rn = q.rnd, var5 = [0, 1, 2, 3, 4].map(j => canvas2d(1024, 1024, g => { g.filter = `brightness(${(0.52 + 0.16 * j).toFixed(2)})`; g.drawImage(src, 0, 0); })); c.lineCap = 'round';
          for (let k = 0; k < 9; k++) { const a = -PI / 2 + (k - 4) * 0.36 + (rn() - 0.5) * 0.2, l = 150 + rn() * 80; c.strokeStyle = twig; c.lineWidth = 4 - k % 3; c.beginPath(); c.moveTo(256, 420); c.quadraticCurveTo(256 + Math.cos(a) * l * 0.5, 420 + Math.sin(a) * l * 0.4, 256 + Math.cos(a) * l, 330 + Math.sin(a) * l * 0.9); c.stroke(); }
          for (let k = 0; k < n; k++) {
            const f = k / n, a = rn() * PI * 2, r = Math.sqrt(rn()) * 214, x = 256 + Math.cos(a) * r, y = 256 + Math.sin(a) * r, e = rects[Math.floor(rn() * rects.length)], s = sz * (0.7 + rn() * 0.6);
            c.save(); c.translate(x, y); c.rotate(a + PI * (vert ? 0.5 : 0) + (rn() - 0.5) * 1.8); c.scale(s, s * (0.55 + rn() * 0.45)); c.drawImage(var5[clamp(Math.round(f * 4 + (rn() - 0.5) * 1.6), 0, 4)], e[0], e[1], e[2], e[3], -e[2] / 2, -e[3] / 2, e[2], e[3]); c.restore();
          }
        });
        const put = (cv, x0, y0, w, h) => { const d = pixels(cv, w, h); dilate(d.data, w, h, 6); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = ((y + y0) * FW + x + x0) * 4, q = (y * w + x) * 4, edge = x < 3 || y < 3 || x > w - 4 || y > h - 4; for (let j = 0; j < 4; j++) O[o + j] = d.data[q + j]; if (edge) O[o + 3] = 0; } };
        put(cluster(LC, leavesL, 190, 5, 0.42, '#4a3b2a', false), 1024, 0, 512, 512); put(cluster(LC, leavesL, 130, 9, 0.46, '#4a3b2a', false), 1536, 0, 512, 512); put(cluster(BC2, leavesB, 150, 13, 0.36, '#54402f', true), 1024, 512, 512, 512);
        // Grasbüschel aus dem Foto, je Zelle 256 × 170
        const gR = [[206, 752, 296, 152], [596, 758, 200, 116], [20, 900, 180, 124], [236, 908, 280, 116], [580, 900, 200, 124]];
        gR.forEach((e, k) => { const cv = canvas2d(256, 170, c => { c.filter = 'brightness(1.25)'; c.drawImage(GC, e[0], e[1], e[2], e[3], 4, 6, 248, 164); }); put(cv, 1536 + (k % 2) * 256, 512 + Math.floor(k / 2) * 170, 256, 170); for (let x = 0; x < 256; x++) for (let y = 160; y < 170; y++) { const o = ((512 + Math.floor(k / 2) * 170 + y) * FW + 1536 + (k % 2) * 256 + x) * 4; const s = o - (y - 159) * FW * 4; for (let j = 0; j < 4; j++) O[o + j] = O[s + j]; } });
        return out;
      })();
      const tFol = new THREE.DataTexture(new Uint8Array(folData.data.buffer), FW, FH); tFol.flipY = false; tFol.colorSpace = THREE.SRGBColorSpace; tFol.generateMipmaps = true; tFol.minFilter = THREE.LinearMipmapLinearFilter; tFol.magFilter = THREE.LinearFilter; tFol.anisotropy = 4; tFol.needsUpdate = true;
      const fuv = (x, y, w, h) => [x / FW, (y + h) / FH, (x + w) / FW, y / FH];               // v zeigt im Bild nach unten: [u0, vUnten, u1, vOben]
      const TW = [fuv(322, 414, 330, 374), fuv(655, 464, 316, 380), fuv(668, 54, 292, 320), fuv(194, 42, 240, 276)], LF = [fuv(1026, 2, 508, 508), fuv(1538, 2, 508, 508)], BF = [fuv(1026, 514, 508, 508)], BARK = [0.004, 0.0, 0.05, 1];
      // Baum aus Zweigkarten: Karte = Fusspunkt, Richtung (Fuss -> Spitze), Querachse, Länge, Breite
      const treeGeo = (build) => {
        const p = [], n = [], u = [], c = [], ix = []; let cy = 0, crownR = 1;
        const card = (b, d, s, len, wid, uv, col, bend = 0, ctr) => {
          const o = p.length / 3, seg = bend ? 2 : 1, up = [d[1] * s[2] - d[2] * s[1], d[2] * s[0] - d[0] * s[2], d[0] * s[1] - d[1] * s[0]];
          for (let k = 0; k <= seg; k++) { const t = k / seg, x = b[0] + d[0] * len * t, y = b[1] + d[1] * len * t - bend * t * t * len, z = b[2] + d[2] * len * t; [-1, 1].forEach(q => { const px = x + s[0] * wid / 2 * q, py = y + s[1] * wid / 2 * q, pz = z + s[2] * wid / 2 * q; p.push(px, py, pz); let nx = px - ctr[0], ny = (py - ctr[1]) * ctr[3], nz = pz - ctr[2]; const l = Math.hypot(nx, ny, nz) || 1, sg = up[1] < 0 ? -1 : 1; nx = nx / l * 0.75 + up[0] * sg * 0.3; ny = ny / l * 0.75 + up[1] * sg * 0.3 + 0.2; nz = nz / l * 0.75 + up[2] * sg * 0.3; const m = Math.hypot(nx, ny, nz) || 1; n.push(nx / m, ny / m, nz / m); u.push(q < 0 ? uv[0] : uv[2], lerp(uv[1], uv[3], t)); c.push(col[0], col[1], col[2]); }); if (k) { const a = o + (k - 1) * 2; ix.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
        };
        const trunk = (x0, y0, z0, r0, x1, y1, z1, r1, sd, col) => { const o = p.length / 3; for (let k = 0; k <= sd; k++) { const a = k / sd * PI * 2, cs = Math.cos(a), sn = Math.sin(a); p.push(x0 + cs * r0, y0, z0 + sn * r0, x1 + cs * r1, y1, z1 + sn * r1); n.push(cs, 0.1, sn, cs, 0.1, sn); const w = lerp(BARK[0], BARK[2], (k % 2)); u.push(w, 0, w, 0.9); c.push(...col, ...col); if (k) { const b = o + (k - 1) * 2; ix.push(b, b + 1, b + 2, b + 2, b + 1, b + 3); } } };
        build(card, trunk); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix); return g;
      };
      const nrmv = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
      const spruce = (seed, H, Rb, y0, dense) => treeGeo((card, trunk) => {
        const rn = makeNoise(seed).rnd, r2 = (a, b) => a + rn() * (b - a); trunk(0, -0.6, 0, H * 0.0145 + 0.05, 0, H * 0.88, 0, 0.03, 6, [0.34, 0.40, 0.50]);
        const W = dense ? 25 : 19, ctr = y => [0, y - 1.6, 0, 1.2];
        for (let w = 0; w < W; w++) {
          const t = Math.pow(w / (W - 0.4), 0.92), y = lerp(y0, H * 0.965, t), Lm = Math.max(0.35, Rb * Math.pow(1 - t, 0.78) * (1 + 0.28 * Math.sin(w * 2.7 + seed))), nb = dense ? Math.round(lerp(11, 5, t)) : Math.round(lerp(8, 4, t)), a0 = rn() * 6.3;
          for (let k = 0; k < nb; k++) {
            const a = a0 + k / nb * PI * 2 + r2(-0.25, 0.25), Lb = Lm * r2(0.72, 1.14), droop = lerp(-0.42, 0.45, Math.pow(t, 1.5)) + r2(-0.1, 0.1), dir = nrmv([Math.cos(a), droop, Math.sin(a)]), side = [-Math.sin(a), 0, Math.cos(a)], roll = r2(-0.75, 0.75), s2 = nrmv([side[0] * Math.cos(roll), Math.sin(roll), side[2] * Math.cos(roll)]);
            const step = dense ? 0.55 : 1.0, m = Math.max(1, Math.ceil(Lb / (step * 1.35)));
            for (let q = 0; q < m; q++) {
              const f0 = m === 1 ? 0.0 : q / m, rad = Lb * f0, len = Math.min(Lb, dense ? r2(0.95, 1.4) : r2(1.35, 1.9)) * lerp(1, 0.75, t), br = lerp(0.42, 1.12, Math.pow((rad + len * 0.6) / Math.max(Lm, 0.6), 1.1)) * r2(0.85, 1.1), b = [dir[0] * rad, y + dir[1] * rad, dir[2] * rad], cc = [br, br, br * 0.98];
              card(b, dir, s2, len, len * (dense ? 1.0 : 1.12), TW[Math.floor(rn() * 3)], cc, dense ? 0.12 : 0, ctr(y));
              if (dense || q >= m - 2) { const hd = nrmv([dir[0] * 0.42 + side[0] * r2(-0.5, 0.5), -0.9, dir[2] * 0.42 + side[2] * r2(-0.5, 0.5)]); card([b[0] + dir[0] * len * 0.45, b[1] + 0.12, b[2] + dir[2] * len * 0.45], hd, side, len * 0.85, len * (dense ? 0.85 : 1.1), TW[Math.floor(rn() * 4)], cc.map(v => v * 0.86), 0, ctr(y)); }
            }
          }
        }
        card([0, H * 0.93, 0], [0, 1, 0], [1, 0, 0], H * 0.085, 0.95, TW[3], [1, 1, 1], 0, ctr(H)); card([0, H * 0.93, 0], [0, 1, 0], [0, 0, 1], H * 0.085, 0.95, TW[3], [1, 1, 1], 0, ctr(H)); for (let k = 0; k < 8; k++) { const a = k * 2.4, y = H * (0.86 + k * 0.011); card([0, y, 0], nrmv([Math.cos(a), 0.35, Math.sin(a)]), [-Math.sin(a), 0, Math.cos(a)], 0.95 - k * 0.07, 0.8, TW[k % 3], [1, 1, 1], 0, ctr(y)); }
      });
      const broad = (seed, H, Rw, dense) => treeGeo((card, trunk) => {
        const rn = makeNoise(seed).rnd, r2 = (a, b) => a + rn() * (b - a), th = H * r2(0.2, 0.26), bk = [0.42, 0.50, 0.62]; trunk(0, -0.5, 0, H * 0.026, 0.1, th, 0, H * 0.019, 7, bk);
        const lob = [[Rw * 0.1, H * 0.76, 0, Rw * 0.5]]; for (let k = 0; k < 11; k++) { const a = k * 2.4 + r2(-0.4, 0.4), f = (k + 0.5) / 11, y = H * lerp(0.34, 0.88, f) + r2(-0.4, 0.4), e = Math.sin(PI * clamp(0.22 + f * 0.72, 0, 1)) * r2(0.55, 0.98); lob.push([Math.cos(a) * Rw * e, y, Math.sin(a) * Rw * e, Rw * r2(0.26, 0.46)]); }
        lob.forEach(l => trunk(0.1, th - 0.2, 0, H * 0.012, l[0] * 0.8, l[1], l[2] * 0.8, 0.03, 4, bk));
        const per = dense ? 38 : 11;
        lob.forEach((l, li) => { for (let k = 0; k < (li ? per : per * 1.5); k++) {
          const y = 1 - 2 * (k + 0.5) / (li ? per : per * 1.5), a = k * 2.4 + li, q = Math.sqrt(1 - y * y), d = [q * Math.cos(a), y, q * Math.sin(a)], rad = l[3] * r2(0.62, 1.0), pc = [l[0] + d[0] * rad, l[1] + d[1] * rad * 0.86, l[2] + d[2] * rad], sz = (dense ? r2(0.9, 1.35) : r2(1.5, 2.1)) * H / 11;
          const dir = nrmv([d[0] * 0.5 + r2(-0.8, 0.8), 0.55 + r2(-0.6, 0.6), d[2] * 0.5 + r2(-0.8, 0.8)]), s0 = nrmv([dir[1] * d[2] - dir[2] * d[1] + 0.01, dir[2] * d[0] - dir[0] * d[2], dir[0] * d[1] - dir[1] * d[0]]), hgt = clamp((pc[1] / H - 0.25) / 0.7, 0, 1), out = clamp(Math.hypot(pc[0], pc[2]) / Rw, 0, 1), br = 0.52 + 0.4 * hgt + 0.22 * out * (0.4 + 0.6 * hgt);
          card([pc[0] - dir[0] * sz / 2, pc[1] - dir[1] * sz / 2, pc[2] - dir[2] * sz / 2], dir, s0, sz, sz, LF[k % 2], [br, br, br], 0, [l[0] * 0.55, lerp(H * 0.55, l[1], 0.5), l[2] * 0.55, 1]);
        } });
      });
      const shrub = (seed, dense) => treeGeo((card) => { const rn = makeNoise(seed).rnd, r2 = (a, b) => a + rn() * (b - a); for (let k = 0; k < (dense ? 60 : 16); k++) { const a = k * 2.4, q = Math.sqrt((k + 0.5) / (dense ? 60 : 16)), x = Math.cos(a) * q * 1.05, z = Math.sin(a) * q * 1.05, y = (1 - q * q) * 0.62, d = nrmv([x * 0.5 + r2(-0.3, 0.3), 1, z * 0.5 + r2(-0.3, 0.3)]), t = rn() * 6.3, s = nrmv([Math.cos(t), -(d[0] * Math.cos(t) + d[2] * Math.sin(t)) / d[1], Math.sin(t)]), sz = dense ? r2(0.55, 0.85) : r2(0.95, 1.25), br = 0.6 + 0.5 * (y / 0.7) + r2(-0.08, 0.08); card([x, y - 0.12, z], d, s, sz, sz, k % 3 ? BF[0] : LF[0], [br, br, br], 0, [0, -0.3, 0, 1]); } });
      // Typen: Bildausschnitt im Fernbild-Bogen und wahre Grösse (Breite, Höhe)
      const IW = 2048, IH = 2048, TY = [
        { y: 0, w: 256, h: 512, n: 8, sw: 9.6, sh: 19.2, near: spruce(3, 18.4, 3.9, 1.2, false), far: spruce(3, 18.4, 3.9, 1.0, true) },
        { y: 512, w: 256, h: 512, n: 8, sw: 9.6, sh: 19.2, near: spruce(8, 18.6, 3.3, 1.8, false), far: spruce(8, 18.6, 3.3, 1.6, true) },
        { y: 1024, w: 256, h: 256, n: 8, sw: 12, sh: 12, near: broad(4, 11.2, 4.5, false), far: broad(4, 11.2, 4.5, true) },
        { y: 1280, w: 256, h: 256, n: 8, sw: 12, sh: 12, near: broad(12, 11.4, 3.7, false), far: broad(12, 11.4, 3.7, true) },
        { y: 1536, w: 512, h: 384, n: 4, sw: 34, sh: 25.5 },                              // Baumgruppe für die fernen Hänge
        { y: 1920, w: 256, h: 128, n: 8, sw: 3.4, sh: 1.7, near: shrub(6, false), far: shrub(6, true) }];
      await tick();
      // Fernbilder: jeder Baum wird rundum fotografiert (Farbe und Normalen)
      const impC = new Uint8Array(IW * IH * 4), impN = new Uint8Array(IW * IH * 4);
      (() => {
        let r2; try { r2 = new THREE.WebGLRenderer({ alpha: true, antialias: false }); } catch (e) { return; }
        r2.setPixelRatio(1); r2.setClearColor(0, 0); const tx = new THREE.DataTexture(new Uint8Array(folData.data.buffer), FW, FH); tx.generateMipmaps = true; tx.minFilter = THREE.LinearMipmapLinearFilter; tx.magFilter = THREE.LinearFilter; tx.needsUpdate = true;
        const mk = nm => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: { value: tx } }, vertexShader: 'attribute vec3 color; varying vec2 u; varying vec3 c, n; void main(){ u = uv; c = color; n = normalize((modelViewMatrix * vec4(normal, 0.0)).xyz); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `uniform sampler2D t; varying vec2 u; varying vec3 c, n; void main(){ vec4 q = texture2D(t, u, -0.6); if (q.a < 0.42) discard; gl_FragColor = vec4(${nm ? 'normalize(n) * 0.5 + 0.5' : 'q.rgb * pow(c, vec3(0.6))'}, 1.0); }` });
        const mats = [mk(false), mk(true)], sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
        TY.forEach((T, ti) => {
          const grp = new THREE.Group(); if (ti === 4) { const q = makeNoise(77).rnd; for (let k = 0; k < 13; k++) { const m = new THREE.Mesh(TY[k % 5 === 4 ? 2 : k % 2].far, mats[0]), s = 0.95 + q() * 0.4; m.position.set((q() - 0.5) * 25, 0, (q() - 0.5) * 20); m.rotation.y = q() * 6; m.scale.setScalar(s); grp.add(m); } } else grp.add(new THREE.Mesh(T.far, mats[0]));
          sc.add(grp); const S = T.h >= 384 ? 2 : 3, w = T.w * S, h = T.h * S, rt = new THREE.WebGLRenderTarget(w, h, { colorSpace: THREE.NoColorSpace }), buf = new Uint8Array(w * h * 4);
          cam.left = -T.sw / 2; cam.right = T.sw / 2; cam.bottom = 0; cam.top = T.sh; cam.updateProjectionMatrix();
          for (let f = 0; f < T.n; f++) { const a = f / T.n * PI * 2; cam.position.set(Math.cos(a) * 60, 0, Math.sin(a) * 60); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
            [impC, impN].forEach((dst, pass) => { grp.children.forEach(m => { m.material = mats[pass]; }); r2.setRenderTarget(rt); r2.clear(); r2.render(sc, cam); r2.readRenderTargetPixels(rt, 0, 0, w, h, buf);
              for (let y = 0; y < T.h; y++) for (let x = 0; x < T.w; x++) { let R0 = 0, G0 = 0, B0 = 0, A0 = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const o = ((y * S + j) * w + x * S + i) * 4; if (buf[o + 3] > 127) { R0 += buf[o]; G0 += buf[o + 1]; B0 += buf[o + 2]; A0++; } } const o = ((T.y + T.h - 1 - y) * IW + f * T.w + x) * 4; if (A0) { dst[o] = R0 / A0; dst[o + 1] = G0 / A0; dst[o + 2] = B0 / A0; } dst[o + 3] = A0 / (S * S) * 255; } });
          }
          rt.dispose(); sc.remove(grp);
        });
        r2.dispose(); r2.forceContextLoss();
      })();
      TY.forEach(T => { for (let f = 0; f < T.n; f++) [impC, impN].forEach(D => { const d = new Uint8ClampedArray(T.w * T.h * 4); for (let y = 0; y < T.h; y++) d.set(D.subarray(((T.y + y) * IW + f * T.w) * 4, ((T.y + y) * IW + f * T.w + T.w) * 4), y * T.w * 4); dilate(d, T.w, T.h, 4); for (let y = 0; y < T.h; y++) D.set(d.subarray(y * T.w * 4, (y + 1) * T.w * 4), ((T.y + y) * IW + f * T.w) * 4); }); });
      const dtex = (d, w, h, srgb) => { const t = new THREE.DataTexture(d, w, h); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 2; t.needsUpdate = true; return t; };
      const tImpC = dtex(impC, IW, IH, true), tImpN = dtex(impN, IW, IH, false);
      progress(0.42, 'Dorf wird gebaut'); await tick();

      // =================================================================
      // 5. DORF: Häuser stehen entlang der Strassen
      // =================================================================
      const colliders = new Map(), houses = [], yards = [], parking = [], decals = [];
      const addCollider = (x, z, yaw, w, d) => { const c = { x, z, c: Math.cos(yaw), s: Math.sin(yaw), a: w / 2, b: d / 2 }, r = Math.hypot(w, d) / 2; for (let i = Math.floor((x - r) / 16); i <= Math.floor((x + r) / 16); i++) for (let j = Math.floor((z - r) / 16); j <= Math.floor((z + r) / 16); j++) { const k = hkey(i, j); let a = colliders.get(k); if (!a) colliders.set(k, a = []); a.push(c); } };
      const inCollider = (x, z, m = 0.3) => { const a = colliders.get(hkey(Math.floor(x / 16), Math.floor(z / 16))); if (a) for (const c of a) { const dx = x - c.x, dz = z - c.z, u = dx * c.c - dz * c.s, v = dx * c.s + dz * c.c; if (Math.abs(u) < c.a + m && Math.abs(v) < c.b + m) return true; } return false; };
      const PLASTER = [0xefe6d2, 0xe9dcc0, 0xf1ede3, 0xe3d3b4, 0xdcd8cf, 0xe8cfb8, 0xd9dccb, 0xf0e2bd, 0xd6c3a8, 0xe6d9cc], SHUT = [0x2f4a38, 0x4c3524, 0x5d2a22, 0x39485a, 0x5a5f55, 0x6b5a42], ROOFT = [0xffffff, 0xf2ddcc, 0xe0cfc2, 0xffe6d6], DARKW = [0xd8c0a4, 0xb99a7c, 0x9c7c60, 0xe6cdb0];
      // Wandrahmen: Seite 0 vorn (+z), 1 rechts, 2 hinten, 3 links -> Punkt und Drehung
      const onWall = (s, w, d, u, off) => s === 0 ? [u, d / 2 + off, 0] : s === 1 ? [w / 2 + off, -u, PI / 2] : s === 2 ? [-u, -d / 2 - off, PI] : [-w / 2 - off, u, -PI / 2];
      const walls = (w, d, y0, y1, kind, c) => { const sc = KIND[kind][3]; for (let s = 0; s < 4; s++) { const len = s % 2 ? d : w, q = onWall(s, w, d, 0, 0), o = { l: kind, c, cast: true, ao: y0 < 0.6 ? [0.62, 0.62, 1, 1] : 1 }; if (y0 < 0.6 && y1 > 1.6) { B.panel(q[0], y0, q[1], q[2], len, 1.1 - y0, [0, 0, len * sc, (1.1 - y0) * sc], o); B.panel(q[0], 1.1, q[1], q[2], len, y1 - 1.1, [0, (1.1 - y0) * sc, len * sc, (y1 - y0) * sc], { l: kind, c, cast: true }); } else B.panel(q[0], y0, q[1], q[2], len, y1 - y0, [s * 0.37, y0 * sc, s * 0.37 + len * sc, y1 * sc], o); } };
      const roofGable = (w, d, h, pitch, oe, og, kind, c, alongX, soffit = 0x8f7459) => {      // First entlang x (Traufe zur Strasse) oder entlang z (Giebel zur Strasse)
        const span = alongX ? d : w, len = (alongX ? w : d) + og * 2, half = span / 2 + oe, tp = Math.tan(pitch), rise = span / 2 * tp, yR = h + rise + 0.1, yE = h - oe * tp + 0.1, sl = Math.hypot(half, yR - yE), sc = KIND[kind][3], th = 0.2, M = alongX ? (a, y, b) => [a, y, b] : (a, y, b) => [b, y, -a];
        [1, -1].forEach(s => {
          const a = len / 2 * s, P = (u, t, dy) => M(u, lerp(yE, yR, t) + dy, s * lerp(half, 0, t));
          B.quad(P(-a, 0, th), P(a, 0, th), P(a, 1, th), P(-a, 1, th), [[0, 0], [len * sc, 0], [len * sc, sl * sc], [0, sl * sc]], { l: kind, c, cast: true });
          B.quad(P(a, 0, 0), P(-a, 0, 0), P(-a, 1, 0), P(a, 1, 0), [[0, 0], [len * 0.5, 0], [len * 0.5, sl * 0.5], [0, sl * 0.5]], { l: 'holz', c: soffit, ao: 0.6 });
          B.quad(P(-a, 0, 0), P(a, 0, 0), P(a, 0, th), P(-a, 0, th), [[0, 0], [len * 0.5, 0], [len * 0.5, 0.1], [0, 0.1]], { l: 'holz', c: 0xb59a80 });
          [a, -a].forEach((e, k) => { const q = [P(e, 0, -0.05), P(e, 1, -0.05), P(e, 1, th + 0.02), P(e, 0, th + 0.02)]; if (k ^ (s < 0 ? 1 : 0)) q.reverse(); B.quad(q[0], q[1], q[2], q[3], [[0, 0], [sl * 0.5, 0], [sl * 0.5, 0.1], [0, 0.1]], { l: 'holz', c: 0xb59a80 }); });
          const g = M(0, yE + 0.06, s * (half + 0.06)); B.box(g[0], g[1], g[2], alongX ? len : 0.12, 0.11, alongX ? 0.12 : len, 0, { l: 'stahl', c: 0x6d5a4c, fine: true });   // Dachrinne
        });
        const r = M(0, yR + th + 0.03, 0); B.box(r[0], r[1], r[2], alongX ? len : 0.3, 0.1, alongX ? 0.3 : len, 0, { l: kind, c: 0xb8a89c, fine: true });
        return { rise, yR };
      };
      const gables = (w, d, h, rise, kind, c, alongX) => { const sc = KIND[kind][3]; if (alongX) [1, -1].forEach(s => { const x = w / 2 * s; B.poly(s > 0 ? [[x, h, d / 2], [x, h, -d / 2], [x, h + rise, 0]] : [[x, h, -d / 2], [x, h, d / 2], [x, h + rise, 0]], [[0, h * sc], [d * sc, h * sc], [d / 2 * sc, (h + rise) * sc]], { l: kind, c, cast: true }); }); else [1, -1].forEach(s => { const z = d / 2 * s; B.poly(s > 0 ? [[-w / 2, h, z], [w / 2, h, z], [0, h + rise, z]] : [[w / 2, h, z], [-w / 2, h, z], [0, h + rise, z]], [[0, h * sc], [w * sc, h * sc], [w / 2 * sc, (h + rise) * sc]], { l: kind, c, cast: true }); }); };
      const roofHip = (w, d, h, pitch, oe, kind, c) => { const tp = Math.tan(pitch), hw = w / 2 + oe, hd = d / 2 + oe, m = Math.min(hw, hd), y0 = h - oe * tp + 0.12, y1 = y0 + m * tp, rx = Math.max(0.01, hw - hd), rz = Math.max(0.01, hd - hw), sc = KIND[kind][3], sl = m / Math.cos(pitch), o = { l: kind, c, cast: true };
        const q = (P, a, b) => B.quad(P[0], P[1], P[2], P[3], [[-a * sc, 0], [a * sc, 0], [b * sc, sl * sc], [-b * sc, sl * sc]], o);
        q([[-hw, y0, hd], [hw, y0, hd], [rx, y1, rz], [-rx, y1, rz]], hw, rx); q([[hw, y0, -hd], [-hw, y0, -hd], [-rx, y1, -rz], [rx, y1, -rz]], hw, rx); q([[hw, y0, hd], [hw, y0, -hd], [rx, y1, -rz], [rx, y1, rz]], hd, rz); q([[-hw, y0, -hd], [-hw, y0, hd], [-rx, y1, rz], [-rx, y1, -rz]], hd, rz);
        B.box(0, y0 - 0.02, 0, hw * 2, 0.16, hd * 2, 0, { l: 'holz', c: 0xd9cfc2, bottom: true }); [[0, hd + 0.05, hw * 2, 0.12], [0, -hd - 0.05, hw * 2, 0.12], [hw + 0.05, 0, 0.12, hd * 2], [-hw - 0.05, 0, 0.12, hd * 2]].forEach(e => B.box(e[0], y0 + 0.05, e[1], e[2], 0.1, e[3], 0, { l: 'stahl', c: 0x70584a, fine: true })); return { yR: y1 }; };
      const chimney = (x, y, z, h = 1.5) => { B.box(x, y + h / 2 - 0.7, z, 0.62, h + 1.4, 0.62, 0, { l: 'verputz', c: 0xcfc4b4, cast: true }); B.box(x, y + h + 0.05, z, 0.78, 0.09, 0.78, 0, { l: 'beton', c: 0xb9b3a8, fine: true }); };
      const window_ = (s, w, d, u, y, ww, wh, uv, shut, frameC) => { const q = onWall(s, w, d, u, 0.025); B.panel(q[0], y, q[1], q[2], ww, wh, uv, { l: 'fenster' }); const q2 = onWall(s, w, d, u, 0.07); B.box(q2[0], y - 0.05, q2[1], ww + 0.24, 0.08, 0.16, q2[2], { l: 'beton', c: frameC || 0xe4ded2, fine: true });
        if (shut !== undefined) [-1, 1].forEach(k => { const q3 = onWall(s, w, d, u + k * (ww / 2 + ww * 0.27), 0.05); B.panel(q3[0], y, q3[1], q3[2], ww * 0.5, wh, WIN.laden, { l: 'fenster', c: shut, fine: true }); const e = onWall(s, w, d, u + k * (ww / 2 + ww * 0.27) + k * ww * 0.25, 0.025); B.box(e[0], y + wh / 2, e[1], 0.02, wh, 0.05, e[2], { l: 'matt', c: shut, fine: true }); }); };
      const rowWin = (s, w, d, y, n, ww, wh, uvs, shut, m = 0.9, fc) => { const len = (s % 2 ? d : w) - m * 2, st = len / n; for (let k = 0; k < n; k++) window_(s, w, d, -len / 2 + st * (k + 0.5), y, ww, wh, pick(uvs), shut, fc); };
      const fit = (len, st) => Math.max(1, Math.floor(len / st));
      const balcony = (w, d, y, bw, dep, wood) => { B.box(0, y - 0.07, d / 2 + dep / 2, bw, 0.14, dep, 0, { l: wood ? 'holz' : 'beton', c: wood ? 0xc9ac8c : 0xe4e0d6, cast: true, bottom: true }); const uv = wood ? WIN.geländer : WIN.stäbe, o = { l: 'fenster', c: wood ? 0xffffff : 0xffffff }, zz = d / 2 + dep; const seg = Math.max(1, Math.round(bw / 2.2)); for (let k = 0; k < seg; k++) B.panel(-bw / 2 + bw / seg * (k + 0.5), y, zz, 0, bw / seg, 0.98, uv, o); [-1, 1].forEach(k => B.panel(bw / 2 * k, y, d / 2 + dep / 2, PI / 2 * k, dep, 0.98, uv, o)); B.box(0, y + 1.0, zz, bw + 0.1, 0.07, 0.12, 0, { l: 'holz', c: 0xb08f6e, fine: true });
        if (wood) for (let k = 0; k < seg; k++) { const x = -bw / 2 + bw / seg * (k + 0.5); B.quad([x - bw / seg * 0.46, y + 0.86, zz + 0.3], [x + bw / seg * 0.46, y + 0.86, zz + 0.3], [x + bw / seg * 0.46, y + 1.22, zz + 0.12], [x - bw / seg * 0.46, y + 1.22, zz + 0.12], [[WIN.blumen[0], WIN.blumen[1]], [WIN.blumen[2], WIN.blumen[1]], [WIN.blumen[2], WIN.blumen[3]], [WIN.blumen[0], WIN.blumen[3]]], { l: 'fenster', fine: true }); B.box(x, y + 0.84, zz + 0.14, bw / seg * 0.92, 0.16, 0.18, 0, { l: 'holz', c: 0x8a6a4c, fine: true }); } };
      const door = (s, w, d, u, uv, ww = 1.05, wh = 2.15) => { const q = onWall(s, w, d, u, 0.03); B.panel(q[0], 0.12, q[1], q[2], ww, wh, uv, { l: 'fenster' }); const e = onWall(s, w, d, u, 0.45); B.box(e[0], 0.06, e[1], ww + 0.5, 0.14, 0.95, e[2], { l: 'beton', c: 0xc9c4b8 }); const a = onWall(s, w, d, u, 0.55); B.box(a[0], wh + 0.42, a[1], ww + 0.7, 0.07, 1.15, a[2], { l: 'stahl', c: 0x4b4f52, fine: true, bottom: true }); };
      const house = {
        // Dorfhaus, verputzt, 3–4 Geschosse, unten Laden
        stadt(w, d) { const fl = R() < 0.35 ? 4 : 3, h = 3.3 + (fl - 1) * 2.85, c = pick(PLASTER), sh = pick(SHUT), shop = R() < 0.72, gab = R() < 0.35, kind = R() < 0.8 ? 'ziegel' : 'schiefer';
          walls(w, d, -0.5, h, 'verputz', c); B.box(0, 0.22, 0, w + 0.08, 0.6, d + 0.08, 0, { l: 'mauer', c: 0xd6d0c6 });
          if (shop) { const n = fit(w - 2.4, 3.6), st = (w - 2.4) / n; for (let k = 0; k < n; k++) { const x = -w / 2 + 0.5 + st * (k + 0.5); B.panel(x, 0.45, d / 2 + 0.03, 0, st - 0.45, 2.35, WIN.schauf, { l: 'fenster' }); } door(0, w, d, w / 2 - 1.1, WIN.türG, 1.1, 2.3); B.sign([-w * 0.12, 3.08, d / 2 + 0.05], -PI / 2, Math.min(4.6, w * 0.45), Math.min(4.6, w * 0.45) * 0.17, pick(SIGN.shop)); if (R() < 0.6) { const aw = w - 2.9, ac = pick([0x8c2f28, 0x2f5a46, 0xc9b98a, 0x35506e, 0x9a5a2c]); for (let k = 0; k < Math.round(aw / 0.6); k++) { const x = -w / 2 + 0.6 + k * 0.6; B.quad([x, 2.62, d / 2 + 1.35], [x + 0.6, 2.62, d / 2 + 1.35], [x + 0.6, 2.98, d / 2 + 0.04], [x, 2.98, d / 2 + 0.04], null, { l: 'matt', c: k % 2 ? 0xece7dc : ac, cast: true }); } } B.box(0, 3.32, 0, w + 0.16, 0.14, d + 0.16, 0, { l: 'beton', c: 0xe2dccf }); }
          else { rowWin(0, w, d, 1.0, fit(w - 2, 2.7), 1.05, 1.5, [WIN.flügel, WIN.store], sh); door(0, w, d, 0.2, WIN.türH); }
          for (let f = 1; f < fl; f++) { const y = 3.3 + (f - 1) * 2.85 + 0.82, uv = [WIN.flügel, WIN.flügel, WIN.store, WIN.warm]; rowWin(0, w, d, y, fit(w - 1.4, 2.6), 1.05, 1.5, uv, sh); rowWin(2, w, d, y, fit(w - 1.4, 3), 1.05, 1.5, uv, sh); [1, 3].forEach(s => rowWin(s, w, d, y, fit(d - 2, 3.2), 1.0, 1.45, uv, sh)); }
          if (gab) { const g = roofGable(w, d, h, 0.76, 0.6, 0.45, kind, pick(ROOFT), w > d); gables(w, d, h, g.rise, 'verputz', c, w > d); chimney(w * 0.22, g.yR - 1, d * 0.12); } else { const g = roofHip(w, d, h, 0.6, 0.65, kind, pick(ROOFT)); chimney(w * 0.2, g.yR - 1.3, 0.6, 1.7); if (w > 11) [-1, 1].forEach(k => { const x = w * 0.2 * k, y = h + 0.55; B.box(x, y + 0.75, d / 2 - 0.9, 1.5, 1.5, 1.8, 0, { l: 'verputz', c, cast: true }); B.panel(x, y + 0.2, d / 2 + 0.02, 0, 1.0, 1.15, WIN.flügel, { l: 'fenster' }); B.box(x, y + 1.55, d / 2 - 0.8, 1.9, 0.12, 2.3, 0, { l: 'stahl', c: 0x6b5a4e, cast: true }); }); }
          return h + 3; },
        // Chalet: gemauertes Erdgeschoss, oben Holz, breiter Giebel, Balkone mit Geranien
        chalet(w, d) { const fl = R() < 0.4 ? 3 : 2, h = 2.9 + (fl - 1) * 2.6, c = pick([0xf2eee4, 0xe9e2d2, 0xf4f1ea]), wc = pick(DARKW), sh = pick([0x2f4a38, 0x5d2a22, 0x4c3524]);
          walls(w, d, -1.4, 2.75, R() < 0.25 ? 'mauer' : 'verputz', c); walls(w + 0.12, d + 0.12, 2.75, h, 'holz', wc); const g = roofGable(w, d, h, 0.42, 1.25, 1.5, R() < 0.6 ? 'ziegel' : 'schiefer', pick(ROOFT), false); gables(w + 0.12, d + 0.12, h, g.rise, 'holz', wc, false);
          rowWin(0, w, d, 0.95, fit(w - 3.6, 2.6), 1.1, 1.25, [WIN.chalet, WIN.flügel], sh, 1.8); door(0, w, d, w / 2 - 1.0, WIN.türH);
          for (let f = 1; f < fl; f++) { const y = 2.9 + (f - 1) * 2.6; rowWin(0, w + 0.12, d + 0.12, y + 0.72, fit(w - 1.6, 2.3), 1.05, 1.3, [WIN.chalet, WIN.chalet, WIN.warm], sh); balcony(w, d + 0.12, y + 0.02, w - 0.4, 1.15, true); [1, 3].forEach(s => rowWin(s, w + 0.12, d + 0.12, y + 0.8, fit(d - 2, 3), 1.0, 1.2, [WIN.chalet, WIN.flügel], sh)); }
          rowWin(0, w + 0.12, d + 0.12, h + 0.5, w > 9 ? 2 : 1, 0.95, 1.1, [WIN.chalet], sh, w * 0.3); [1, 3].forEach(s => rowWin(s, w, d, 1.0, fit(d - 3, 3.4), 0.95, 1.1, [WIN.flügel], sh)); chimney(w * 0.18, g.yR - 0.9, -d * 0.15, 1.3); return h + 2; },
        // Einfamilienhaus mit Garage
        heim(w, d) { const h = 5.5, c = pick(PLASTER), sh = R() < 0.5 ? pick(SHUT) : undefined, ax = R() < 0.6; walls(w, d, -1.2, h, 'verputz', c); const g = roofGable(w, d, h, 0.68, 0.7, 0.6, 'ziegel', pick(ROOFT), ax); gables(w, d, h, g.rise, R() < 0.4 ? 'holz' : 'verputz', c, ax);
          [0.95, 3.6].forEach((y, k) => { for (let s = 0; s < 4; s++) rowWin(s, w, d, y, fit((s % 2 ? d : w) - (k || s ? 1.6 : 4), 2.9), 1.15, 1.35, [WIN.flügel, WIN.store, WIN.warm], sh); }); door(0, w, d, w / 2 - 1.1, WIN.türG); balcony(w, d, 2.95, w * 0.5, 1.2, R() < 0.5);
          B.box(-w / 2 - 1.9, 1.2, -d * 0.08, 3.6, 2.9, 5.6, 0, { l: 'verputz', c, cast: true }); B.panel(-w / 2 - 1.9, 0, -d * 0.08 + 2.83, 0, 2.7, 2.2, WIN.garage, { l: 'fenster' }); B.box(-w / 2 - 1.9, 2.72, -d * 0.08, 3.9, 0.18, 5.9, 0, { l: 'beton', c: 0x9a958a, cast: true }); chimney(w * 0.2, g.yR - 0.8, 0.3, 1.2); return h + 3; },
        // Wohnblock mit Flachdach und Balkonen
        block(w, d) { const fl = 4, h = fl * 2.8 + 0.6, c = pick([0xe6e2d8, 0xd8d3c6, 0xece7da]); walls(w, d, -0.4, h, 'verputz', c); B.box(0, h + 0.15, 0, w + 0.3, 0.42, d + 0.3, 0, { l: 'beton', c: 0xbdb7ab, cast: true }); B.box(w * 0.2, h + 1.1, 0, 3, 1.7, 3.2, 0, { l: 'beton', c: 0xb3ada0, cast: true });
          for (let f = 0; f < fl; f++) { const y = 0.4 + f * 2.8, n = fit(w - 1, 5.4), st = (w - 1) / n; for (let k = 0; k < n; k++) { const x = -(w - 1) / 2 + st * (k + 0.5); B.panel(x, y + 0.15, d / 2 + 0.03, 0, st - 1.7, 2.1, WIN.modern, { l: 'fenster' }); if (f) { B.box(x, y - 0.05, d / 2 + 0.8, st - 0.9, 0.16, 1.6, 0, { l: 'beton', c: 0xd9d4c9, cast: true, bottom: true }); B.panel(x, y, d / 2 + 1.58, 0, st - 0.9, 1.0, WIN.stäbe, { l: 'fenster' }); [-1, 1].forEach(q => B.panel(x + (st - 0.9) / 2 * q, y, d / 2 + 0.8, PI / 2 * q, 1.55, 1.0, WIN.stäbe, { l: 'fenster' })); } } rowWin(2, w, d, y + 0.75, fit(w - 1, 2.7), 1.3, 1.35, [WIN.store, WIN.flügel]); [1, 3].forEach(s => rowWin(s, w, d, y + 0.75, fit(d - 2, 3.6), 1.2, 1.35, [WIN.store, WIN.flügel])); }
          door(1, w, d, 0, WIN.türG, 1.4, 2.3); return h + 1; },
        // Stall: Steinsockel, dunkles Holz, grosses Tor
        stall(w, d) { const h = 4.4, wc = pick([0x9c7c60, 0x8a6e58, 0xb99a7c]); walls(w, d, -2.2, 1.5, 'mauer', 0xd9d3c8); walls(w, d, 1.5, h, 'holz', wc); const g = roofGable(w, d, h, 0.46, 0.95, 0.9, R() < 0.5 ? 'schiefer' : 'ziegel', pick(ROOFT), R() < 0.4 ? true : false); gables(w, d, h, g.rise, 'holz', wc, false); gables(w, d, h, g.rise, 'holz', wc, true); B.panel(w * 0.12, 0, d / 2 + 0.04, 0, 3.4, 3.4, WIN.torH, { l: 'fenster' }); rowWin(1, w, d, 0.7, fit(d - 2, 3), 0.8, 0.6, [WIN.chalet]); rowWin(3, w, d, 0.7, fit(d - 2, 3), 0.8, 0.6, [WIN.chalet]); return h + 2; }
      };
      const free = (x, z, yaw, w, d, m) => { const c = Math.cos(yaw), s = Math.sin(yaw); for (const h of houses) if (Math.hypot(h.x - x, h.z - z) < h.r + Math.hypot(w, d) / 2 + 0.5) { // Trennachsen-Test
          const ax = [[c, -s], [s, c], [Math.cos(h.yaw), -Math.sin(h.yaw)], [Math.sin(h.yaw), Math.cos(h.yaw)]], ext = (cc, ss, a, b, q) => Math.abs((cc * q[0] - ss * q[1]) * a) + Math.abs((ss * q[0] + cc * q[1]) * b); let sep = false; for (const q of ax) if (Math.abs((h.x - x) * q[0] + (h.z - z) * q[1]) > ext(c, s, w / 2, d / 2, q) + ext(Math.cos(h.yaw), Math.sin(h.yaw), h.w / 2, h.d / 2, q) + m) { sep = true; break; } if (!sep) return false; }
        for (let i = -1; i <= 1; i += 0.25) for (const [u, v] of [[i * w / 2, d / 2], [i * w / 2, -d / 2], [w / 2, i * d / 2], [-w / 2, i * d / 2]]) { const px = x + u * c + v * s, pz = z - u * s + v * c, q = nearRoad(px, pz, 2); if (q && q.dist < q.road.w / 2 + 2.7) return false; if (px > LOT.x0 - 6 && px < LOT.x1 + 6 && pz > LOT.z0 - 5 && pz < LOT.z1 + 6) return false; if (px < X0 + 40 || px > X1 - 40 || pz > Z1 - 40) return false; } return true; };
      const putHouse = (type, x, z, yaw, w, d, y = 0) => { B.frame(x, y, z, yaw); const h = house[type](w, d); houses.push({ x, z, yaw, w, d, r: Math.hypot(w, d) / 2, h, type }); addCollider(x, z, yaw, type === 'heim' ? w + 7 : w, d); return h; };
      // Kirche mit Zwiebelturm am Dorfplatz
      { const x = 8, z = 366, yaw = PI; B.frame(x, 0, z, yaw); const w = 12, d = 23, h = 8.6, c = 0xf3efe6; walls(w, d, -0.5, h, 'verputz', c); const g = roofGable(w, d, h, 0.82, 0.55, 0.35, 'ziegel', 0xf2ddcc, false); gables(w, d, h, g.rise, 'verputz', c, false); [1, 3].forEach(s => { for (let k = 0; k < 4; k++) { const q = onWall(s, w, d, -7.6 + k * 5, 0.03); B.panel(q[0], 2.6, q[1], q[2], 1.15, 3.9, WIN.türG, { l: 'fenster' }); } }); door(0, w, d, 0, WIN.torH, 2.2, 3.2);
        B.frame(x + 8.6, 0, z + 6.5, yaw); const t = 5.4, H = 24; walls(t, t, -0.5, H, 'verputz', c); B.box(0, 0.5, 0, t + 0.2, 1.4, t + 0.2, 0, { l: 'mauer', c: 0xd9d3c8 }); [8, 16, H].forEach(y => B.box(0, y, 0, t + 0.4, 0.3, t + 0.4, 0, { l: 'beton', c: 0xdcd5c8 })); for (let s = 0; s < 4; s++) { const q = onWall(s, t, t, 0, 0.06); B.panel(q[0], 17.2, q[1], q[2], 2.6, 2.6, WIN.uhr, { l: 'fenster' }); B.panel(q[0], 21, q[1], q[2], 1.5, 2.3, WIN.torH, { l: 'fenster', c: 0x8a7a6a }); }
        const pr = [[3.0, 0], [2.9, 0.9], [3.15, 2.0], [2.6, 3.4], [1.3, 4.6], [0.85, 5.6], [1.15, 6.3], [0.75, 7.2], [0.16, 8.6], [0.07, 11]]; for (let k = 1; k < pr.length; k++) B.cyl(0, H + 0.15 + pr[k - 1][1], 0, pr[k - 1][0], pr[k][0], pr[k][1] - pr[k - 1][1], 12, { l: 'stahl', c: 0x51705f, cast: true });
        houses.push({ x, z, yaw, w, d, r: 14, h: 14, type: 'kirche' }, { x: x + 8.6, z: z + 6.5, yaw, w: t, d: t, r: 4, h: 30, type: 'turm' }); addCollider(x, z, yaw, w, d); addCollider(x + 8.6, z + 6.5, yaw, t, t); }
      // Dorfplatz mit Brunnen (südlich der Hauptstrasse)
      const plaza = { x: 30, z: 424 }; houses.push({ x: plaza.x, z: plaza.z, yaw: 0, w: 30, d: 21, r: 18, h: 0, type: 'platz' });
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
      progress(0.5, 'Gelände bekommt Farbe'); await tick();

      // =================================================================
      // 6. WALD, BÜSCHE, FELSBLÖCKE
      // =================================================================
      const veg = [], vegHash = new Map(), treeHash = new Map();                            // x, y, z, Grösse, Drehung, Typ, Farbton, Zufall
      const addVeg = (x, z, s, ty, tint = R()) => { const k = veg.length / 8; veg.push(x, terrainH(x, z) - 0.15, z, s, R() * PI * 2, ty, tint, R()); const kk = hkey(Math.floor(x / 16), Math.floor(z / 16)); let a = vegHash.get(kk); if (!a) vegHash.set(kk, a = []); a.push(k); if (ty !== 5) { const k2 = hkey(Math.floor(x / 10), Math.floor(z / 10)); let b = treeHash.get(k2); if (!b) treeHash.set(k2, b = []); b.push(x, z, (ty < 2 ? 0.24 : 0.28) * s); } };
      const houseFree = (x, z, m) => { for (const h of houses) if ((h.x - x) ** 2 + (h.z - z) ** 2 < (h.r + m) ** 2) return false; for (const p of parking) if ((p.x - x) ** 2 + (p.z - z) ** 2 < p.r * p.r) return false; return true; };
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

      // =================================================================
      // 7. KARTEN: Schatten, Kies, Grashöhe, Waldboden, Wiesenfarbe
      // =================================================================
      const MS = 2048, M2 = 1024, k1 = MS / SX, k2 = M2 / SX, shH = v => [-sunDir.x / sunDir.y * v, -sunDir.z / sunDir.y * v];
      const layer = (sz, bg, draw) => { const c = document.createElement('canvas'); c.width = c.height = sz; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = bg; g.fillRect(0, 0, sz, sz); g.setTransform(sz / SX, 0, 0, sz / SX, -X0 * sz / SX, -Z0 * sz / SX); draw(g); return g.getImageData(0, 0, sz, sz).data; };
      const path = (g, r) => { g.beginPath(); r.pts.forEach((p, i) => i ? g.lineTo(p.x, p.z) : g.moveTo(p.x, p.z)); };
      const rect = (g, h, m = 0) => { const c = Math.cos(h.yaw), s = Math.sin(h.yaw), a = h.w / 2 + m, b = h.d / 2 + m; return [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, v]) => [h.x + u * c + v * s, h.z - u * s + v * c]); };
      const fillP = (g, P) => { g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.closePath(); g.fill(); };
      const hull = P => { P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = Q => { const s = []; Q.forEach(p => { while (s.length > 1 && cr(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop(); s.push(p); }); s.pop(); return s; }; return half(P).concat(half(P.reverse())); };
      const shadowL = layer(MS, '#fff', g => {
        g.fillStyle = 'rgba(0,0,0,.93)'; houses.forEach(h => { if (h.h < 1) return; const a = rect(g, h, 0.4), o = shH(h.h), cx = h.x + o[0], cz = h.z + o[1]; fillP(g, hull(a.concat(a.map(q => [cx + (q[0] - h.x) * 0.72, cz + (q[1] - h.z) * 0.72])))); });
        for (let k = 0; k < veg.length; k += 8) { const ty = veg[k + 5], s = veg[k + 3], x = veg[k], z = veg[k + 2]; if (ty < 2) { const o = shH(17 * s), l = Math.hypot(o[0], o[1]), nx = -o[1] / l * 3 * s, nz = o[0] / l * 3 * s; g.fillStyle = 'rgba(0,0,0,.72)'; fillP(g, [[x + nx, z + nz], [x + o[0], z + o[1]], [x - nx, z - nz], [x - o[0] * 0.1, z - o[1] * 0.1]]); } else if (ty < 4) { const o = shH(6.6 * s); g.fillStyle = 'rgba(0,0,0,.72)'; g.beginPath(); g.ellipse(x + o[0], z + o[1], 5.6 * s, 4.1 * s, Math.atan2(o[1], o[0]), 0, 7); g.fill(); } }
      });
      const gravelL = layer(MS, '#000', g => { g.lineJoin = g.lineCap = 'round'; roads.forEach(r => { if (r.town) return; g.strokeStyle = '#fff'; g.lineWidth = r.w + 2.0; path(g, r); g.stroke(); }); g.lineCap = 'butt'; g.strokeStyle = '#000'; g.lineWidth = 16; path(g, { pts: trk.pts.slice(trk.tunnel.i0, trk.tunnel.i1 + 1) }); g.stroke(); g.lineCap = 'round'; g.fillStyle = '#fff'; parking.forEach(p => { g.beginPath(); g.arc(p.x, p.z, p.r, 0, 7); g.fill(); }); g.lineCap = 'butt'; yards.forEach(y => { g.strokeStyle = 'rgba(255,255,255,.95)'; g.lineWidth = y.w; g.beginPath(); g.moveTo(y.x, y.z); g.lineTo(y.x2, y.z2); g.stroke(); }); g.fillStyle = '#fff'; houses.forEach(h => fillP(g, rect(g, h, h.type === 'platz' ? 0 : 0.7))); g.fillRect(LOT.x0 - 3, LOT.z0 - 3, LOT.x1 - LOT.x0 + 6, LOT.z1 - LOT.z0 + 6); });
      const grassL = layer(MS, 'rgb(120,120,120)', g => {
        g.fillStyle = 'rgb(46,46,46)'; g.fillRect(-228, 330, 458, 200); g.lineJoin = 'round'; const pass = roads[0];                    // gemähter Dorfrasen
        g.strokeStyle = 'rgb(215,215,215)'; g.lineWidth = pass.w + 8.4; path(g, pass); g.stroke(); roads.forEach(r => { g.strokeStyle = '#000'; g.lineWidth = r.w + (r.town ? 5.2 : 2.5); path(g, r); g.stroke(); }); g.lineCap = 'butt'; g.strokeStyle = '#000'; g.lineWidth = 17; path(g, { pts: trk.pts.slice(trk.tunnel.i0, trk.tunnel.i1 + 1) }); g.stroke(); g.fillStyle = '#000'; houses.forEach(h => fillP(g, rect(g, h, 0.8))); parking.forEach(p => { g.beginPath(); g.arc(p.x, p.z, p.r, 0, 7); g.fill(); }); yards.forEach(y => { g.strokeStyle = '#000'; g.lineWidth = y.w; g.beginPath(); g.moveTo(y.x, y.z); g.lineTo(y.x2, y.z2); g.stroke(); }); g.fillRect(LOT.x0 - 3.5, LOT.z0 - 3.5, LOT.x1 - LOT.x0 + 7, LOT.z1 - LOT.z0 + 7);
      });
      const forestL = layer(M2, '#000', g => { for (let k = 0; k < veg.length; k += 8) { const ty = veg[k + 5], s = veg[k + 3]; if (ty > 4) continue; const x = veg[k], z = veg[k + 2], r = (ty < 2 ? 6.2 : 5) * s, q = g.createRadialGradient(x, z, 0, x, z, r); q.addColorStop(0, 'rgba(255,255,255,.75)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.fillRect(x - r, z - r, r * 2, r * 2); } });
      // Parzellen: gemähte Streifen, dunkle und helle Wiesen
      const fields = []; [[398, 170, 60, 150, 0.02], [398, 20, 62, 120, 0], [400, -110, 58, 110, 0.05], [505, 230, 86, 130, 0.03], [505, 60, 84, 150, -0.02], [506, -110, 84, 150, 0], [300, 400, 120, 86, 0.2], [330, 560, 170, 110, -0.05], [150, 575, 130, 80, 0], [-170, 575, 170, 90, 0.05], [500, 420, 90, 190, 0.02], [470, 580, 130, 110, 0], [-360, 420, 170, 120, 0.3], [-400, 560, 200, 110, 0.1], [10, 230, 130, 90, -0.1], [-170, 270, 110, 80, 0.25]].forEach(([x, z, w, h, a]) => fields.push({ x, z, w, d: h, yaw: a, v: rr(0.3, 0.72), stripe: R() < 0.6 }));
      const toneL = layer(M2, 'rgb(128,128,128)', g => { fields.forEach(f => { const v = Math.round(f.v * 255), P = rect(g, f); g.fillStyle = `rgb(${v},${v},${v})`; fillP(g, P); if (f.stripe) { g.save(); g.beginPath(); P.forEach((q, i) => i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])); g.clip(); g.translate(f.x, f.z); g.rotate(-f.yaw); g.fillStyle = 'rgba(255,255,255,.13)'; for (let x = -f.w / 2; x < f.w / 2; x += 6.4) g.fillRect(x, -f.d / 2, 3.2, f.d); g.restore(); } }); });
      // Selbstschatten des Geländes: Strahl zur Sonne
      const visT = new Uint8Array(NX * NZ); { const sx = sunDir.x / sunDir.y, sz = sunDir.z / sunDir.y; for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const o = j * NX + i; let v = 1, h = hF[o] + 0.6; for (let t = 5; t < 95; t += t < 25 ? 4 : 9) { const x = X0 + i * CELL + sx * t, z = Z0 + j * CELL + sz * t; if (x < X0 || z < Z0 || x > X1 || z > Z1) break; const c = (h + t - hF[Math.round((z - Z0) / CELL) * NX + Math.round((x - X0) / CELL)]) / (0.6 + t * 0.09); if (c < v) { v = c; if (v <= 0) { v = 0; break; } } } visT[o] = v * 255; } }
      const m1 = new Uint8Array(MS * MS * 4), m2 = new Uint8Array(M2 * M2 * 4);
      for (let y = 0; y < MS; y++) for (let x = 0; x < MS; x++) { const o = (y * MS + x) * 4, fx = Math.min(NX - 1.001, (x + 0.5) / MS * (NX - 1)), fz = Math.min(NZ - 1.001, (y + 0.5) / MS * (NZ - 1)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, q = j * NX + i, t = lerp(lerp(visT[q], visT[q + 1], u), lerp(visT[q + NX], visT[q + NX + 1], u), v); m1[o] = t * shadowL[o] / 255; m1[o + 1] = t; m1[o + 2] = gravelL[o]; m1[o + 3] = grassL[o]; }
      for (let y = 0; y < M2; y++) for (let x = 0; x < M2; x++) { const o = (y * M2 + x) * 4, X = X0 + (x + 0.5) / k2, Z = Z0 + (y + 0.5) / k2, h = hF[Math.min(NZ - 1, Math.round((Z - Z0) / CELL)) * NX + Math.min(NX - 1, Math.round((X - X0) / CELL))]; m2[o] = forestL[o]; m2[o + 1] = clamp(sstep(35, 150, h) * 0.75 + noiseAt(X / 260, Z / 260, 0) * 0.35 - 0.12, 0, 1) * 255; m2[o + 2] = toneL[o]; m2[o + 3] = 255; }
      const mapTex = (d, s) => { const t = new THREE.DataTexture(d, s, s); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
      U.tM1.value = mapTex(m1, MS); U.tM2.value = mapTex(m2, M2);
      { const t = new THREE.DataTexture(hF, NX, NZ, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; U.tH.value = t; }
      progress(0.6, 'Gelände bekommt Farbe'); await tick();

      // =================================================================
      // 8. GELÄNDE-MATERIAL UND KACHELN
      // =================================================================
      const tWiese = tex('wiese', { an: 8 }), tWieseN = tex('wiese_n', { raw: true }), tFels = tex('fels'), tFelsN = tex('fels_n', { raw: true }), tWald = tex('waldboden'), tKies = tex('kies', { an: 8 }), tAlp = tex('alp');
      const landU = { tWiese: { value: tWiese }, tWieseN: { value: tWieseN }, tFels: { value: tFels }, tFelsN: { value: tFelsN }, tWald: { value: tWald }, tKies: { value: tKies }, tAlp: { value: tAlp }, aWiese: { value: AVG.wiese }, aFels: { value: AVG.fels }, aWald: { value: AVG.waldboden }, aKies: { value: AVG.kies }, aAlp: { value: AVG.alp } };
      const LAND = `
        uniform sampler2D tWiese, tWieseN, tFels, tFelsN, tWald, tKies, tAlp; uniform vec3 aWiese, aFels, aWald, aKies, aAlp; varying vec3 vWP, vWN;
        ${G_MAP}${G_GREEN}
        vec3 lum3(vec3 c, vec3 a, float k) { return mix(vec3(dot(c, vec3(0.34)) / dot(a, vec3(0.34))), c / a, k); }
        vec3 gN;                                                                              // Normale in Weltkoordinaten
        vec3 felsCol(vec3 p, vec3 n, vec4 n1, float dist, out vec2 nm) {
          vec2 a = abs(n.x) > abs(n.z) ? p.zy : p.xy; vec3 c = texture2D(tFels, a / 9.0).rgb, d = texture2D(tFels, a / 34.0 + 0.37).rgb; nm = (texture2D(tFelsN, a / 9.0).xy * 2.0 - 1.0) * (1.0 - smoothstep(40.0, 260.0, dist)) + (texture2D(tFelsN, a / 34.0 + 0.37).xy * 2.0 - 1.0) * 0.9;
          vec3 t = mix(vec3(0.150, 0.141, 0.128), vec3(0.255, 0.240, 0.214), n1.g); float st = texture2D(tNoise, vec2(p.y * 0.021 + n1.r * 0.06, (p.x + p.z) * 0.0021)).a; t *= mix(0.72, 1.12, st);
          return t * lum3(c, aFels, 0.12) * (0.35 + 0.65 * lum3(d, aFels, 0.08)); }`;
      const landMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.96, metalness: 0, envMapIntensity: 0.9 }), sh => {
        Object.assign(sh.uniforms, U, landU); V_WP(sh);
        rep(sh, 'fragmentShader', '#include <common>', '#include <common>\n' + LAND);
        rep(sh, 'fragmentShader', '#include <map_fragment>', `
          float dist = length(vViewPosition); vec2 wp = vWP.xz; vec4 m1 = texture2D(tM1, mapUv(wp)), m2 = texture2D(tM2, mapUv(wp)), n1 = texture2D(tNoise, wp / 167.0), n2 = texture2D(tNoise, wp / 37.0), n3 = texture2D(tNoise, wp / 5.3);
          vec3 N0 = normalize(vWN); gN = N0; float steep = 1.0 - N0.y, nearF = 1.0 - smoothstep(18.0, 90.0, dist);
          vec3 a = lum3(texture2D(tWiese, wp / 2.3).rgb, aWiese, 0.22), b = lum3(texture2D(tWiese, wp / 9.1 + 0.31).rgb, aWiese, 0.3), c = lum3(texture2D(tAlp, wp / 31.0).rgb, aAlp, 0.28);
          vec3 gr = meadow(wp, m2, n1, n2); gr *= mix(0.6 + 0.4 * c, a * (0.55 + 0.45 * b), 0.35 + 0.65 * nearF); float mid = 1.0 - smoothstep(60.0, 420.0, dist); gr *= (0.72 + 0.56 * mix(0.5, n3.g, mid)) * (0.84 + 0.32 * mix(0.5, texture2D(tNoise, wp / 13.7).a, mid)) * (1.0 - 0.34 * smoothstep(0.1, 0.5, m1.a) * (1.0 - smoothstep(14.0, 40.0, dist)));
          diffuseColor.rgb = gr; vec2 nm = (texture2D(tWieseN, wp / 2.3).xy * 2.0 - 1.0) * 0.55 * nearF;
          float fo = smoothstep(0.22, 0.75, m2.r + (n2.g - 0.5) * 0.4); if (fo > 0.0) { vec3 w = texture2D(tWald, wp / 3.7).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, lum3(w, aWald, 0.7) * vec3(0.062, 0.060, 0.034), fo * 0.92); }
          float ki = smoothstep(0.35, 0.62, m1.b + (n3.g - 0.5) * 0.45 * step(0.02, m1.b)); if (ki > 0.0) { vec3 k = texture2D(tKies, wp / 1.7).rgb; diffuseColor.rgb = mix(diffuseColor.rgb, k / aKies * mix(vec3(0.17, 0.155, 0.13), vec3(0.25, 0.235, 0.205), n2.g), ki); nm *= 1.0 - ki; }
          float ro = smoothstep(0.24, 0.40, steep + (n2.g - 0.5) * 0.16 + (n3.g - 0.5) * 0.08); ro = max(ro, smoothstep(0.76, 0.9, n2.a) * smoothstep(0.12, 0.2, steep) * 0.8); ro *= 1.0 - ki;
          if (ro > 0.0) { vec2 rn; vec3 r = felsCol(vWP, N0, n1, dist, rn); diffuseColor.rgb = mix(diffuseColor.rgb, r, ro); vec3 tg = abs(N0.x) > abs(N0.z) ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); gN = normalize(N0 + (tg * rn.x + vec3(0.0, 1.0, 0.0) * rn.y) * ro * 0.95); }
          gN = normalize(gN + vec3(nm.x, 0.0, -nm.y) * (1.0 - ro));`);
        rep(sh, 'fragmentShader', '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);');
        rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + F_VIS('dist') + '\nfloat ao = mix(1.0, 0.62, fo) * mix(0.86, 1.0, m2.a); reflectedLight.indirectDiffuse *= ao;');
      }, 'land');
      let camRef = null;
      const tiles = [];
      { const T = 56, nT = 8, base = NX * NZ, sk = new Int32Array(NX * NZ).fill(-1), pos = [], nor = []; let nx = base;
        const P = new Float32Array(NX * NZ * 3); for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) { const o = j * NX + i; P[o * 3] = X0 + i * CELL; P[o * 3 + 1] = hF[o]; P[o * 3 + 2] = Z0 + j * CELL; }
        for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) if (i % T === 0 || j % T === 0) { const o = j * NX + i, ed = i === 0 || j === 0 || i === NX - 1 || j === NZ - 1; sk[o] = nx++; pos.push(P[o * 3], P[o * 3 + 1] - (ed ? 26 : 3), P[o * 3 + 2]); nor.push(nrmF[o * 3], nrmF[o * 3 + 1], nrmF[o * 3 + 2]); }
        // Normalen nach dem Einebnen neu
        for (let j = 1; j < NZ - 1; j++) for (let i = 1; i < NX - 1; i++) { const o = j * NX + i, x = (hF[o - 1] - hF[o + 1]) / (2 * CELL), z = (hF[o - NX] - hF[o + NX]) / (2 * CELL), n = Math.hypot(x, 1, z); nrmF[o * 3] = x / n; nrmF[o * 3 + 1] = 1 / n; nrmF[o * 3 + 2] = z / n; }
        const pa = new Float32Array(nx * 3), na = new Int8Array(nx * 3); pa.set(P); pa.set(pos, base * 3); for (let k = 0; k < base * 3; k++) na[k] = nrmF[k] * 127; for (let k = 0; k < nor.length; k++) na[base * 3 + k] = nor[k] * 127;
        const aP = new THREE.BufferAttribute(pa, 3), aN = new THREE.BufferAttribute(na, 3, true);
        for (let tj = 0; tj < nT; tj++) for (let ti = 0; ti < nT; ti++) {
          const i0 = ti * T, j0 = tj * T; let mn = 1e9, mx = -1e9, hasRoad = false; for (let j = j0; j <= j0 + T; j++) for (let i = i0; i <= i0 + T; i++) { const o = j * NX + i; mn = Math.min(mn, hF[o]); mx = Math.max(mx, hF[o]); if (dF[o] < 6) hasRoad = true; }
          const c = new THREE.Vector3(X0 + (i0 + T / 2) * CELL, (mn + mx) / 2, Z0 + (j0 + T / 2) * CELL), sph = new THREE.Sphere(c, Math.hypot(T / 2 * CELL, T / 2 * CELL, (mx - mn) / 2 + 3));
          const lods = [1, 2, 4, 8].map(st => { const ix = []; for (let j = j0; j < j0 + T; j += st) for (let i = i0; i < i0 + T; i += st) { const a = j * NX + i, b = a + st, d = a + st * NX, e = d + st; ix.push(a, d, e, a, e, b); } const edge = (a, b, f) => { const x = sk[a], y = sk[b]; if (f) ix.push(a, x, y, a, y, b); else ix.push(a, y, x, a, b, y); }; for (let k = 0; k < T; k += st) { edge(j0 * NX + i0 + k, j0 * NX + i0 + k + st, false); edge((j0 + T) * NX + i0 + k, (j0 + T) * NX + i0 + k + st, true); edge((j0 + k) * NX + i0, (j0 + k + st) * NX + i0, true); edge((j0 + k) * NX + i0 + T, (j0 + k + st) * NX + i0 + T, false); }
            const g = new THREE.BufferGeometry(); g.setAttribute('position', aP); g.setAttribute('normal', aN); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); g.boundingSphere = sph; return g; });
          const m = new THREE.Mesh(lods[1], landMat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.userData = { lods, c, hasRoad }; m.onBeforeRender = (r, s, cam) => { camRef = cam; }; world.add(m); tiles.push(m);
        } }
      progress(0.66, 'Asphalt wird gelegt'); await tick();

      // =================================================================
      // 9. STRASSEN: Fotobelag, Markierung, Flicken, Rissbänder
      // =================================================================
      // Flickenbild: R Rissbänder aus Bitumen, G Flickstellen, B feine Risse. Eine Kachel = 8,4 m × 33,6 m
      const tCrack = (() => { const w = 512, h = 2048, q = makeNoise(91).rnd, wrap = (c, fn) => [0, -h, h].forEach(o => { c.save(); c.translate(0, o); fn(); c.restore(); });
        const lay = [0, 1, 2].map(k => canvas2d(w, h, c => { c.fillStyle = '#000'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.fillStyle = '#fff'; c.lineJoin = c.lineCap = 'round';
          if (k === 0) for (let n = 0; n < 5; n++) { let x = w * (0.08 + q() * 0.84), y = q() * h; const pts = [[x, y]], L = 9 + Math.floor(q() * 26), lat = q() < 0.35; for (let j = 0; j < L; j++) { x += lat ? 14 + q() * 12 : (q() - 0.5) * 15; y += lat ? (q() - 0.5) * 12 : 13 + q() * 14; pts.push([x, y]); } wrap(c, () => { c.lineWidth = 2.6 + q() * 1.2; c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length - 1; i++) c.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) / 2, (pts[i][1] + pts[i + 1][1]) / 2); c.stroke(); }); }
          if (k === 1) for (let n = 0; n < 4; n++) { const x = w * [0.06, 0.52, 0.3, 0.55][n], y = q() * h, W = w * (0.2 + q() * 0.22), H = 90 + q() * 340; wrap(c, () => c.fillRect(x, y, W, H)); }
          if (k === 2) for (let n = 0; n < 60; n++) { let x = q() * w, y = q() * h; c.globalAlpha = 0.4 + q() * 0.6; c.lineWidth = 0.8 + q(); c.beginPath(); c.moveTo(x, y); const lt = q() < 0.3; for (let j = 0; j < 14; j++) { x += lt ? 7 + q() * 9 : (q() - 0.5) * 11; y += lt ? (q() - 0.5) * 9 : 7 + q() * 11; c.lineTo(x, y); } c.stroke(); } }).getContext('2d').getImageData(0, 0, w, h).data);
        const d = new Uint8Array(w * h * 4); for (let k = 0; k < w * h; k++) { d[k * 4] = lay[0][k * 4]; d[k * 4 + 1] = lay[1][k * 4]; d[k * 4 + 2] = lay[2][k * 4]; d[k * 4 + 3] = 255; } const t = mapTex(d, w); t.image.height = h; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; })();
      const tAsph = tex('asphalt', { an: 8 }), tAsphN = tex('asphalt_n', { raw: true, an: 4 });
      const roadU = { tAsph: { value: tAsph }, tAsphN: { value: tAsphN }, tKies2: { value: tKies }, tCrack: { value: tCrack }, aAsph: { value: AVG.asphalt } };
      const roadMat = patch(new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, envMapIntensity: 0.75, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), sh => {
        Object.assign(sh.uniforms, U, roadU); V_WP(sh); rep(sh, 'vertexShader', '#include <common>', '#include <common>\nattribute vec4 aR; attribute vec3 aQ; varying vec4 vR; varying vec3 vQ;'); rep(sh, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvR = aR; vQ = aQ;');
        rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nvarying vec4 vR; varying vec3 vQ; varying vec3 vWP, vWN; uniform sampler2D tAsph, tAsphN, tKies2, tCrack; uniform vec3 aAsph;' + G_MAP + '\nfloat rGloss; vec2 rNm;');
        rep(sh, 'fragmentShader', '#include <map_fragment>', `
          float dist = length(vViewPosition), lat = vR.x, al = vR.y, hw = vQ.x; vec2 wp = vWP.xz; vec4 n1 = texture2D(tNoise, wp / 61.0), n2 = texture2D(tNoise, vec2(lat / 9.0, al / 47.0)), n3 = texture2D(tNoise, wp / 3.1);
          vec3 t = texture2D(tAsph, wp / 2.4).rgb / aAsph, k = texture2D(tKies2, wp / 0.62).rgb; float g = dot(k, vec3(0.34)) / 0.30;             // Korn: Splitt im Belag
          float nearF = 1.0 - smoothstep(6.0, 34.0, dist); vec3 col = vec3(0.104, 0.101, 0.098) * mix(1.0, g, 0.42 * nearF + 0.1) * mix(vec3(1.0), vec3(dot(t, vec3(0.34))), 0.7); col *= 0.80 + 0.36 * n1.r + 0.14 * (n3.g - 0.5);
          rGloss = 0.0; rNm = (texture2D(tAsphN, wp / 2.4).xy * 2.0 - 1.0) * nearF * 0.8 + vec2(dFdx(g), dFdy(g)) * 0.0;
          float sp = exp(-pow((abs(abs(lat) - hw * 0.48) - 0.78) / 0.34, 2.0)); col *= 1.0 - 0.17 * sp * (0.5 + n2.g); rGloss += sp * 0.07;                       // Fahrspuren, glatter gefahren
          col *= 1.0 - 0.10 * exp(-pow((abs(lat) - hw * 0.48) / 0.3, 2.0));                                                                            // Ölspur in der Spurmitte
          vec4 cr = texture2D(tCrack, vec2(lat / 8.4 + 0.5, al / 33.6)); float seg = smoothstep(0.42, 0.54, n1.g + vQ.y * 0.06), bi = cr.r * seg; float fl = cr.g * step(0.52, texture2D(tNoise, vec2(al / 910.0, 0.37)).g);
          col *= mix(1.0, 0.72 + 0.2 * n3.g, fl); col = mix(col, vec3(0.030), bi * 0.82); rGloss += bi * 0.42; col *= 1.0 - 0.45 * cr.b * nearF * (0.3 + 0.7 * n1.r) * (1.0 - fl);
          // Markierung
          float aa = fwidth(lat) * 0.8 + 0.004, ay = fwidth(al) * 0.8 + 0.01, e = abs(lat), wear = smoothstep(0.16, 0.42, n3.g * 0.55 + n2.g * 0.45 + 0.09), ln = 0.0;
          ln = max(ln, vQ.y * (1.0 - smoothstep(0.075 - aa, 0.075 + aa, abs(e - hw + 0.36))));
          float cl = 1.0 - smoothstep(0.065 - aa, 0.065 + aa, e), dl = vR.z > 0.5 && vR.z < 1.5 ? mod(al, 9.0) - 1.5 : 0.0, ds = vR.z > 2.5 ? mod(al, 6.0) - 1.5 : 0.0; cl *= vR.z < 0.5 ? 0.0 : (1.0 - smoothstep(1.5 - ay, 1.5 + ay, abs(dl))) * (1.0 - smoothstep(1.5 - ay, 1.5 + ay, abs(ds))); ln = max(ln, cl) * vR.w * wear * (1.0 - bi * 0.8);
          col = mix(col, vec3(0.60, 0.60, 0.575) * (0.86 + 0.14 * g), ln * 0.94); rGloss += ln * 0.12;
          // Strassenrand: Staub und Kies
          float ed = smoothstep(0.75, 0.0, hw - e + (n3.g - 0.5) * 0.9); col = mix(col, vec3(0.175, 0.16, 0.135) * (0.7 + 0.3 * g), ed * 0.55 * vQ.y);
          diffuseColor.rgb = col;`);
        rep(sh, 'fragmentShader', '#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - rGloss, 0.34, 1.0);');
        rep(sh, 'fragmentShader', '#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(rNm.x, 0.0, -rNm.y, 0.0)).xyz);');
        rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + F_VIS('dist') + '\nreflectedLight.indirectDiffuse *= mix(vec3(1.0), vec3(0.52, 0.47, 0.42), vQ.z); reflectedLight.indirectSpecular *= 1.0 - 0.6 * vQ.z;');
      }, 'road');
      const roadMeshes = [];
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
          const m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; m.renderOrder = -1; world.add(m); roadMeshes.push(m);
        }
      });
      // Trainingsplatz: gleicher Belag
      { const w = LOT.x1 - LOT.x0, d = LOT.z1 - LOT.z0, g = new THREE.PlaneGeometry(w, d); g.rotateX(-PI / 2); g.translate((LOT.x0 + LOT.x1) / 2, 0.02, (LOT.z0 + LOT.z1) / 2); const n = g.attributes.position.count, aR = [], aQ = []; for (let i = 0; i < n; i++) { const x = g.attributes.position.getX(i), z = g.attributes.position.getZ(i); aR.push(x, z, 0, 0); aQ.push(400, 0, 0); } g.setAttribute('aR', new THREE.Float32BufferAttribute(aR, 4)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(aQ, 3)); const m = new THREE.Mesh(g, roadMat); m.receiveShadow = true; m.renderOrder = -1; world.add(m); }

      // Leitplanken stehen, wo es talseitig abfällt
      const pass = roads[0], rail = [[], []];
      pass.pts.forEach((p, i) => [-1, 1].forEach((sg, k) => { const off = pass.w / 2 + 6, th = terrainH(p.x - p.tz * off * sg, p.z + p.tx * off * sg), th2 = terrainH(p.x - p.tz * 13 * sg, p.z + p.tx * 13 * sg), cv = (i >= trk.tunnel.i0 - 1 && i <= trk.tunnel.i1 + 1) || (i >= trk.gallery.i0 - 1 && i <= trk.gallery.i1 + 1), pk = parking.some(q => Math.hypot(q.x - p.x, q.z - p.z) < q.r + 4); rail[k][i] = !cv && !pk && i > 40 && i < pass.pts.length - 40 && (th < p.h - 0.55 && th2 < p.h - 2.6); }));
      rail.forEach(a => { for (let i = 0; i < a.length; i++) if (!a[i]) { let j = i; while (j < a.length && !a[j]) j++; if (j - i < 14 && i > 0 && j < a.length && !(i <= trk.tunnel.i1 && j >= trk.tunnel.i0) && !(i <= trk.gallery.i1 && j >= trk.gallery.i0)) for (let k = i; k < j; k++) a[k] = true; i = j; } for (let i = 0; i < a.length; i++) if (a[i]) { let j = i; while (j < a.length && a[j]) j++; if (j - i < 16) for (let k = i; k < j; k++) a[k] = false; i = j; } });

      // =================================================================
      // 10. STRASSENBILD IM DORF: Trottoir, Randstein, Laternen, Zebrastreifen
      // =================================================================
      progress(0.72, 'Dorf wird möbliert');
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
      { const pos = [], col = [], ind = [], cc = new THREE.Color(); decals.forEach(([x, z, p, a, b, c]) => { const o = pos.length / 3; cc.set(c); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([u, v]) => { pos.push(x + p.tx * a / 2 * u - p.tz * b / 2 * v, 0.055, z + p.tz * a / 2 * u + p.tx * b / 2 * v); col.push(cc.r, cc.g, cc.b); }); ind.push(o, o + 2, o + 1, o, o + 3, o + 2); });
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(ind); g.computeVertexNormals();
        const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), sh => { Object.assign(sh.uniforms, U); V_WP(sh); rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nvarying vec3 vWP, vWN;' + G_MAP); rep(sh, 'fragmentShader', '#include <color_fragment>', '#include <color_fragment>\nfloat dist = length(vViewPosition); vec4 q3 = texture2D(tNoise, vWP.xz / 2.7), q1 = texture2D(tNoise, vWP.xz / 0.7); if (q3.g * 0.6 + q1.b * 0.4 < 0.33) discard; diffuseColor.rgb *= 0.62 + 0.4 * q3.r;'); rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + F_VIS('dist')); }, 'decal')); m.receiveShadow = true; world.add(m); }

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
      const dress = window.RideTrack.dress({ THREE, trk, world, terrainH, natH, N, B, L, landMat, conMat, wireMat, treeHash, hkey, rail, nearRoad, SIGN, asphalt: tAsph });
      await tick();

      // =================================================================
      // 11. TEXTUR-STAPEL UND BAUSATZ-MATERIAL
      // =================================================================
      progress(0.8, 'Fassaden werden gestrichen');
      const LS = 1024, NS = 512, NL = 12, stack = new Uint8Array(LS * LS * 4 * NL), stackN = new Uint8Array(NS * NS * 4 * NL);
      { const put = (k, d) => stack.set(d, k * LS * LS * 4);
        // Verputz und Asphalt auf neutrale Helligkeit bringen: Farbe kommt vom Bauteil
        const neutral = (img, lift, keep) => { const d = pixels(img, LS, LS).data; let m = 0; for (let k = 0; k < d.length; k += 64) m += d[k] + d[k + 1] + d[k + 2]; m /= d.length / 64 * 3; for (let k = 0; k < d.length; k += 4) { const l = (d[k] + d[k + 1] + d[k + 2]) / 3; for (let j = 0; j < 3; j++) d[k + j] = clamp(lift * (1 + ((lerp(l, d[k + j], keep)) / m - 1) * 0.62), 0, 255); d[k + 3] = 255; } return d; };
        const flipD = d => { const o = new Uint8ClampedArray(d.length), w = LS * 4; for (let y = 0; y < LS; y++) o.set(d.subarray(y * w, y * w + w), (LS - 1 - y) * w); return o; }, photo = (img, sy = 0, f = 1) => { const d = pixels(img, LS, LS, 0, sy, img.width, img.height - sy).data; if (f !== 1) for (let k = 0; k < d.length; k++) if (k % 4 < 3) d[k] = Math.min(255, d[k] * f); return d; };
        const winData = (() => { const c = canvas2d(LS, LS, g => paintWindows(g, WIN)), m = canvas2d(LS, LS, g => paintGlass(g, WIN)), d = c.getContext('2d').getImageData(0, 0, LS, LS).data, q = m.getContext('2d').getImageData(0, 0, LS, LS).data; for (let k = 0; k < LS * LS; k++) d[k * 4 + 3] = 255 - q[k * 4]; return d; })();
        const signD = canvas2d(LS, LS, g => paintSigns(g)).getContext('2d').getImageData(0, 0, LS, LS).data;
        [neutral(IMG.verputz, 232, 0.25), photo(IMG.holz, 0, 1.12), photo(IMG.ziegel), photo(IMG.schiefer, 90), neutral(IMG.beton, 176, 0.35), photo(IMG.mauer, 0, 1.15), new Uint8ClampedArray(LS * LS * 4).fill(255), winData, signD, neutral(IMG.asphalt, 118, 0.2), photo(IMG.rinde, 0, 1.55), neutral(IMG.fels, 138, 0.3)].forEach((d, k) => put(k, flipD(d)));
        const flat = new Uint8ClampedArray(NS * NS * 4); for (let k = 0; k < flat.length; k += 4) { flat[k] = flat[k + 1] = 128; flat[k + 2] = flat[k + 3] = 255; } for (let k = 0; k < NL; k++) stackN.set(flat, k * NS * NS * 4);
        [[0, 'verputz_n'], [1, 'holz_n'], [2, 'ziegel_n'], [3, 'schiefer_n'], [4, 'beton_n'], [5, 'mauer_n'], [9, 'asphalt_n'], [11, 'fels_n']].forEach(([k, n]) => { const sy = k === 3 ? 90 : 0, d = pixels(IMG[n], NS, NS, 0, sy, IMG[n].width, IMG[n].height - sy).data, o = new Uint8Array(d.length), w = NS * 4; for (let y = 0; y < NS; y++) o.set(d.subarray(y * w, y * w + w), (NS - 1 - y) * w); stackN.set(o, k * NS * NS * 4); }); }
      const arr = (d, s, srgb) => { const t = new THREE.DataArrayTexture(d, s, s, NL); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; };
      const statU = { tArr: { value: arr(stack, LS, true) }, tArrN: { value: arr(stackN, NS, false) } };
      const statMat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }), sh => {
        Object.assign(sh.uniforms, U, statU); V_WP(sh); rep(sh, 'vertexShader', '#include <common>', '#include <common>\nattribute vec4 aCol, aMat; varying vec2 vTu; varying vec3 vTc, vTm; flat varying float vTl;'); rep(sh, 'vertexShader', '#include <begin_vertex>', '#include <begin_vertex>\nvTu = uv; vTc = aCol.rgb; vTl = floor(aCol.a * 255.0 + 0.5); vTm = aMat.xyz;');
        rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nprecision highp sampler2DArray; uniform sampler2DArray tArr, tArrN; varying vec2 vTu; varying vec3 vTc, vTm, vWP, vWN; flat varying float vTl;' + G_MAP);
        rep(sh, 'fragmentShader', '#include <map_fragment>', 'float dist = length(vViewPosition); vec4 tx = texture(tArr, vec3(vTu, vTl)); vec4 gn = texture2D(tNoise, vec2(vWP.x + vWP.z, vWP.y) / 7.3); diffuseColor.rgb = tx.rgb * vTc * (0.90 + 0.16 * gn.r);');
        rep(sh, 'fragmentShader', '#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.05, vTm.x, tx.a);'); rep(sh, 'fragmentShader', '#include <metalnessmap_fragment>', 'float metalnessFactor = vTm.y;');
        rep(sh, 'fragmentShader', '#include <normal_fragment_maps>', `if (dist < 60.0) { vec3 mn = texture(tArrN, vec3(vTu, vTl)).xyz * 2.0 - 1.0; vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vTu), s1 = dFdy(vTu); vec3 q1p = cross(q1, normal), q0p = cross(normal, q0), T = q1p * s0.x + q0p * s1.x, Bt = q1p * s0.y + q0p * s1.y; float dt = max(dot(T, T), dot(Bt, Bt)); if (dt > 0.0) { float sc = inversesqrt(dt); normal = normalize(T * sc * mn.x + Bt * sc * mn.y + normal * mn.z); } }`);
        rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\n{ vec2 mu = mapUv(vWP.xz); float v = mix(1.0, texture2D(tM1, mu).g, step(0.0, mu.x) * step(mu.x, 1.0) * step(0.0, mu.y) * step(mu.y, 1.0)); reflectedLight.directDiffuse *= v; reflectedLight.directSpecular *= v; reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(0.10, 0.10, 0.10) * max(0.0, -(vec4(normal, 0.0) * viewMatrix).y); reflectedLight.indirectDiffuse *= vTm.z; reflectedLight.directDiffuse *= 0.4 + 0.6 * vTm.z; }');
      }, 'stat');
      const stat = B.finish(statMat);
      await tick();

      // =================================================================
      // 12. LAUB UND NADELN ZEICHNEN: nah, fern, Schatten, Gras
      // =================================================================
      progress(0.86, 'Wald wird gepflanzt');
      const NEAR = 46, G_AMB = 'vec3 ambF = mix(vec3(0.17, 0.18, 0.13), vec3(0.36, 0.43, 0.52), 0.5 + 0.5 * wN.y); reflectedLight.indirectDiffuse += ambF * diffuseColor.rgb;', G_IGN = 'float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }';
      const G_TINT = `vec3 tintOf(float ty, float t, float s) { vec3 c = ty < 1.5 ? mix(vec3(0.44, 0.58, 0.62), vec3(0.78, 0.84, 0.74), t) : ty < 3.5 ? mix(vec3(0.66, 0.76, 0.58), vec3(1.14, 1.06, 0.66), t) : ty < 4.5 ? mix(vec3(0.42, 0.55, 0.58), vec3(0.72, 0.78, 0.68), t) : mix(vec3(0.80, 0.88, 0.62), vec3(1.25, 1.15, 0.75), t); return c * (0.86 + 0.28 * s); }`;
      const vegArr = new Float32Array(veg), nVeg = veg.length / 8;
      const nearMatOf = (ty, depth) => { const m = depth ? new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }) : new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, vertexColors: true, alphaToCoverage: true }); return m; };
      const nearVert = `attribute vec4 iPos, iMis; uniform float uT; uniform vec3 uCam; varying vec2 vFu; varying vec3 vFc, vFn; varying float vFd, vVis; uniform sampler2D tM1; uniform vec4 uB;`;
      const foliageMat = patch(nearMatOf(0), sh => {
        Object.assign(sh.uniforms, U, { tFol: { value: tFol } });
        rep(sh, 'vertexShader', '#include <common>', '#include <common>\n' + nearVert + G_TINT);
        rep(sh, 'vertexShader', '#include <beginnormal_vertex>', 'float cY = cos(iMis.x), sY = sin(iMis.x); vec3 objectNormal = vec3(normal.x * cY + normal.z * sY, normal.y, -normal.x * sY + normal.z * cY); vFn = objectNormal;');
        rep(sh, 'vertexShader', '#include <begin_vertex>', `vec3 transformed = position * iPos.w; transformed = vec3(transformed.x * cY + transformed.z * sY, transformed.y, -transformed.x * sY + transformed.z * cY);
          float sw = max(transformed.y, 0.0) * 0.004 + length(transformed.xz) * 0.012; transformed.xz += vec2(sin(uT * 1.1 + iPos.x + transformed.y * 0.4), cos(uT * 0.9 + iPos.z + transformed.y * 0.5)) * sw; transformed.y += sin(uT * 2.3 + iPos.x * 2.0 + transformed.x * 2.0) * sw * 0.4;
          transformed += iPos.xyz; vFu = uv; vFc = tintOf(iMis.y, iMis.z, iMis.w); vFd = smoothstep(${(NEAR - 7).toFixed(1)}, ${NEAR.toFixed(1)}, distance(uCam.xz, iPos.xz) + iMis.w * 3.0); vVis = texture2D(tM1, (iPos.xz - uB.xy) * uB.zw).g;`);
        rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D tFol; varying vec2 vFu; varying vec3 vFc, vFn; varying float vFd, vVis; ' + G_IGN);
        rep(sh, 'fragmentShader', '#include <map_fragment>', 'vec4 tx = texture2D(tFol, vFu); if (ign(gl_FragCoord.xy) < vFd) discard; diffuseColor.rgb = tx.rgb * vFc; diffuseColor.a = clamp((tx.a - 0.36) / max(fwidth(tx.a), 0.0001) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.08) discard; vec3 wN = normalize(vFn);');
        rep(sh, 'fragmentShader', '#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); vec3 nonPerturbedNormal = normal;');
        rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vVis; ' + G_AMB);
      }, 'folN');
      const nearGeo = (g, cap) => { const q = new THREE.InstancedBufferGeometry(); q.index = g.index; ['position', 'normal', 'uv', 'color'].forEach(n => { if (g.attributes[n]) q.setAttribute(n, g.attributes[n]); }); const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage), b = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4).setUsage(THREE.DynamicDrawUsage); q.setAttribute('iPos', a); q.setAttribute('iMis', b); q.instanceCount = 0; return { q, a, b, cap, n: 0 }; };
      const nears = [0, 1, 2, 3, 5].map(ty => { const e = nearGeo(TY[ty].near, ty === 5 ? 60 : 44); e.ty = ty; e.mesh = new THREE.Mesh(e.q, foliageMat); e.mesh.frustumCulled = false; e.mesh.receiveShadow = false; world.add(e.mesh); return e; }), nearOf = []; nears.forEach(e => { nearOf[e.ty] = e; });
      // Fernbilder: Tafel dreht sich zur Kamera, Bildausschnitt je nach Blickwinkel
      const impVert = toC => `float ty = iMis.y; vec4 rc = uRc[int(ty + 0.5)]; vec2 sz = uSz[int(ty + 0.5)] * iPos.w; vec2 toC = ${toC}; vec3 Rg = vec3(toC.y, 0.0, -toC.x);
          float fr = floor(mod(atan(toC.y, toC.x) + iMis.x, 6.2831853) / 6.2831853 * rc.w + 0.5); fr = mod(fr, rc.w); vec3 transformed = iPos.xyz + Rg * position.x * sz.x + vec3(0.0, position.y * sz.y, 0.0); vFu = vec2((fr + clamp(position.x + 0.5, 0.004, 0.996)) * rc.z, mix(rc.y, rc.x, position.y));`;
      const impU = { tC: { value: tImpC }, tN: { value: tImpN }, uRc: { value: TY.map(T => new THREE.Vector4((T.y + 0.5) / IH, (T.y + T.h - 0.5) / IH, T.w / IW, T.n)) }, uSz: { value: TY.map(T => new THREE.Vector2(T.sw, T.sh)) } };
      const impHead = 'attribute vec4 iPos, iMis; uniform vec4 uRc[6]; uniform vec2 uSz[6]; uniform vec3 uCam; uniform vec2 uSunH; uniform sampler2D tM1; uniform vec4 uB; varying vec2 vFu; varying vec3 vFc, vRg, vFw; varying float vFd, vVis;';
      const farMat = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true }), sh => {
        Object.assign(sh.uniforms, U, impU); rep(sh, 'vertexShader', '#include <common>', '#include <common>\n' + impHead + G_TINT); rep(sh, 'vertexShader', '#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);');
        rep(sh, 'vertexShader', '#include <begin_vertex>', impVert('normalize(uCam.xz - iPos.xz)') + `vRg = Rg; vFw = vec3(toC.x, 0.0, toC.y); vFc = tintOf(ty, iMis.z, iMis.w); float dC = distance(uCam.xz, iPos.xz); bool cl = abs(ty - 4.0) < 0.5; vFd = cl ? 1.0 : smoothstep(${(NEAR - 7).toFixed(1)}, ${NEAR.toFixed(1)}, dC + iMis.w * 3.0); if (vFd <= 0.0) transformed = vec3(0.0, -9999.0, 0.0); vec2 mu = (iPos.xz - uB.xy) * uB.zw; vVis = cl ? 1.0 : texture2D(tM1, mu).g;`);
        rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D tC, tN; varying vec2 vFu; varying vec3 vFc, vRg, vFw; varying float vFd, vVis; ' + G_IGN);
        rep(sh, 'fragmentShader', '#include <map_fragment>', 'vec4 tx = texture2D(tC, vFu, -0.5); if (ign(gl_FragCoord.xy) >= vFd) discard; diffuseColor.rgb = tx.rgb * vFc; diffuseColor.a = clamp((tx.a - 0.32) / max(fwidth(tx.a), 0.0001) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.08) discard; vec3 nt = texture2D(tN, vFu).xyz * 2.0 - 1.0; vec3 wN = normalize(vRg * nt.x + vec3(0.0, nt.y, 0.0) + vFw * nt.z);');
        rep(sh, 'fragmentShader', '#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(wN, 0.0)).xyz); vec3 nonPerturbedNormal = normal;');
        rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vVis; ' + G_AMB);
        rep(sh, 'fragmentShader', '#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(0.92, 1.0, 1.12), 1.0 - exp(-vFogDepth / 8200.0));');
      }, 'folF');
      const quadG = () => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };
      const farMesh = (list) => { const n = list.length / 8, g = quadG(), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) { a[k * 4 + j] = list[k * 8 + j]; b[k * 4 + j] = list[k * 8 + 4 + j]; } g.setAttribute('iPos', new THREE.InstancedBufferAttribute(a, 4)); g.setAttribute('iMis', new THREE.InstancedBufferAttribute(b, 4)); g.instanceCount = n; const m = new THREE.Mesh(g, farMat); m.frustumCulled = false; world.add(m); return m; };
      // Wald auf den Hängen ringsum: Baumgruppen
      const hills = []; { const ny = (x, z) => { const e = 16, a = (farH(x - e, z) - farH(x + e, z)) / (2 * e), b = (farH(x, z - e) - farH(x, z + e)) / (2 * e); return 1 / Math.hypot(a, 1, b); };
        for (let k = 0; k < 60000 && hills.length < 6200 * 8; k++) { const r = 540 + 1900 * Math.pow(R(), 1.35), a = R() * PI * 2, x = Math.cos(a) * r, z = 90 + Math.sin(a) * r; if (x > X0 - 8 && x < X1 + 8 && z > Z0 - 8 && z < Z1 + 8) continue; const h = farH(x, z), f = noiseAt(x / 1500, z / 1500, 0) + (noiseAt(x / 400, z / 400, 1) - 0.5) * 0.5; if (h < 6 + 26 * f && R() > 0.1) continue; if (h > 560 + 240 * f || f < 0.36 || ny(x, z) < 0.6) continue; hills.push(x, h - 1.5, z, rr(0.75, 1.15), R() * 6.28, 4, R(), R()); } }
      const farAll = farMesh(Array.from(vegArr).concat(hills));
      // Schatten der nahen Bäume: ein einziges Bild je Baum, zur Sonne gedreht
      const shadow = nearGeo(quadG(), 150);
      { const none = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, fog: false }); none.onBeforeCompile = sh => { sh.vertexShader = 'void main(){ gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }'; }; none.customProgramCacheKey = () => 'leer';
        const dm = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), sh => { Object.assign(sh.uniforms, U, impU); rep(sh, 'vertexShader', '#include <common>', '#include <common>\n' + impHead); rep(sh, 'vertexShader', '#include <begin_vertex>', impVert('uSunH')); rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D tC; varying vec2 vFu;'); rep(sh, 'fragmentShader', '#include <map_fragment>', 'if (texture2D(tC, vFu).a < 0.4) discard;'); }, 'folS');
        const m = new THREE.Mesh(shadow.q, none); m.customDepthMaterial = dm; m.castShadow = true; m.frustumCulled = false; world.add(m); shadow.mesh = m; }
      // Gras: Büschel im Umkreis der Kamera, Höhe und Farbe kommen aus den Karten
      const GS = 46, GN = 13500; let grass;
      { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const o = new Float32Array(GN * 4); const nG = Math.ceil(Math.sqrt(GN)); for (let k = 0; k < GN; k++) { o[k * 4] = ((k % nG) + R()) / nG * GS; o[k * 4 + 1] = (Math.floor(k / nG) + R()) / nG * GS; o[k * 4 + 2] = R(); o[k * 4 + 3] = R(); } g.setAttribute('iO', new THREE.InstancedBufferAttribute(o, 4)); g.instanceCount = GN;
        const m = patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, alphaToCoverage: true }), sh => {
          Object.assign(sh.uniforms, U, { tFol: { value: tFol } });
          rep(sh, 'vertexShader', '#include <common>', `#include <common>\nattribute vec4 iO; uniform float uT; uniform sampler2D tH; varying vec2 vFu; varying vec3 vFc, vWP, vWN; varying float vHt; ${G_MAP}${G_GREEN}
            float gS; float gh(vec2 p) { vec2 f = clamp((p - uB.xy) / ${CELL.toFixed(2)}, vec2(0.0), vec2(${(NX - 1.01).toFixed(2)})); ivec2 i = ivec2(f); vec2 u = f - vec2(i); float a = texelFetch(tH, i, 0).r, b = texelFetch(tH, i + ivec2(1, 0), 0).r, c = texelFetch(tH, i + ivec2(0, 1), 0).r, d = texelFetch(tH, i + ivec2(1, 1), 0).r; gS = length(vec2(b - a, c - a)) / 2.5; return u.x > u.y ? a + (b - a) * u.x + (d - b) * u.y : a + (c - a) * u.y + (d - c) * u.x; }`);
          rep(sh, 'vertexShader', '#include <begin_vertex>', `vec2 gp = mod(iO.xy - uCam.xz, ${GS.toFixed(1)}) + uCam.xz - ${(GS / 2).toFixed(1)}; vec2 mu = mapUv(gp); vec4 q1 = texture2D(tM1, mu), q2 = texture2D(tM2, mu), n1 = texture2D(tNoise, gp / 167.0), n2 = texture2D(tNoise, gp / 37.0);
            float dG = distance(gp, uCam.xz), hgt = q1.a * (0.55 + 0.9 * iO.z) * (0.65 + 0.7 * n2.g) * (1.0 - smoothstep(0.35, 0.7, q2.r)); hgt *= 1.0 - smoothstep(${(GS / 2 - 11).toFixed(1)}, ${(GS / 2 - 1).toFixed(1)}, dG); hgt *= step(0.06, q1.a); float gy = gh(gp); hgt *= 1.0 - smoothstep(0.62, 0.95, gS + (n2.g - 0.5) * 0.3);
            float a0 = iO.w * 6.2831853, H = hgt * 0.78, W = (0.42 + 0.5 * iO.z) * smoothstep(0.03, 0.42, hgt) * (0.8 + hgt * 0.5); vec3 transformed = vec3(cos(a0) * position.x * W, position.y * H, sin(a0) * position.x * W); float ws = position.y * H * 0.32; transformed.xz += vec2(sin(uT * 1.9 + gp.x * 0.35 + gp.y * 0.2), cos(uT * 1.6 + gp.y * 0.4)) * ws + vec2(iO.z - 0.5, iO.w - 0.5) * position.y * H * 0.5;
            transformed += vec3(gp.x, gy - 0.03, gp.y); if (hgt < 0.03) transformed = vec3(0.0, -9999.0, 0.0); float c0 = floor(iO.w * 4.99); vFu = vec2((1536.0 + mod(c0, 2.0) * 256.0 + 3.0 + (position.x + 0.5) * 250.0) / ${FW}.0, (512.0 + floor(c0 / 2.0) * 170.0 + mix(162.0, 3.0, position.y)) / ${FH}.0); vFc = meadow(gp, q2, n1, n2) * (0.8 + 0.5 * iO.z); vHt = position.y; vWN = vec3(0.0, 1.0, 0.0);`);
          rep(sh, 'vertexShader', '#include <fog_vertex>', '#include <fog_vertex>\nvWP = transformed;');
          rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D tFol; varying vec2 vFu; varying vec3 vFc, vWP, vWN; varying float vHt;' + G_MAP);
          rep(sh, 'fragmentShader', '#include <map_fragment>', 'vec4 tx = texture2D(tFol, vFu); float dist = length(vViewPosition); diffuseColor.a = clamp((tx.a - 0.36) / max(fwidth(tx.a), 0.0001) + 0.5, 0.0, 1.0); if (diffuseColor.a < 0.08) discard; float l = mix(1.0, dot(tx.rgb, vec3(0.34)) / 0.105, 0.7); diffuseColor.rgb = mix(vFc * l, tx.rgb * 0.8, 0.16) * mix(0.60, 1.28, vHt); vec3 wN = vec3(0.0, 1.0, 0.0);');
          rep(sh, 'fragmentShader', '#include <normal_fragment_begin>', 'vec3 normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vec3 nonPerturbedNormal = normal;');
          rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + F_VIS('dist') + G_AMB);
        }, 'gras'); grass = new THREE.Mesh(g, m); grass.frustumCulled = false; grass.receiveShadow = true; world.add(grass); }
      await tick();

      // =================================================================
      // 13. ALPENKRANZ UND HIMMEL
      // =================================================================
      progress(0.92, 'Berge am Horizont');
      const tBergN = tex('berge_n', { raw: true, an: 8 }); tBergN.wrapS = tBergN.wrapT = THREE.ClampToEdgeWrapping;
      const bergMat = patch(new THREE.MeshLambertMaterial(), sh => {
        Object.assign(sh.uniforms, U, landU, { tBergN: { value: tBergN } }); V_WP(sh); rep(sh, 'fragmentShader', '#include <common>', '#include <common>\nuniform sampler2D tBergN;' + LAND);
        rep(sh, 'fragmentShader', '#include <map_fragment>', `
          float dist = length(vViewPosition); vec2 wp = vWP.xz, bu = (wp - vec2(0.0, 90.0)) / ${BS}.0 + 0.5; vec3 bn = texture2D(tBergN, vec2(bu.x, 1.0 - bu.y)).xyz; vec2 bxz = (bn.xy * 2.0 - 1.0) * 1.12; vec3 N0 = normalize(vec3(bxz.x, sqrt(max(0.06, 1.0 - dot(bxz, bxz))), bxz.y));
          vec4 n1 = texture2D(tNoise, wp / 1500.0), n4 = texture2D(tNoise, wp / 400.0), n2 = texture2D(tNoise, wp / 167.0), n5 = texture2D(tNoise, wp / 61.0); float f = n1.r + (n4.g - 0.5) * 0.5, steep = 1.0 - N0.y;
          vec4 fk = vec4(0.0, clamp((vWP.y - 60.0) / 700.0, 0.0, 0.9), 0.5, 1.0); vec3 g = meadow(wp, fk, n2, n5) * (0.6 + 0.4 * lum3(texture2D(tAlp, wp / 31.0).rgb, aAlp, 0.28)); g = mix(g, vec3(0.150, 0.145, 0.088) * (0.7 + 0.6 * n5.r), smoothstep(520.0, 900.0, vWP.y + n4.r * 200.0));
          float wal = smoothstep(0.34, 0.40, f) * smoothstep(8.0, 34.0, vWP.y - 26.0 * f) * (1.0 - smoothstep(-60.0, 40.0, vWP.y - 560.0 - 240.0 * f - 120.0 * (n5.g - 0.5))); g = mix(g, mix(vec3(0.022, 0.034, 0.020), vec3(0.050, 0.064, 0.032), n5.g), wal);
          float ro = smoothstep(0.30, 0.46, steep + (n5.g - 0.5) * 0.20 + smoothstep(700.0, 1500.0, vWP.y) * 0.16) * (1.0 - wal * 0.75); vec2 rn; vec3 r = felsCol(vWP * 0.22, N0, n2, 200.0, rn) * vec3(0.92, 0.94, 1.0); g = mix(g, r, ro);
          float sn = smoothstep(1180.0, 1560.0, vWP.y + (n4.g - 0.5) * 420.0) * smoothstep(0.46, 0.26, steep + (n5.g - 0.5) * 0.15); g = mix(g, vec3(0.80, 0.83, 0.88), sn); diffuseColor.rgb = g; gN = normalize(N0 + vec3(rn.x, rn.y * 0.6, rn.x) * 0.28 * ro);`);
        rep(sh, 'fragmentShader', '#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);');
        rep(sh, 'fragmentShader', '#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse += mix(vec3(0.15, 0.16, 0.13), vec3(0.34, 0.41, 0.52), 0.5 + 0.5 * gN.y) * diffuseColor.rgb;');
        rep(sh, 'fragmentShader', '#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor * vec3(0.92, 1.0, 1.12), 1.0 - exp(-vFogDepth / 8200.0));');
      }, 'berg');
      { const NA = 560, NR = 36, SEC = 10, mx = 0, mz = (Z0 + Z1) / 2, hx = SX / 2, hz = SZ / 2, P = new Float32Array((NA + 1) * (NR + 1) * 3), at = [];
        for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++) { const a = i / NA * PI * 2, c = Math.cos(a), s = Math.sin(a), rq = Math.min(hx / Math.max(1e-6, Math.abs(c)), hz / Math.max(1e-6, Math.abs(s))), t = j / NR, rc = lerp(790, 6900, Math.pow(t, 1.75)), r = j === 0 ? rq - 1.5 : lerp(rq + (rc - 790) * 0.9, Math.max(rc, rq + 6), sstep(0, 0.16, t)), x = (X0 + X1) / 2 + c * r, z = mz + s * r, o = (j * (NA + 1) + i) * 3; P[o] = x; P[o + 1] = j === 0 ? terrainH(x, z) - 0.25 : farH(x, z); P[o + 2] = z; }
        const ap = new THREE.BufferAttribute(P, 3), an = new THREE.BufferAttribute(new Int8Array(P.length).map((v, k) => k % 3 === 1 ? 127 : 0), 3, true);
        for (let q = 0; q < SEC; q++) { const ix = [], bs = new THREE.Box3(), v = new THREE.Vector3(), n = NA / SEC; for (let j = 0; j < NR; j++) for (let i = q * n; i < (q + 1) * n; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; ix.push(a, b, d, a, d, c); [a, d].forEach(k => bs.expandByPoint(v.fromArray(P, k * 3))); } const g = new THREE.BufferGeometry(); g.setAttribute('position', ap); g.setAttribute('normal', an); g.setIndex(new THREE.BufferAttribute(new Uint32Array(ix), 1)); g.boundingSphere = bs.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, bergMat); bergMat.side = THREE.DoubleSide; m.matrixAutoUpdate = false; world.add(m); } }
      // Himmel: Foto (obere Halbkugel), Sonne überstrahlt; wird nach allem Festen gezeichnet
      const tSky = tex('himmel'); tSky.generateMipmaps = false; tSky.minFilter = THREE.LinearFilter; tSky.wrapT = THREE.ClampToEdgeWrapping;
      const azS = Math.atan2(sunDir.z, sunDir.x) / (2 * PI), sky = new THREE.Mesh(new THREE.SphereGeometry(5200, 32, 16), new THREE.ShaderMaterial({
        side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: sunDir }, t: { value: tSky }, off: { value: 0.594 - azS } },
        vertexShader: 'varying vec3 vD; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vD = w.xyz - cameraPosition; vec4 p = projectionMatrix * viewMatrix * w; gl_Position = p.xyww; }',
        fragmentShader: `varying vec3 vD; uniform vec3 sun; uniform sampler2D t; uniform float off;
          void main(){ vec3 d = normalize(vD); float el = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, u = fract(atan(d.z, d.x) / 6.2831853 + off);
            vec3 c = texture2D(t, vec2(u, clamp(el, 0.004, 0.998))).rgb; float l = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(vec3(l), c, 0.86); c = c * 1.75 + c * c * 1.1;
            vec3 hz = vec3(0.66, 0.74, 0.82); c = mix(hz, c, smoothstep(-0.01, 0.13, el) * 0.88 + 0.12 * step(0.0, el)); c = mix(c, vec3(0.30, 0.31, 0.27), smoothstep(0.0, -0.25, el));
            float sd = max(dot(d, sun), 0.0); c += vec3(1.0, 0.93, 0.80) * (smoothstep(0.99982, 0.99994, sd) * 26.0 + pow(sd, 900.0) * 1.6 + pow(sd, 60.0) * 0.28 + pow(sd, 9.0) * 0.10); gl_FragColor = vec4(c, 1.0); }` }));
      sky.frustumCulled = false; sky.renderOrder = 50; world.add(sky);
      await tick();

      // =================================================================
      // 14. ABFRAGEN FÜR PHYSIK, KAMERA, KARTE
      // =================================================================
      progress(0.97, 'Fertig');
      const rampH = window.RideTrack.rampH;
      const ground = (x, z) => {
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
      const hitObstacle = (x, z) => {
        if (inCollider(x, z)) return true;
        const a = treeHash.get(hkey(Math.floor(x / 10), Math.floor(z / 10))); if (a) for (let k = 0; k < a.length; k += 3) if ((a[k] - x) ** 2 + (a[k + 1] - z) ** 2 < a[k + 2] ** 2 + 0.05) return true;
        return x < X0 + 15 || x > X1 - 15 || z < Z0 + 15 || z > Z1 - 15;
      };
      const nearestRoadPoint = (x, z) => { let best = null, bd = 1e18; roads.forEach(r => r.pts.forEach((p, i) => { const d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; best = { p, r, i }; } })); return best; };

      const dirV = new THREE.Vector3(), camP = new THREE.Vector3();
      const update = (x, z, t) => {
        U.uT.value = t % 1000; const cam = camRef; if (cam) { camP.setFromMatrixPosition(cam.matrixWorld); cam.getWorldDirection(dirV); } else dirV.set(0, 0, 0);
        U.uCam.value.set(x, cam ? cam.position.y : 0, z); dress.update(x, z);
        for (const m of tiles) { const c = m.userData.c, d = Math.max(0, Math.max(Math.abs(c.x - x), Math.abs(c.z - z)) - 70), k = d < 70 ? 0 : d < 260 || (m.userData.hasRoad && d < 360) ? 1 : d < 520 || m.userData.hasRoad ? 2 : 3; if (m.geometry !== m.userData.lods[k]) m.geometry = m.userData.lods[k]; }
        for (const m of stat) { const c = m.geometry.boundingSphere; m.visible = Math.hypot(c.center.x - x, c.center.z - z) - c.radius < m.userData.far; }
        // Nahe Bäume zusammenstellen: nur was vor der Kamera steht; Schatten auch von der Seite
        for (const e of nears) e.n = 0; shadow.n = 0; const R1 = NEAR + 1, c0 = Math.floor((x - 62) / 16), c1 = Math.floor((x + 62) / 16), d0 = Math.floor((z - 62) / 16), d1 = Math.floor((z + 62) / 16), hl = Math.hypot(dirV.x, dirV.z) || 1, fx = dirV.x / hl, fz = dirV.z / hl;
        for (let i = c0; i <= c1; i++) for (let j = d0; j <= d1; j++) { const a = vegHash.get(hkey(i, j)); if (!a) continue; for (const k of a) { const o = k * 8, dx = vegArr[o] - x, dz = vegArr[o + 2] - z, d2 = dx * dx + dz * dz; if (d2 > 62 * 62) continue; const al = dx * fx + dz * fz, ty = vegArr[o + 5], e = nearOf[ty];
            if (d2 < R1 * R1 && (al > 0.25 * Math.sqrt(d2) - 6 || !cam) && e.n < e.cap) { e.a.array.set(vegArr.subarray(o, o + 4), e.n * 4); e.b.array.set(vegArr.subarray(o + 4, o + 8), e.n * 4); e.n++; }
            if (al > -26 && shadow.n < shadow.cap) { shadow.a.array.set(vegArr.subarray(o, o + 4), shadow.n * 4); shadow.b.array.set(vegArr.subarray(o + 4, o + 8), shadow.n * 4); shadow.n++; } } }
        for (const e of nears.concat(shadow)) { e.q.instanceCount = e.n; const m = e.mesh; m.visible = e.n > 0; if (e.n) { e.a.clearUpdateRanges(); e.b.clearUpdateRanges(); e.a.addUpdateRange(0, e.n * 4); e.b.addUpdateRange(0, e.n * 4); e.a.needsUpdate = e.b.needsUpdate = true; } }
      };
      const sp = roads[1].pts[150], spawn = { x: sp.x - sp.tz * 1.9, z: sp.z + sp.tx * 1.9, heading: Math.atan2(-sp.tz, sp.tx) };
      update(spawn.x, spawn.z, 0);
      progress(1, 'Bereit');
      return {
        group: world, ground, terrainH, hitObstacle, nearestRoadPoint, roads, spawn, sunDir, nearRoad, trk, lamps: dress.lamps, cover: dress.cover, wall: dress.wall, flow: dress.flow, update,
        bounds: { x0: X0, z0: Z0, x1: X1, z1: Z1 }, passTop: hTop, townMask, otherRoad, plaza,
        view: dirV, kit: { U, B, KIND, patch, rep, V_WP, F_VIS, G_MAP, statMat, SIGN, WIN, houses, parking, noiseAt, inCollider, tFol, tImpC }
      };
    }
  };

  // ---------------------------------------------------------------------
  // Gemalte Bauteile: Fenster, Türen, Läden, Geländer (eigene Zeichnung)
  // ---------------------------------------------------------------------
  function box(uv) { return [uv[0] * 1024, (1 - uv[3]) * 1024, (uv[2] - uv[0]) * 1024, (uv[3] - uv[1]) * 1024]; }
  function grain(c, x, y, w, h, n, a) { for (let k = 0; k < n; k++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * a})`; c.fillRect(x + Math.random() * w, y + Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } }
  const panes = {};                                                                          // Glasflächen je Fenster, für die Spiegelmaske
  function paintWindows(c, W) {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 1024);
    const glass = (k, x, y, w, h, o = {}) => {
      (panes[k] = panes[k] || []).push([x, y, w, h]); const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, o.warm ? '#6a5a3c' : '#262c30'); g.addColorStop(1, o.warm ? '#8a7448' : '#171b1e'); c.fillStyle = g; c.fillRect(x, y, w, h);
      if (o.curtain) { [[x, 1], [x + w, -1]].forEach(([q, s]) => { for (let j = 0; j < 6; j++) { const v = 150 + (j % 2) * 34; c.fillStyle = `rgba(${v},${v - 4},${v - 14},.88)`; c.beginPath(); c.moveTo(q + s * j * w * 0.045, y); c.lineTo(q + s * (j + 1) * w * 0.045, y); c.lineTo(q + s * (j + 1) * w * (0.045 - 0.012 * (j / 6)), y + h); c.lineTo(q + s * j * w * 0.035, y + h); c.fill(); } }); }
      if (o.blind) { for (let yy = y; yy < y + h * o.blind; yy += 7) { c.fillStyle = '#bdb9ae'; c.fillRect(x, yy, w, 5); c.fillStyle = '#8f8b82'; c.fillRect(x, yy + 5, w, 2); } }
      const s = c.createLinearGradient(x, y, x + w * 0.3, y + h * 0.35); s.addColorStop(0, 'rgba(0,0,0,.55)'); s.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = s; c.fillRect(x, y, w, h);
    };
    const casement = (key, o) => {
      const [x, y, w, h] = box(W[key]), f = o.frame, st = o.stone;
      c.fillStyle = st; c.fillRect(x, y, w, h); grain(c, x, y, w, h, 500, 0.08); c.fillStyle = 'rgba(0,0,0,.5)'; c.fillRect(x + 16, y + 14, w - 32, h - 26);                     // Laibung mit Schatten
      c.fillStyle = f; c.fillRect(x + 20, y + 24, w - 40, h - 40); const iw = (w - 40 - 34) / 2, ih = h - 40 - 22; [0, 1].forEach(k => { const gx = x + 20 + 10 + k * (iw + 14), gy = y + 24 + 10; c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(gx - 2, gy - 2, iw + 4, ih + 4); glass(key, gx, gy, iw, ih, o); if (o.cross) { c.fillStyle = f; const n = o.cross; for (let j = 1; j < n; j++) c.fillRect(gx, gy + ih * j / n - 3, iw, 6); if (o.vert) c.fillRect(gx + iw / 2 - 2, gy, 4, ih); } });
      c.fillStyle = 'rgba(0,0,0,.28)'; c.fillRect(x + 20, y + 24, w - 40, 5); c.fillStyle = 'rgba(255,255,255,.3)'; c.fillRect(x + 20, y + h - 18, w - 40, 2);
    };
    casement('flügel', { frame: '#e9e6dd', stone: '#d2cbbd', curtain: 1 }); casement('store', { frame: '#e6e3da', stone: '#cfc9bd', blind: 0.45 }); casement('chalet', { frame: '#5a3f2a', stone: '#4a3524', cross: 3, vert: 1, curtain: 1 }); casement('warm', { frame: '#e4dfd2', stone: '#d2cbbd', cross: 2, warm: 1, curtain: 1 });
    { const [x, y, w, h] = box(W.laden); c.fillStyle = '#f4f4f4'; c.fillRect(x, y, w, h); for (let j = 0; j < 2; j++) { const y0 = y + 12 + j * (h / 2 - 4), hh = h / 2 - 22; c.fillStyle = '#9a9a9a'; c.fillRect(x + 12, y0, w - 24, hh); for (let q = y0; q < y0 + hh; q += 9) { c.fillStyle = '#ededed'; c.fillRect(x + 12, q, w - 24, 6); c.fillStyle = '#5a5a5a'; c.fillRect(x + 12, q + 6, w - 24, 3); } } grain(c, x, y, w, h, 260, 0.1); }
    { const [x, y, w, h] = box(W.türH); c.fillStyle = '#c9c2b4'; c.fillRect(x, y, w, h); c.fillStyle = '#54392a'; c.fillRect(x + 10, y + 12, w - 20, h - 12); for (let j = 0; j < 3; j++) [0, 1].forEach(k => { const a = x + 18 + k * (w / 2 - 14), b = y + 24 + j * 76; if (j === 0) glass('türH', a, b, w / 2 - 22, 60, {}); else { c.fillStyle = '#3d281c'; c.fillRect(a, b, w / 2 - 22, 62); c.fillStyle = '#674836'; c.fillRect(a + 5, b + 5, w / 2 - 32, 52); } }); c.fillStyle = '#c8b169'; c.fillRect(x + w - 24, y + 138, 5, 22); grain(c, x, y, w, h, 300, 0.1); }
    { const [x, y, w, h] = box(W.türG); c.fillStyle = '#53585c'; c.fillRect(x, y, w, h); glass('türG', x + 9, y + 10, w - 18, h - 16, {}); c.fillStyle = '#53585c'; c.fillRect(x + w / 2 - 3, y, 6, h); c.fillRect(x, y + h * 0.36, w, 5); c.fillStyle = '#c9cdd0'; c.fillRect(x + w / 2 + 8, y + h * 0.45, 4, 40); }
    { const [x, y, w, h] = box(W.blumen); c.fillStyle = '#33421f'; c.fillRect(x, y, w, h); for (let k = 0; k < 900; k++) { const u = Math.random(), g = 60 + Math.random() * 60; c.fillStyle = u < 0.62 ? `rgb(${g * 0.6 | 0},${g | 0},${g * 0.35 | 0})` : `rgb(${170 + Math.random() * 60 | 0},${20 + Math.random() * 34 | 0},${30 + Math.random() * 34 | 0})`; c.beginPath(); c.arc(x + Math.random() * w, y + Math.random() * h, 2 + Math.random() * 4, 0, 7); c.fill(); } }
    { const [x, y, w, h] = box(W.geländer); c.fillStyle = '#2a1c12'; c.fillRect(x, y, w, h); for (let k = 0; k < 11; k++) { const a = x + k * w / 11 + 2, v = 92 + Math.random() * 26; c.fillStyle = `rgb(${v | 0},${v * 0.7 | 0},${v * 0.48 | 0})`; c.fillRect(a, y + 6, w / 11 - 4, h - 12); c.fillStyle = '#2a1c12'; c.beginPath(); c.arc(a + w / 22 - 2, y + h * 0.42, 4, 0, 7); c.fill(); } c.fillStyle = '#7a563a'; c.fillRect(x, y, w, 9); c.fillRect(x, y + h - 10, w, 10); grain(c, x, y, w, h, 400, 0.12); }
    { const [x, y, w, h] = box(W.stäbe); c.fillStyle = '#aeb2b0'; c.fillRect(x, y, w, h); for (let k = 0; k < 26; k++) { c.fillStyle = '#5d6264'; c.fillRect(x + k * w / 26, y, 4, h); } c.fillStyle = '#53585b'; c.fillRect(x, y, w, 5); c.fillRect(x, y + h - 5, w, 5); }
    { const [x, y, w, h] = box(W.uhr), m = x + w / 2, n = y + h / 2; c.fillStyle = '#e9e4d8'; c.fillRect(x, y, w, h); c.fillStyle = '#26323f'; c.beginPath(); c.arc(m, n, w * 0.46, 0, 7); c.fill(); c.strokeStyle = '#d8b65a'; c.lineWidth = 5; c.stroke(); for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; c.lineWidth = 6; c.beginPath(); c.moveTo(m + Math.cos(a) * w * 0.35, n + Math.sin(a) * w * 0.35); c.lineTo(m + Math.cos(a) * w * 0.42, n + Math.sin(a) * w * 0.42); c.stroke(); } [[-0.6, 0.24, 8], [2.2, 0.35, 6]].forEach(([a, l, q]) => { c.lineWidth = q; c.beginPath(); c.moveTo(m, n); c.lineTo(m + Math.cos(a) * w * l, n + Math.sin(a) * w * l); c.stroke(); }); }
    { const [x, y, w, h] = box(W.torH); for (let k = 0; k < 12; k++) { const v = 74 + Math.random() * 30; c.fillStyle = `rgb(${v | 0},${v * 0.76 | 0},${v * 0.56 | 0})`; c.fillRect(x + k * w / 12, y, w / 12, h); c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + k * w / 12, y, 2, h); } c.fillStyle = '#4a3626'; c.fillRect(x, y + h * 0.2, w, 10); c.fillRect(x, y + h * 0.75, w, 10); c.fillStyle = '#1c140e'; c.fillRect(x + w / 2 - 2, y, 4, h); grain(c, x, y, w, h, 700, 0.14); }
    { const [x, y, w, h] = box(W.schauf); c.fillStyle = '#4b5053'; c.fillRect(x, y, w, h); glass('schauf', x + 12, y + 12, w - 24, h - 40, { warm: 1 }); const cols = ['#a33a2c', '#d8c79a', '#4d6f86', '#6e8a4e', '#e6e0d2', '#c58a3a', '#59483c']; for (let k = 0; k < 34; k++) { c.fillStyle = cols[k % 7]; c.globalAlpha = 0.75; const bw = 14 + Math.random() * 34, bh = 14 + Math.random() * 60; c.fillRect(x + 20 + Math.random() * (w - 80), y + h - 34 - bh - (k % 3) * 66, bw, bh); } c.globalAlpha = 1; for (let j = 1; j < 3; j++) { c.fillStyle = 'rgba(40,34,28,.8)'; c.fillRect(x + 14, y + h - 34 - j * 66, w - 28, 5); } const s = c.createLinearGradient(0, y, 0, y + h * 0.5); s.addColorStop(0, 'rgba(0,0,0,.7)'); s.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = s; c.fillRect(x + 12, y + 12, w - 24, h * 0.5); }
    { const [x, y, w, h] = box(W.garage); c.fillStyle = '#cfcdc6'; c.fillRect(x, y, w, h); for (let k = 0; k < 7; k++) { c.fillStyle = '#e6e4dd'; c.fillRect(x + 6, y + 8 + k * h / 7, w - 12, h / 7 - 5); c.fillStyle = '#8d8b84'; c.fillRect(x + 6, y + 4 + k * h / 7, w - 12, 3); } grain(c, x, y, w, h, 500, 0.06); }
    { const [x, y, w, h] = box(W.modern); c.fillStyle = '#4a4f52'; c.fillRect(x, y, w, h); [0, 1, 2].forEach(k => glass('modern', x + 8 + k * (w - 10) / 3, y + 8, (w - 10) / 3 - 7, h - 16, { curtain: k !== 1, blind: k === 1 ? 0.3 : 0 })); }
  }
  function paintGlass(c) { c.fillStyle = '#000'; c.fillRect(0, 0, 1024, 1024); c.fillStyle = 'rgb(235,235,235)'; Object.values(panes).forEach(l => l.forEach(q => c.fillRect(q[0], q[1], q[2], q[3]))); }

  // Verkehrsschilder und Tafeln, mit erfundenen Ortsnamen
  function paintSigns(c) {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 1024, 1024); const T = (t, x, y, s, f = '#fff', w = 700, al = 'center') => { c.fillStyle = f; c.font = `${w} ${s}px Arial, Helvetica, sans-serif`; c.textAlign = al; c.textBaseline = 'middle'; c.fillText(t, x, y); };
    const chev = (x, dir) => { c.fillStyle = '#111'; c.fillRect(x, 0, 256, 256); c.fillStyle = '#f5f4ef'; c.save(); c.translate(x + 128, 128); c.scale(dir, 1); c.beginPath(); [[-86, -104], [-8, -104], [84, 0], [-8, 104], [-86, 104], [6, 0]].forEach((p, i) => i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])); c.fill(); c.restore(); }; chev(0, 1); chev(256, -1);
    const speed = (x, t) => { c.fillStyle = '#c9181f'; c.beginPath(); c.arc(x + 128, 128, 128, 0, 7); c.fill(); c.fillStyle = '#f7f6f1'; c.beginPath(); c.arc(x + 128, 128, 98, 0, 7); c.fill(); T(t, x + 128, 134, 124, '#111'); }; speed(512, '50'); speed(768, '80');
    // Doppelkurve
    c.save(); c.translate(0, 256); c.fillStyle = '#c9181f'; c.beginPath(); c.moveTo(0, 238); c.lineTo(256, 238); c.lineTo(128, 12); c.fill(); c.fillStyle = '#f7f6f1'; c.beginPath(); c.moveTo(40, 214); c.lineTo(216, 214); c.lineTo(128, 58); c.fill(); c.strokeStyle = '#111'; c.lineWidth = 15; c.lineJoin = 'round'; c.beginPath(); c.moveTo(118, 204); c.lineTo(118, 176); c.lineTo(146, 154); c.lineTo(122, 128); c.lineTo(122, 112); c.stroke(); c.restore();
    const blue = (x, y, w, h) => { c.fillStyle = '#1d4f9e'; c.fillRect(x, y, w, h); c.strokeStyle = '#f7f6f1'; c.lineWidth = 7; c.strokeRect(x + 10, y + 10, w - 20, h - 20); };
    blue(256, 256, 256, 256); c.fillStyle = '#f7f6f1'; c.beginPath(); c.arc(384, 398, 84, Math.PI, 0); c.lineTo(468, 470); c.lineTo(300, 470); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(384, 404, 58, Math.PI, 0); c.lineTo(442, 470); c.lineTo(326, 470); c.fill();
    blue(512, 256, 256, 256); c.fillStyle = '#f7f6f1'; c.beginPath(); c.moveTo(640, 292); c.lineTo(742, 474); c.lineTo(538, 474); c.fill(); c.fillStyle = '#111'; c.beginPath(); c.arc(640, 352, 12, 0, 7); c.fill(); c.lineWidth = 13; c.strokeStyle = '#111'; c.lineCap = 'round'; c.beginPath(); c.moveTo(640, 372); c.lineTo(638, 410); c.lineTo(616, 452); c.moveTo(638, 410); c.lineTo(664, 448); c.moveTo(640, 380); c.lineTo(664, 402); c.stroke();
    const warn = (x, y, ic) => { c.save(); c.translate(x, y); c.scale(0.5, 0.5); c.fillStyle = '#c9181f'; c.fillRect(0, 0, 256, 256); c.fillStyle = '#f7f6f1'; c.beginPath(); c.moveTo(40, 214); c.lineTo(216, 214); c.lineTo(128, 58); c.fill(); c.fillStyle = c.strokeStyle = '#111'; c.lineCap = 'round'; ic(); c.restore(); };
    warn(768, 256, () => { for (let k = 0; k < 9; k++) { c.beginPath(); c.arc(92 + k * 9 + (k % 2) * 4, 198 - (k % 4) * 11, 6, 0, 7); c.fill(); } }); warn(896, 256, () => { c.beginPath(); c.arc(118, 118, 9, 0, 7); c.fill(); c.lineWidth = 12; c.beginPath(); c.moveTo(118, 134); c.lineTo(126, 162); c.lineTo(108, 200); c.moveTo(126, 162); c.lineTo(140, 200); c.moveTo(120, 138); c.lineTo(156, 172); c.stroke(); c.beginPath(); c.moveTo(150, 204); c.lineTo(192, 204); c.lineTo(171, 178); c.fill(); });
    warn(768, 384, () => { c.fillRect(92, 146, 72, 32); c.fillRect(94, 172, 10, 32); c.fillRect(150, 172, 10, 32); c.beginPath(); c.arc(82, 146, 14, 0, 7); c.fill(); }); warn(896, 384, () => { c.fillRect(122, 108, 12, 56); c.beginPath(); c.arc(128, 186, 9, 0, 7); c.fill(); });
    const ort = (x, end) => { c.fillStyle = '#1d4f9e'; c.fillRect(x, 512, 512, 272); c.strokeStyle = '#f7f6f1'; c.lineWidth = 9; c.strokeRect(x + 12, 524, 488, 248); if (end) { T('Steinalp', x + 256, 604, 84); T('9 km', x + 256, 702, 60); } else { T('Obermatt', x + 256, 622, 92); T('774 m ü. M.', x + 256, 708, 44, '#fff', 400); } }; ort(0, false); ort(512, true);
    c.fillStyle = '#6b4526'; c.fillRect(0, 784, 480, 240); c.strokeStyle = '#f2ead8'; c.lineWidth = 8; c.strokeRect(12, 796, 456, 216); T('Steinalppass', 240, 868, 66, '#f6efdf'); T('1884 m ü. M.', 240, 948, 50, '#f6efdf', 400);
    c.fillStyle = '#f4f3ee'; c.fillRect(480, 784, 544, 104); T('GRATTUNNEL  110 m', 752, 838, 54, '#111');
    [['BÄCKEREI', '#3a2a1c', '#e9d9b4'], ['DORFLADEN', '#1f4a36', '#f1efe6'], ['RESTAURANT', '#5b1f1c', '#f1e2c4'], ['VELO & MOTO', '#1c2733', '#f0c33a']].forEach(([t, bg, fg], k) => { const x = 480 + (k % 2) * 272, y = 888 + (k >> 1) * 68; c.fillStyle = bg; c.fillRect(x, y, 272, 68); T(t, x + 136, y + 37, 34, fg); });
  }
})();

/* =====================================================================
   Husqvarna FE 501 (Modelljahr 2020) – Supermoto-Umbau, alle Einzelteile.
   Koordinaten in Metern: x nach vorne, y nach oben, z zur rechten Seite.
   Hinterachse bei x = 0. Konturen stammen aus den Werks-Seitenansichten
   (links + rechts mit Millimeter-Raster über den Radstand 1482 mm),
   Farben und Umbauteile von den Fotos des echten Motorrads.
   ===================================================================== */
window.buildBike = function (THREE, H, opt = {}) {
  H.detail = opt.detail || 1;
  const D = Math.PI / 180, V3 = THREE.Vector3, parts = [];
  const P = (name, cat, desc, items, opts = {}) => parts.push({ name, cat, desc, items: items.filter(Boolean), opts });
  const S = [1, -1], side = s => (s > 0 ? 'rechts' : 'links'), ax = s => (s > 0 ? 'z+' : 'z-');
  const fn = H.fn, ss = H.smoothstep, smin = H.smin, rp = H.rpoly;

  // ---------------- Grundmasse ----------------
  const F = [1.482, 0.348], R = [0, 0.34], PIV = [0.555, 0.45], PIN = [0.645, 0.468], C = [0.80, 0.46];
  const TH = 27.5 * D, cT = Math.cos(TH), sT = Math.sin(TH);
  const fp = (x, y, z = 0) => [x * cT - y * sT + F[0], x * sT + y * cT + F[1], z];
  const fg = g => { g.rotateZ(TH); g.translate(F[0], F[1], 0); return g; };
  const shTop = [0.565, 0.80], shBot = [0.478, 0.405];
  const bar = [[0, 0.998, 1.163], [0.07, 0.998, 1.163], [0.17, 0.99, 1.184], [0.28, 0.968, 1.22], [0.42, 0.928, 1.238]];
  const barPt = z => {
    const a = Math.abs(z);
    for (let i = 1; i < bar.length; i++) if (a <= bar[i][0]) { const [z0, x0, y0] = bar[i - 1], [z1, x1, y1] = bar[i], t = (a - z0) / (z1 - z0); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z]; }
    return [bar[4][1], bar[4][2], z];
  };

  // ---------------- Materialien ----------------
  const mk = o => new THREE.MeshPhysicalMaterial(Object.assign({ side: THREE.DoubleSide }, o));
  const tex = (w, h, draw, rep) => { const t = H.canvasTex(w, h, draw); if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; };
  const bumpTex = (w, h, draw, rep) => { const t = tex(w, h, draw, rep || [1, 1]); t.colorSpace = THREE.NoColorSpace; return t; };
  const noise = (c, w, h, lo, hi) => { const im = c.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = lo + Math.random() * (hi - lo); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } c.putImageData(im, 0, 0); };
  const castB = bumpTex(128, 128, (c, w, h) => { noise(c, w, h, 90, 165); c.globalAlpha = 0.5; c.filter = 'blur(1px)'; c.drawImage(c.canvas, 0, 0); }, [28, 28]);
  const leatherB = bumpTex(64, 64, (c, w, h) => { noise(c, w, h, 100, 160); }, [40, 40]);
  const gloss = (o = {}) => mk(Object.assign({ color: 0x060607, roughness: 0.34, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.035, envMapIntensity: 1.0 }, o));
  const M = {
    plastic: gloss(), plastic2: gloss({ color: 0x0c0d0f, clearcoatRoughness: 0.06 }),
    plasticIn: mk({ color: 0x0d0d0f, roughness: 0.75, envMapIntensity: 0.5 }),
    satin: mk({ color: 0x0f1012, roughness: 0.52, metalness: 0.15, envMapIntensity: 0.8 }),
    matte: mk({ color: 0x121315, roughness: 0.78, envMapIntensity: 0.7, bumpMap: leatherB, bumpScale: 0.25 }),
    frame: mk({ color: 0x0b1538, metalness: 0.4, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12 }),
    swing: mk({ color: 0x111215, metalness: 0.45, roughness: 0.5, bumpMap: castB, bumpScale: 0.3 }),
    fork: mk({ color: 0x0e0f11, metalness: 0.6, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.4 }),
    alu: mk({ color: 0xc6c8ca, metalness: 1, roughness: 0.27 }),
    cast: mk({ color: 0xaeada9, metalness: 0.82, roughness: 0.5, bumpMap: castB, bumpScale: 0.7 }),
    castD: mk({ color: 0x86857f, metalness: 0.8, roughness: 0.55, bumpMap: castB, bumpScale: 0.7 }),
    aluBlack: mk({ color: 0x141517, metalness: 0.7, roughness: 0.38 }),
    steel: mk({ color: 0xd9dcdf, metalness: 1, roughness: 0.18 }), chrome: mk({ color: 0xffffff, metalness: 1, roughness: 0.05 }),
    copper: mk({ color: 0x94705a, metalness: 0.85, roughness: 0.4, bumpMap: castB, bumpScale: 0.15 }), copperD: mk({ color: 0x7d6656, metalness: 0.82, roughness: 0.48, bumpMap: castB, bumpScale: 0.3 }),
    rubber: mk({ color: 0x121212, roughness: 0.92, envMapIntensity: 0.6 }), black: mk({ color: 0x141517, roughness: 0.6, envMapIntensity: 0.7 }),
    hose: mk({ color: 0x0e0e0f, roughness: 0.62, envMapIntensity: 0.7 }), rim: mk({ color: 0x08080a, metalness: 0.55, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.1 }),
    hub: mk({ color: 0x0c37d8, metalness: 0.92, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.15 }),
    disc: mk({ color: 0xc9cbce, metalness: 1, roughness: 0.32 }), sprocket: mk({ color: 0x16171a, metalness: 0.75, roughness: 0.4 }), chain: mk({ color: 0xffffff, metalness: 0.92, roughness: 0.34 }),
    grip: mk({ color: 0x17181a, roughness: 0.95, envMapIntensity: 0.5 }), spring: mk({ color: 0xe6e8ea, roughness: 0.32, clearcoat: 0.7 }), filter: mk({ color: 0x2a6ccf, roughness: 1 }),
    fluid: mk({ color: 0xe3dfcf, roughness: 0.28, clearcoat: 0.6 }), red: mk({ color: 0xd0121c, roughness: 0.32, clearcoat: 0.6 }),
    tail: mk({ color: 0x9c0a10, emissive: 0xff1018, emissiveIntensity: 0.6, roughness: 0.15, clearcoat: 1 }), amber: mk({ color: 0xff7a1a, emissive: 0xff5a00, emissiveIntensity: 0.35, roughness: 0.2 }),
    glass: mk({ color: 0xffffff, roughness: 0.02, transparent: true, opacity: 0.16, clearcoat: 1, clearcoatRoughness: 0.01, depthWrite: false, envMapIntensity: 1.6 }),
    reflector: mk({ color: 0xd4d8dc, metalness: 1, roughness: 0.16 }), led: mk({ color: 0xffffff, emissive: 0xeaf2ff, emissiveIntensity: 1.6, roughness: 0.1 }), lens: mk({ color: 0xdfe8f2, metalness: 0.2, roughness: 0.03, clearcoat: 1, emissive: 0xaebfd6, emissiveIntensity: 0.25 }),
    lcd: mk({ color: 0x1a241e, emissive: 0x3b5b46, emissiveIntensity: 0.5, roughness: 0.08, clearcoat: 1 }), silverCap: mk({ color: 0xb9babb, metalness: 0.95, roughness: 0.34, bumpMap: castB, bumpScale: 0.25 })
  };
  const deco = (bounds, draw, o = {}, px = 1400) => gloss(Object.assign({ color: 0xffffff, map: H.decal(bounds, draw, px) }, o));
  const path = (c, X, Y, pts) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.closePath(); };
  const BLK = '#17181a';   // Grundton in Texturen (dunkel, der Klarlack macht den Glanz)

  // kleine Bausteine
  const bolt = (x, y, z, s, r = 0.0048, m = M.steel, h = 0.005) => [H.cyl([x, y, z], [x, y, z + h * s], r, r * 0.92, 10), m];
  const boltHex = (x, y, z, s, r = 0.006, m = M.steel, h = 0.005) => [H.cyl([x, y, z], [x, y, z + h * s], r, r, 6), m];
  const mir = (pts, s) => pts.map(p => [p[0], p[1], p[2] * s]);

  // ======================================================================
  // RAHMEN
  // ======================================================================
  const RF = 'Rahmen & Fahrwerk';
  P('Lenkkopfrohr', RF, 'Lenkkopf des Chrom-Molybdän-Rahmens (25CrMo4) mit seitlichen Knotenblechen. Lenkkopfwinkel 63,5°.',
    [[fg(H.cyl([-0.022, 0.685], [-0.022, 0.862], 0.03, 0.03, 32)), M.frame],
     ...S.map(s => [H.skin({ out: rp([[1.036, 1.082, 0.01], [1.105, 0.95, 0.01], [1.07, 0.918, 0.012], [0.952, 0.955, 0.012]]), z: x => 0.03 + 0.03 * ss(1.09, 0.96, x), t: 0.006, round: 0.004, axis: ax(s) }), [M.frame, M.frame]]),
     [fg(H.cyl([-0.022, 0.676], [-0.022, 0.688], 0.033, 0.033, 32)), M.aluBlack], [fg(H.cyl([-0.022, 0.858], [-0.022, 0.868], 0.033, 0.033, 32)), M.aluBlack]]);
  const spar = [[1.04, 1.04, 0.032], [0.97, 0.983, 0.055], [0.88, 0.912, 0.085], [0.79, 0.838, 0.105], [0.715, 0.768, 0.115], [0.655, 0.70, 0.12], [0.60, 0.632, 0.122], [0.562, 0.575, 0.12], [0.546, 0.51, 0.117], [0.556, 0.45, 0.115], [0.585, 0.392, 0.108]];
  S.forEach(s => P(`Rahmen-Oberzug ${side(s)}`, RF, 'Breites Oval-Hauptrohr vom Lenkkopf über den Motor bis zur Schwingenlagerung, dunkelblau pulverbeschichtet.',
    [[H.sweep(mir(spar, s), 0.0245, 0.0145, { seg: 110, na: 24, e: 0.8 }), M.frame]]));
  P('Rahmen-Unterzug (Mittelrohr)', RF, 'Unterzugrohr vom Lenkkopf, teilt sich vor dem Motor in die Doppelschleife.', [[H.sweep([[1.085, 0.945, 0], [1.03, 0.82, 0], [0.985, 0.72, 0], [0.97, 0.685, 0]], 0.024, 0.021, { na: 24 }), M.frame]]);
  const lower = [[0.988, 0.725, 0.01], [0.95, 0.63, 0.035], [0.915, 0.53, 0.05], [0.886, 0.455, 0.056], [0.85, 0.393, 0.062], [0.79, 0.362, 0.068], [0.68, 0.352, 0.08], [0.612, 0.36, 0.098], [0.585, 0.392, 0.108]];
  S.forEach(s => P(`Rahmen-Unterzug ${side(s)}`, RF, 'Untere Rahmenschleife vor und unter dem Motor.', [[H.sweep(mir(lower, s), 0.0175, 0.0155, { seg: 90, na: 20 }), M.frame]]));
  S.forEach(s => P(`Heckrahmen-Strebe ${side(s)}`, RF, 'Blaues Rahmenrohr, das den Heckrahmen trägt.', [[H.sweep(mir([[0.622, 0.662, 0.112], [0.6, 0.72, 0.106], [0.612, 0.795, 0.1]], s), 0.012, 0.011), M.frame]]));
  S.forEach(s => P(`Schwingenlagerplatte ${side(s)}`, RF, 'Geschmiedete Rahmenplatte mit Lagerstelle der Schwingenachse und Fussrastenaufnahme.',
    [[H.extrude(H.poly(rp([[0.515, 0.41, 0.012], [0.6, 0.388, 0.012], [0.6, 0.48, 0.012], [0.572, 0.52, 0.01], [0.572, 0.58, 0.01], [0.53, 0.58, 0.01], [0.518, 0.5, 0.02]])), s > 0 ? 0.106 : -0.128, s > 0 ? 0.128 : -0.106, 0.006), M.frame],
     boltHex(PIV[0], PIV[1], 0.142 * s, s, 0.013, M.steel, 0.007)]));
  // Rahmenschutz: umschliesst das Rohr, Kontur links/rechts gemessen
  const gOut = rp([[0.63, 0.642, 0.004], [0.585, 0.595, 0.03], [0.56, 0.55, 0.03], [0.558, 0.505, 0.012], [0.59, 0.485, 0.012], [0.6, 0.44, 0.02], [0.598, 0.398, 0.008], [0.512, 0.398, 0.01], [0.498, 0.45, 0.03], [0.5, 0.53, 0.04], [0.52, 0.592, 0.04], [0.592, 0.672, 0.004]]);
  const gcx = fn([[0.39, 0.556], [0.45, 0.549], [0.53, 0.531], [0.595, 0.553], [0.66, 0.612]]);
  S.forEach(s => P(`Rahmenschutz ${side(s)}`, RF, 'Schwarzer Kunststoff-Rahmenschutz mit rauer Oberfläche für den Stiefelhalt.',
    [[H.skin({ out: gOut, z: (x, y) => 0.146 - 0.016 * Math.pow(Math.min(1.3, Math.abs(x - gcx(y)) / 0.045), 2), t: 0.02, round: 0.007, cell: 0.005, axis: ax(s) }), [M.matte, M.matte]],
     bolt(0.514, 0.487, 0.139 * s, s, 0.005), bolt(0.582, 0.418, 0.139 * s, s, 0.005)], { ex: [0, 0, 0.25 * s] }));
  P('Federbeinaufnahme (Querrohr)', RF, 'Querrohr mit Laschen für das obere Federbeinauge.',
    [[H.cyl([shTop[0], shTop[1] + 0.012, -0.1], [shTop[0], shTop[1] + 0.012, 0.1], 0.013), M.frame], ...S.map(s => [H.at(H.box(0.05, 0.055, 0.008), [shTop[0], shTop[1], 0.026 * s]), M.frame]), [H.cyl([0.83, 0.862, -0.1], [0.83, 0.862, 0.1], 0.012), M.frame]]);
  P('Umlenkhebel-Aufnahme', RF, 'Rahmenhalter unten für die Zugstreben der Hebelumlenkung.', [[H.at(H.box(0.045, 0.035, 0.085), [0.572, 0.376, 0]), M.frame]]);
  const sfU = [[0.615, 0.79, 0.092], [0.45, 0.835, 0.088], [0.25, 0.875, 0.078], [0.05, 0.915, 0.066], [-0.07, 0.932, 0.05]], sfL = [[0.53, 0.6, 0.095], [0.4, 0.68, 0.092], [0.22, 0.79, 0.08], [0.04, 0.9, 0.066]];
  P('Heckrahmen (Kohlefaser-Polyamid)', RF, 'Heckrahmen aus kohlefaserverstärktem Polyamid, trägt Sitzbank, Luftfilterkasten und Schalldämpfer.',
    [...S.flatMap(s => [[H.sweep(mir(sfU, s), 0.014, 0.009, { e: 0.5 }), M.black], [H.sweep(mir(sfL, s), 0.013, 0.009, { e: 0.5 }), M.black]]), [H.cyl([-0.05, 0.925, -0.055], [-0.05, 0.925, 0.055], 0.01), M.black]]);

  // ======================================================================
  // SCHWINGE, UMLENKUNG, FEDERBEIN
  // ======================================================================
  const armP = [[0.552, 0.45, 0.088], [0.48, 0.446, 0.09], [0.4, 0.436, 0.094], [0.3, 0.413, 0.099], [0.2, 0.386, 0.102], [0.1, 0.358, 0.104], [0.02, 0.338, 0.104], [-0.052, 0.326, 0.104]];
  const armH = fn([[0, 0.034], [0.14, 0.043], [0.28, 0.0415], [0.45, 0.0385], [0.62, 0.037], [0.78, 0.0325], [0.92, 0.0275], [1, 0.023]]);
  P('Schwinge (Alu-Guss, schwarz)', RF, 'Schwarz beschichtete Aluminium-Gussschwinge, vorne hoch und nach hinten schlank zulaufend, mit Hebelumlenkung.',
    [...S.map(s => [H.sweep(mir(armP, s), armH, 0.0165, { seg: 70, na: 32, e: 0.36 }), M.swing]),
     [H.cyl([PIV[0], PIV[1], -0.104], [PIV[0], PIV[1], 0.104], 0.03), M.swing], [H.at(H.box(0.12, 0.062, 0.17, 0.016, 4), [0.415, 0.44, 0], [0, 0, 0.14]), M.swing],
     [H.at(H.box(0.05, 0.03, 0.06, 0.006), [0.43, 0.402, 0]), M.swing],
     ...S.map(s => [H.sweep(mir([[0.47, 0.424, 0.107], [0.3, 0.394, 0.1155], [0.12, 0.345, 0.1205]], s), 0.0035, 0.002, { e: 0.6 }), M.swing])], { rig: 'swing' });
  P('Schwingenachse', RF, 'Stahlachse der Schwingenlagerung.', [[H.cyl([PIV[0], PIV[1], -0.142], [PIV[0], PIV[1], 0.142], 0.009), M.steel]]);
  S.forEach(s => P(`Kettenspanner ${side(s)}`, 'Antrieb', 'Kettenspannerblock mit Einstellschraube am Schwingenende.',
    [[H.at(H.box(0.05, 0.034, 0.008, 0.005), [-0.008, 0.336, 0.123 * s]), M.alu], [H.cyl([-0.066, 0.326, 0.104 * s], [-0.045, 0.329, 0.104 * s], 0.005), M.steel], ...[0, 1, 2, 3].map(k => [H.at(H.box(0.0015, 0.007, 0.002, 0.0004), [0.026 + k * 0.007, 0.344, 0.121 * s]), M.alu])], { rig: 'swing' }));
  const rocker = H.smooth([[0.405, 0.42], [0.488, 0.405], [0.445, 0.343]], 40);
  P('Umlenkhebel', RF, 'Umlenkhebel der progressiven Hebelumlenkung.', [[H.extrude(rocker, 0.02, 0.034, 0.003), M.cast], [H.extrude(rocker, -0.034, -0.02, 0.003), M.cast], [H.cyl([0.478, 0.405, -0.037], [0.478, 0.405, 0.037], 0.009), M.steel], [H.cyl([0.445, 0.352, -0.037], [0.445, 0.352, 0.037], 0.009), M.steel]]);
  P('Zugstreben (Umlenkung)', RF, 'Zwei Zugstreben zwischen Umlenkhebel und Rahmen.', S.map(s => [H.cyl([0.445, 0.352, 0.028 * s], [0.572, 0.376, 0.028 * s], 0.009), M.cast]));
  const sT0 = new V3(...shTop, 0), sB0 = new V3(...shBot, 0), su = sT0.clone().sub(sB0).normalize(), sp = (t, z = 0) => sB0.clone().addScaledVector(su, t).add(new V3(0, 0, z));
  P('Federbein – Dämpferkörper', RF, 'WP XACT Federbein mit Hebelumlenkung, 310 mm Federweg, Zug- und Druckstufe einstellbar.',
    [[H.cyl(sp(0.19), sp(0.385), 0.0235), M.alu], [H.cyl([...shTop, -0.02], [...shTop, 0.02], 0.017), M.aluBlack], [H.cyl(sp(0), sp(0.04), 0.017), M.aluBlack], [H.cyl([...shBot, -0.02], [...shBot, 0.02], 0.013), M.aluBlack]], { rig: 'shock' });
  P('Federbein – Kolbenstange', RF, 'Hartverchromte Kolbenstange.', [[H.cyl(sp(0.035), sp(0.2), 0.009), M.chrome]], { rig: 'shock' });
  P('Federbein – Feder', RF, 'Stahlfeder mit Vorspann-Einstellring.', [[H.helix(sp(0.055), sp(0.3), 0.036, 0.0058, 7.5), M.spring], [H.cyl(sp(0.048), sp(0.057), 0.044), M.aluBlack], [H.cyl(sp(0.299), sp(0.312), 0.043), M.aluBlack]], { rig: 'shock' });
  const canTex = tex(512, 256, (c, w, h) => {
    c.fillStyle = '#e9ecee'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b9fb4';
    [0.02, 0.36, 0.7].forEach(x => { c.font = 'italic 900 150px "Arial Black", Arial'; c.textBaseline = 'middle'; c.fillText('S', x * w, h * 0.47); c.font = 'bold 26px Arial'; c.fillText('SUSPENSION', x * w - 14, h * 0.86); });
    c.fillStyle = '#c4c8cb'; c.fillRect(0, 0, w, 10); c.fillRect(0, h - 10, w, 10);
  });
  const canA = sp(0.24, 0.086), canB = sp(0.335, 0.086);
  P('Federbein – Ausgleichsbehälter', RF, 'Ausgleichsbehälter mit hellem Aufkleber, rechts hinter dem Rahmenrohr gut sichtbar.',
    [[H.cyl(canA, canB, 0.0268, 0.0268, 40), M.alu], [H.cyl(sp(0.247, 0.086), sp(0.328, 0.086), 0.0272, 0.0272, 40, true), mk({ map: canTex, roughness: 0.35, clearcoat: 0.8 })],
     [H.cyl(canB, sp(0.348, 0.086), 0.021, 0.015, 24), M.alu], [H.cyl(sp(0.346, 0.086), sp(0.36, 0.086), 0.009, 0.009, 12), M.steel], [H.cyl(sp(0.352, 0.03), sp(0.342, 0.08), 0.013), M.cast]]);

  // ======================================================================
  // GABEL – matt schwarz mit umrandetem WP-Schriftzug
  // ======================================================================
  const FK = 'Gabel & Lenkung';
  const wpTex = s => tex(1024, 2048, (c, w, h) => {
    c.fillStyle = '#26282b'; c.fillRect(0, 0, w, h);
    const draw = cx => {
      c.save(); c.translate(cx, h * 0.42); c.rotate(s * Math.PI / 2); c.scale(2.25, 1.12);
      c.font = 'italic 900 250px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 7; c.strokeStyle = '#d4d7da'; c.strokeText('WP', 0, 6);
      c.restore(); c.save(); c.translate(cx, h * 0.965); c.fillStyle = '#e8eaec'; c.font = 'bold 44px Arial'; c.textAlign = 'center'; c.fillText('XPLOR 48', 0, 0); c.restore();
    };
    draw(0); draw(w);
  });
  S.forEach(s => {
    const z = 0.105 * s, og = new THREE.CylinderGeometry(0.0298, 0.0298, 0.30, 48, 1, true, s > 0 ? 0 : Math.PI, Math.PI * 2); og.translate(0, 0.505, z);
    P(`Gabel-Aussenrohr ${side(s)}`, FK, 'WP XPLOR 48 Upside-Down-Gabel, Aussenrohr matt schwarz mit umrandetem WP-Schriftzug, roter Ring am Staubabstreifer. 300 mm Federweg.',
      [[fg(og), mk({ map: wpTex(s), metalness: 0.45, roughness: 0.46, clearcoat: 0.2, clearcoatRoughness: 0.4 })],
       [fg(H.cyl([0, 0.655, z], [0, 0.93, z], 0.0305, 0.0305, 48)), M.fork], [fg(H.cyl([0, 0.342, z], [0, 0.357, z], 0.0325, 0.0315, 48)), M.fork], [fg(H.cyl([0, 0.327, z], [0, 0.342, z], 0.0332, 0.0332, 48)), M.satin], [fg(new THREE.CylinderGeometry(0.0337, 0.0337, 0.016, 20, 1, true, s > 0 ? -1.35 : Math.PI - 0.25, 1.6).translate(0, 0.3345, z)), M.red]], { rig: 'steer' });
    P(`Gabel-Innenrohr ${side(s)}`, FK, 'Beschichtetes Gleitrohr der Upside-Down-Gabel.', [[fg(H.cyl([0, 0.03, z], [0, 0.6, z], 0.024, 0.024, 36)), M.steel]], { rig: 'lower' });
    P(`Gabelfuss / Achsklemmung ${side(s)}`, FK, 'Gabelfaust mit Klemmung der Vorderachse.',
      [[fg(H.at(H.box(0.072, 0.066, 0.042, 0.016, 4), [0.0, 0.004, z])), M.fork], [fg(H.cyl([0, 0.02, z], [0, 0.075, z], 0.031, 0.03, 32)), M.fork], ...[-0.014, 0.014].map(dy => [fg(H.cyl([0.026, dy + 0.004, z - 0.022], [0.026, dy + 0.004, z + 0.022], 0.0042, 0.0042, 8)), M.steel])], { rig: 'lower' });
    P(`Gabelverschlusskappe ${side(s)}`, FK, s > 0 ? 'Gabelkappe rechts mit Zugstufen-Einsteller.' : 'Gabelkappe links mit Druckstufen- und Vorspanneinsteller.',
      [[fg(H.cyl([0, 0.93, z], [0, 0.946, z], 0.0275, 0.026, 32)), M.aluBlack], [fg(H.cyl([0, 0.946, z], [0, 0.958, z], 0.013, 0.012, 6)), s > 0 ? M.red : M.alu]], { rig: 'steer' });
    // Gabelschutz: bauchige Vollverkleidung bis zur Achse
    const prof = [[0.0, 0.328], [0.034, 0.327], [0.0385, 0.322], [0.0395, 0.31], [0.0382, 0.295], [0.0405, 0.24], [0.0415, 0.18], [0.0402, 0.12], [0.037, 0.07], [0.0345, 0.045], [0.0335, 0.036], [0, 0.036]];
    const gg = new THREE.LatheGeometry(prof.slice().reverse().map(q => new THREE.Vector2(q[0], q[1])), 48); gg.scale(1.08, 1, 0.98); gg.translate(-0.002, 0, z);
    P(`Gabelschutz ${side(s)}`, FK, 'Schwarzer Gabelprotektor, umschliesst das Gleitrohr bis zur Achse.', [[fg(gg), M.satin], ...[0.29, 0.085].map(y => [fg(H.cyl([0.012, y, z + 0.036 * s], [0.012, y, z + 0.0425 * s], 0.0055, 0.005, 12)), M.steel])], { rig: 'lower' });
  });
  const clamp = [[0.044, 0], [0.036, 0.07], [0.046, 0.105], [0.03, 0.138], [0, 0.147], [-0.03, 0.138], [-0.046, 0.105], [-0.055, 0.06], [-0.07, 0]];
  const clampO = clamp.concat(clamp.slice(1, -1).reverse().map(q => [q[0], -q[1]]));
  P('Gabelbrücke unten', FK, 'Geschmiedete, schwarz eloxierte Gabelbrücke unten mit Lenkschaft. Gabelversatz 22 mm.', [[fg(H.extrudeY(H.smoothXZ(clampO), 0.64, 0.688, 0.009)), M.aluBlack], [fg(H.cyl([-0.022, 0.62], [-0.022, 0.7], 0.02)), M.steel], ...S.flatMap(s => [0.652, 0.674].map(y => [fg(H.cyl([0.034, y, 0.082 * s], [0.041, y, 0.09 * s], 0.005, 0.005, 10)), M.steel]))], { rig: 'steer' });
  P('Gabelbrücke oben', FK, 'Obere CNC-Gabelbrücke mit Lenkerböcken.', [[fg(H.extrudeY(H.smoothXZ(clampO), 0.872, 0.902, 0.007)), M.aluBlack], [fg(H.cyl([-0.022, 0.902], [-0.022, 0.916], 0.018, 0.018, 6)), M.alu], ...S.map(s => [fg(H.cyl([0.034, 0.887, 0.08 * s], [0.042, 0.887, 0.088 * s], 0.005, 0.005, 10)), M.steel])], { rig: 'steer' });
  P('Lenkerböcke', FK, 'Lenkerhalterungen auf der oberen Gabelbrücke, versetzbar.', S.flatMap(s => [[H.cyl([1.018, 1.122, 0.044 * s], [1.002, 1.15, 0.044 * s], 0.017, 0.016), M.aluBlack], [H.at(H.box(0.05, 0.026, 0.04, 0.007), [0.996, 1.151, 0.044 * s], [0, 0, 0.45]), M.aluBlack], [H.at(H.box(0.05, 0.022, 0.04, 0.007), [0.999, 1.175, 0.044 * s], [0, 0, 0.45]), M.aluBlack], ...[-0.017, 0.017].map(k => [H.cyl([0.999 + k, 1.183 + k * 0.45, 0.044 * s], [0.997 + k, 1.191 + k * 0.45, 0.044 * s], 0.0042, 0.0042, 8), M.steel])]), { rig: 'steer' });
  P('Lenker (konifiziert, schwarz)', FK, 'Konifizierter Aluminiumlenker 28,6/22 mm ohne Querstrebe, schwarz eloxiert.',
    [[H.tube([-0.42, -0.36, -0.3, -0.2, -0.14, -0.07, 0, 0.07, 0.14, 0.2, 0.3, 0.36, 0.42].map(barPt), 0.0112, 140, 18), M.aluBlack], [H.tube([-0.1, -0.05, 0, 0.05, 0.1].map(barPt), 0.0145, 40, 18), M.aluBlack]], { rig: 'steer' });
  const gripB = bumpTex(256, 64, (c, w, h) => { c.fillStyle = '#777'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) c.fillRect(x * 16 + (y % 2) * 8, y * 8 + 1, 11, 5); }, [1, 2]);
  const gripM = mk({ color: 0x17181a, roughness: 0.95, bumpMap: gripB, bumpScale: 2.2, envMapIntensity: 0.55 });
  S.forEach(s => P(`Griffgummi ${side(s)}`, FK, s > 0 ? 'Griffgummi rechts auf dem Gasgriffrohr.' : 'Lock-on-Griff links.',
    [[H.cyl(barPt(0.3 * s), barPt(0.428 * s), 0.0168, 0.0162, 28), gripM], [H.cyl(barPt(0.296 * s), barPt(0.305 * s), 0.0205, 0.0205, 28), M.grip], [H.cyl(barPt(0.424 * s), barPt(0.433 * s), 0.0178, 0.0165, 28), M.aluBlack]], { rig: 'steer' }));
  P('Gasgriff mit Gehäuse', FK, 'Gasgriffgehäuse mit zwei Gaszügen zur Drosselklappe.', [[H.cyl(barPt(0.262), barPt(0.297), 0.023, 0.023, 28), M.black], [H.at(H.box(0.03, 0.03, 0.03, 0.008), [0.985, 1.207, 0.279], [0, 0, 0.3]), M.black]], { rig: 'steer' });
  const perch = s => [[H.cyl(barPt(0.196 * s), barPt(0.232 * s), 0.0195, 0.0195, 24), M.aluBlack],
    [H.cyl([1.005, 1.203, 0.175 * s], [1.03, 1.197, 0.235 * s], 0.012, 0.012, 20), M.alu], [H.at(H.box(0.044, 0.03, 0.062, 0.006, 3), [1.008, 1.22, 0.205 * s], [0, 0.12 * s, 0.1]), M.alu],
    [H.at(H.box(0.046, 0.005, 0.064, 0.002), [1.006, 1.2375, 0.205 * s], [0, 0.12 * s, 0.1]), M.aluBlack], ...[-0.022, 0.022].map(k => [H.cyl([1.006, 1.238, (0.205 + k) * s], [1.0055, 1.2425, (0.205 + k) * s], 0.003, 0.003, 8), M.steel])];
  const lever = s => [[H.sweep([[1.03, 1.19, 0.222 * s], [1.05, 1.188, 0.26 * s], [1.052, 1.184, 0.32 * s], [1.042, 1.18, 0.37 * s], [1.032, 1.178, 0.39 * s]], t => 0.0065 - 0.002 * t, 0.0045, { ref: [1, 0, 0], seg: 40 }), M.aluBlack], [H.cyl([1.03, 1.17, 0.39 * s], [1.03, 1.186, 0.39 * s], 0.0065, 0.0065, 16), M.aluBlack], [H.cyl([1.03, 1.179, 0.224 * s], [1.03, 1.201, 0.224 * s], 0.009, 0.009, 20), M.aluBlack]];
  P('Bremspumpe vorne', 'Räder & Bremsen', 'Handbremspumpe mit integriertem Aluminium-Ausgleichsbehälter.', perch(1), { rig: 'steer' });
  P('Bremshebel vorne', 'Räder & Bremsen', 'Einstellbarer, schwarzer Handbremshebel.', lever(1), { rig: 'leverR' });
  P('Kupplungsgeber (hydraulisch)', FK, 'Hydraulische Kupplungsbetätigung mit konstantem Druckpunkt.', perch(-1), { rig: 'steer' });
  P('Kupplungshebel', FK, 'Schwarzer Kupplungshebel der Hydraulikkupplung.', lever(-1), { rig: 'leverL' });
  // Left-Hand Brake: kurzer Ein-Finger-Hebel unter dem Kupplungshebel, wie bei Stuntmaschinen
  P('Left-Hand Brake (Pumpe)', 'Räder & Bremsen', 'Zweite Pumpe für die Hinterradbremse links am Lenker, unter der Kupplung. Damit bremst man hinten, wenn der Fuss nicht am Pedal ist, zum Beispiel im Stand-Up.',
    [[H.cyl([0.999, 1.166, -0.172], [1.015, 1.163, -0.236], 0.0105, 0.0105, 24), M.aluBlack], [H.cyl([0.998, 1.166, -0.166], [1.0, 1.166, -0.174], 0.0125, 0.0125, 6), M.steel], [H.cyl(barPt(-0.212), [1.006, 1.164, -0.21], 0.0085, 0.0085, 16), M.aluBlack],
     [H.cyl([1.027, 1.172, -0.156], [1.027, 1.203, -0.156], 0.0115, 0.0125, 28), M.black], [H.cyl([1.027, 1.203, -0.156], [1.027, 1.21, -0.156], 0.0138, 0.0135, 28), M.red], [H.tube([[1.027, 1.174, -0.156], [1.022, 1.166, -0.166], [1.008, 1.17, -0.186]], 0.0032, 20, 8), M.hose],
     [H.tube([[0.998, 1.166, -0.168], [0.992, 1.158, -0.148], [0.984, 1.13, -0.118], [0.978, 1.09, -0.098], [0.972, 1.05, -0.09]], 0.0034, 50, 8), M.hose]], { rig: 'steer' });
  P('Left-Hand-Brake-Hebel', 'Räder & Bremsen', 'Kurzer Aluhebel für den linken Zeigefinger, wirkt auf die Hinterradbremse.',
    [[H.sweep([[1.015, 1.163, -0.236], [1.031, 1.163, -0.262], [1.024, 1.163, -0.3], [1.004, 1.164, -0.336], [0.998, 1.165, -0.35]], t => 0.0065 - 0.0018 * t, 0.0045, { ref: [1, 0, 0], seg: 36 }), M.alu], [H.cyl([0.997, 1.157, -0.352], [0.997, 1.173, -0.352], 0.0068, 0.0068, 16), M.alu], [H.cyl([1.015, 1.153, -0.238], [1.015, 1.174, -0.238], 0.0085, 0.0085, 20), M.aluBlack]], { rig: 'leverLHB' });
  P('Kombischalter links (Licht/Hupe)', 'Elektrik & Licht', 'Lenkerschalter für Licht und Hupe.', [[H.at(H.box(0.044, 0.042, 0.034, 0.01, 3), [0.978, 1.213, -0.262]), M.black], [H.at(H.box(0.006, 0.01, 0.014, 0.002), [0.957, 1.219, -0.262]), M.amber]], { rig: 'steer' });
  P('Kurzschlussschalter', 'Elektrik & Licht', 'Roter Not-Aus-Schalter rechts am Lenker.', [[H.at(H.box(0.04, 0.04, 0.026, 0.009, 3), [0.978, 1.222, 0.25]), M.black], [H.at(H.box(0.02, 0.012, 0.016, 0.004), [0.972, 1.246, 0.25]), M.red]], { rig: 'steer' });
  P('Map-Schalter', 'Elektrik & Licht', 'Kennfeldschalter: zwei Motorkennfelder und Traktionskontrolle.', [[H.at(H.box(0.03, 0.022, 0.032, 0.006), [0.995, 1.192, -0.125]), M.black], [H.at(H.box(0.006, 0.006, 0.018, 0.002), [0.98, 1.2, -0.125]), M.led]], { rig: 'steer' });
  P('Starterknopf', 'Elektrik & Licht', 'Taster für den Elektrostarter.', [[H.cyl([0.958, 1.212, 0.25], [0.95, 1.212, 0.25], 0.0065, 0.0065, 16), M.alu]], { rig: 'steer' });

  // ======================================================================
  // RÄDER
  // ======================================================================
  const RB = 'Räder & Bremsen', RIM17 = 0.2159, TF = { R: 0.300, w: 0.12 }, TR = { R: 0.312, w: 0.156 };
  /** Reifen: runde Supermoto-Kontur, Profilrillen und angefahrene Lauffläche als Farb- und Reliefkarte */
  function tire(outer, w, n) {
    const hw = w / 2, h = outer - RIM17, half = [[RIM17 + 0.002, -hw * 0.62], [RIM17 + 0.010, -hw * 0.80], [RIM17 + h * 0.22, -hw * 0.95], [RIM17 + h * 0.40, -hw], [RIM17 + h * 0.56, -hw * 0.985]];
    const rs = RIM17 + h * 0.56, zs = hw * 0.985, prof = half.slice();
    for (let i = 1; i <= 14; i++) { const a = i / 15 * Math.PI / 2; prof.push([rs + (outer - rs) * Math.pow(Math.sin(a), 0.92), -zs * Math.pow(Math.cos(a), 0.86)]); }
    prof.push([outer, 0]); const full = [...prof, ...prof.slice(0, -1).reverse().map(q => [q[0], -q[1]])];
    const g = H.lathe(full, 180);
    // v nach Bogenlänge, damit die Rillen nicht verzerren
    const cum = [0]; for (let i = 1; i < full.length; i++) cum.push(cum[i - 1] + Math.hypot(full[i][0] - full[i - 1][0], full[i][1] - full[i - 1][1]));
    const L = cum[cum.length - 1], uvA = g.attributes.uv; for (let i = 0; i < uvA.count; i++) uvA.setY(i, cum[i % full.length] / L);
    const W = 512, Hh = 1024, draw = (bump) => (c) => {
      c.fillStyle = bump ? '#a0a0a0' : '#2b2a28'; c.fillRect(0, 0, W, Hh);
      const im = c.getImageData(0, 0, W, Hh); for (let i = 0; i < W * Hh; i++) { const v = (Math.random() - 0.5) * (bump ? 20 : 9), y = Math.floor(i / W) / Hh, worn = bump ? 0 : 20 * Math.exp(-Math.pow((y - 0.5) / 0.16, 2)); for (let k = 0; k < 3; k++) im.data[i * 4 + k] += v + worn; } c.putImageData(im, 0, 0);
      c.strokeStyle = bump ? '#000' : '#0b0b0b'; c.lineCap = 'round';
      const gr = (pts, lw) => { [-W, 0, W].forEach(o => { c.lineWidth = lw; c.beginPath(); pts.forEach((q, i) => i ? c.quadraticCurveTo(q[2] * W + o, q[3] * Hh, q[0] * W + o, q[1] * Hh) : c.moveTo(q[0] * W + o, q[1] * Hh)); c.stroke(); }); };
      gr([[0.05, 0.47], [0.55, 0.345, 0.22, 0.385]], 11); gr([[0.62, 0.33], [0.86, 0.275, 0.72, 0.29]], 9);
      gr([[0.55, 0.53], [1.05, 0.655, 0.72, 0.615]], 11); gr([[1.12, 0.67], [1.36, 0.725, 1.22, 0.71]], 9);
      // Flanke: feine Ringe
      c.lineWidth = 2; c.strokeStyle = bump ? '#d8d8d8' : '#353432'; [0.045, 0.06, 0.155, 0.165, 0.835, 0.845, 0.94, 0.955].forEach(y => { c.beginPath(); c.moveTo(0, y * Hh); c.lineTo(W, y * Hh); c.stroke(); });
    };
    const mT = tex(W, Hh, draw(false), [n, 1]), bT = bumpTex(W, Hh, draw(true), [n, 1]);
    return [g, mk({ map: mT, bumpMap: bT, bumpScale: 5, roughness: 0.9, envMapIntensity: 0.55 })];
  }
  // Schrift auf Flanke/Felge: auf beiden Seiten richtig lesbar (u läuft jeweils im Uhrzeigersinn des Betrachters)
  const ringText = (r0, r1, z, s, m) => {
    const g = new THREE.RingGeometry(r0, r1, 180, 1), p = g.attributes.position, uv = g.attributes.uv;
    // Naht: Ring läuft von 0 bis 2π in Reihen zu 181 Punkten
    for (let i = 0; i < p.count; i++) { const k = i % 181, th = k / 180, r = Math.hypot(p.getX(i), p.getY(i)); uv.setXY(i, s > 0 ? 1 - th : th, (r - r0) / (r1 - r0)); }
    if (s < 0) { const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) { const q = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = q; } for (let i = 0; i < p.count; i++) g.attributes.normal.setZ(i, -1); }
    g.translate(0, 0, z * s); return [g, m];
  };
  const ringTex = (txt, col, font) => tex(4096, 64, (c, w, h) => { c.clearRect(0, 0, w, h); c.font = font; c.fillStyle = col; c.textBaseline = 'middle'; txt.forEach(([t, x]) => c.fillText(t, x * w, h / 2)); });
  const tm = (t, o) => mk(Object.assign({ map: t, transparent: true, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }, o));
  const sideF = tm(ringTex([['SUPERMOTO  RADIAL', 0.03], ['120/70 ZR17  58W', 0.36], ['TUBELESS', 0.70]], '#585652', 'bold 44px Arial')), sideR = tm(ringTex([['SUPERMOTO  RADIAL', 0.03], ['160/60 ZR17  69W', 0.36], ['TUBELESS', 0.70]], '#585652', 'bold 44px Arial'));
  const rimT = [0.04, 0.29, 0.54, 0.79].flatMap(x => [['SM', x], ['17" SUPERMOTO', x + 0.028]]), rimF = tm(ringTex(rimT, '#d9a92f', 'italic 900 42px Arial'), { metalness: 0.4, roughness: 0.35 });
  const rimGeo = (r, w) => { const hw = w / 2; return H.lathe([[r - 0.021, -hw + 0.005], [r - 0.006, -hw - 0.0005], [r + 0.0065, -hw], [r + 0.008, -hw + 0.003], [r + 0.002, -hw + 0.008], [r - 0.003, -hw * 0.45], [r - 0.012, -hw * 0.25], [r - 0.012, hw * 0.25], [r - 0.003, hw * 0.45], [r + 0.002, hw - 0.008], [r + 0.008, hw - 0.003], [r + 0.0065, hw], [r - 0.006, hw + 0.0005], [r - 0.021, hw - 0.005], [r - 0.024, hw * 0.55], [r - 0.034, hw * 0.12], [r - 0.034, -hw * 0.12], [r - 0.024, -hw * 0.55], [r - 0.021, -hw + 0.005]], 180); };
  const hub = (zl, zr, fl) => {
    const it = [[H.lathe([[0.014, zl - 0.004], [0.026, zl - 0.004], [0.028, zl + 0.004], [0.034, zl + 0.014], [fl - 0.012, zl + 0.017], [fl, zl + 0.019], [fl, zl + 0.0275], [fl - 0.012, zl + 0.03], [0.036, zl + 0.038], [0.029, zl + 0.052], [0.027, 0], [0.029, zr - 0.052], [0.036, zr - 0.038], [fl - 0.012, zr - 0.03], [fl, zr - 0.0275], [fl, zr - 0.019], [fl - 0.012, zr - 0.017], [0.034, zr - 0.014], [0.028, zr - 0.004], [0.026, zr + 0.004], [0.014, zr + 0.004]], 72), M.hub]];
    // gefräste Taschen: helle Kanten am Flansch
    for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; [zl + 0.0233, zr - 0.0233].forEach(z => it.push([H.cyl([Math.cos(a) * fl, Math.sin(a) * fl, z - 0.0055], [Math.cos(a) * fl, Math.sin(a) * fl, z + 0.0055], 0.007, 0.007, 14), M.hub])); }
    S.forEach(s => it.push([H.cyl([0, 0, (s > 0 ? zr : zl) + 0.003 * s], [0, 0, (s > 0 ? zr : zl) + 0.006 * s], 0.021, 0.021, 32), M.steel])); return it;
  };
  function spokes(hubR, zl, zr, rimR, n = 36) {
    const segs = [], nip = [], st = Math.PI * 2 / n;
    for (let i = 0; i < n; i++) {
      const sd = i % 2 ? 1 : -1, ah = i * st, dir = Math.floor(i / 2) % 2 ? 1 : -1, ar = ah + dir * 0.86, zh = sd > 0 ? zr - 0.0233 + dir * 0.004 : zl + 0.0233 + dir * 0.004;
      const a = [Math.cos(ah) * hubR, Math.sin(ah) * hubR, zh], b = [Math.cos(ar) * rimR, Math.sin(ar) * rimR, 0.007 * sd]; segs.push([a, b]);
      const t = 0.022 / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); nip.push([[b[0] + (a[0] - b[0]) * t, b[1] + (a[1] - b[1]) * t, b[2] + (a[2] - b[2]) * t], b]);
    }
    return [H.instRods(segs, 0.0019, M.steel, 8), H.instRods(nip, 0.0033, M.alu, 8)];
  }
  function rotorRing(rOut, rIn, waves, nH, hR) {
    const s = new THREE.Shape(), N = waves * 16;
    for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, r = rOut - 0.0055 * Math.pow((1 - Math.cos(waves * a)) / 2, 1.6); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r); }
    s.holes.push(H.circlePath(0, 0, rIn)); const mid = (rOut + rIn) / 2 - 0.002;
    for (let k = 0; k < nH; k++) { const a = k / nH * Math.PI * 2, rr = mid + ((k % 3) - 1) * 0.0085; s.holes.push(H.circlePath(Math.cos(a) * rr, Math.sin(a) * rr, hR)); } return s;
  }
  function carrier(rOut, rIn, arms) { const s = new THREE.Shape(); s.absarc(0, 0, rOut, 0, Math.PI * 2, false); s.holes.push(H.circlePath(0, 0, rIn)); for (let k = 0; k < arms; k++) { const a0 = k / arms * Math.PI * 2 + 0.12, a1 = (k + 1) / arms * Math.PI * 2 - 0.12, h = new THREE.Path(), ro = rOut - 0.012, ri = rIn + 0.018, m = (a0 + a1) / 2; h.moveTo(Math.cos(a0) * ro, Math.sin(a0) * ro); h.absarc(0, 0, ro, a0, a1, false); h.lineTo(Math.cos(m) * ri, Math.sin(m) * ri); h.closePath(); s.holes.push(h); } return s; }
  function gear(rpitch, teeth, rHole, pockets) {
    const s = new THREE.Shape(), st = Math.PI * 2 / teeth, rr = rpitch - 0.0048, rt = rpitch + 0.0046, pts = [];
    for (let k = 0; k < teeth; k++) { const a0 = k * st; [[0, rr], [0.2, rr], [0.38, rt], [0.62, rt], [0.8, rr]].forEach(([f, r]) => pts.push([Math.cos(a0 + f * st) * r, Math.sin(a0 + f * st) * r])); }
    s.moveTo(...pts[0]); pts.slice(1).forEach(q => s.lineTo(...q)); s.holes.push(H.circlePath(0, 0, rHole));
    if (pockets) for (let k = 0; k < 6; k++) { const a0 = k / 6 * Math.PI * 2 + 0.15, a1 = a0 + 0.75, h = new THREE.Path(); h.moveTo(Math.cos(a0) * 0.108, Math.sin(a0) * 0.108); h.absarc(0, 0, 0.108, a0, a1, false); h.absarc(0, 0, 0.074, a1 - 0.12, a0 + 0.12, true); h.closePath(); s.holes.push(h); } return s;
  }
  const ringBolts = (n, r, z0, z1, rad = 0.0045, rot = 0, m = M.steel) => Array.from({ length: n }, (_, k) => { const a = k / n * Math.PI * 2 + rot; return [H.cyl([Math.cos(a) * r, Math.sin(a) * r, z0], [Math.cos(a) * r, Math.sin(a) * r, z1], rad, rad, 10), m]; });

  const spF = { c: F, key: 'front' }, spR = { c: R, key: 'rear' }, LW = { rig: 'lower' }, SW = { rig: 'swing' };
  P('Vorderreifen 120/70 ZR17 (Supermoto)', RB, 'Strassenreifen 120/70 ZR17 mit runder Kontur, schrägen Profilrillen und leicht angefahrener Lauffläche.', [tire(TF.R, TF.w, 11), ringText(0.232, 0.246, TF.w / 2 - 0.0006, 1, sideF), ringText(0.232, 0.246, TF.w / 2 - 0.0006, -1, sideF)], { spin: spF, ...LW });
  P('Felge vorne 3.50 × 17" (schwarz, Gold-Schrift)', RB, 'Schwarz eloxierte Supermoto-Felge 3.50 × 17" mit goldener Beschriftung.', [[rimGeo(RIM17, 0.092), M.rim], ringText(RIM17 - 0.019, RIM17 - 0.008, 0.0452, 1, rimF), ringText(RIM17 - 0.019, RIM17 - 0.008, 0.0452, -1, rimF)], { spin: spF, ex: [0, 0, 0.16], ...LW });
  P('Speichen vorne (36 Stück)', RB, '36 Edelstahlspeichen in Dreifach-Kreuzung mit silbernen Nippeln.', spokes(0.057, -0.066, 0.066, RIM17 - 0.032), { spin: spF, ex: [0, 0, 0.3], ...LW });
  P('Nabe vorne (blau eloxiert)', RB, 'CNC-gefräste, blau eloxierte Supermoto-Vorderradnabe.', hub(-0.066, 0.066, 0.058), { spin: spF, ex: [0, 0, 0.44], ...LW });
  P('Bremsscheibe vorne Ø 310 mm (schwimmend)', RB, 'Schwimmend gelagerte Supermoto-Bremsscheibe 310 mm mit Wave-Kontur und schwarzem Träger, links.',
    [[H.extrude(rotorRing(0.155, 0.118, 12, 54, 0.0034), -0.0725, -0.0675, 0.0006), M.disc], [H.extrude(carrier(0.1165, 0.034, 6), -0.0735, -0.0665, 0.001), M.aluBlack], ...ringBolts(12, 0.1172, -0.0745, -0.0655, 0.0052, 0.1, M.alu), ...ringBolts(6, 0.043, -0.077, -0.066, 0.0045, 0.3)], { spin: spF, ex: [0, 0, -0.28], ...LW });
  P('Vorderachse mit Sturzpads', RB, 'Steckachse mit langen, schwarzen Achs-Sturzpads auf beiden Seiten.',
    [[H.cyl([...F, -0.15], [...F, 0.15], 0.011), M.steel], ...S.flatMap(s => [[H.cyl([...F, 0.128 * s], [...F, 0.146 * s], 0.0185, 0.0185, 32), M.alu], [H.cyl([...F, 0.146 * s], [...F, 0.196 * s], 0.0165, 0.0165, 32), M.satin], [H.cyl([...F, 0.196 * s], [...F, 0.199 * s], 0.0165, 0.0145, 32), M.satin], [H.cyl([...F, 0.197 * s], [...F, 0.2 * s], 0.006, 0.006, 6), M.steel]])], { ex: [0, 0, 0.1], ...LW });
  const fca = 158 * D, fcr = 0.139, cc0 = [Math.cos(fca) * fcr, Math.sin(fca) * fcr], crot = [0, 0, fca + Math.PI / 2];
  const cO = (r, t, z) => [Math.cos(fca) * (fcr + r) - Math.sin(fca) * t, Math.sin(fca) * (fcr + r) + Math.cos(fca) * t, z];
  P('Bremssattel vorne (radial, 4 Kolben)', RB, 'Radial verschraubter Vierkolben-Bremssattel mit gefrästem Adapter für die 310-mm-Scheibe.',
    [...[-0.087, -0.053].map(z => [fg(H.at(H.box(0.112, 0.046, 0.024, 0.011, 4), [cc0[0], cc0[1], z], crot)), M.castD]), [fg(H.at(H.box(0.09, 0.018, 0.058, 0.006), cO(0.02, 0, -0.07), crot)), M.castD],
     ...[-0.026, 0.026].flatMap(t => [-0.1, -0.0405].map(z => [fg(H.cyl(cO(-0.002, t, z), cO(-0.002, t, z + (z < -0.07 ? -0.003 : 0.003)), 0.0145, 0.013, 24)), M.alu])), ...[-0.076, -0.064].map(z => [fg(H.at(H.box(0.078, 0.03, 0.005, 0.002), [cc0[0], cc0[1], z], crot)), M.black]),
     [fg(H.extrude(H.poly(rp([[0.018, -0.03, 0.01], [0.022, 0.045, 0.01], [cc0[0] + 0.012, cc0[1] + 0.056, 0.01], [cc0[0] - 0.014, cc0[1] - 0.05, 0.01]])), -0.112, -0.1, 0.003)), M.aluBlack], ...[-0.047, 0.047].map(t => [fg(H.cyl(cO(-0.004, t, -0.116), cO(-0.004, t, -0.05), 0.005, 0.005, 8)), M.steel])], { ex: [0, 0, -0.4], ...LW });
  P('Bremsleitung vorne', RB, 'Bremsleitung im Bogen hinter der Lampenmaske, vor dem Lampenträger am linken Gabelholm hinunter zum Sattel.',
    [[H.tube([[1.01, 1.205, 0.17], [1.035, 1.255, 0.115], [1.062, 1.284, 0.045], [1.082, 1.282, -0.02], [1.091, 1.245, -0.068], [1.098, 1.205, -0.082], [1.117, 1.168, -0.088], [1.139, 1.12, -0.094], [1.167, 1.06, -0.099], fp(0.047, 0.77, -0.103), fp(0.0545, 0.665, -0.108), fp(0.046, 0.55, -0.12), fp(0.042, 0.4, -0.136), fp(0.03, 0.27, -0.15), fp(-0.05, 0.2, -0.14), fp(cc0[0] - 0.01, cc0[1] + 0.07, -0.09)], 0.0036, 160, 8), M.hose], [fg(H.at(H.box(0.02, 0.014, 0.018, 0.004), [0.036, 0.42, -0.134])), M.black]], { rig: 'steer' });

  P('Hinterreifen 160/60 ZR17 (Supermoto)', RB, 'Strassenreifen 160/60 ZR17 mit runder Kontur und Profilrillen.', [tire(TR.R, TR.w, 10), ringText(0.235, 0.25, TR.w / 2 - 0.0006, 1, sideR), ringText(0.235, 0.25, TR.w / 2 - 0.0006, -1, sideR)], { spin: spR, ...SW });
  P('Felge hinten 4.50 × 17" (schwarz, Gold-Schrift)', RB, 'Schwarz eloxierte Supermoto-Felge 4.50 × 17".', [[rimGeo(RIM17, 0.116), M.rim], ringText(RIM17 - 0.019, RIM17 - 0.008, 0.0572, 1, rimF), ringText(RIM17 - 0.019, RIM17 - 0.008, 0.0572, -1, rimF)], { spin: spR, ex: [0, 0, 0.18], ...SW });
  P('Speichen hinten (36 Stück)', RB, '36 Edelstahlspeichen in Dreifach-Kreuzung mit silbernen Nippeln.', spokes(0.06, -0.062, 0.06, RIM17 - 0.032), { spin: spR, ex: [0, 0, 0.32], ...SW });
  P('Nabe hinten (blau eloxiert)', RB, 'Blau eloxierte Hinterradnabe mit Kettenradträger.', [...hub(-0.062, 0.06, 0.061), [H.lathe([[0.03, -0.079], [0.058, -0.079], [0.062, -0.07], [0.05, -0.05], [0.03, -0.05]], 60), M.hub]], { spin: spR, ex: [0, 0, 0.46], ...SW });
  P('Bremsscheibe hinten Ø 220 mm', RB, 'Wave-Bremsscheibe 220 mm, rechts.', [[H.extrude(rotorRing(0.11, 0.082, 10, 36, 0.003), 0.066, 0.0705, 0.0006), M.disc], [H.extrude(carrier(0.0835, 0.032, 5), 0.066, 0.0705, 0.0006), M.disc], ...ringBolts(5, 0.044, 0.064, 0.0745)], { spin: spR, ex: [0, 0, 0.3], ...SW });
  P('Kettenrad hinten (50 Zähne)', 'Antrieb', 'Schwarz eloxiertes Aluminium-Kettenrad mit 50 Zähnen und Entlastungstaschen.', [[H.extrude(gear(0.1264, 50, 0.036, true), -0.0852, -0.0788, 0.001), M.sprocket], ...ringBolts(6, 0.055, -0.09, -0.074, 0.0052, 0.0)], { spin: spR, ex: [0, 0, -0.32], ...SW });
  P('Hinterachse mit Sturzpads', RB, 'Steckachse mit Achsmutter und schwarzen Sturzpads.', [[H.cyl([...R, -0.15], [...R, 0.15], 0.0115), M.steel], ...S.flatMap(s => [[H.cyl([...R, 0.127 * s], [...R, 0.14 * s], 0.0185, 0.0185, 6), M.alu], [H.cyl([...R, 0.14 * s], [...R, 0.186 * s], 0.0165, 0.016, 32), M.satin], [H.cyl([...R, 0.186 * s], [...R, 0.189 * s], 0.006, 0.006, 6), M.steel]])], { ex: [0, 0, 0.1], ...SW });
  const rca = 38 * D, rcr = 0.098, rcp = [Math.cos(rca) * rcr, 0.34 + Math.sin(rca) * rcr];
  P('Bremssattel hinten', RB, 'Einkolbensattel hinten mit Sattelträger, oberhalb der Schwinge.',
    [[H.at(H.box(0.078, 0.04, 0.026, 0.012, 4), [...rcp, 0.0865], [0, 0, rca + Math.PI / 2]), M.cast], [H.at(H.box(0.066, 0.034, 0.018, 0.008, 3), [...rcp, 0.054], [0, 0, rca + Math.PI / 2]), M.cast], [H.cyl([...rcp, 0.09], [...rcp, 0.108], 0.017, 0.015, 28), M.alu], [H.at(H.box(0.03, 0.01, 0.05, 0.004), [rcp[0] + 0.02, rcp[1] + 0.018, 0.07], [0, 0, rca + Math.PI / 2]), M.cast]], { ex: [0, 0, 0.42], ...SW });

  // ======================================================================
  // ANTRIEB
  // ======================================================================
  const AN = 'Antrieb';
  P('Ritzel (14 Zähne)', AN, 'Antriebsritzel auf der Getriebeausgangswelle.', [[H.extrude(gear(0.0357, 14, 0.011), -0.0852, -0.0788, 0.001), M.steel], [H.cyl([0, 0, -0.094], [0, 0, -0.084], 0.015, 0.015, 6), M.steel], ...ringBolts(6, 0.022, -0.087, -0.078, 0.003, 0, M.black)], { spin: { c: PIN, key: 'pinion' }, ex: [0, 0, -0.3] });
  P('Ritzelschutz', AN, 'Schwarzer Bügel über dem Ritzel, schützt das Gehäuse bei Kettenriss.', [[H.extrude(H.poly(rp([[0.715, 0.468, 0.006], [0.7, 0.515, 0.02], [0.66, 0.541, 0.03], [0.56, 0.563, 0.004], [0.556, 0.546, 0.004], [0.64, 0.522, 0.03], [0.678, 0.5, 0.02], [0.694, 0.462, 0.006]])), -0.108, -0.092, 0.004), M.black], bolt(0.703, 0.48, -0.108, -1), bolt(0.66, 0.531, -0.108, -1), [H.at(H.box(0.05, 0.005, 0.012, 0.002), [0.64, 0.515, -0.1], [0, 0, 0.35]), M.black]], { ex: [0, 0, -0.35] });
  const chainPts = (() => {
    const c1 = PIN, r1 = 0.0357, c2 = R, r2 = 0.1264, dx = c2[0] - c1[0], dy = c2[1] - c1[1], Dd = Math.hypot(dx, dy), u = [dx / Dd, dy / Dd], w = [-u[1], u[0]], sb = (r1 - r2) / Dd, cb = Math.sqrt(1 - sb * sb);
    const mA = [sb * u[0] + cb * w[0], sb * u[1] + cb * w[1]], mB = [sb * u[0] - cb * w[0], sb * u[1] - cb * w[1]], top = mA[1] > mB[1] ? mA : mB, bot = top === mA ? mB : mA, pts = [];
    const arc = (c, r, m0, m1, th0, n) => { const a0 = Math.atan2(m0[1], m0[0]), a1 = Math.atan2(m1[1], m1[0]); let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; const alt = d > 0 ? d - 2 * Math.PI : d + 2 * Math.PI, th = Math.atan2(th0[1], th0[0]); if (Math.cos(a0 + alt / 2 - th) > Math.cos(a0 + d / 2 - th)) d = alt; for (let i = 1; i <= n; i++) { const a = a0 + d * i / n; pts.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } };
    pts.push([c1[0] + r1 * top[0], c1[1] + r1 * top[1]]);
    // leichter Durchhang im oberen und unteren Trum
    const sag = (a, b, s) => { for (let i = 1; i < 14; i++) { const t = i / 14; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s * 4 * t * (1 - t)]); } };
    sag(pts[0], [c2[0] + r2 * top[0], c2[1] + r2 * top[1]], 0.004); pts.push([c2[0] + r2 * top[0], c2[1] + r2 * top[1]]); arc(c2, r2, top, bot, u, 60);
    sag([c2[0] + r2 * bot[0], c2[1] + r2 * bot[1]], [c1[0] + r1 * bot[0], c1[1] + r1 * bot[1]], 0.012); pts.push([c1[0] + r1 * bot[0], c1[1] + r1 * bot[1]]); arc(c1, r1, bot, top, [-u[0], -u[1]], 20); return pts;
  })();
  const chain = (() => {
    const cum = [0]; for (let i = 1; i < chainPts.length; i++) cum.push(cum[i - 1] + Math.hypot(chainPts[i][0] - chainPts[i - 1][0], chainPts[i][1] - chainPts[i - 1][1]));
    const L = cum[cum.length - 1], N = Math.round(L / 0.015875 / 2) * 2, pitch = L / N;
    // echte Kettenlasche (Achterform) + Bolzen
    const pl = new THREE.Shape(), r = 0.0066, hp = pitch / 2; pl.moveTo(-hp, -r); pl.quadraticCurveTo(0, -r * 0.62, hp, -r); pl.absarc(hp, 0, r, -Math.PI / 2, Math.PI / 2, false); pl.quadraticCurveTo(0, r * 0.62, -hp, r); pl.absarc(-hp, 0, r, Math.PI / 2, Math.PI * 1.5, false);
    const plate = (z, t) => { const g = new THREE.ExtrudeGeometry(pl, { depth: t, bevelEnabled: false, curveSegments: 5 }); g.translate(0, 0, z - t / 2); return g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g; };
    const pin = (x, l, rad) => { const g = new THREE.CylinderGeometry(rad, rad, l, 8, 1); g.rotateX(Math.PI / 2); g.translate(x, 0, 0); return g.toNonIndexed(); };
    const merge = gs => { const p = [], n = []; gs.forEach(g => { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g; };
    const outerG = merge([plate(0.0072, 0.0018), plate(-0.0072, 0.0018), pin(-hp, 0.0185, 0.0024), pin(hp, 0.0185, 0.0024)]), innerG = merge([plate(0.0049, 0.0018), plate(-0.0049, 0.0018), pin(-hp, 0.0085, 0.0048), pin(hp, 0.0085, 0.0048)]);
    const mO = mk({ color: 0xa58d63, metalness: 0.95, roughness: 0.32 }), mI = mk({ color: 0x6d6a63, metalness: 0.95, roughness: 0.38 });
    const ims = [new THREE.InstancedMesh(outerG, mO, N / 2), new THREE.InstancedMesh(innerG, mI, N / 2)], m = new THREE.Matrix4(), q = new THREE.Quaternion(), zAx = new V3(0, 0, 1), one = new V3(1, 1, 1), pv = new V3(); let seg = 0;
    const at = s => { s = ((s % L) + L) % L; if (s < cum[seg] || s > cum[seg + 1]) { seg = 0; while (seg < cum.length - 2 && cum[seg + 1] < s) seg++; } const t = (s - cum[seg]) / (cum[seg + 1] - cum[seg] || 1), a = chainPts[seg], b = chainPts[seg + 1]; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
    const update = off => { for (let i = 0; i < N; i++) { const a = at(i * pitch + off), b = at((i + 1) * pitch + off); q.setFromAxisAngle(zAx, Math.atan2(b[1] - a[1], b[0] - a[0])); m.compose(pv.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, -0.082), q, one); ims[i % 2].setMatrixAt(i >> 1, m); } ims.forEach(i => { i.instanceMatrix.needsUpdate = true; }); };
    update(0); ims.forEach(i => i.computeBoundingSphere()); return { ims, update, N };
  })();
  P(`Antriebskette 5/8" × 1/4" (${chain.N} Glieder)`, AN, 'X-Ring-Kette, jedes Glied mit Laschen und Bolzen modelliert – läuft im Fahrmodus mit.', chain.ims, { chain: chain.update, ex: [0, 0, -0.42], rig: 'swing' });
  P('Kettenschleifer', AN, 'Schwarzer Kunststoff-Gleitschutz auf der Schwinge.', [[H.sweep([[0.53, 0.489, -0.086], [0.44, 0.487, -0.089], [0.34, 0.468, -0.092], [0.24, 0.443, -0.095]], 0.005, 0.017, { e: 0.5 }), M.black]], { ex: [0, 0, -0.25], rig: 'swing' });
  P('Kettenführung', AN, 'Schwarze Kettenführung unter der Schwinge.', [[H.extrude(H.poly(rp([[0.2, 0.345, 0.006], [0.1, 0.318, 0.006], [0.085, 0.245, 0.012], [0.135, 0.215, 0.012], [0.215, 0.268, 0.012]])), -0.104, -0.096, 0.003), M.black], [H.extrude(H.poly(rp([[0.2, 0.345, 0.006], [0.1, 0.318, 0.006], [0.085, 0.245, 0.012], [0.135, 0.215, 0.012], [0.215, 0.268, 0.012]])), -0.07, -0.062, 0.003), M.black], [H.cyl([0.18, 0.33, -0.107], [0.18, 0.33, -0.06], 0.006), M.steel], [H.cyl([0.11, 0.305, -0.107], [0.11, 0.305, -0.06], 0.006), M.steel]], { ex: [0, 0, -0.3], rig: 'swing' });

  // ======================================================================
  // MOTOR (510,9 cm³ Einzylinder)
  // ======================================================================
  const MO = 'Motor', shp = (pts, r) => H.poly(rp(pts, r));
  P('Kurbelgehäuse', MO, 'Zweiteiliges Druckguss-Kurbelgehäuse mit Kurbelwelle und 6-Gang-Getriebe, rohes Aluminium.',
    [[H.extrude(shp([[0.592, 0.45], [0.605, 0.4], [0.66, 0.366], [0.77, 0.36], [0.845, 0.388], [0.876, 0.44], [0.882, 0.51], [0.862, 0.56], [0.77, 0.575], [0.7, 0.592], [0.63, 0.575], [0.598, 0.52]], 0.03), -0.074, 0.076, 0.01), M.cast],
     // Rippen und Verschraubung links
     ...[0, 1, 2, 3].map(k => [H.at(H.box(0.046, 0.006, 0.02, 0.002), [0.695 - k * 0.004, 0.462 - k * 0.0145, -0.078], [0, 0, -0.55]), M.cast]),
     [H.extrude(shp([[0.6, 0.41], [0.65, 0.372], [0.73, 0.366], [0.735, 0.402], [0.69, 0.425], [0.64, 0.432]], 0.014), -0.092, -0.07, 0.006), M.cast],
     ...[[0.652, 0.391, 0.017], [0.685, 0.386, 0.013], [0.62, 0.412, 0.009]].map(q => [H.cyl([q[0], q[1], -0.09], [q[0], q[1], -0.101], q[2], q[2] * 0.94, 28), M.cast]),
     [H.extrude(shp([[0.695, 0.545], [0.66, 0.575], [0.71, 0.6], [0.752, 0.585], [0.742, 0.545]], 0.012), -0.094, -0.07, 0.005), M.cast],
     ...[[0.7, 0.55], [0.672, 0.573], [0.712, 0.592], [0.742, 0.58], [0.738, 0.53], [0.724, 0.44], [0.742, 0.405], [0.605, 0.44], [0.64, 0.37]].map(q => bolt(q[0], q[1], -0.093, -1, 0.0055))]);
  // rechter Seitendeckel
  const rc = [[0.602, 0.5], [0.62, 0.425], [0.658, 0.374], [0.72, 0.357], [0.8, 0.372], [0.843, 0.42], [0.864, 0.49], [0.85, 0.548], [0.8, 0.566], [0.765, 0.586], [0.715, 0.594], [0.652, 0.592], [0.612, 0.56]];
  P('Kupplungsdeckel innen', MO, 'Rechter Motordeckel aus Aluminium über Kupplung, Ölpumpen und Wasserpumpe, mit umlaufender Verschraubung.',
    [[H.extrude(shp(rc, 0.03), 0.074, 0.104, 0.012), M.cast], [H.lathe([[0.076, 0.1], [0.096, 0.1], [0.094, 0.112], [0.088, 0.117], [0.076, 0.117]], 72).translate(0.687, 0.498, 0), M.cast],
     ...rc.filter((_, i) => i % 2 === 0).map(q => { const x = 0.733 + (q[0] - 0.733) * 0.955, y = 0.475 + (q[1] - 0.475) * 0.94; return [H.cyl([x, y, 0.09], [x, y, 0.108], 0.0088, 0.008, 20), M.cast]; }), ...rc.filter((_, i) => i % 2 === 0).map(q => bolt(0.733 + (q[0] - 0.733) * 0.955, 0.475 + (q[1] - 0.475) * 0.94, 0.108, 1, 0.005)),
     [H.at(H.box(0.05, 0.05, 0.02, 0.008), [0.822, 0.4, 0.1], [0, 0, 0.8]), M.cast]]);
  const cc = [0.687, 0.498], cLogo = H.canvasTex(512, 512, (c, w) => {
    c.clearRect(0, 0, w, w); c.strokeStyle = 'rgba(52,28,16,.85)'; c.fillStyle = 'rgba(52,28,16,.85)'; c.lineWidth = 13; c.lineJoin = 'round';
    c.beginPath(); c.roundRect(w * 0.33, w * 0.37, w * 0.34, w * 0.34, 38); c.stroke(); c.font = '900 135px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', w * 0.5, w * 0.55);
    [0.38, 0.5, 0.62].forEach(x => { c.beginPath(); c.arc(w * x, w * 0.31, 13, 0, 7); c.fill(); });
  });
  P('Kupplungsdeckel aussen (kupfer)', MO, 'Kupferfarbener Kupplungsdeckel mit erhabenen Rippen – Markenzeichen der Husqvarna-Motoren 2020.',
    [[H.lathe([[0.081, 0.112], [0.0815, 0.128], [0.078, 0.134], [0.07, 0.1365], [0.066, 0.1335], [0.03, 0.1345], [0, 0.135]], 96).translate(cc[0], cc[1], 0), M.copper],
     ...[0, 1, 2, 3].map(k => [H.tube(Array.from({ length: 7 }, (_, i) => { const a = (150 + i * 14) * D, r = 0.03 + k * 0.0105; return [cc[0] + Math.cos(a) * r - 0.004, cc[1] + Math.sin(a) * r, 0.1345]; }), 0.0028, 24, 8), M.copper]),
     [new THREE.PlaneGeometry(0.12, 0.12).translate(cc[0] + 0.012, cc[1], 0.1354), mk({ map: cLogo, transparent: true, metalness: 0.6, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })],
     ...[20, 95, 165, 235, 300].map(a => bolt(cc[0] + Math.cos(a * D) * 0.0745, cc[1] + Math.sin(a * D) * 0.0745, 0.1345, 1, 0.0045))], { ex: [0, 0, 0.25] });
  P('Öleinfüllstutzen', MO, 'Schwarzer Einfüllstutzen oben am Kupplungsdeckel.', [[H.cyl([0.703, 0.586, 0.098], [0.708, 0.598, 0.116], 0.015, 0.0145, 28), M.black], [H.at(H.box(0.026, 0.006, 0.008, 0.002), [0.7085, 0.6, 0.119], [0.6, 0, 0]), M.black]], { ex: [0, 0.05, 0.25] });
  P('Wasserpumpe', 'Kühlung', 'Gegossenes Wasserpumpengehäuse mit Anschlussrohren vorne rechts am Motor.',
    [[H.cyl([0.79, 0.45, 0.1], [0.79, 0.45, 0.124], 0.0245, 0.022, 36), M.cast], [H.cyl([0.79, 0.45, 0.124], [0.79, 0.45, 0.129], 0.0125, 0.012, 24), M.alu], [H.cyl([0.797, 0.458, 0.114], [0.862, 0.5, 0.108], 0.0125, 0.0115, 24), M.cast], [H.cyl([0.776, 0.532, 0.106], [0.862, 0.546, 0.106], 0.0165, 0.0145, 24), M.cast], [H.cyl([0.856, 0.496, 0.108], [0.866, 0.5025, 0.108], 0.0145, 0.0145, 24), M.steel], ...[[0.772, 0.474], [0.81, 0.432], [0.768, 0.43], [0.812, 0.506]].map(q => bolt(q[0], q[1], 0.106, 1, 0.0055))], { ex: [0, 0, 0.25] });
  P('Ölfilterdeckel', MO, 'Verschraubte Deckel der Ölfilter.', [[H.cyl([0.826, 0.4, 0.106], [0.826, 0.4, 0.117], 0.018, 0.017, 28), M.cast], [H.cyl([0.826, 0.4, 0.117], [0.826, 0.4, 0.121], 0.0075, 0.0075, 6), M.steel]], { ex: [0, 0, 0.25] });
  P('Öl-Schauglas', MO, 'Schauglas für den Ölstand.', [[H.cyl([0.74, 0.377, 0.1], [0.74, 0.377, 0.109], 0.0095, 0.0095, 24), M.fluid], [H.lathe([[0.0095, 0.1], [0.013, 0.1], [0.013, 0.11], [0.0095, 0.11]], 32).translate(0.74, 0.377, 0), M.alu]], { ex: [0, 0, 0.25] });
  P('Zündungsdeckel (kupfer)', MO, 'Linker, kupferfarbener Motordeckel über Lichtmaschine und Zündgeber mit glatter, erhabener Fläche.',
    [[H.extrude(shp([[0.857, 0.475], [0.847, 0.425], [0.8, 0.396], [0.752, 0.41], [0.731, 0.452], [0.722, 0.512], [0.738, 0.545], [0.772, 0.532], [0.8, 0.536], [0.818, 0.55], [0.848, 0.525]], 0.02), -0.112, -0.074, 0.007), M.copperD],
     [H.extrude(shp([[0.842, 0.458], [0.826, 0.424], [0.795, 0.41], [0.764, 0.424], [0.75, 0.46], [0.741, 0.508], [0.752, 0.526], [0.79, 0.514], [0.826, 0.496]], 0.018), -0.127, -0.108, 0.007), M.copper],
     ...[[0.84, 0.53], [0.846, 0.44], [0.8, 0.403], [0.743, 0.425], [0.73, 0.525], [0.773, 0.526]].map(q => bolt(q[0], q[1], -0.112, -1, 0.0058))], { ex: [0, 0, -0.25] });
  P('Steuerkettenspanner-Deckel', MO, 'Runder Verschlussdeckel vorne links am Zylinderfuss.', [[H.cyl([0.886, 0.512, -0.07], [0.886, 0.512, -0.092], 0.025, 0.023, 36), M.cast], [H.cyl([0.886, 0.512, -0.092], [0.886, 0.512, -0.096], 0.0145, 0.0145, 28), M.alu], [H.at(H.box(0.02, 0.003, 0.003, 0.0005), [0.886, 0.512, -0.0965], [0, 0, 0.4]), M.black]], { ex: [0, 0, -0.25] });
  // Zylinder und Kopf, 8° nach vorne geneigt
  const ct = -8 * D, cy = (t, f = 0) => [C[0] + 0.004 + Math.sin(8 * D) * t + Math.cos(8 * D) * f, C[1] + Math.cos(8 * D) * t - Math.sin(8 * D) * f];
  const cbox = (w, h, d, t, f, m, z = 0, r = 0.008) => [H.at(H.box(w, h, d, r, 3), [...cy(t, f), z], [0, 0, ct]), m];
  P('Zylinder (Bohrung 95 mm)', MO, 'Flüssigkeitsgekühlter Aluminiumzylinder, 95 × 72 mm, zusammen 510,9 cm³.',
    [cbox(0.116, 0.09, 0.124, 0.128, 0, M.cast), cbox(0.124, 0.007, 0.132, 0.1, 0, M.cast, 0, 0.003), cbox(0.124, 0.006, 0.132, 0.168, 0, M.castD, 0, 0.002),
     ...S.flatMap(s => [-0.03, 0.022].map(f => cbox(0.007, 0.062, 0.01, 0.13, f, M.cast, 0.064 * s, 0.003))), ...S.flatMap(s => [-0.05, 0.05].map(f => { const q = cy(0.105, f); return bolt(q[0], q[1], 0.064 * s, s, 0.006); }))]);
  P('Zylinderkopf (SOHC, 4 Ventile)', MO, 'Zylinderkopf mit obenliegender Nockenwelle, Schlepphebeln und vier Titanventilen.',
    [cbox(0.132, 0.062, 0.146, 0.204, 0, M.cast, 0, 0.012), cbox(0.05, 0.05, 0.07, 0.202, 0.072, M.cast, 0, 0.014), cbox(0.05, 0.05, 0.07, 0.212, -0.07, M.cast, 0, 0.014),
     ...S.flatMap(s => [-0.045, -0.015, 0.015, 0.045].map(f => cbox(0.005, 0.052, 0.008, 0.204, f, M.castD, 0.073 * s, 0.002))), ...S.flatMap(s => [-0.052, 0.052].map(f => { const q = cy(0.222, f); return bolt(q[0], q[1], 0.074 * s, s, 0.0068); })),
     [H.cyl([...cy(0.21, 0.0), 0.07], [...cy(0.21, 0.0), 0.086], 0.024, 0.022, 32), M.cast]]);
  P('Ventildeckel', MO, 'Schwarzer Ventildeckel über der Nockenwelle.', [cbox(0.12, 0.036, 0.126, 0.252, 0, M.satin, 0, 0.013), ...S.flatMap(s => [-0.045, 0.045].map(f => { const q = cy(0.268, f); return [H.cyl([q[0], q[1], 0.048 * s], [q[0] + 0.001, q[1] + 0.008, 0.048 * s], 0.006, 0.006, 6), M.steel]; }))]);
  P('Zündspule mit Kerzenstecker', 'Elektrik & Licht', 'Stabzündspule direkt auf der Zündkerze.', [[H.cyl([...cy(0.262)], [...cy(0.3)], 0.0155), M.black]]);
  P('Motorhalter oben', RF, 'Silberne Haltelaschen zwischen Zylinderkopf und Rahmen.', S.map(s => [H.extrude(shp([[0.742, 0.655, 0.008], [0.728, 0.69, 0.02], [0.7, 0.722, 0.01], [0.672, 0.722, 0.01], [0.668, 0.704, 0.01], [0.69, 0.7, 0.01], [0.712, 0.668, 0.02], [0.724, 0.645, 0.006]], 0.008), s > 0 ? 0.088 : -0.095, s > 0 ? 0.095 : -0.088, 0.002), M.alu]));
  P('Elektrostarter', MO, 'Schwarzer Anlasser hinter dem Zylinder.', [[H.cyl([0.655, 0.6, -0.082], [0.655, 0.6, 0.03], 0.029, 0.029, 32), M.black], [H.cyl([0.655, 0.6, -0.094], [0.655, 0.6, -0.082], 0.02, 0.026, 32), M.black], bolt(0.67, 0.615, -0.09, -1, 0.004)]);
  P('Kupplungsnehmerzylinder', MO, 'Nehmerzylinder der hydraulischen Kupplung.', [[H.cyl([0.683, 0.505, -0.074], [0.683, 0.505, -0.104], 0.0185, 0.0165, 28), M.aluBlack], [H.cyl([0.683, 0.505, -0.104], [0.683, 0.505, -0.107], 0.007, 0.007, 6), M.steel]], { ex: [0, 0, -0.3] });
  P('Kupplungsleitung', MO, 'Hydraulikleitung vom Lenker im Bogen zum Nehmerzylinder.', [[H.tube([[1.01, 1.205, -0.17], [1.05, 1.25, -0.11], [1.082, 1.25, -0.02], [1.08, 1.17, 0.05], [1.06, 1.03, 0.055], [1.0, 0.92, -0.02], [0.9, 0.84, -0.085], [0.76, 0.73, -0.1], [0.715, 0.61, -0.102], [0.685, 0.525, -0.1]], 0.0036, 160, 8), M.hose]]);
  // Motorschutz: Wanne aus einem Stück
  const skC = H.curve([[0.575, 0.332], [0.68, 0.322], [0.785, 0.331], [0.862, 0.366], [0.908, 0.44], [0.934, 0.525]]);
  P('Motorschutz', MO, 'Schwarzer Kunststoff-Unterfahrschutz, zieht sich seitlich an den Rahmenrohren hoch.',
    [[H.shell((u, v) => { const p = skC.getPointAt(u), t = skC.getTangentAt(u), n = [-t.y, t.x], w = 2 * v - 1, a = Math.abs(w), hw = 0.128 - 0.05 * ss(0.3, 0.95, u), up = 0.062 * Math.pow(Math.max(0, (a - 0.72) / 0.28), 1.6) * (1 - 0.4 * ss(0.75, 1, u)) + 0.003 * Math.sin(u * 60) * ss(0.7, 0.9, a) * 0; return [p.x + n[0] * up, p.y + n[1] * up, w * hw]; }, 60, 40, 0.0045), [M.matte, M.matte]]], { ex: [0, -0.25, 0] });

  // ======================================================================
  // ANSAUGUNG & TANK
  // ======================================================================
  const AS = 'Ansaugung & Kraftstoff', inA = cy(0.214, -0.092);
  P('Ansaugstutzen', AS, 'Gummi-Ansaugstutzen am Zylinderkopf.', [[H.cyl([inA[0], inA[1], 0], [0.688, 0.71, 0], 0.029, 0.027), M.rubber], [H.cyl([0.7, 0.703, 0], [0.708, 0.7, 0], 0.0315, 0.0315), M.steel]]);
  P('Drosselklappenkörper (Keihin EMS, 44 mm)', AS, 'Elektronische Einspritzung von Keihin mit 44-mm-Drosselklappe.', [[H.cyl([0.692, 0.708, 0], [0.628, 0.732, 0], 0.03, 0.03, 32), M.alu], [H.at(H.box(0.045, 0.045, 0.034, 0.008), [0.66, 0.722, 0.045]), M.black], [H.cyl([0.655, 0.722, -0.03], [0.655, 0.722, -0.052], 0.018, 0.016, 24), M.black]]);
  P('Einspritzdüse', AS, 'Kraftstoffeinspritzdüse.', [[H.cyl([0.682, 0.735, -0.01], [0.676, 0.775, -0.012], 0.0075), M.hub]]);
  P('Luftfilterkasten-Stutzen', AS, 'Gummiverbindung zum Luftfilterkasten.', [[H.cyl([0.628, 0.732, 0], [0.49, 0.78, 0], 0.034, 0.042), M.rubber]]);
  P('Luftfilterkasten', AS, 'Luftfilterkasten unter der Sitzbank, werkzeuglos zugänglich.', [[H.at(H.box(0.32, 0.17, 0.15, 0.03), [0.32, 0.78, 0], [0, 0, -0.12]), M.plasticIn]]);
  P('Luftfilter (Schaumstoff)', AS, 'Ölgetränkter Schaumstofffilter – im Röntgenmodus sichtbar.', [[H.cyl([0.22, 0.79, 0], [0.42, 0.78, 0], 0.06, 0.06, 30), M.filter]]);
  const tTop = fn([[0.66, 0.89], [0.75, 0.93], [0.83, 0.975], [0.9, 0.99], [0.95, 0.965], [0.985, 0.92]]), tBot = fn([[0.66, 0.79], [0.8, 0.775], [0.985, 0.8]]);
  const carbon = tex(64, 64, (c, w) => { c.fillStyle = '#0a0a0b'; c.fillRect(0, 0, w, w); for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) { const g = c.createLinearGradient(x * 16, 0, x * 16 + 16, 0); g.addColorStop(0, '#26282b'); g.addColorStop(1, '#3c3f43'); c.fillStyle = g; c.fillRect(x * 16, y * 16, 16, 16); } }, [110, 110]);
  const carbonM = gloss({ color: 0xffffff, map: carbon });
  const lobeR = rp([[0.694, 0.825, 0.01], [0.702, 0.765, 0.02], [0.738, 0.725, 0.02], [0.782, 0.703, 0.03], [0.866, 0.688, 0.012], [0.876, 0.825, 0.01]]);
  const lobeL = rp([[0.694, 0.825, 0.01], [0.708, 0.745, 0.02], [0.732, 0.675, 0.02], [0.762, 0.634, 0.015], [0.815, 0.616, 0.015], [0.888, 0.624, 0.016], [0.9, 0.7, 0.02], [0.908, 0.825, 0.01]]);
  const lobeZ = (x, y) => smin(0.171 - 0.10 * Math.max(0, 0.8 - y) - 0.02 * ss(0.78, 0.69, x), 0.165 + (0.835 - x) * 0.95 + (y - 0.62) * 0.12, 0.014);
  P('Kraftstofftank 8,5 l', AS, 'Kunststofftank mit ca. 8,5 l, seitlich tief heruntergezogen (links tiefer als rechts). Beim Umbau glanzschwarz mit Carbon-Einsatz.',
    [[H.loft({ x0: 0.66, x1: 0.985, nx: 40, na: 40, e: 0.5, endP: 5, top: tTop, bot: tBot, half: () => 0.092 }), M.plastic],
     [H.skin({ out: lobeR, z: (x, y) => lobeZ(x, y) - 0.004, t: 0.08, round: 0.014, cell: 0.005, axis: 'z+' }), [M.plastic, M.plasticIn]], [H.skin({ out: lobeL, z: lobeZ, t: 0.08, round: 0.014, cell: 0.005, axis: 'z-' }), [M.plastic, M.plasticIn]],
     [H.skin({ out: rp([[0.846, 0.79, 0.006], [0.862, 0.79, 0.004], [0.859, 0.705, 0.004], [0.832, 0.71, 0.006]]), z: (x, y) => lobeZ(x, y) - 0.0024, t: 0.002, round: 0.002, cell: 0.004, axis: 'z+' }), [carbonM, carbonM]],
     [H.skin({ out: rp([[0.712, 0.79, 0.004], [0.745, 0.79, 0.004], [0.76, 0.7, 0.004], [0.738, 0.69, 0.004], [0.72, 0.74, 0.01]]), z: (x, y) => lobeZ(x, y) + 0.0014, t: 0.002, round: 0.002, cell: 0.004, axis: 'z-' }), [carbonM, carbonM]],
     [H.cyl([0.905, 0.965], [0.893, 1.018], 0.036, 0.031, 36), M.plastic]], { ex: [0, 0.25, 0] });
  P('Tankdeckel', AS, 'Schwarzer Bajonett-Tankverschluss mit Entlüftungsschlauch.',
    [[H.cyl([0.894, 1.014], [0.8885, 1.038], 0.036, 0.034, 36), M.black], ...[0, 1, 2, 3, 4, 5].map(k => { const a = k / 6 * Math.PI * 2; return [H.at(H.box(0.012, 0.02, 0.008, 0.003), [0.891 + Math.cos(a) * 0.035, 1.027 - Math.cos(a) * 0.008, Math.sin(a) * 0.035], [0, -a, 0.22]), M.black]; }), [H.tube([[0.888, 1.036, 0], [0.905, 1.085, 0.005], [0.96, 1.1, 0.01], [1.02, 1.07, 0.015], [1.045, 1.0, 0.03]], 0.0034, 50, 8), M.hose]], { ex: [0, 0.35, 0] });
  P('Kraftstoffpumpe', AS, 'Im Tank eingebaute Kraftstoffpumpe (im Röntgenmodus sichtbar).', [[H.cyl([0.76, 0.79], [0.765, 0.9], 0.03, 0.03, 24), M.black]], { ex: [0, 0.2, 0] });
  P('Gaszüge', AS, 'Zwei Gaszüge vom Gasgriff zur Drosselklappe.', [0, 0.012].map(d => [H.tube([[1.0, 1.21 + d * 0.4, 0.275], [1.06, 1.262 + d, 0.17], [1.092, 1.265 + d, 0.05], [1.088, 1.17, -0.035 - d], [1.055, 1.02, -0.055], [0.95, 0.93, 0.03], [0.78, 0.8, 0.06], [0.67, 0.735, 0.055]], 0.0032, 140, 8), M.hose]));

  // ======================================================================
  // AUSPUFF
  // ======================================================================
  const AU = 'Auspuffanlage';
  const hdr = [[0.868, 0.662, 0.0], [0.915, 0.66, -0.008], [0.951, 0.618, -0.03], [0.966, 0.545, -0.044], [0.966, 0.478, -0.032], [0.961, 0.44, 0.005], [0.956, 0.43, 0.05], [0.947, 0.455, 0.097], [0.925, 0.505, 0.122], [0.889, 0.556, 0.137], [0.845, 0.597, 0.142], [0.79, 0.617, 0.14], [0.73, 0.624, 0.132], [0.67, 0.622, 0.116], [0.62, 0.608, 0.097], [0.57, 0.586, 0.084], [0.5, 0.578, 0.088], [0.42, 0.602, 0.112], [0.33, 0.647, 0.138]];
  // Anlauffarben: am Kopf bräunlich-violett, Bogen bronze, nach hinten goldgrau
  const heat = tex(2048, 32, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); [[0, '#5a4c49'], [0.08, '#6e4f45'], [0.2, '#7a5647'], [0.34, '#8e6a54'], [0.44, '#a08a6a'], [0.54, '#a48c62'], [0.66, '#9a8260'], [0.78, '#8b7d68'], [1, '#77716b']].forEach(q => g.addColorStop(...q)); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? '255,225,170' : '40,25,20'},.05)`; c.fillRect(Math.random() * w, 0, 1 + Math.random() * 9, h); } });
  const heatM = mk({ map: heat, metalness: 1, roughness: 0.3 });
  P('Krümmer (Edelstahl, Anlauffarben)', AU, 'Edelstahl-Krümmer mit der typischen Schleife vor dem Motor, danach rechts über den Kupplungsdeckel und innen am Rahmen vorbei. Farbe wie nach vielen Vollgas-Kilometern.',
    [[H.tube(hdr, 0.0202, 260, 24), heatM], [H.cyl([0.862, 0.664, 0], [0.876, 0.6635, 0], 0.031, 0.031, 6), M.steel], [H.sweep([[0.803, 0.6135, 0.1405], [0.782, 0.619, 0.1395]], 0.0225, 0.0225, { na: 24 }), heatM]]);
  const mR = new V3(0.0315, 0.806, 0.142), md = new V3(Math.cos(28.4 * D), -Math.sin(28.4 * D), 0), mAt = t => mR.clone().addScaledVector(md, t);
  const canM = mk({ map: H.decal([[-0.01, -0.07], [0.33, 0.07]], (c, X, Y, k) => {
    c.fillStyle = '#202124'; c.fillRect(0, 0, 9999, 9999); c.save(); c.translate(X(0.052), Y(0.004)); c.rotate(28.4 * D * -1 + 0.05); const u = 0.0215 * k; c.strokeStyle = c.fillStyle = '#f1f2f3'; c.lineWidth = u * 0.24;
    c.beginPath(); c.roundRect(-u * 0.82, -u * 0.7, u * 1.64, u * 1.6, u * 0.36); c.stroke(); c.font = `900 ${u * 1.25}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 0, u * 0.16);
    [-0.62, 0, 0.62].forEach(x => { c.beginPath(); c.arc(x * u, -u * 1.12 + Math.abs(x) * u * 0.2, u * 0.2, 0, 7); c.fill(); }); c.restore();
  }, 1400), roughness: 0.55, metalness: 0.2 });
  P('Schalldämpfer (schwarz)', AU, 'Schwarzer Endschalldämpfer mit silberner Endkappe, schräg unter dem rechten Seitenteil.',
    [[H.ovalTube(mAt(0), mAt(0.305), 0.0605, 0.047, 0.0605, 0.046, 0.72, 20, 48), canM], [H.ovalTube(mAt(0.3), mAt(0.365), 0.058, 0.045, 0.024, 0.024, 0.85, 14, 40), M.satin],
     [H.ovalTube(mAt(-0.05), mAt(-0.018), 0.043, 0.034, 0.0585, 0.0455, 0.72, 12, 48), M.silverCap], [H.ovalTube(mAt(-0.0185), mAt(0.004), 0.0612, 0.0477, 0.0612, 0.0477, 0.72, 6, 48), M.silverCap],
     [H.cyl(mAt(-0.062).add(new V3(0, -0.006, 0)), mAt(-0.04).add(new V3(0, -0.006, 0)), 0.0185, 0.0185, 28, true), M.steel], [H.cyl(mAt(-0.05).add(new V3(0, -0.006, 0)), mAt(-0.046).add(new V3(0, -0.006, 0)), 0.018, 0.018, 28), M.black],
     ...[-0.038, 0.038].map(q => { const p = mAt(0.0).addScaledVector(new V3(Math.sin(28.4 * D), Math.cos(28.4 * D), 0), q); return bolt(p.x + 0.004, p.y, 0.183, 1, 0.0035, M.steel, 0.004); })], { ex: [0, 0, 0.3] });
  P('Schalldämpfer-Halter', AU, 'Halter am Heckrahmen.', [[H.at(H.box(0.03, 0.05, 0.012, 0.004), [0.105, 0.842, 0.098], [0, 0, -0.4]), M.black], [H.cyl([0.105, 0.84, 0.07], [0.105, 0.84, 0.13], 0.006), M.steel]]);

  // ======================================================================
  // KÜHLUNG
  // ======================================================================
  const KU = 'Kühlung', rA = -0.41, rUp = [-Math.sin(rA), Math.cos(rA)], rC = [0.983, 0.775];
  M.radCore = mk({ map: tex(256, 256, (c, w, h) => { c.fillStyle = '#17181a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7d8388'; c.lineWidth = 2; for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 8) { c.beginPath(); c.moveTo(x, y + 6); c.lineTo(x + 4, y + 28); c.lineTo(x + 8, y + 6); c.stroke(); } c.fillStyle = '#a3a8ac'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 5); }, [2, 4]), metalness: 0.7, roughness: 0.45 });
  M.radFine = mk({ map: M.radCore.map.clone(), metalness: 0.7, roughness: 0.45 }); M.radFine.map.repeat.set(22, 30); M.radFine.map.needsUpdate = true;
  S.forEach(s => {
    const z = 0.118 * s;
    P(`Kühler ${side(s)}`, KU, 'Aluminium-Wasserkühler mit Lamellen, je einer links und rechts.',
      [[H.at(H.box(0.034, 0.265, 0.1, 0.003), [...rC, z], [0, 0, rA]), M.radCore], ...[0.142, -0.142].map(q => [H.at(H.box(0.04, 0.022, 0.106, 0.008, 3), [rC[0] + rUp[0] * q, rC[1] + rUp[1] * q, z], [0, 0, rA]), M.alu])], { ex: [0.05, 0, 0.25 * s] });
    P(`Kühlerschlauch oben ${side(s)}`, KU, 'Kühlmittelschlauch vom Zylinderkopf zum Kühler.', [[H.tube([[...cy(0.21, 0.05), 0.07 * s], [0.9, 0.71, 0.095 * s], [0.92, 0.78, 0.1 * s], [0.985, 0.88, 0.108 * s]], 0.012, 50, 12), M.hose]]);
    // Lüftergehäuse/Abdeckung hinter dem Kühler (schwarz sichtbar im Spalt)
    P(`Kühlerverkleidung innen ${side(s)}`, KU, 'Schwarzes Luftleitblech hinter dem Kühler.', [[H.skin({ out: rp([[0.87, 0.815, 0.008], [0.96, 0.83, 0.01], [0.955, 0.7, 0.01], [0.93, 0.632, 0.01], [0.88, 0.652, 0.012]]), z: (x, y) => 0.118 + 0.05 * ss(0.87, 0.96, x) + 0.0028 * Math.sin(y * 330), t: 0.02, round: 0.004, cell: 0.0045, axis: ax(s) }), [M.plasticIn, M.plasticIn]], bolt(0.905, 0.66, 0.136 * s, s, 0.007, M.cast)], { ex: [0.05, 0, 0.2 * s] });
  });
  P('Kühlerschlauch unten rechts', KU, 'Rücklauf vom rechten Kühler zur Wasserpumpe.', [[H.tube([[0.93, 0.645, 0.11], [0.912, 0.59, 0.105], [0.89, 0.53, 0.105], [0.862, 0.501, 0.108]], 0.0125, 40, 12), M.hose]]);
  P('Kühlerschlauch unten links', KU, 'Verbindung vom linken Kühler zum Motor.', [[H.tube([[0.93, 0.645, -0.11], [0.91, 0.6, -0.1], [0.885, 0.57, -0.07]], 0.0125, 30, 12), M.hose], [H.cyl([0.9, 0.585, -0.088], [0.893, 0.576, -0.079], 0.015, 0.015), M.steel]]);
  P('Kühlerlüfter', KU, 'Elektrischer Lüfter hinter dem rechten Kühler.', [[H.cyl([0.945, 0.785, 0.118], [0.965, 0.776, 0.118], 0.047, 0.047, 32), M.black]]);

  // ======================================================================
  // VERKLEIDUNG – Konturen aus dem Millimeter-Raster
  // ======================================================================
  const VK = 'Verkleidung & Sitzbank';
  // Kühler-/Tankspoiler aus einem Stück: Seitenfläche, geneigte Oberseite, nach innen gekantete Front
  const shOut = rp([[0.458, 0.803, 0.003], [0.535, 0.8445, 0.004], [0.743, 0.937, 0.05], [0.82, 0.976, 0.02], [0.845, 0.985, 0.02], [0.885, 0.986, 0.02], [0.93, 0.973, 0.02], [0.985, 0.944, 0.02], [1.012, 0.935, 0.012], [1.032, 0.947, 0.01], [1.1, 0.921, 0.012], [1.129, 0.898, 0.012], [1.146, 0.862, 0.012], [1.136, 0.842, 0.01], [1.06, 0.724, 0.03], [0.987, 0.625, 0.012], [0.944, 0.628, 0.008], [0.941, 0.7, 0.02], [0.941, 0.799, 0.012], [0.852, 0.802, 0.03], [0.76, 0.8, 0.03], [0.718, 0.79, 0.02], [0.676, 0.774, 0.02], [0.6, 0.784, 0.02]]);
  const vent = rp([[0.85, 0.9, 0.004], [0.892, 0.928, 0.006], [0.938, 0.918, 0.006], [0.944, 0.877, 0.006]]);
  const shS = fn([[0.45, 0.129], [0.54, 0.139], [0.66, 0.158], [0.8, 0.183], [0.94, 0.211], [1.02, 0.224], [1.16, 0.234]]), shC = fn([[0.45, 0.795], [0.55, 0.818], [0.68, 0.85], [0.82, 0.873], [0.94, 0.878], [1.04, 0.872], [1.15, 0.86]]), shK = fn([[0.45, 0.35], [0.6, 0.55], [0.75, 0.82], [0.86, 0.98], [0.98, 0.92], [1.05, 0.7], [1.15, 0.5]]), shF = fn([[0.62, 0.984], [0.74, 1.018], [0.86, 1.058], [0.95, 1.03]]);
  const shZ = (x, y) => {
    const side0 = shS(x) - 0.13 * Math.max(0, 0.8 - y) - 0.05 * Math.max(0, 0.82 - y) * ss(0.95, 0.7, x), topP = shS(x) - (y - shC(x)) * shK(x), xf = shF(y), front = shS(xf) + 0.004 - (x - xf) * 0.88 - 0.10 * Math.max(0, 0.8 - y);
    return smin(smin(side0, topP, 0.010), front, 0.007);
  };
  const shMat = s => deco([[0.45, 0.61], [1.15, 1.0]], (c, X, Y, k) => {
    c.fillStyle = BLK; c.fillRect(0, 0, 9999, 9999);
    // Ton-in-Ton-Emblem auf dem vorderen Spoiler
    c.save(); c.translate(X(1.0), Y(0.775)); if (s < 0) c.scale(-1, 1); c.rotate(s > 0 ? 0.2 : 0.2); c.strokeStyle = c.fillStyle = '#26292d'; const u = 0.05 * k; c.lineWidth = u * 0.22; c.beginPath(); c.roundRect(-u * 0.78, -u * 0.8, u * 1.56, u * 1.75, u * 0.35); c.stroke(); c.font = `900 ${u * 1.35}px Arial`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('H', 0, u * 0.12); c.restore();
    // Einsatz um den Lufteinlass mit silberner Kante
    path(c, X, Y, [[0.742, 0.912], [0.812, 0.952], [0.892, 0.936], [0.95, 0.924], [0.952, 0.87]]); c.fillStyle = '#0d0e0f'; c.fill(); c.strokeStyle = '#9ea2a6'; c.lineWidth = 0.0032 * k; c.beginPath(); c.moveTo(X(0.812), Y(0.952)); c.lineTo(X(0.952), Y(0.87)); c.lineTo(X(0.742), Y(0.912)); c.stroke();
    c.save(); c.translate(X(0.808), Y(0.921)); c.rotate(-0.22 * 1); if (s < 0) { c.scale(-1, 1); } c.font = `italic 900 ${0.017 * k}px "Arial Black", Arial`; c.fillStyle = '#c9cccf'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FE 501', 0, 0); c.restore();
  }, {}, 2048);
  S.forEach(s => P(`Tankspoiler ${side(s)}`, VK, 'Grosses Seitenteil von der Sitzbank bis vor den Kühler, glanzschwarz. Scharfe Kante vorne, geneigte Oberseite mit Lufteinlass zum Kühler.',
    [[H.skin({ out: shOut, holes: [vent], z: shZ, t: 0.004, round: 0.0045, cell: 0.0048, axis: ax(s) }), [shMat(s), M.plasticIn]],
     // Lufteinlass: Boden und Gitter
     [H.skin({ out: rp([[0.84, 0.895], [0.89, 0.935], [0.945, 0.925], [0.95, 0.87]], 0.004), z: (x, y) => shZ(x, y) - 0.03, t: 0.003, round: 0, cell: 0.008, axis: ax(s) }), [M.radFine, M.plasticIn]],
     bolt(1.02, 0.905, shZ(1.02, 0.905) * s - 0.001 * s, s, 0.0062, M.steel, 0.004), bolt(0.965, 0.652, shZ(0.965, 0.652) * s - 0.001 * s, s, 0.0062, M.steel, 0.004)], { ex: [0.04, 0.03, 0.3 * s] }));
  S.forEach(s => P(`Kühlerlamellen ${side(s)}`, VK, 'Schwarze Lamellen vor dem Kühler, leiten Luft hinein und halten Steine ab.', Array.from({ length: 9 }, (_, k) => { const q = -0.12 + k * 0.03; return [H.at(H.box(0.03, 0.005, 0.105, 0.002), [rC[0] + 0.036 + rUp[0] * q, rC[1] + rUp[1] * q, 0.118 * s], [0, 0, -0.75]), M.black]; }), { ex: [0.12, 0, 0.2 * s] }));

  // Seitenteil hinten
  const seatB = fn([[0.0148, 0.953], [0.044, 0.9385], [0.1695, 0.916], [0.295, 0.887], [0.42, 0.8616], [0.535, 0.8425], [0.6, 0.872], [0.68, 0.909], [0.743, 0.937], [0.822, 0.979]]);
  const topL = [0.05, 0.11, 0.17, 0.23, 0.295, 0.36, 0.42, 0.48, 0.528].map(x => [x, seatB(x) - 0.0015, 0]);
  const spR0 = [[0.0, 0.921, 0.004], ...topL, [0.462, 0.808, 0.004], [0.4635, 0.79, 0.01], [0.4565, 0.69, 0.006], [0.434, 0.697, 0.006], [0.3116, 0.764, 0], [0.161, 0.843, 0], [0.126, 0.868, 0.012], [0.121, 0.896, 0.012], [0.086, 0.913, 0]];
  const spL0 = [[0.0, 0.921, 0.004], ...topL, [0.467, 0.804, 0.006], [0.6, 0.782, 0.006], [0.588, 0.7, 0.02], [0.543, 0.64, 0.02], [0.514, 0.602, 0.008], [0.496, 0.61, 0.006], [0.4, 0.682, 0], [0.3, 0.75, 0], [0.2, 0.822, 0], [0.126, 0.868, 0.012], [0.121, 0.896, 0.012], [0.086, 0.913, 0]];
  const spZ = (x, y) => { const b = fn([[0, 0.079], [0.1, 0.095], [0.25, 0.122], [0.42, 0.134], [0.62, 0.137]])(x), t = seatB(Math.min(x, 0.53)), d = t - y; return b + 0.012 * ss(0, 0.05, d) - 0.0035 * ss(0.05, 0.2, d) - 0.05 * Math.max(0, 0.68 - y); };
  const spM = s => deco([[0, 0.59], [0.61, 0.96]], (c, X, Y, k) => { c.fillStyle = BLK; c.fillRect(0, 0, 9999, 9999); c.save(); c.translate(X(0.092), Y(0.918)); c.rotate(0.16); if (s < 0) c.scale(-1, 1); if (s < 0) c.rotate(0.0); c.font = `italic 800 ${0.0115 * k}px Arial`; c.fillStyle = '#d9dcdf'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HUSQVARNA', 0, 0); c.restore(); }, {}, 1800);
  S.forEach(s => P(`Seitenteil ${side(s)}`, VK, s > 0 ? 'Rechtes Seitenteil unter der Sitzbank, glanzschwarz; darunter schliesst die Schalldämpfer-Abdeckung an.' : 'Linkes Seitenteil, glanzschwarz, zieht sich tief hinunter bis zum Rahmen.', [[H.skin({ out: rp(s > 0 ? spR0 : spL0), z: spZ, t: 0.004, round: 0.004, cell: 0.005, axis: ax(s) }), [spM(s), M.plasticIn]]], { ex: [0, 0, 0.32 * s] }));
  // Untere Abdeckung (Schalldämpferschutz)
  const cvR = [[-0.004, 0.917, 0.004], [0.084, 0.909, 0], [0.117, 0.892, 0.01], [0.124, 0.864, 0.012], [0.161, 0.839, 0], [0.3116, 0.76, 0], [0.434, 0.693, 0], [0.527, 0.628, 0.008], [0.512, 0.553, 0.008], [0.454, 0.563, 0.02], [0.358, 0.592, 0.03], [0.278, 0.604, 0.006], [0.25, 0.655, 0.03], [0.161, 0.772, 0.04], [0.132, 0.82, 0.03], [0.092, 0.858, 0.02], [0.012, 0.901, 0]];
  const cvL = [[-0.004, 0.917, 0.004], [0.084, 0.909, 0], [0.117, 0.892, 0.01], [0.124, 0.864, 0.012], [0.2, 0.818, 0], [0.3, 0.746, 0], [0.4, 0.678, 0], [0.505, 0.602, 0.008], [0.508, 0.552, 0.008], [0.42, 0.572, 0.02], [0.318, 0.602, 0.02], [0.268, 0.648, 0.02], [0.2, 0.735, 0.03], [0.148, 0.8, 0.03], [0.1, 0.852, 0.02], [0.012, 0.901, 0]];
  const cvZ = (x, y) => { const e = 0.31 + (0.77 - y) * 0.32; return smin(0.188 - (x - e) * 0.21 - 0.05 * Math.max(0, 0.7 - y), 0.188 + (x - e) * 0.42, 0.02) - 0.03 * ss(0.05, 0.0, x) - 0.012 * ss(0.62, 0.55, y); };
  S.forEach(s => {
    P(s > 0 ? 'Schalldämpfer-Abdeckung' : 'Untere Seitenabdeckung links', VK, s > 0 ? 'Abdeckung über dem Schalldämpfer: Hitzeschutz und Halt für den Stiefel.' : 'Untere Abdeckung links, Gegenstück zur Schalldämpfer-Abdeckung.',
      [[H.skin({ out: rp(s > 0 ? cvR : cvL), z: (x, y) => cvZ(x, y) - (s < 0 ? 0.03 * ss(0.1, 0.3, x) : 0), t: 0.004, round: 0.005, cell: 0.005, axis: ax(s) }), [M.plastic2, M.plasticIn]],
       [H.skin({ out: rp(s > 0 ? [[0.42, 0.682, 0.006], [0.522, 0.626, 0.006], [0.51, 0.598, 0.01], [0.452, 0.618, 0.02], [0.427, 0.635, 0.012]] : [[0.396, 0.668, 0.006], [0.502, 0.596, 0.006], [0.502, 0.56, 0.008], [0.43, 0.59, 0.02], [0.41, 0.62, 0.012]]), z: (x, y) => cvZ(x, y) - (s < 0 ? 0.03 : 0) + 0.003, t: 0.004, round: 0.003, cell: 0.0045, axis: ax(s) }), [M.matte, M.matte]],
       ...[[0.161, 0.838], [0.302, 0.762]].map(q => [H.cyl([q[0], q[1] - 0.004, (cvZ(q[0], q[1]) - 0.012) * s], [q[0], q[1] - 0.004, (cvZ(q[0], q[1]) + 0.003) * s], 0.0115, 0.0105, 24), M.black]), bolt(0.5, 0.606, (cvZ(0.5, 0.606) - (s < 0 ? 0.03 : 0) + 0.002) * s, s, 0.0065)], { ex: [0, -0.08, 0.36 * s] });
  });

  // Sitzbank mit Rippenbezug
  const seatT = fn([[0.0148, 0.96], [0.045, 0.9595], [0.087, 0.957], [0.17, 0.9475], [0.295, 0.938], [0.387, 0.936], [0.462, 0.939], [0.546, 0.949], [0.629, 0.962], [0.713, 0.978], [0.7965, 0.99], [0.832, 0.986]]);
  const seatW = fn([[0.0148, 0.064], [0.06, 0.081], [0.17, 0.1], [0.3, 0.114], [0.42, 0.121], [0.53, 0.123], [0.6, 0.116], [0.7, 0.098], [0.78, 0.078], [0.832, 0.056]]);
  const sX = u => 0.0148 + 0.8172 * u;
  const seatMap = (u, v) => { const x = sX(u), a = v * Math.PI, ca = Math.cos(a), sa = Math.sin(a), yb = seatB(x) + 0.001, yt = seatT(x), hh = Math.max(0.003, yt - yb), k = ss(0.0, 0.03, u) * (1 - ss(0.985, 1, u)); const sy = Math.pow(Math.max(0, sa), 0.62), z = Math.sign(ca) * Math.pow(Math.abs(ca), 0.62) * seatW(x) * (1 - 0.20 * sy) * (0.72 + 0.28 * k); return [x, yb + hh * sy * (0.985 + 0.015 * sa), z]; };
  const seatTx = tex(2048, 1024, (c, w, h) => {
    c.fillStyle = '#1c1d1f'; c.fillRect(0, 0, w, h); c.fillStyle = '#101112'; for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) c.fillRect(x, y, 4, 4);
    c.fillStyle = '#eef0f1'; const X = x => (x - 0.0148) / 0.8172 * w;
    [0.128, 0.166, 0.204].forEach(x => { c.beginPath(); c.moveTo(X(x), h * 0.22); c.lineTo(X(x + 0.017), h * 0.22); c.lineTo(X(x + 0.034), h * 0.7); c.lineTo(X(x + 0.017), h * 0.7); c.closePath(); c.fill(); });
    c.save(); c.translate(X(0.083), h * 0.46); c.rotate(-Math.PI / 2); c.scale(1, 0.62); c.font = 'italic 900 120px "Arial Black", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('#501', 0, 0); c.restore();
  });
  const seatBp = bumpTex(2048, 1024, (c, w, h) => { c.fillStyle = '#888'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let y = 0; y < h; y += 8) for (let x = (y / 8 % 2) * 4; x < w; x += 8) c.fillRect(x, y, 4, 4); for (let x = 0; x < w; x += 118) { const g = c.createLinearGradient(x, 0, x + 26, 0); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(0,0,0,.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(x, 0, 26, h); } });
  P('Sitzbank', VK, 'Lange, schlanke Sitzbank mit schwarzem Gripper-Bezug, drei weissen Schrägstreifen und Startnummer hinten.',
    [[H.shell(seatMap, 110, 48, 0.004), [mk({ map: seatTx, bumpMap: seatBp, bumpScale: 1.6, roughness: 0.82, envMapIntensity: 0.6, sheen: 0.25, sheenRoughness: 0.6 }), M.plasticIn]],
     ...S.map(s => [H.tube(Array.from({ length: 26 }, (_, i) => { const p = seatMap(0.02 + 0.95 * i / 25, s > 0 ? 0.012 : 0.988); return [p[0], p[1], p[2] + 0.0006 * s]; }), 0.0018, 90, 6), M.black])], { ex: [0, 0.4, 0] });

  // Kotflügel vorne: erhöhte Mittelfläche, abgesetzte Flügel, stumpfe Spitze
  const ffT = fn([[1.1, 0.93], [1.17, 0.957], [1.23, 0.972], [1.33, 0.9705], [1.414, 0.963], [1.48, 0.951], [1.523, 0.9345], [1.556, 0.91], [1.607, 0.877], [1.661, 0.842]]), ffB = fn([[1.1, 0.872], [1.2, 0.901], [1.24, 0.91], [1.33, 0.921], [1.414, 0.92], [1.5, 0.899], [1.581, 0.866], [1.661, 0.833]]), ffW = fn([[1.1, 0.05], [1.17, 0.066], [1.25, 0.095], [1.34, 0.112], [1.44, 0.115], [1.53, 0.106], [1.6, 0.09], [1.661, 0.068]]), ffP = fn([[1.1, 0.032], [1.25, 0.05], [1.4, 0.05], [1.523, 0.042], [1.661, 0.03]]);
  const ffMap = (u, v) => { const w = 1 - 2 * v, a = Math.abs(w), x = 1.1 + 0.561 * u - 0.03 * ss(0.8, 1, u) * a * a - 0.012 * (1 - u) * a, W = ffW(x), pw = ffP(x), z = a < 0.3 ? a / 0.3 * pw : a < 0.48 ? pw + (a - 0.3) / 0.18 * 0.008 : pw + 0.008 + (a - 0.48) / 0.52 * (W - pw - 0.008), drop = ffT(x) - ffB(x), st = Math.min(0.009, drop * 0.35) * (1 - 0.75 * ss(1.5, 1.56, x)); let y = -0.0016 * (z / pw) * (z / pw) * (z < pw ? 1 : 0) - (z >= pw ? 0.0016 : 0); y -= st * ss(pw, pw + 0.008, z); const q = Math.max(0, (z - pw) / (W - pw)); y -= Math.max(0, drop - st - 0.0016) * (0.42 * q + 0.58 * Math.pow(q, 3.2)); return [x, ffT(x) + y, z * Math.sign(w)]; };
  P('Kotflügel vorne', VK, 'Hoch montierter Vorderradkotflügel mit erhöhter Mittelfläche und abgesetzten Flügeln, glanzschwarz.', [[H.shell(ffMap, 90, 100, 0.0032), [M.plastic, M.plasticIn]]], { ex: [0.1, 0.2, 0], rig: 'steer' });
  // Heck: Mittelgrat, seitliche Schrägflächen, stumpfes Ende
  const htT = fn([[-0.285, 0.957], [-0.2, 0.963], [-0.1, 0.963], [0.0, 0.958], [0.06, 0.95]]), htB = fn([[-0.285, 0.949], [-0.16, 0.936], [-0.1, 0.92], [-0.02, 0.906], [0.06, 0.9]]), htW = fn([[-0.285, 0.05], [-0.2, 0.062], [-0.1, 0.071], [0, 0.081], [0.06, 0.088]]);
  const htMap = (u, v) => { const w = 1 - 2 * v, a = Math.abs(w), x = -0.285 + 0.345 * u + 0.014 * (1 - u) * (1 - u) * a * a, W = htW(x), pw = 0.021 + 0.012 * u, z = a < 0.3 ? a / 0.3 * pw : a < 0.48 ? pw + (a - 0.3) / 0.18 * 0.009 : pw + 0.009 + (a - 0.48) / 0.52 * (W - pw - 0.009), drop = htT(x) - htB(x), st = 0.006 * ss(0, 0.12, u); let y = -st * ss(pw, pw + 0.009, z); const q = Math.max(0, (z - pw) / (W - pw)); y -= Math.max(0, drop - st) * (0.5 * q + 0.5 * Math.pow(q, 3)); return [x, htT(x) + y, z * Math.sign(w)]; };
  P('Kotflügel hinten', VK, 'Langes, schlankes Heck mit Mittelgrat und stumpfem Ende, glanzschwarz.', [[H.shell(htMap, 70, 100, 0.0032), [M.plastic, M.plasticIn]], ...S.map(s => [H.skin({ out: rp([[-0.03, 0.918], [0.05, 0.922], [0.036, 0.908], [-0.02, 0.909]], 0.004), z: () => 0.0835, t: 0.012, round: 0.002, cell: 0.004, axis: ax(s) }), [M.matte, M.matte]])], { ex: [-0.2, 0.25, 0] });
  P('Innenkotflügel', VK, 'Schwarzer Spritzschutz zwischen Federbein und Hinterrad, verschraubt.', [[H.shell((u, v) => { const w = 1 - 2 * v, p = H.curve([[0.375, 0.56], [0.365, 0.66], [0.31, 0.76], [0.2, 0.84], [0.05, 0.89]]).getPoint(1 - u), hw = 0.075; return [p.x - 0.02 * w * w * (u > 0.5 ? 1 : 0.3), p.y - 0.012 * w * w, w * hw]; }, 24, 16, 0.003), [M.plastic2, M.plasticIn]], ...S.map(s => [H.cyl([0.352, 0.7, 0.05 * s], [0.346, 0.698, 0.05 * s], 0.0065), M.steel])]);

  const EL = 'Elektrik & Licht';
  {
  // ---------- Front: Lampenmaske, Lampenträger, Haltegummis ----------
  // Aus der Werks-Seitenansicht (Raster über den Radstand) und Frontfotos der FE 2020 abgenommen, auf den Gabelabstand
  // dieses Modells bezogen. Frontansicht: a = quer (+a = linke Fahrzeugseite, z = -a), b = Höhe, Tiefe = x.
  const fq = 1 / Math.sqrt(H.detail), fN = n => Math.max(2, Math.round(n * fq)), lerp = (p, q, t) => p + (q - p) * t;
  /** Konturzug mit gerundeten Ecken [a, b, r]; jede Ecke n + 1, jede Gerade k Punkte. Gleiche Eckenzahl = zueinander passende Punkte */
  const cpath = (pts, n, k, closed) => {
    const N = pts.length, C = pts.map((p, i) => {
      if (!closed && (i === 0 || i === N - 1)) return [[p[0], p[1]]];
      const A = pts[(i + N - 1) % N], B = pts[(i + 1) % N], la = Math.hypot(A[0] - p[0], A[1] - p[1]), lb = Math.hypot(B[0] - p[0], B[1] - p[1]), r = Math.min(p[2], la * 0.48, lb * 0.48);
      const P0 = [lerp(p[0], A[0], r / la), lerp(p[1], A[1], r / la)], P1 = [lerp(p[0], B[0], r / lb), lerp(p[1], B[1], r / lb)];
      return Array.from({ length: n + 1 }, (_, j) => { const t = j / n, u = 1 - t; return [u * u * P0[0] + 2 * u * t * p[0] + t * t * P1[0], u * u * P0[1] + 2 * u * t * p[1] + t * t * P1[1]]; });
    }), out = [];
    C.forEach((c, i) => { out.push(...c); if (!closed && i === N - 1) return; const e = c[c.length - 1], f = C[(i + 1) % N][0]; for (let j = 1; j < k; j++) out.push([lerp(e[0], f[0], j / k), lerp(e[1], f[1], j / k)]); });
    if (closed) { out.unshift(...out.splice(out.length - (k >> 1))); out.push(out[0].slice()); } return out;   // Naht mitten in die obere Gerade
  };
  const along = pa => u => { const f = Math.min(pa.length - 1.0001, Math.max(0, u * (pa.length - 1))), i = Math.floor(f), t = f - i; return [lerp(pa[i][0], pa[i + 1][0], t), lerp(pa[i][1], pa[i + 1][1], t)]; };
  const mirA = h => h.concat(h.slice().reverse().map(q => [-q[0], ...q.slice(1)]));
  /** Schale mit Umlaufsinn passend zu den Normalen (auch an den Randstreifen); entartete Dreiecke entfallen */
  const shell = (...q) => {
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
  const xa = b => F[0] - (b - F[1]) * sT / cT;                                       // Gabelachse in Höhe b

  // Schild: breites, oben gerades Blatt, das den Scheinwerfer wie eine Gabel umgreift. Um die Öffnung wölbt es sich nach vorn.
  const oW = b => lerp(0.0632, 0.0662, Math.min(1, Math.max(0, (b - 1.02) / 0.09))), oT = 1.1225, oR = 0.016;
  const hood = d => Math.exp(-Math.pow(Math.max(0, d) / 0.031, 2.3)), hoodH = b => 0.029 * ss(1.0, 1.135, b);
  const mZ = (a, b) => { const q = Math.abs(a), w = oW(b), d = Math.pow(Math.pow(Math.max(q - w + oR, 0), 2.5) + Math.pow(Math.max(b - oT + oR, 0), 2.5), 0.4) - oR; return 1.118 + 0.5 * (1.217 - b) - 0.85 * a * a + hoodH(b) * hood(d); };
  const mk4 = [fN(10), fN(12)], mIn = cpath(mirA([[0.0632, 1.0185], [0.0648, 1.062, 0.02], [0.0662, oT, oR]]), ...mk4), mOut = cpath(mirA([[0.0675, 1.0165], [0.1312, 1.066, 0.028], [0.127, 1.2165, 0.015]]), ...mk4), mI = along(mIn), mO = along(mOut);
  // Profil quer zum Rand: Kragen zur Lampe, gerundete Lippe, Fläche, gerundeter und nach hinten umgelegter Aussenrand
  const mProf = [[0, 0, -0.0085], [0, 0, -0.0022], [0, 0.0007, -0.0007], [0, 0.0024, 0], [0.05, 0.0024, 0], ...[0.1, 0.15, 0.2, 0.25, 0.31, 0.37, 0.44, 0.52, 0.61, 0.71, 0.81, 0.9].map(t => [t, 0, 0]), [1, -0.0062, 0], [1, -0.0028, -0.001], [1, -0.0008, -0.0032], [1, 0, -0.0065], [1, 0, -0.0105]];
  const mMap = (u, v) => {
    const p = mI(1 - u), q = mO(1 - u), L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, f = v * (mProf.length - 1), i = Math.min(mProf.length - 2, Math.floor(f)), t = f - i, A = mProf[i], B = mProf[i + 1];
    const w = Math.min(1, Math.max(0, (L - 0.004) / 0.03)), s = lerp(A[0], B[0], t) + lerp(A[1], B[1], t) / L * lerp(0.15, 1, w), a = lerp(p[0], q[0], s), b = lerp(p[1], q[1], s);
    return [mZ(a, b) + lerp(A[2], B[2], t) * lerp(0.3, 1, w), b, -a];
  };
  P('Lampenmaske', VK, 'Lampenmaske in Originalform, glanzschwarz: breites, oben gerades Schild, das den Scheinwerfer von oben und seitlich umfasst und nach unten in zwei Spitzen ausläuft.',
    [[shell(mMap, mIn.length - 1, mProf.length - 1, 0.0028), [M.plastic, M.plasticIn]]], { ex: [0.42, 0.2, 0], rig: 'steer' });

  // Lampenträger: Kinn unter dem Scheinwerfer, seitliche Wangen, vor den Gabelrohren gewölbte Füsse
  const rX0 = fn([[0.981, 1.2545], [0.999, 1.2345], [1.02, 1.2085], [1.06, 1.187], [1.11, 1.165]]), rX1 = fn([[0.984, 1.2085], [0.996, 1.192], [1.015, 1.179], [1.06, 1.1555], [1.11, 1.1295]]);
  const rA = cpath(mirA([[0.071, 1.106], [0.0692, 1.02, 0.02], [0.0575, 0.9985, 0.02], [0.039, 0.981, 0.013]]), fN(5), fN(5)), rB = cpath(mirA([[0.083, 1.106], [0.083, 1.013, 0.02], [0.07, 0.994, 0.02], [0.048, 0.984, 0.013]]), fN(5), fN(5)), rI = along(rA), rO = along(rB);
  const rProf = [[0, -0.0032, -0.004], [0, -0.0024, -0.0008], [0, 0, 0], [0.09, 0, 0.09], [0.35, 0, 0.38], [0.7, 0, 0.72], [1, 0, 1]];
  const rMap = (u, v) => { const p = rI(u), q = rO(u), f = v * 6, i = Math.min(5, Math.floor(f)), t = f - i, A = rProf[i], B = rProf[i + 1], s = lerp(A[0], B[0], t), o = lerp(A[1], B[1], t), g = lerp(A[2], B[2], t), l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, a = lerp(p[0], q[0], s) + (q[0] - p[0]) / l * o, b = lerp(p[1], q[1], s) + (q[1] - p[1]) / l * o; return [g < 0 ? rX0(p[1]) + g : lerp(rX0(p[1]), rX1(q[1]), g), b, -a]; };
  const wR = 0.0378, wZ = (a, b) => { const q = Math.abs(a), k = Math.max(0, q - 0.105), t = xa(b) + Math.sqrt(Math.max(1e-6, wR * wR - k * k)) / cT; return lerp(rX1(b) + 0.0015, t, 1 - (1 - ss(0.08, 0.1, q)) * ss(0.996, 1.014, b)); };
  const wL = rp([[0.074, 1.106, 0.008], [0.09, 1.126, 0.006], [0.122, 1.119, 0.008], [0.1325, 1.111, 0.006], [0.1315, 1.074, 0.008], [0.12, 1.06, 0.012], [0.1185, 1.02, 0.01], [0.133, 1.004, 0.006], [0.1335, 0.976, 0.005], [0.07, 0.982, 0.005], [0.0735, 1.012, 0.006]]);
  const wRt = rp([[0.074, 1.106, 0.008], [0.09, 1.126, 0.006], [0.122, 1.119, 0.008], [0.1325, 1.111, 0.006], [0.1315, 1.076, 0.01], [0.092, 1.034, 0.016], [0.092, 1.022, 0.01], [0.133, 1.003, 0.006], [0.1335, 0.976, 0.005], [0.07, 0.982, 0.005], [0.0735, 1.012, 0.006]]).map(q => [-q[0], q[1]]);
  P('Lampenträger', VK, 'Schwarzer Träger hinter der Maske: fasst den Scheinwerfer unten als Kinn ein und liegt mit gewölbten Wangen vor den Gabelrohren. Links ist er breiter, weil dort die Bremsleitung geführt wird.',
    [[shell(rMap, rA.length - 1, 6, 0.0026), [M.satin, M.plasticIn]], ...[wL, wRt].map(o => [H.skin({ out: o, z: wZ, t: 0.0028, round: 0.0014, kb: 2, cell: 0.0044, axis: 'x' }), [M.satin, M.plasticIn]]),
     [H.at(H.box(0.003, 0.02, 0.088, 0.0012), [1.2085, 0.9925, 0]), M.satin],
     [H.sweep([[1.145, 1.095, 0.077], [1.158, 1.121, 0.07], [1.167, 1.131, 0.05], [1.17, 1.132, 0], [1.167, 1.131, -0.05], [1.158, 1.121, -0.07], [1.145, 1.095, -0.077]], 0.005, 0.007, { e: 0.6, seg: 36, na: 12, ref: [0, 1, 0] }), M.satin],
     ...S.map(s => { const x = wZ(0.113, 1.093); return [H.cyl([x - 0.001, 1.0925, 0.113 * s], [x + 0.0028, 1.0945, 0.113 * s], 0.0058, 0.0052, 14), M.black]; })], { ex: [0.16, 0.12, 0], rig: 'steer' });
  P('Haltegummis Lampenträger', VK, 'Zwei Gummibänder, die den Lampenträger ohne Werkzeug an den Gabelrohren halten.',
    S.flatMap(s => [[fg(H.cyl([0, 0.826, 0.105 * s], [0, 0.85, 0.105 * s], 0.0341, 0.0341, 28)), M.rubber], [fg(H.at(H.box(0.026, 0.017, 0.007, 0.0025), [0.021, 0.838, 0.1375 * s], [0, 0.62 * s, 0])), M.rubber]]), { ex: [0.05, 0, 0], rig: 'steer' });

  // Scheinwerfer: Klarglas mit vorstehendem Fenster, Klarglas-Reflektor mit senkrechten Facetten, Hauptlampe oben, Standlicht unten
  const hB = fn([[0.99, 1.2425], [1.0, 1.233], [1.0185, 1.2165], [1.055, 1.2055], [1.1175, 1.1905]]), hF = b => 1.2315 + (1.087 - b) * 0.232;
  const gC = [fN(6), fN(5)], gO = cpath(mirA([[0.0646, 1.1175, 0.016], [0.0615, 1.027, 0.014], [0.0405, 0.9925, 0.009]]), ...gC, true), gW = cpath(mirA([[0.0545, 1.0885, 0.011], [0.0525, 1.024, 0.012], [0.0385, 0.9975, 0.008]]), ...gC, true), gOa = along(gO), gWa = along(gW), gM = 1.045;
  const gMap = (u, v) => {   // v: 0 Dichtrand – 0.4 Fensterkante – 1 Fenstermitte
    const o = gOa(1 - u), w = gWa(1 - u); if (v < 0.4) { const t = v / 0.4, a = lerp(o[0], w[0], t), b = lerp(o[1], w[1], t), e = ss(0.75, 1, t) * 0.0008; return [lerp(hB(o[1]), hF(w[1]), t) + 0.0012 * Math.sin(t * Math.PI) - e, b, -a]; }
    const k = 1 - 0.985 * (v - 0.4) / 0.6, a = w[0] * k, b = gM + (w[1] - gM) * k; return [hF(b) - 0.0008 + 0.0022 * (1 - k * k), b, -a];
  };
  const sdG = H.sdPoly(gO), rfO = gO.slice(0, -1).map(q => [q[0] * 0.965, gM + (q[1] - gM) * 0.965]), pan = [0, 0.0125, 0.034, 0.066];
  const pn = a => { const q = Math.abs(a); let i = 0; while (i < 2 && q > pan[i + 1]) i++; return [i, (q - pan[i]) / (pan[i + 1] - pan[i])]; };
  const sq = a => { const [i, t] = pn(a); return lerp(pan[i] * pan[i], pan[i + 1] * pan[i + 1], t); };   // Parabel aus geraden Streifen
  const bul = a => { const [i, t] = pn(a), k = i ? 2 * t - 1 : t; return 0.0019 * (1 - k * k); };         // jeder Streifen leicht gewölbt
  const rfZ = (a, b) => { const y = b - 1.066, r = smin(1, sq(a) / 0.0042 + y * y / 0.0052, 0.45), up = ss(1.086, 1.092, b); return hB(b) - 0.005 - 0.044 * (1 - r) + bul(a) * (1 - up) + up * 0.0024 * Math.abs(Math.sin(Math.atan2(a, b - 1.045) * 9)); };
  const bulbG = mk({ color: 0xffffff, roughness: 0.03, transparent: true, opacity: 0.34, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, envMapIntensity: 1.5 });
  const bulb = (b, r, l, cap) => { const x = rfZ(0, b); return [[H.cyl([x - 0.004, b, 0], [x + 0.0055, b, 0], r * 2.1, r * 1.8, 26), M.aluBlack], [H.cyl([x, b, 0], [x + 0.0085, b, 0], r * 1.3, r * 1.12, 20), M.chrome], [H.cyl([x + 0.007, b, 0], [x + l, b, 0], r, r * 0.92, 18, true), bulbG],
    [new THREE.SphereGeometry(r * 0.92, 16, 7, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2).translate(x + l, b, 0), cap ? M.alu : bulbG], [H.cyl([x + 0.007, b, 0], [x + l * 0.88, b, 0], r * 0.2, r * 0.2, 8), M.steel], [H.cyl([x + l * 0.46, b, 0], [x + l * 0.74, b, 0], r * 0.42, r * 0.42, 10), M.lens]]; };
  // Glas ist ringförmig geschlossen: die Randstreifen der Schale (Naht, Mitte) weglassen, sonst sieht man sie durch das Glas
  const gn = [gO.length - 1, fN(13)], glassG = H.shell(gMap, gn[0], gn[1], 0.0018), gi = gn[0] * gn[1] * 6;
  glassG.setIndex(Array.from(glassG.index.array.slice(0, gi * 2))); glassG.clearGroups(); glassG.addGroup(0, gi, 0); glassG.addGroup(gi, gi, 1);
  P('Scheinwerfer', EL, 'Halogen-Scheinwerfer in Originalform: trapezförmiges Klarglas mit vorstehendem Fenster, verchromter Facettenreflektor, Hauptlampe oben und Standlicht darunter.',
    [[H.skin({ out: rfO, z: rfZ, t: 0.0014, round: 0, cell: 0.0031, axis: 'x' }), [M.reflector, M.black]],
     // Rahmenkante und schwarze Dichtung am Glasrand, Gehäusewand nach hinten
     [shell((u, v) => { const p = gOa(u), k = v < 0.5 ? lerp(0.955, 1.005, v * 2) : 1.005, x = hB(p[1]); return [v < 0.5 ? x - 0.0035 : x - 0.0035 - (v - 0.5) * 0.028, gM + (p[1] - gM) * k, -p[0] * k]; }, gO.length - 1, 4, 0.0012), [M.black, M.black]],
     // verchromter Bogen und Taschen am unteren Reflektorrand
     [H.sweep([[hB(1.03) - 0.002, 1.034, 0.0565], [hB(1.012) + 0.002, 1.013, 0.034], [hB(1.004) + 0.002, 1.0045, 0], [hB(1.012) + 0.002, 1.013, -0.034], [hB(1.03) - 0.002, 1.034, -0.0565]], 0.0022, 0.003, { seg: 30, na: 10, ref: [1, 0, 0] }), M.chrome],
     ...S.map(s => [H.at(H.box(0.006, 0.009, 0.017, 0.002), [hB(1.0) - 0.001, 1.002, 0.031 * s], [-0.62 * s, 0, 0]), M.reflector]), [H.at(H.box(0.006, 0.007, 0.0065, 0.001), [hB(1.0) + 0.003, 1.0005, 0]), M.black],
     ...bulb(1.074, 0.0066, 0.03, true), ...bulb(1.034, 0.0038, 0.018, false),
     // Gummikappe und Steckerkabel hinter der Hauptlampe
     [H.cyl([rfZ(0, 1.074) - 0.022, 1.074, 0], [rfZ(0, 1.074) - 0.0022, 1.074, 0], 0.017, 0.023, 24), M.rubber],
     [glassG, [M.glass, M.glass]]], { ex: [0.3, 0.17, 0], rig: 'steer' });
  }

  // ======================================================================
  // ELEKTRIK & LICHT
  // ======================================================================
  P('Tachometer / Tripmaster', EL, 'Kleiner digitaler Tacho mit Geschwindigkeit, Kilometern und Trip.', [[H.at(H.box(0.016, 0.05, 0.088, 0.007, 3), [1.052, 1.205, 0], [0, 0, 1.05]), M.black], [H.at(H.box(0.003, 0.034, 0.062, 0.001), [1.0475, 1.2125, 0], [0, 0, 1.05]), M.lcd], [H.at(H.box(0.02, 0.03, 0.03, 0.004), [1.05, 1.18, 0]), M.black]], { ex: [0.15, 0.25, 0], rig: 'steer' });
  P('Hupe', EL, 'Elektrische Hupe hinter der Lampenmaske.', [[H.cyl([1.12, 0.985, 0.045], [1.14, 0.985, 0.045], 0.024), M.black]], { rig: 'steer' });
  P('Rücklicht (LED)', EL, 'Schlankes LED-Rücklicht unter dem Heck.', [[H.at(H.box(0.012, 0.014, 0.07, 0.005, 3), [-0.262, 0.941, 0], [0, 0, 0.35]), M.tail], [H.at(H.box(0.03, 0.014, 0.076, 0.005), [-0.247, 0.941, 0], [0, 0, 0.1]), M.black]], { ex: [-0.3, 0.1, 0] });
  P('Kennzeichenhalter', EL, 'Kurzer schwarzer Kennzeichenhalter unter dem Heck.', [[H.at(H.box(0.13, 0.004, 0.1, 0.002), [-0.1, 0.908, 0], [0, 0, -0.17]), M.black], ...S.map(s => [H.cyl([-0.13, 0.91, 0.036 * s], [-0.131, 0.916, 0.036 * s], 0.005), M.steel]), [H.at(H.box(0.05, 0.03, 0.09, 0.004), [-0.165, 0.918, 0], [0, 0, -0.4]), M.black]], { ex: [-0.35, -0.1, 0] });
  P('Batterie (Lithium-Ionen)', EL, 'Leichte Li-Ionen-Batterie unter der Sitzbank.', [[H.at(H.box(0.08, 0.04, 0.09, 0.005), [0.42, 0.835, 0]), M.black]], { ex: [0, 0.35, 0] });
  P('Motorsteuergerät (ECU)', EL, 'Steuergerät für Einspritzung und Zündung.', [[H.at(H.box(0.1, 0.022, 0.07, 0.004), [0.15, 0.885, 0]), M.aluBlack]], { ex: [0, 0.3, 0] });

  // ======================================================================
  // FUSSRASTEN, HEBEL, STÄNDER
  // ======================================================================
  const BE = 'Fußrasten & Bedienung', pg = [0.574, 0.385];
  S.forEach(s => P(`Fussraste ${side(s)}`, BE, 'Breite, schwarze Fussraste mit Zahnreihen, klappbar.',
    [[H.extrudeY((() => { const o = H.polyXZ(rp([[pg[0] - 0.024, 0.128 * s, 0.006], [pg[0] + 0.024, 0.128 * s, 0.006], [pg[0] + 0.031, 0.2 * s, 0.012], [pg[0] + 0.012, 0.226 * s, 0.012], [pg[0] - 0.014, 0.226 * s, 0.012], [pg[0] - 0.03, 0.2 * s, 0.012]])); o.holes = [[0.14, 0.162], [0.17, 0.192], [0.2, 0.214]].map(([a, b]) => { const h = new THREE.Path(); [[-0.018, a], [0.018, a], [0.018, b], [-0.018, b]].forEach(([dx, z], i) => i ? h.lineTo(pg[0] + dx, -z * s) : h.moveTo(pg[0] + dx, -z * s)); h.closePath(); return h; }); return o; })(), pg[1] - 0.004, pg[1] + 0.01, 0.002), M.aluBlack],
     ...[-0.024, 0.024].flatMap(dx => Array.from({ length: 9 }, (_, k) => [H.cyl([pg[0] + dx * (1 + k * 0.02), pg[1] + 0.008, (0.137 + k * 0.0095) * s], [pg[0] + dx * (1 + k * 0.02), pg[1] + 0.018, (0.137 + k * 0.0095) * s], 0.0032, 0.0008, 6), M.aluBlack])),
     [H.at(H.box(0.036, 0.03, 0.03, 0.006), [pg[0], pg[1], 0.121 * s]), M.aluBlack], [H.cyl([pg[0] - 0.024, pg[1], 0.121 * s], [pg[0] + 0.024, pg[1], 0.121 * s], 0.005), M.steel]], { ex: [0, 0, 0.3 * s] }));
  P('Fussbremshebel', BE, 'Geschmiedeter Fussbremshebel rechts, silbern.', [[H.sweep([[0.578, 0.425, 0.132], [0.6, 0.4, 0.14], [0.65, 0.376, 0.15], [0.712, 0.369, 0.152]], 0.0085, 0.005, { e: 0.7 }), M.alu], [H.at(H.box(0.036, 0.01, 0.036, 0.004), [0.728, 0.372, 0.156]), M.alu], [H.cyl([0.578, 0.425, 0.12], [0.578, 0.425, 0.142], 0.013), M.alu]], { ex: [0.1, -0.05, 0.3] });
  P('Fussbremszylinder mit Behälter', RB, 'Hinterer Bremszylinder mit Ausgleichsbehälter.', [[H.cyl([0.53, 0.46, 0.12], [0.505, 0.55, 0.116], 0.0115), M.aluBlack], [H.cyl([0.475, 0.6, 0.11], [0.475, 0.64, 0.11], 0.014), M.fluid], [H.cyl([0.475, 0.64, 0.11], [0.475, 0.65, 0.11], 0.015), M.black]], { ex: [0, 0, 0.3] });
  P('Leitung der Left-Hand Brake', RB, 'Führt von der linken Pumpe unter dem Tank durch zur Leitung der Hinterradbremse und trifft sie in einem T-Stück.',
    [[H.tube([[0.974, 1.06, -0.092], [0.96, 0.97, -0.085], [0.9, 0.852, -0.091], [0.768, 0.738, -0.106], [0.66, 0.665, -0.108], [0.58, 0.61, -0.085], [0.535, 0.57, -0.02], [0.518, 0.54, 0.06], [0.51, 0.506, 0.112]], 0.0034, 130, 8), M.hose], [H.cyl([0.516, 0.5, 0.118], [0.494, 0.499, 0.118], 0.0068, 0.0068, 12), M.alu], [H.cyl([0.507, 0.512, 0.115], [0.507, 0.497, 0.118], 0.0055, 0.0055, 12), M.alu]]);
  P('Bremsleitung hinten', RB, 'Leitung entlang der Schwinge zum hinteren Bremssattel.', [[H.tube([[0.51, 0.5, 0.118], [0.45, 0.492, 0.112], [0.32, 0.466, 0.108], [0.2, 0.437, 0.107], [0.13, 0.425, 0.1], [0.1, 0.412, 0.095]], 0.0034, 60, 8), M.hose]], { rig: 'swing' });
  P('Schalthebel', BE, 'Geschmiedeter Schalthebel links mit klappbarer Schaltzehe.', [[H.sweep([[0.628, 0.405, -0.106], [0.68, 0.42, -0.13], [0.738, 0.44, -0.14]], 0.0075, 0.005, { e: 0.7 }), M.alu], [H.cyl([0.738, 0.44, -0.138], [0.738, 0.44, -0.176], 0.0085, 0.0085, 16), M.black], [H.cyl([0.628, 0.405, -0.09], [0.628, 0.405, -0.113], 0.011), M.alu]], { ex: [0.1, -0.05, -0.3] });
  P('Seitenständer', BE, 'Silberner Seitenständer links, hochgeklappt, mit Zugfeder.',
    [[H.sweep([[0.548, 0.378, -0.128], [0.46, 0.436, -0.142], [0.24, 0.602, -0.156]], 0.0105, 0.009, { na: 18 }), M.alu], [H.at(H.box(0.05, 0.012, 0.036, 0.004), [0.226, 0.614, -0.158], [0, 0, 0.75]), M.alu], [H.at(H.box(0.05, 0.034, 0.016, 0.006), [0.552, 0.378, -0.122]), M.aluBlack], [H.cyl([0.552, 0.378, -0.112], [0.552, 0.378, -0.137], 0.0085, 0.0085, 6), M.steel], [H.helix([0.512, 0.535, -0.15], [0.507, 0.44, -0.15], 0.0058, 0.0013, 16), M.steel], [H.tube([[0.507, 0.44, -0.15], [0.502, 0.41, -0.146]], 0.0013, 8, 6), M.steel]], { ex: [0, -0.1, -0.35] });

  const pitch = ((F[1] - TF.R) - (R[1] - TR.R)) / F[0];
  return { parts, materials: M, radii: { front: TF.R, rear: TR.R, sprocket: 0.1264, teeth: [14, 50] }, pose: { pitch, y: -(R[1] - TR.R) }, geo: { TH, F, R, PIV, PIN, bar, shTop, shBot, peg: pg } };
};

/* Technische Daten (ca., Werksangaben) */
window.BIKE_SPECS = [
  ['Motor'],
  ['Bauart', 'Einzylinder-Viertakt, flüssigkeitsgekühlt'],
  ['Hubraum', '510,9 cm³'],
  ['Bohrung × Hub', '95 mm × 72 mm'],
  ['Ventiltrieb', 'SOHC, 4 Ventile, Schlepphebel'],
  ['Gemischaufbereitung', 'Keihin EMS, Drosselklappe 44 mm'],
  ['Starter', 'Elektrostarter'],
  ['Getriebe', '6 Gänge'],
  ['Kupplung', 'DDS-Mehrscheibenkupplung im Ölbad, hydraulisch'],
  ['Fahrwerk'],
  ['Rahmen', 'Zentralrohrrahmen 25CrMo4, dunkelblau'],
  ['Heckrahmen', 'Kohlefaserverstärktes Polyamid'],
  ['Gabel', 'WP XPLOR 48, Upside-Down'],
  ['Federbein', 'WP XACT mit Hebelumlenkung'],
  ['Federweg vorne / hinten', '300 mm / 310 mm'],
  ['Bremsen', 'vorne 310 mm, radialer 4-Kolben-Sattel / hinten 220 mm'],
  ['Räder', 'Supermoto 3.50 × 17 / 4.50 × 17, schwarz, blaue Naben'],
  ['Reifen vorne', '120/70 ZR17'],
  ['Reifen hinten', '160/60 ZR17'],
  ['Lackierung', 'komplett Hochglanz-Schwarz (Kundenumbau)'],
  ['Maße & Gewicht'],
  ['Lenkkopfwinkel', '63,5°'],
  ['Radstand', '1482 ± 10 mm'],
  ['Bodenfreiheit', 'ca. 370 mm'],
  ['Sitzhöhe', 'ca. 970 mm'],
  ['Tankinhalt', 'ca. 8,5 l'],
  ['Gewicht ohne Kraftstoff', 'ca. 108,8 kg']
];

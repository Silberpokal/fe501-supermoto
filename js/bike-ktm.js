/* =====================================================================
   KTM EXC 500 (Modelljahr 2012) – Supermoto-Umbau in Weiss und Schwarz.
   Koordinaten in Metern: x nach vorne, y nach oben, z zur rechten Seite,
   Hinterachse bei x = 0. Konturen aus der Seitenansicht mit Millimeter-
   Raster, alles andere nach den Fotos des echten
   Motorrads. Dekor vollständig selbst gezeichnet.
   Gemeinsame Bausteine: js/bike-kit.js
   ---------------------------------------------------------------------
   Bewegliche Gruppen (opts je Teil, gleiche Namen wie in js/bike.js):
     rig 'steer'   Lenker, Gabelbrücken, Standrohre, Maske, Cockpit
     rig 'lower'   Gabelfäuste, Schützer, Bremssattel (gleiten mit)
     rig 'swing'   Schwinge und was daran sitzt, Drehpunkt geo.PIV
     rig 'shock'   Federbein zwischen geo.shTop und geo.shBot
     rig 'leverR'  Bremshebel,  rig 'leverL' Kupplungshebel
     spin          Vorderrad, Hinterrad, Ritzel mit eigener Achse
     chain         Funktion, die die Kette weiterlaufen lässt
   ===================================================================== */
window.buildBikeKTM = function (THREE, H, opt = {}) {
  H.detail = opt.detail || 1;
  const K = window.bikeKit(THREE, H), { D, S, mk, tex, bumpTex, gloss, deco, bolt, boltHex, mir, shp, art: G, lerp, clamp, ax, side } = K, V3 = THREE.Vector3;
  const fn = H.fn;
  /* Hecklinie: Die Millimeter-Vorlage zeigt das Bike im Wheelie mit eingefedertem Heck, dort liegt alles hinter der Sitzmitte zu tief.
     Gemessen am stehenden Bike (Fotos 06 und 07) und an der Serien-Seitenansicht: Spitze bei x -0.235, y 0.98.
     Die Teile sind in den Vorlagemassen gezeichnet und werden mit opts.rise hier in die richtige Lage gebracht, das Dekor bleibt auf seinen Koordinaten. */
  const rise = fn([[-0.183, 0.0915], [-0.1, 0.077], [0, 0.0625], [0.045, 0.055], [0.12, 0.045], [0.22, 0.034], [0.33, 0.023], [0.42, 0.0145], [0.475, 0.01], [0.53, 0.006], [0.6, 0.0015], [0.64, 0], [0.7, 0]]), tailX = x => x < 0.05 ? x - 0.052 * Math.pow((0.05 - x) / 0.233, 1.5) : x;
  const bend = g => {
    const p = g.attributes.position, n = g.attributes.normal, e = 1e-4;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), dx = (tailX(x + e) - tailX(x - e)) / (2 * e), dy = (rise(x + e) - rise(x - e)) / (2 * e);
      p.setXY(i, tailX(x), p.getY(i) + rise(x)); if (n) { const a = (n.getX(i) - dy * n.getY(i)) / dx, b = n.getY(i), c = n.getZ(i), l = Math.hypot(a, b, c) || 1; n.setXYZ(i, a / l, b / l, c / l); }
    }
    p.needsUpdate = true; g.boundingBox = g.boundingSphere = null;
  };
  const parts = [], P = (name, cat, desc, items, opts = {}) => { items = items.filter(Boolean); if (opts.rise) items.forEach(it => bend(Array.isArray(it) ? it[0] : it.geometry)); parts.push({ name, cat, desc, items, opts }); };
  const ss = H.smoothstep, smin = H.smin, rp = H.rpoly;

  // ---------------- Grundmasse ----------------
  const F = [1.482, 0.348], R = [0, 0.34], PIV = [0.548, 0.462], PIN = [0.638, 0.474], C = [0.772, 0.475];
  const TH = 26.5 * D, cT = Math.cos(TH), sT = Math.sin(TH), FX = -0.04, SX = FX - 0.022;       // Gabelrohre liegen 40 mm hinter der Achse, die Lenkachse 22 mm hinter den Rohren
  const fp = (x, y, z = 0) => [x * cT - y * sT + F[0], x * sT + y * cT + F[1], z];
  const fg = g => { g.rotateZ(TH); g.translate(F[0], F[1], 0); return g; };
  const shTop = [0.553, 0.832], shBot = [0.335, 0.498], pg = [0.562, 0.402];
  const bar = [[0, 0.985, 1.168], [0.07, 0.985, 1.168], [0.17, 0.977, 1.19], [0.28, 0.955, 1.226], [0.42, 0.913, 1.243]];
  const barPt = z => { const a = Math.abs(z); for (let i = 1; i < bar.length; i++) if (a <= bar[i][0]) { const [z0, x0, y0] = bar[i - 1], [z1, x1, y1] = bar[i], t = (a - z0) / (z1 - z0); return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z]; } return [bar[4][1], bar[4][2], z]; };

  // ---------------- Materialien ----------------
  const WHT = '#e9edf1', BLK = '#121315', GRY = '#7d858d';
  const M = {
    white: gloss({ color: 0xe6eaee, clearcoatRoughness: 0.06 }), whiteIn: mk({ color: 0xc9ccd0, roughness: 0.6, envMapIntensity: 0.7 }),
    plastic: gloss({ color: 0x0a0a0c }), plasticIn: mk({ color: 0x0d0d0f, roughness: 0.75, envMapIntensity: 0.5 }), satin: mk({ color: 0x0f1012, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.8 }),
    matte: mk({ color: 0x131416, roughness: 0.78, envMapIntensity: 0.7, bumpMap: K.leatherB, bumpScale: 0.25 }),
    frame: mk({ color: 0x0b0c0e, metalness: 0.35, roughness: 0.36, clearcoat: 1, clearcoatRoughness: 0.16 }), swing: mk({ color: 0x101114, metalness: 0.4, roughness: 0.42, clearcoat: 0.7, clearcoatRoughness: 0.2 }),
    fork: mk({ color: 0x0d0e10, metalness: 0.55, roughness: 0.34, clearcoat: 0.6, clearcoatRoughness: 0.22 }),
    alu: mk({ color: 0xc8cacc, metalness: 1, roughness: 0.27 }), aluMatt: mk({ color: 0xb9bbbd, metalness: 0.9, roughness: 0.42, bumpMap: K.castB, bumpScale: 0.2 }),
    cast: mk({ color: 0xaaaaa8, metalness: 0.82, roughness: 0.48, bumpMap: K.castB, bumpScale: 0.7 }), castD: mk({ color: 0x7c7c79, metalness: 0.8, roughness: 0.55, bumpMap: K.castB, bumpScale: 0.7 }),
    aluBlack: mk({ color: 0x141517, metalness: 0.7, roughness: 0.38 }), steel: mk({ color: 0xd9dcdf, metalness: 1, roughness: 0.18 }), chrome: mk({ color: 0xffffff, metalness: 1, roughness: 0.05 }),
    rubber: mk({ color: 0x121212, roughness: 0.92, envMapIntensity: 0.6 }), black: mk({ color: 0x141517, roughness: 0.6, envMapIntensity: 0.7 }), hose: mk({ color: 0x0e0e0f, roughness: 0.58, envMapIntensity: 0.7 }), hoseL: mk({ color: 0x8d9296, metalness: 0.75, roughness: 0.42 }),
    rim: mk({ color: 0x070708, metalness: 0.55, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.07 }), hub: mk({ color: 0xbfc2c5, metalness: 0.95, roughness: 0.25 }), disc: mk({ color: 0xc4c6c9, metalness: 1, roughness: 0.32 }),
    orange: mk({ color: 0xf0560c, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.12 }), sprocket: mk({ color: 0xe0702c, metalness: 0.5, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.15 }), caliper: mk({ color: 0xd4631a, metalness: 0.5, roughness: 0.36, clearcoat: 0.6 }),
    can: mk({ color: 0xc3c5c6, metalness: 0.72, roughness: 0.46, bumpMap: K.castB, bumpScale: 0.12 }), bronze: mk({ color: 0x8a6539, metalness: 0.95, roughness: 0.3 }), bronzeD: mk({ color: 0x5d4326, metalness: 0.9, roughness: 0.42 }),
    fluid: mk({ color: 0xe3dfcf, roughness: 0.28, clearcoat: 0.6 }), tankRaw: mk({ color: 0xc9c1a4, roughness: 0.42, clearcoat: 0.35 }), red: mk({ color: 0xd0121c, roughness: 0.32, clearcoat: 0.6 }), filter: mk({ color: 0x2b9b48, roughness: 1 }),
    tail: mk({ color: 0x9c0a10, emissive: 0xff1018, emissiveIntensity: 0.6, roughness: 0.15, clearcoat: 1 }), smoke: mk({ color: 0x1a2428, roughness: 0.03, transparent: true, opacity: 0.26, clearcoat: 1, clearcoatRoughness: 0.01, depthWrite: false, envMapIntensity: 1.5 }),
    vlight: mk({ color: 0xdfe5ea, emissive: 0xb8c4d0, emissiveIntensity: 0.35, roughness: 0.25 }), refD: mk({ color: 0x5f666c, metalness: 0.8, roughness: 0.32 }), dark: mk({ color: 0x08080a, roughness: 0.85, envMapIntensity: 0.3 }), hole: mk({ color: 0x020202, roughness: 1, envMapIntensity: 0 }), bronzeI: mk({ color: 0x3a2a18, metalness: 0.6, roughness: 0.7, envMapIntensity: 0.4, side: THREE.DoubleSide }), brass: mk({ color: 0xc9a95a, metalness: 0.9, roughness: 0.35 }), strut: mk({ color: 0xbfc0bf, metalness: 0.9, roughness: 0.36, envMapIntensity: 1.3, bumpMap: K.castB, bumpScale: 0.12 }), reflector: mk({ color: 0xc6ccd2, metalness: 1, roughness: 0.18 }), lens: mk({ color: 0xdfe8f2, metalness: 0.2, roughness: 0.03, clearcoat: 1, emissive: 0xaebfd6, emissiveIntensity: 0.3 }), led: mk({ color: 0xffffff, emissive: 0xeaf2ff, emissiveIntensity: 1.2, roughness: 0.1 }), green: mk({ color: 0x1fae5a, emissive: 0x0f7a3a, emissiveIntensity: 0.4, roughness: 0.2 }), blue: mk({ color: 0x2f5bd8, emissive: 0x1d3f9c, emissiveIntensity: 0.4, roughness: 0.2 })
  };
  const carbon = K.carbon(0.0024, { envMapIntensity: 1.15, color: 0xaeb2b6, roughness: 0.27 }), carbonF = K.carbon(0.0028, { envMapIntensity: 0.7, color: 0x84888c, roughness: 0.4 });
  const pl = pts => x => { if (x <= pts[0][0]) return pts[0][1]; for (let i = 1; i < pts.length; i++) if (x <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0])); return pts[pts.length - 1][1]; };
  /** Spitz zulaufender, gerader Streifen: breit bei a, Spitze bei b */
  const spike = (c, X, Y, a, b, w, col) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2]; pth(c, X, Y, [[a[0] + n[0], a[1] + n[1]], b, [a[0] - n[0], a[1] - n[1]]], col); };
  const glossW = { envMapIntensity: 1.25, roughness: 0.22, clearcoatRoughness: 0.02 }, deep = { envMapIntensity: 0.42, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.09 };
  const pth = (c, X, Y, pts, fill) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.closePath(); c.fillStyle = fill; c.fill(); };
  const lin = (c, X, Y, pts, w, col) => { c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.lineWidth = w; c.strokeStyle = col; c.lineJoin = 'miter'; c.stroke(); };
  /** Schrägstreifen: spitz zulaufende Keile von a nach b, wie im Dekor der Vorlage */
  const wedge = (c, X, Y, a, b, w, col) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / l * w / 2, (b[0] - a[0]) / l * w / 2], q = [lerp(a[0], b[0], 0.82), lerp(a[1], b[1], 0.82)]; pth(c, X, Y, [[a[0] + n[0], a[1] + n[1]], [q[0] + n[0], q[1] + n[1]], b, [q[0] - n[0], q[1] - n[1]], [a[0] - n[0], a[1] - n[1]]], col); };
  const plane = (w, h, pos, rx, ry, m) => { const g = new THREE.PlaneGeometry(w, h); const X = new V3(...rx).normalize(), Y = new V3(...ry).normalize(), Z = new V3().crossVectors(X, Y); g.applyMatrix4(new THREE.Matrix4().makeBasis(X, Y, Z).setPosition(...pos)); return [g, m]; };

  // ======================================================================
  // RAHMEN: schwarzer Stahlrahmen, silberner Heckrahmen
  // ======================================================================
  const RF = 'Rahmen & Fahrwerk', st0 = fp(SX, 0.8);
  P('Lenkkopfrohr', RF, 'Lenkkopf des Chrom-Molybdän-Stahlrahmens, schwarz gepulvert. Lenkkopfwinkel rund 63,5°.',
    [[fg(H.cyl([SX, 0.722], [SX, 0.868], 0.031, 0.031, 32)), M.frame], ...S.map(s => [H.skin({ out: rp([[1.05, 1.066, 0.01], [1.103, 0.962, 0.012], [1.062, 0.918, 0.012], [0.95, 0.948, 0.012], [0.965, 0.985, 0.02]]), z: x => 0.03 + 0.03 * ss(1.08, 0.955, x), t: 0.006, round: 0.004, axis: ax(s) }), [M.frame, M.frame]]),
     [fg(H.cyl([SX, 0.712], [SX, 0.724], 0.034, 0.034, 32)), M.aluBlack], [fg(H.cyl([SX, 0.866], [SX, 0.874], 0.034, 0.034, 32)), M.aluBlack]]);
  const stick = tex(256, 512, (c, w, h) => { c.fillStyle = '#0c0d0f'; c.fillRect(0, 0, w, h); c.textAlign = 'center'; c.fillStyle = '#d9dcde'; c.font = '800 34px Arial'; c.fillText('R A C I N G', w / 2, 70); c.save(); c.translate(w / 2, 190); c.scale(1, 1.7); c.font = 'italic 900 78px "Arial Black", Arial'; c.fillStyle = '#c4161d'; c.fillText('EXC', 0, 20); c.restore(); c.save(); c.translate(w / 2, 350); c.rotate(-0.12); c.font = 'italic 900 66px "Arial Black", Arial'; c.fillStyle = '#e9ecee'; c.fillText('2012', 0, 0); c.restore(); c.fillStyle = '#c4161d'; c.fillRect(24, 430, w - 48, 14); });
  P('Steuerrohr-Aufkleber', RF, 'Schwarzer Aufkleber mit roter und weisser Schrift auf dem Lenkkopf, vom Fahrer aus vor dem Tankdeckel zu sehen.', [[fg(new THREE.CylinderGeometry(0.0316, 0.0316, 0.115, 24, 1, true, Math.PI * 1.06, Math.PI * 0.88).translate(SX, 0.795, 0)), K.mk({ map: stick, roughness: 0.3, clearcoat: 0.8 })]]);
  const spar = [[1.045, 1.028, 0.032], [0.975, 0.975, 0.054], [0.885, 0.91, 0.08], [0.795, 0.848, 0.099], [0.7, 0.796, 0.111], [0.625, 0.744, 0.116], [0.58, 0.69, 0.118], [0.548, 0.63, 0.119], [0.522, 0.578, 0.119], [0.51, 0.53, 0.118], [0.514, 0.47, 0.115], [0.54, 0.408, 0.108]];
  S.forEach(s => P(`Rahmen-Oberzug ${side(s)}`, RF, 'Oval gezogenes Hauptrohr vom Lenkkopf bis zur Schwingenlagerung, schwarz.', [[H.sweep(mir(spar, s), 0.0225, 0.0145, { seg: 110, na: 24, e: 0.75 }), M.frame]]));
  P('Rahmen-Unterzug (Mittelrohr)', RF, 'Rohr vom Lenkkopf zum Motor, teilt sich vor dem Zylinder.', [[H.sweep([[1.082, 0.95, 0], [1.032, 0.83, 0], [0.99, 0.73, 0], [0.975, 0.692, 0]], 0.024, 0.021, { na: 24 }), M.frame]]);
  const loop = [[0.99, 0.735, 0.01], [0.95, 0.635, 0.035], [0.913, 0.535, 0.05], [0.882, 0.46, 0.056], [0.845, 0.4, 0.062], [0.785, 0.368, 0.068], [0.675, 0.358, 0.08], [0.6, 0.362, 0.097], [0.54, 0.405, 0.107]];
  S.forEach(s => P(`Rahmen-Unterzug ${side(s)}`, RF, 'Untere Rahmenschleife vor und unter dem Motor.', [[H.sweep(mir(loop, s), 0.0165, 0.015, { seg: 90, na: 20 }), M.frame]]));
  S.forEach(s => P(`Schwingenlagerplatte ${side(s)}`, RF, 'Rahmenplatte mit Lagerung der Schwingenachse und Aufnahme der Fussraste.',
    [[H.extrude(shp([[0.494, 0.412, 0.012], [0.592, 0.394, 0.012], [0.594, 0.486, 0.012], [0.556, 0.528, 0.02], [0.548, 0.6, 0.01], [0.505, 0.6, 0.01], [0.486, 0.52, 0.02]]), s > 0 ? 0.104 : -0.126, s > 0 ? 0.126 : -0.104, 0.006), M.frame], boltHex(PIV[0], PIV[1], 0.126 * s, s, 0.0145, M.steel, 0.009), bolt(0.522, 0.424, 0.131 * s, s, 0.0085, M.steel)]));
  const gP = [[0.596, 0.716, 0.126], [0.562, 0.654, 0.128], [0.532, 0.596, 0.129], [0.512, 0.548, 0.1285], [0.508, 0.49, 0.126], [0.516, 0.432, 0.122]];
  S.forEach(s => P(`Rahmenschutz ${side(s)}`, RF, 'Schmaler schwarzer Kunststoffschutz am Rahmenträger, gibt dem Stiefel Halt.', [[H.sweep(mir(gP, s), t => 0.0245 + 0.0025 * Math.sin(t * Math.PI), 0.0115, { seg: 70, na: 28, e: 0.62 }), M.matte], bolt(0.551, 0.632, 0.1395 * s, s, 0.0045, M.black), bolt(0.511, 0.468, 0.137 * s, s, 0.0045, M.black)], { ex: [0, 0, 0.25 * s] }));
  P('Federbeinaufnahme (Querrohr)', RF, 'Querrohr mit Laschen für das obere Auge des Federbeins.', [[H.cyl([shTop[0], shTop[1] + 0.014, -0.098], [shTop[0], shTop[1] + 0.014, 0.098], 0.0135), M.frame], ...S.map(s => [H.at(H.box(0.05, 0.055, 0.008), [shTop[0], shTop[1], 0.02 + 0.026 * s]), M.frame]), [H.cyl([0.83, 0.855, -0.095], [0.83, 0.855, 0.095], 0.012), M.frame]]);
  const sfU = [[0.6, 0.8, 0.09], [0.45, 0.834, 0.086], [0.28, 0.868, 0.077], [0.13, 0.9, 0.066], [0.02, 0.915, 0.052]], sfL = [[0.5, 0.57, 0.12], [0.452, 0.622, 0.12], [0.39, 0.69, 0.108], [0.3, 0.79, 0.092], [0.2, 0.872, 0.076], [0.14, 0.898, 0.066]];
  P('Heckrahmen (Aluminium)', RF, 'Verschraubter Heckrahmen aus blankem Aluminium. Links ist die silberne Strebe unter dem Seitenteil gut zu sehen.', [...S.flatMap(s => [[H.sweep(mir(sfU, s), 0.0125, 0.009, { e: 0.5 }), M.alu], [H.sweep(mir(sfL, s), 0.013, 0.0085, { e: 0.55 }), M.alu], [H.extrude(shp(s > 0 ? [[0.425, 0.64, 0.009], [0.444, 0.643, 0.009], [0.509, 0.573, 0.011], [0.502, 0.553, 0.011], [0.486, 0.557, 0.01], [0.422, 0.623, 0.009]] : [[0.386, 0.655, 0.009], [0.408, 0.658, 0.009], [0.533, 0.523, 0.012], [0.525, 0.5, 0.012], [0.507, 0.505, 0.011], [0.384, 0.637, 0.009]]), s > 0 ? 0.1325 : -0.1405, s > 0 ? 0.1405 : -0.1325, 0.0025), M.strut], bolt(s > 0 ? 0.496 : 0.52, s > 0 ? 0.564 : 0.514, 0.1405 * s, s, 0.0085, M.steel)]), [H.cyl([0.05, 0.912, -0.05], [0.05, 0.912, 0.05], 0.01), M.alu]], { rise: true });

  // ======================================================================
  // SCHWINGE UND FEDERBEIN (PDS: direkt auf der Schwinge, ohne Umlenkung)
  // ======================================================================
  const armP = [[0.545, 0.462, 0.086], [0.47, 0.458, 0.089], [0.39, 0.446, 0.094], [0.29, 0.42, 0.1], [0.19, 0.39, 0.104], [0.1, 0.363, 0.106], [0.02, 0.341, 0.106], [-0.058, 0.327, 0.106]];
  const armH = fn([[0, 0.034], [0.14, 0.041], [0.28, 0.0415], [0.45, 0.039], [0.62, 0.036], [0.78, 0.0325], [0.92, 0.0275], [1, 0.022]]), armY = fn(armP.map(p => [p[0], p[1]]).reverse()), armZ = fn(armP.map(p => [p[0], p[2]]).reverse());
  const armOut = [[0.44, 0.483, 0.012], [0.35, 0.468, 0.02], [0.2, 0.424, 0.02], [0.06, 0.378, 0.01], [0.045, 0.324, 0.012], [0.2, 0.361, 0.02], [0.36, 0.404, 0.02], [0.45, 0.422, 0.012]];
  const armYd = fn([[0.05, 0.351], [0.12, 0.372], [0.2, 0.3935], [0.28, 0.415], [0.36, 0.436], [0.44, 0.4535]]);
  const armM = s => deco([[0.03, 0.31], [0.47, 0.5]], (c, X, Y, k) => {
    c.fillStyle = BLK; c.fillRect(0, 0, 9999, 9999); const ang = -Math.atan2(0.105, 0.36), fl = s < 0;
    lin(c, X, Y, [[0.46, 0.474], [0.05, 0.366]], 0.0016 * k, WHT); lin(c, X, Y, [[0.46, 0.432], [0.05, 0.331]], 0.0016 * k, WHT); lin(c, X, Y, [[0.46, 0.468], [0.18, 0.394]], 0.0009 * k, GRY);
    const n = G.blockLen('RACING'), a0 = s > 0 ? 0.142 : 0.392, a1 = s > 0 ? 0.392 : 0.142;
    G.block(c, 'RACING', (q, t) => { const x = lerp(a0, a1, q / n) + (t - 0.5) * 0.016 * s, h = lerp(0.034, 0.043, (x - 0.14) / 0.25); return [X(x), Y(armYd(x) + (t - 0.5) * h)]; }, { w: 0.00125 * k, inner: '#5d646b', fill: '#0d0e10' });
    [[0.398, 0.452], [0.138, 0.372]].forEach(([x, y]) => spike(c, X, Y, [x, y - 0.014], [x + 0.045 * (x > 0.3 ? 1 : -1), y + (x > 0.3 ? 0.02 : -0.02)], 0.005, WHT));
    G.text(c, 'SLICK', X(0.424), Y(0.462), 0.0125 * k, { rot: ang, flip: fl }); const rg = { fill: '#8f969d', mid: '#5d646b', line: '#0d0e10' }; G.rose(c, X(0.112), Y(0.365), 0.02 * k, { rot: 0.6, ...rg }); G.rose(c, X(0.076), Y(0.35), 0.015 * k, { seed: 2, rot: 2, ...rg });
  }, { clearcoatRoughness: 0.09 }, 1500);
  P('Schwinge (Aluminium, schwarz mit Dekor)', RF, 'Schwarze Aluminiumschwinge, vorne hoch und nach hinten schlank. Seitlich „RACING“ in Umrisslinien, hinten Rosen, vorne „SLICK“.',
    [...S.map(s => [H.sweep(mir(armP, s), armH, 0.0165, { seg: 70, na: 32, e: 0.36 }), M.swing]), ...S.map(s => [H.skin({ out: rp(armOut), z: (x, y) => armZ(x) + 0.0175 - 0.002 * Math.pow(Math.abs(y - armY(x)) / 0.034, 4), t: 0.0012, round: 0.0008, kb: 2, cell: 0.007, axis: ax(s) }), [armM(s), M.swing]]),
     [H.cyl([PIV[0], PIV[1], -0.102], [PIV[0], PIV[1], 0.102], 0.03), M.swing], [H.at(H.box(0.13, 0.058, 0.17, 0.016, 4), [0.4, 0.452, 0], [0, 0, 0.2]), M.swing],
     ...S.map(s => [H.at(H.box(0.052, 0.062, 0.011, 0.005), [shBot[0] + 0.004, shBot[1] - 0.012, 0.02 + 0.0265 * s], [0, 0, 0.25]), M.swing]), ...S.map(s => [H.at(H.box(0.082, 0.045, 0.006, 0.004), [-0.018, 0.338, 0.1235 * s], [0, 0, 0.16]), M.aluMatt])], { rig: 'swing' });
  P('Schwingenachse', RF, 'Stahlachse der Schwingenlagerung.', [[H.cyl([PIV[0], PIV[1], -0.138], [PIV[0], PIV[1], 0.138], 0.009), M.steel]]);
  S.forEach(s => P(`Kettenspanner ${side(s)}`, 'Antrieb', 'Silberner Achsblock mit Einstellschraube am Ende der Schwinge.', [[H.at(H.box(0.046, 0.036, 0.009, 0.005), [-0.006, 0.34, 0.1295 * s]), M.alu], [H.cyl([-0.074, 0.324, 0.106 * s], [-0.05, 0.329, 0.106 * s], 0.0052, 0.0052, 6), M.steel], [H.at(H.box(0.014, 0.034, 0.03, 0.004), [-0.055, 0.329, 0.106 * s], [0, 0, 0.2]), M.alu], ...[0, 1, 2, 3].map(k => [H.at(H.box(0.0015, 0.007, 0.002, 0.0004), [0.026 + k * 0.007, 0.35, 0.127 * s]), M.steel])], { rig: 'swing' }));
  const sT0 = new V3(...shTop, 0.02), sB0 = new V3(...shBot, 0.02), su = sT0.clone().sub(sB0).normalize(), sL = sT0.distanceTo(sB0), sp = (t, z = 0) => sB0.clone().addScaledVector(su, t).add(new V3(0, 0, z));
  P('Federbein – Dämpferkörper', RF, 'WP-Federbein nach dem PDS-Prinzip: ohne Umlenkhebel direkt auf der Schwinge gelagert.', [[H.cyl(sp(0.2), sp(sL - 0.02), 0.0245, 0.0245, 32), M.alu], [H.cyl([...shTop, 0], [...shTop, 0.04], 0.018), M.aluBlack], [H.cyl(sp(0), sp(0.045), 0.0175, 0.02), M.alu], [H.cyl([...shBot, -0.001], [...shBot, 0.041], 0.0165), M.aluBlack], [H.cyl(sp(0.045), sp(0.07), 0.021, 0.026), M.black]], { rig: 'shock' });
  P('Federbein – Kolbenstange', RF, 'Hartverchromte Kolbenstange.', [[H.cyl(sp(0.04), sp(0.22), 0.009), M.chrome]], { rig: 'shock' });
  P('Federbein – Feder (orange)', RF, 'Kräftig orange Stahlfeder mit Vorspannring, rechts hinter dem Rahmen gut zu sehen.', [[H.helix(sp(0.078), sp(0.318), 0.0385, 0.0066, 6.6, 26), M.orange], [H.cyl(sp(0.068), sp(0.078), 0.046), M.aluBlack], [H.cyl(sp(0.318), sp(0.332), 0.045), M.aluBlack]], { rig: 'shock' });
  const canT = tex(512, 256, (c, w, h) => { c.fillStyle = '#101113'; c.fillRect(0, 0, w, h); [0.02, 0.36, 0.7].forEach(x => { c.fillStyle = '#e8ebed'; c.font = 'italic 900 120px "Arial Black", Arial'; c.textBaseline = 'middle'; c.fillText('PDS', x * w, h * 0.45, w * 0.28); c.fillStyle = '#f0560c'; c.fillRect(x * w, h * 0.78, w * 0.27, 14); }); });
  P('Federbein – Ausgleichsbehälter', RF, 'Ausgleichsbehälter des Federbeins mit Druckstufeneinsteller.', [[H.cyl(sp(0.28, 0.066), sp(0.375, 0.066), 0.0255, 0.0255, 36), M.alu], [H.cyl(sp(0.288, 0.066), sp(0.366, 0.066), 0.0259, 0.0259, 36, true), mk({ map: canT, roughness: 0.35, clearcoat: 0.8 })], [H.cyl(sp(0.375, 0.066), sp(0.388, 0.066), 0.02, 0.015), M.alu], [H.cyl(sp(0.36, 0.01), sp(0.362, 0.06), 0.013), M.cast]]);

  // ======================================================================
  // GABEL UND LENKUNG
  // ======================================================================
  const FK = 'Gabel & Lenkung', ZF = 0.104;
  const tubeT = s => tex(1024, 2048, (c, w, h) => {
    c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, w, h);
    // Schriftzug läuft der Länge nach, auf der Aussenseite lesbar; schwebende Schrägstriche darüber
    [0.25].forEach(u => { const x = w * u; c.save(); c.translate(x, h * 0.46); c.rotate(Math.PI / 2 * s); c.scale(2.7, 1.12); c.font = 'italic 900 290px "Arial Black", Arial, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineWidth = 9; c.strokeStyle = '#e6e9ec'; c.strokeText('WP', 0, 0); c.lineWidth = 3; c.strokeStyle = '#9aa1a8'; c.scale(0.9, 0.78); c.strokeText('WP', 0, 0); c.restore(); });
    c.fillStyle = '#eef0f2'; c.fillRect(0, 20, w, 44); c.font = 'bold 34px Arial'; c.fillStyle = '#101113'; for (let i = 0; i < 4; i++) c.fillText('FACTORY  RACING', i * w / 4 + 10, 54);
  });
  S.forEach(s => {
    const z = ZF * s, og = new THREE.CylinderGeometry(0.0303, 0.0303, 0.335, 48, 1, true, s > 0 ? -Math.PI / 2 : Math.PI / 2, Math.PI * 2); og.translate(FX, 0.54, z);
    P(`Gabel-Aussenrohr ${side(s)}`, FK, 'Schwarzes Aussenrohr der Upside-Down-Gabel (48 mm) mit „WP“ in weissen Umrisslinien und schmalem weissem Schriftband unter der unteren Gabelbrücke.',
      [[fg(og), mk({ map: tubeT(s), metalness: 0.35, roughness: 0.36, clearcoat: 0.7, clearcoatRoughness: 0.18 })], [fg(H.cyl([FX, 0.70, z], [FX, 0.915, z], 0.031, 0.031, 48)), M.fork], [fg(H.cyl([FX, 0.357, z], [FX, 0.374, z], 0.0325, 0.0318, 48)), M.fork], [fg(H.cyl([FX, 0.34, z], [FX, 0.357, z], 0.0335, 0.0335, 48)), M.satin]], { rig: 'steer' });
    P(`Gabel-Innenrohr ${side(s)}`, FK, 'Gleitrohr der Gabel, Durchmesser 48 mm.', [[fg(H.cyl([FX, 0.05, z], [FX, 0.6, z], 0.024, 0.024, 36)), M.steel]], { rig: 'lower' });
    P(`Gabelfaust ${side(s)}`, FK, 'Silberne Gabelfaust, die Achse sitzt vor dem Rohr.',
      [[fg(H.extrude(shp([[0.026, -0.026, 0.02], [0.03, 0.016, 0.018], [0.004, 0.052, 0.02], [-0.008, 0.088, 0.01], [-0.072, 0.088, 0.01], [-0.074, 0.03, 0.02], [-0.03, -0.022, 0.02]]), z - 0.0215, z + 0.0215, 0.006)), M.aluMatt], [fg(H.cyl([FX, 0.052, z], [FX, 0.098, z], 0.0325, 0.0318, 36)), M.aluMatt], ...[-0.013, 0.013].map(dy => [fg(H.cyl([0.021 - Math.abs(dy) * 0.2, dy - 0.004, z + 0.02 * s], [0.021 - Math.abs(dy) * 0.2, dy - 0.004, z + 0.0245 * s], 0.0048, 0.0048, 6)), M.steel])], { rig: 'lower' });
    P(`Gabelkappe ${side(s)}`, FK, s > 0 ? 'Gabelkappe rechts mit Einsteller für die Zugstufe.' : 'Gabelkappe links mit Einsteller für die Druckstufe.', [[fg(H.cyl([FX, 0.915, z], [FX, 0.93, z], 0.0285, 0.0265, 32)), M.alu], [fg(H.cyl([FX, 0.93, z], [FX, 0.941, z], 0.013, 0.012, 6)), s > 0 ? M.red : M.orange]], { rig: 'steer' });
    // Schützer: gewölbte Platte vorne und aussen um das Rohr, oben gerundet, zur Achse schmaler
    const gT = tex(1024, 1536, (c, w, h) => {      // u = Winkel (0 vorne innen … 1 hinten aussen), v = Höhe
      c.save(); if (s > 0) { c.translate(w, 0); c.scale(-1, 1); } c.fillStyle = WHT; c.fillRect(0, 0, w, h); const q = (a, f) => G.poly(c, a.map(p => [p[0] * w, p[1] * h]), f), ln = (a, b, d, col) => { c.beginPath(); c.moveTo(a[0] * w, a[1] * h); c.lineTo(b[0] * w, b[1] * h); c.lineWidth = d; c.strokeStyle = col; c.stroke(); };
      // drei schwarze, kantige Keile, alle von hinten oben nach vorne unten, dazwischen weisse Bänder
      q([[0.93, 0.17], [0.84, 0.2], [0.7, 0.29], [0.62, 0.3], [0.5, 0.43], [0.58, 0.42], [0.52, 0.5], [0.72, 0.4], [0.93, 0.44]], '#0f1012'); q([[0.93, 0.5], [0.76, 0.5], [0.6, 0.62], [0.62, 0.56], [0.4, 0.75], [0.46, 0.74], [0.26, 0.93], [0.26, 1], [0.93, 1]], '#0f1012');
      q([[0.44, 0.22], [0.34, 0.28], [0.36, 0.34], [0.2, 0.47], [0.24, 0.5], [0.05, 0.72], [0.05, 0.42], [0.2, 0.26]], '#0f1012'); q([[0.36, 0.55], [0.3, 0.57], [0.04, 0.84], [0.04, 1], [0.15, 1], [0.24, 0.84], [0.22, 0.8], [0.36, 0.64]], '#17191b');
      q([[0.93, 0.25], [0.8, 0.27], [0.68, 0.34], [0.82, 0.32], [0.93, 0.31]], WHT); q([[0.93, 0.62], [0.5, 0.86], [0.4, 0.96], [0.5, 0.91], [0.93, 0.68]], WHT); q([[0.93, 0.76], [0.62, 0.93], [0.93, 0.79]], '#9aa2aa'); ln([0.93, 0.53], [0.55, 0.75], 7, '#c9cfd5'); ln([0.93, 0.86], [0.7, 0.985], 9, WHT); ln([0.9, 0.36], [0.72, 0.36], 7, '#9aa2aa');
      [[0.58, 0.475], [0.5, 0.535], [0.42, 0.595], [0.34, 0.655]].forEach(([x, y], i) => q([[x + 0.1, y - 0.01], [x + 0.145, y - 0.018], [x + 0.035, y + 0.06], [x - 0.01, y + 0.066]], i % 2 ? '#6d747b' : '#2a2d31'));
      ln([0.955, 0.03], [0.955, 1], 8, '#8d959c'); ln([0.6, 0.06], [0.3, 0.2], 6, '#c3c9cf'); ln([0.66, 0.08], [0.38, 0.21], 4, '#aeb5bb');
      G.rose(c, w * 0.62, h * 0.1, w * 0.085, { seed: 3, fill: '#dfe4e8', mid: '#b9c0c6', line: '#6d747b' }); G.rose(c, w * 0.72, h * 0.93, w * 0.06, { seed: 4, rot: 1 }); c.restore();
    });
    const gA = u => lerp(-1.5, 2.5, u);
    P(`Gabelschützer ${side(s)}`, FK, 'Weiss-schwarz bedruckter Schützer vor dem Gleitrohr, mit Rose und Schrägstreifen.' + (s < 0 ? ' Trägt die Klemme der Bremsleitung.' : ''),
      [[fg(K.shell((u, v) => { const a = gA(s > 0 ? 1 - u : u), e = 1 - Math.pow(Math.abs(2 * u - 1), 4), y = lerp(0.082, 0.342 + 0.03 * e, v), r = lerp(0.0365, 0.0415, ss(0, 0.5, v)) + 0.003 * Math.sin(v * Math.PI); return [FX + Math.cos(a) * r * 1.08, y, z + Math.sin(a) * r * s]; }, 40, 30, 0.0026, { uv: (q, u, v) => [s > 0 ? u : 1 - u, v] })), [gloss({ color: 0xffffff, map: gT, ...glossW }), M.whiteIn]],
       ...[0.31, 0.11].map(y => [fg(H.cyl([FX + 0.008, y, z + 0.0395 * s], [FX + 0.008, y, z + 0.0455 * s], 0.0055, 0.005, 12)), M.black])], { rig: 'lower' });
  });
  const clampO = (hw, back) => { const h = [[FX + 0.044, 0], [FX + 0.03, 0.055], [FX + 0.042, 0.088], [FX + 0.036, 0.13], [FX, 0.147], [FX - 0.034, 0.132], [FX - 0.044, 0.095], [FX - 0.05, 0.055], [FX - back, 0]]; return H.smoothXZ(h.concat(h.slice(1, -1).reverse().map(q => [q[0], -q[1]]))); };
  P('Gabelbrücke unten (silber)', FK, 'Breite silberne Gabelbrücke unten mit Lenkschaft.', [[fg(H.extrudeY(clampO(0, 0.074), 0.692, 0.742, 0.008)), M.aluMatt], [fg(H.cyl([SX, 0.672], [SX, 0.76], 0.02)), M.steel], ...S.flatMap(s => [0.704, 0.73].map(y => [fg(H.cyl([FX + 0.036, y, 0.078 * s], [FX + 0.044, y, 0.086 * s], 0.0052, 0.0052, 10)), M.steel]))], { rig: 'steer' });
  P('Gabelbrücke oben (silber)', FK, 'Obere Gabelbrücke, silbern, mit den Lenkerböcken.', [[fg(H.extrudeY(clampO(0, 0.07), 0.876, 0.906, 0.007)), M.aluMatt], [fg(H.cyl([SX, 0.906], [SX, 0.92], 0.0185, 0.0185, 6)), M.alu], ...S.map(s => [fg(H.cyl([FX + 0.036, 0.891, 0.078 * s], [FX + 0.044, 0.891, 0.086 * s], 0.005, 0.005, 10)), M.steel])], { rig: 'steer' });
  P('Lenkerböcke', FK, 'Lenkerhalter auf der oberen Gabelbrücke.', S.flatMap(s => [[H.cyl([1.006, 1.12, 0.044 * s], [0.989, 1.152, 0.044 * s], 0.017, 0.016), M.aluMatt], [H.at(H.box(0.05, 0.026, 0.04, 0.007), [0.983, 1.156, 0.044 * s], [0, 0, 0.45]), M.aluMatt], [H.at(H.box(0.05, 0.022, 0.04, 0.007), [0.986, 1.18, 0.044 * s], [0, 0, 0.45]), M.aluMatt]]), { rig: 'steer' });
  P('Lenker (konifiziert, schwarz)', FK, 'Schwarzer konifizierter Aluminiumlenker ohne Querstrebe.', [[H.tube([-0.42, -0.36, -0.3, -0.2, -0.14, -0.07, 0, 0.07, 0.14, 0.2, 0.3, 0.36, 0.42].map(barPt), 0.0112, 140, 18), M.aluBlack], [H.tube([-0.11, -0.05, 0, 0.05, 0.11].map(barPt), 0.0145, 40, 18), M.aluBlack]], { rig: 'steer' });
  // Lenkerpolster: Fläche schaut nach oben hinten zum Fahrer
  const pdN = [-0.42, 0.907], pdT = [0.907, 0.42], pdC = [0.973, 1.199], pdR = Math.atan2(pdT[1], pdT[0]);
  const padT = tex(1024, 512, (c, w, h) => {
    c.fillStyle = '#0c0d0f'; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, 'rgba(255,255,255,.02)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    c.strokeStyle = '#e3b912'; c.lineWidth = 15; c.beginPath(); c.roundRect(w * 0.13, h * 0.17, w * 0.74, h * 0.5, 36); c.stroke();
    c.save(); c.translate(w * 0.165, h * 0.43); c.transform(1, 0, -0.12, 1, 0, 0); c.scale(0.62, 1.25); c.font = '900 176px "Arial Black", Arial'; c.textBaseline = 'middle'; c.textAlign = 'left'; const a = 'PRO', b = 'TAPER', wa = c.measureText(a).width, wb = c.measureText(b).width, f = w * 0.68 / 0.62 / (wa + wb); c.scale(f, 1); c.fillStyle = '#e8bf14'; c.fillText(a, 0, 0); c.fillStyle = '#f2f4f5'; c.fillText(b, wa, 0); c.restore();
    c.font = '800 44px Arial'; c.fillStyle = '#eef0f1'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.save(); c.translate(w * 0.5, h * 0.82); c.scale(1.35, 1); c.fillText('TAKE CONTROL', 0, 0); c.restore();
  });
  P('Lenkerpolster', FK, 'Grosses rechteckiges Polster in Schwarz, Gelb und Weiss über der Lenkermitte.',
    [[H.at(H.box(0.112, 0.046, 0.232, 0.014, 5), [pdC[0], pdC[1], 0], [0, 0, pdR]), mk({ color: 0x0a0b0c, roughness: 0.82, envMapIntensity: 0.4 })], plane(0.218, 0.1, [pdC[0] + pdN[0] * 0.0235, pdC[1] + pdN[1] * 0.0235, 0], [0, 0, 1], [pdT[0], pdT[1], 0], mk({ map: padT, roughness: 0.92, specularIntensity: 0.3, envMapIntensity: 0.3, polygonOffset: true, polygonOffsetFactor: -2 })),
     plane(0.2, 0.034, [pdC[0] + pdT[0] * 0.0565, pdC[1] + pdT[1] * 0.0565, 0], [0, 0, -1], [pdN[0], pdN[1], 0], mk({ map: tex(512, 96, (c, w, h) => { c.fillStyle = '#0c0d0f'; c.fillRect(0, 0, w, h); c.fillStyle = '#e8bf14'; c.fillRect(w * 0.14, 8, w * 0.72, h - 16); c.font = 'italic 900 70px "Arial Black", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#15161a'; c.fillText('PROTAPER', w / 2, h / 2 + 2, w * 0.66); }), roughness: 0.4, clearcoat: 0.6, polygonOffset: true, polygonOffsetFactor: -2 }))], { ex: [0, 0.2, 0], rig: 'steer' });
  const gripB = bumpTex(256, 64, (c, w, h) => { c.fillStyle = '#777'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let y = 0; y < 8; y++) for (let x = 0; x < 16; x++) c.fillRect(x * 16 + (y % 2) * 8, y * 8 + 1, 11, 5); }, [1, 2]), gripM = mk({ color: 0xc2ba9e, roughness: 0.9, bumpMap: gripB, bumpScale: 2.0, envMapIntensity: 0.6 });
  S.forEach(s => P(`Griffgummi ${side(s)}`, FK, 'Heller, grauweisser Griffgummi mit schwarzem Ende.' + (s > 0 ? ' Sitzt auf dem Gasgriffrohr.' : ''), [[H.cyl(barPt(0.3 * s), barPt(0.42 * s), 0.0166, 0.0162, 28), gripM], [H.cyl(barPt(0.296 * s), barPt(0.304 * s), 0.0205, 0.0205, 28), gripM], [H.cyl(barPt(0.418 * s), barPt(0.434 * s), 0.0172, 0.0165, 28), M.black]], { rig: 'steer' }));
  P('Gasgriff mit Gehäuse', FK, 'Gasgriffgehäuse mit zwei Zügen.', [[H.cyl(barPt(0.262), barPt(0.297), 0.023, 0.023, 28), M.black], [H.at(H.box(0.03, 0.03, 0.03, 0.008), [0.973, 1.214, 0.279], [0, 0, 0.3]), M.black]], { rig: 'steer' });
  const LV = [1.0075, 1.197, 0.222], ox = LV[0] - 1.03, oy = LV[1] - 1.19, o3 = p => [p[0] + ox, p[1] + oy, p[2]];
  const resT = tex(256, 256, (c, w, h) => { c.fillStyle = '#c4c7c9'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8b8f92'; c.lineWidth = 6; c.strokeRect(20, 20, w - 40, h - 40); c.fillStyle = '#4a4d50'; c.font = '700 21px Arial'; c.textAlign = 'center'; ['USE ONLY', 'BRAKE FLUID', 'DOT 4', 'FROM A SEALED', 'CONTAINER'].forEach((t, i) => c.fillText(t, w / 2, 72 + i * 32)); });
  const perch = (s, body, lid) => [[H.cyl(barPt(0.196 * s), barPt(0.232 * s), 0.0195, 0.0195, 24), body], [H.cyl(o3([1.005, 1.203, 0.17 * s]), o3([1.03, 1.197, 0.235 * s]), 0.0125, 0.0125, 20), body], [H.at(H.box(0.046, 0.032, 0.07, 0.007, 3), o3([1.008, 1.222, 0.203 * s]), [0, 0.12 * s, 0.1]), body],
    [H.at(H.box(0.048, 0.006, 0.072, 0.002), o3([1.006, 1.2405, 0.203 * s]), [0, 0.12 * s, 0.1]), lid], ...[-0.026, 0.026].map(k => [H.cyl(o3([1.006, 1.241, (0.203 + k) * s]), o3([1.0055, 1.2458, (0.203 + k) * s]), 0.003, 0.003, 8), M.steel])];
  const lever = (s, m) => [[H.sweep([[1.03, 1.19, 0.222 * s], [1.05, 1.188, 0.26 * s], [1.052, 1.184, 0.32 * s], [1.042, 1.18, 0.37 * s], [1.032, 1.178, 0.392 * s]].map(o3), t => 0.0068 - 0.002 * t, 0.0046, { ref: [1, 0, 0], seg: 40 }), m], [H.cyl(o3([1.03, 1.17, 0.392 * s]), o3([1.03, 1.186, 0.392 * s]), 0.0068, 0.0068, 16), m], [H.cyl(o3([1.03, 1.179, 0.224 * s]), o3([1.03, 1.201, 0.224 * s]), 0.009, 0.009, 20), M.aluBlack]];
  P('Bremspumpe vorne (silber)', 'Räder & Bremsen', 'Handbremspumpe mit silbernem Ausgleichsbehälter.', [...perch(1, M.aluMatt, M.alu), plane(0.062, 0.04, o3([1.0053, 1.2441, 0.203]), [0.12, 0, 1], [1, 0.1, -0.12], mk({ map: resT, metalness: 0.7, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }))], { rig: 'steer' });
  P('Bremshebel vorne', 'Räder & Bremsen', 'Silberner Handbremshebel.', lever(1, M.alu), { rig: 'leverR' });
  P('Kupplungsgeber (hydraulisch)', FK, 'Hydraulische Kupplungsarmatur mit schwarzem Behälter.', perch(-1, M.aluBlack, M.satin), { rig: 'steer' });
  P('Kupplungshebel', FK, 'Schwarzer Hebel der hydraulischen Kupplung.', lever(-1, M.aluBlack), { rig: 'leverL' });
  P('Schalter rechts (Start/Stopp)', 'Elektrik & Licht', 'Schwarzer Schalter mit rotem Knopf neben der Bremsarmatur.', [[H.cyl(barPt(0.139), barPt(0.158), 0.0185, 0.0185, 24), M.black], [H.at(H.box(0.036, 0.036, 0.026, 0.01, 3), [0.962, 1.207, 0.158], [0, 0, 0.4]), M.black], [H.cyl([0.95, 1.216, 0.158], [0.942, 1.224, 0.158], 0.0072, 0.0068, 18), M.red]], { rig: 'steer' });
  P('Kombischalter links (Licht/Hupe)', 'Elektrik & Licht', 'Kleiner Lenkerschalter für Licht und Hupe.', [[H.at(H.box(0.04, 0.04, 0.032, 0.01, 3), [0.966, 1.219, -0.262]), M.black], [H.at(H.box(0.006, 0.01, 0.014, 0.002), [0.947, 1.225, -0.262]), M.orange]], { rig: 'steer' });

  // ======================================================================
  // RÄDER UND BREMSEN
  // ======================================================================
  const RB = 'Räder & Bremsen', TFr = { R: 0.300, w: 0.12 }, TRr = { R: 0.310, w: 0.16 }, spF = { c: F, key: 'front' }, spR = { c: R, key: 'rear' }, LW = { rig: 'lower' }, SW = { rig: 'swing' }, RIM = K.RIM17;
  const groove = gr => { gr([[0.08, 0.42], [0.3, 0.335, 0.17, 0.385]], 9); gr([[0.56, 0.60], [0.8, 0.70, 0.7, 0.635]], 9); gr([[0.4, 0.27], [0.5, 0.235, 0.45, 0.25]], 7); gr([[0.92, 0.755], [1.02, 0.79, 0.97, 0.775]], 7); };
  const sdT = (a, b) => K.print(K.ringTex([[a, 0.04], [b, 0.34], [a, 0.60], ['TUBELESS', 0.86]], '#54524e', 'bold 46px Arial')), tF = sdT('CONTINENTAL', '120/70 ZR17  58W'), tR = sdT('CONTINENTAL', '160/60 ZR17  69W');
  const hub = (zl, zr, fl) => { const it = [[H.lathe([[0.014, zl - 0.005], [0.027, zl - 0.005], [0.03, zl + 0.004], [0.036, zl + 0.012], [fl - 0.014, zl + 0.014], [fl, zl + 0.017], [fl, zl + 0.024], [fl - 0.014, zl + 0.027], [0.034, zl + 0.036], [0.028, zl + 0.05], [0.027, 0], [0.028, zr - 0.05], [0.034, zr - 0.036], [fl - 0.014, zr - 0.027], [fl, zr - 0.024], [fl, zr - 0.017], [fl - 0.014, zr - 0.014], [0.036, zr - 0.012], [0.03, zr - 0.004], [0.027, zr + 0.005], [0.014, zr + 0.005]], 72), M.hub]]; S.forEach(s => it.push([H.cyl([0, 0, (s > 0 ? zr : zl) + 0.004 * s], [0, 0, (s > 0 ? zr : zl) + 0.007 * s], 0.0215, 0.0215, 32), M.steel])); return it; };
  P('Vorderreifen 120/70 ZR17 (Supermoto)', RB, 'Strassenreifen mit runder Kontur und wenigen kurzen Rillen.', [K.tire(TFr.R, TFr.w, 9, groove), K.ringText(0.233, 0.247, TFr.w / 2 - 0.0006, 1, tF), K.ringText(0.233, 0.247, TFr.w / 2 - 0.0006, -1, tF)], { spin: spF, ...LW });
  P('Felge vorne 3.50 × 17" (schwarz)', RB, 'Schwarz glänzende Supermoto-Felge.', [[K.rimGeo(RIM, 0.092), M.rim]], { spin: spF, ex: [0, 0, 0.16], ...LW });
  P('Speichen vorne (36 Stück)', RB, '36 silberne Speichen mit silbernen Nippeln.', K.spokes(0.056, -0.0455, 0.0455, RIM - 0.032, 36, M.steel, M.alu), { spin: spF, ex: [0, 0, 0.3], ...LW });
  P('Nabe vorne (silber)', RB, 'Silberne Vorderradnabe.', hub(-0.066, 0.066, 0.058), { spin: spF, ex: [0, 0, 0.44], ...LW });
  P('Bremsscheibe vorne Ø 320 mm (Wave)', RB, 'Sehr grosse schwimmende Wave-Scheibe mit schrägen Schlitzen auf dunklem Träger, links.', [[H.extrude(K.waveRotor(0.160, 0.118, 10, 0.0135, 40), -0.0735, -0.0685, 0.0006), M.disc], [H.extrude(K.carrier(0.1165, 0.034, 5, 0.014), -0.0745, -0.0675, 0.001), M.aluBlack], ...K.ringBolts(10, 0.1172, -0.0755, -0.0665, 0.0056, 0.1, M.alu), ...K.ringBolts(6, 0.043, -0.078, -0.066, 0.0045, 0.3, M.steel)], { spin: spF, ex: [0, 0, -0.28], ...LW });
  const pads = c => [[H.cyl([...c, -0.152], [...c, 0.152], 0.0115), M.steel], ...S.flatMap(s => [[H.cyl([...c, 0.1265 * s], [...c, 0.143 * s], 0.019, 0.019, 32), M.alu], [H.cyl([...c, 0.143 * s], [...c, 0.206 * s], 0.0182, 0.0182, 32), M.satin], [H.cyl([...c, 0.206 * s], [...c, 0.21 * s], 0.0182, 0.0155, 32), M.satin], [H.cyl([...c, 0.208 * s], [...c, 0.2112 * s], 0.0065, 0.0065, 6), M.steel]])];
  P('Vorderachse mit Achspads', RB, 'Steckachse mit langen schwarzen Achspads auf beiden Seiten.', pads(F), { ex: [0, 0, 0.1], ...LW });
  const fca = 168 * D, fcr = 0.144, crot = [0, 0, fca + Math.PI / 2], cO = (r, t, z) => [Math.cos(fca) * (fcr + r) - Math.sin(fca) * t, Math.sin(fca) * (fcr + r) + Math.cos(fca) * t, z];
  P('Bremssattel vorne (orange)', RB, 'Orange eloxierter Bremssattel mit Adapter für die grosse Scheibe, links hinter der Gabel.',
    [...[-0.0885, -0.0545].map(z => [fg(H.at(H.box(0.112, 0.048, 0.024, 0.011, 4), cO(0, 0, z), crot)), M.caliper]), [fg(H.at(H.box(0.092, 0.02, 0.058, 0.006), cO(0.02, 0, -0.0715), crot)), M.caliper], ...[-0.026, 0.026].flatMap(t => [[-0.1015, -0.003], [-0.0415, 0.003]].map(([z, d]) => [fg(H.cyl(cO(-0.002, t, z), cO(-0.002, t, z + d), 0.0148, 0.013, 24)), M.alu])),
     ...[-0.0775, -0.0655].map(z => [fg(H.at(H.box(0.078, 0.03, 0.005, 0.002), cO(0, 0, z), crot)), M.black]), [fg(H.extrude(shp([[-0.03, -0.02, 0.01], [-0.02, 0.055, 0.012], [...cO(0.012, -0.056, 0).slice(0, 2), 0.01], [...cO(-0.012, 0.05, 0).slice(0, 2), 0.01]]), -0.112, -0.101, 0.003)), M.aluMatt], ...[-0.047, 0.047].map(t => [fg(H.cyl(cO(-0.004, t, -0.117), cO(-0.004, t, -0.05), 0.005, 0.005, 8)), M.steel])], { ex: [0, 0, -0.4], ...LW });
  P('Bremsleitung vorne', RB, 'Dunkle Leitung im Bogen über der Lampenmaske, dann links an der Gabel hinunter zum Sattel.',
    [[H.tube([o3([1.01, 1.205, 0.165]), [1.03, 1.262, 0.125], [1.066, 1.291, 0.06], [1.086, 1.286, -0.012], [1.084, 1.254, -0.08], [1.072, 1.212, -0.118], [1.069, 1.165, -0.136], [1.082, 1.115, -0.142], fp(FX + 0.036, 0.755, -0.142), fp(FX + 0.041, 0.6, -0.138), fp(FX + 0.045, 0.43, -0.139), fp(FX + 0.046, 0.3, -0.142), fp(FX + 0.0, 0.2, -0.155), fp(-0.09, 0.13, -0.135), fp(cO(0.01, -0.05)[0], cO(0.01, -0.05)[1], -0.09)], 0.0037, 170, 8), M.hose],
     [H.at(H.box(0.016, 0.018, 0.03, 0.004), [1.079, 1.2925, 0.018], [0, 0, -0.35]), M.black]], { rig: 'steer' });
  P('Bremsleitungsklemme', RB, 'Schwarze Klemme am linken Schützer mit orangem und rotem Punkt.', [[fg(H.at(H.box(0.026, 0.044, 0.02, 0.005), [FX + 0.042, 0.315, -0.141])), M.black], ...[[0.328, M.orange], [0.303, M.red]].map(([y, m]) => [fg(H.cyl([FX + 0.053, y, -0.1435], [FX + 0.0575, y, -0.1435], 0.0062, 0.0055, 14)), m])], { ...LW });

  P('Hinterreifen 160/60 ZR17 (Supermoto)', RB, 'Breiter Strassenreifen mit runder Kontur und wenigen kurzen Schlitzen.', [K.tire(TRr.R, TRr.w, 8, groove), K.ringText(0.236, 0.252, TRr.w / 2 - 0.0006, 1, tR), K.ringText(0.236, 0.252, TRr.w / 2 - 0.0006, -1, tR)], { spin: spR, ...SW });
  P('Felge hinten 5.00 × 17" (schwarz)', RB, 'Breite, schwarz glänzende Supermoto-Felge.', [[K.rimGeo(RIM, 0.12), M.rim]], { spin: spR, ex: [0, 0, 0.18], ...SW });
  P('Speichen hinten (36 Stück)', RB, '36 silberne Speichen mit silbernen Nippeln.', K.spokes(0.059, -0.0415, 0.0395, RIM - 0.032, 36, M.steel, M.alu), { spin: spR, ex: [0, 0, 0.32], ...SW });
  P('Nabe hinten (silber)', RB, 'Silberne Hinterradnabe mit Kettenradträger.', [...hub(-0.062, 0.06, 0.061), [H.lathe([[0.03, -0.079], [0.056, -0.079], [0.06, -0.07], [0.05, -0.05], [0.03, -0.05]], 60), M.hub]], { spin: spR, ex: [0, 0, 0.46], ...SW });
  P('Bremsscheibe hinten Ø 220 mm (Wave)', RB, 'Wave-Scheibe hinten, rechts.', [[H.extrude(K.waveRotor(0.11, 0.078, 8, 0.01, 24), 0.066, 0.0705, 0.0006), M.disc], [H.extrude(K.carrier(0.0795, 0.032, 6, 0.01), 0.066, 0.0705, 0.0006), M.disc], ...K.ringBolts(6, 0.044, 0.064, 0.0745, 0.0045, 0, M.steel)], { spin: spR, ex: [0, 0, 0.3], ...SW });
  P('Kettenrad hinten (50 Zähne, orange)', 'Antrieb', 'Kupfer-orange eloxiertes Aluminium-Kettenrad mit Entlastungstaschen.', [[H.extrude(K.gear(0.1264, 50, 0.036, { n: 6, w: 0.78, r0: 0.076, r1: 0.106 }), -0.0852, -0.0788, 0.001), M.sprocket], ...K.ringBolts(6, 0.055, -0.09, -0.074, 0.0056, 0.0, M.steel), ...K.ringBolts(12, 0.1135, -0.0856, -0.0784, 0.0036, 0.13, M.black)], { spin: spR, ex: [0, 0, -0.32], ...SW });
  P('Hinterachse mit Achspads', RB, 'Steckachse mit Mutter und schwarzen Achspads.', pads(R), { ex: [0, 0, 0.1], ...SW });
  const rca = 46 * D, rcr = 0.1, rcp = [Math.cos(rca) * rcr, 0.34 + Math.sin(rca) * rcr];
  P('Bremssattel hinten (silber)', RB, 'Silberner Einkolbensattel mit Halter, sitzt über der Schwinge.', [[H.at(H.box(0.08, 0.042, 0.026, 0.012, 4), [...rcp, 0.0865], [0, 0, rca + Math.PI / 2]), M.aluMatt], [H.at(H.box(0.068, 0.036, 0.018, 0.008, 3), [...rcp, 0.054], [0, 0, rca + Math.PI / 2]), M.aluMatt], [H.cyl([...rcp, 0.09], [...rcp, 0.11], 0.0175, 0.0155, 28), M.alu], [H.at(H.box(0.03, 0.01, 0.05, 0.004), [rcp[0] + 0.02, rcp[1] + 0.018, 0.07], [0, 0, rca + Math.PI / 2]), M.aluMatt], [H.sweep([[0.03, 0.362, 0.0885], [0.05, 0.4, 0.09], [rcp[0] - 0.01, rcp[1] + 0.02, 0.09]], 0.012, 0.005, { e: 0.6 }), M.aluMatt]], { ex: [0, 0, 0.42], ...SW });

  // ======================================================================
  // ANTRIEB
  // ======================================================================
  const AN = 'Antrieb';
  P('Ritzel (14 Zähne)', AN, 'Antriebsritzel auf der Getriebeausgangswelle.', [[H.extrude(K.gear(0.0357, 14, 0.011), -0.0852, -0.0788, 0.001), M.steel], [H.cyl([0, 0, -0.094], [0, 0, -0.084], 0.015, 0.015, 6), M.steel], ...K.ringBolts(6, 0.022, -0.087, -0.078, 0.003, 0, M.black)], { spin: { c: PIN, key: 'pinion' }, ex: [0, 0, -0.3] });
  P('Ritzelabdeckung', AN, 'Schwarze Abdeckung über dem Ritzel.', [[H.extrude(shp([[0.7, 0.475, 0.006], [0.69, 0.522, 0.02], [0.648, 0.548, 0.03], [0.558, 0.572, 0.004], [0.552, 0.554, 0.004], [0.63, 0.528, 0.03], [0.668, 0.506, 0.02], [0.682, 0.468, 0.006]]), -0.108, -0.092, 0.004), M.black], bolt(0.69, 0.486, -0.108, -1, 0.0048, M.steel), bolt(0.65, 0.538, -0.108, -1, 0.0048, M.steel)], { ex: [0, 0, -0.35] });
  const ch = K.chain(PIN, 0.0357, R, 0.1264, -0.082, mk({ color: 0xc3c4c3, metalness: 0.95, roughness: 0.3 }), mk({ color: 0x6e6f6f, metalness: 0.95, roughness: 0.38 }));
  P(`Antriebskette 5/8" × 1/4" (${ch.N} Glieder)`, AN, 'Silberne Kette, jedes Glied mit Laschen und Bolzen. Läuft beim Fahren mit.', ch.ims, { chain: ch.update, ex: [0, 0, -0.42], rig: 'swing' });
  P('Kettenschleifer', AN, 'Schwarzer Gleitschutz auf der Schwinge.', [[H.sweep([[0.522, 0.502, -0.086], [0.43, 0.499, -0.089], [0.33, 0.477, -0.092], [0.23, 0.447, -0.096]], 0.005, 0.017, { e: 0.5 }), M.black]], { ex: [0, 0, -0.25], rig: 'swing' });
  const kf = [[0.2, 0.352, 0.006], [0.1, 0.325, 0.006], [0.085, 0.25, 0.012], [0.135, 0.22, 0.012], [0.215, 0.272, 0.012]];
  P('Kettenführung', AN, 'Schwarze Kettenführung unter der Schwinge.', [[H.extrude(shp(kf), -0.104, -0.096, 0.003), M.black], [H.extrude(shp(kf), -0.07, -0.062, 0.003), M.black], [H.cyl([0.18, 0.337, -0.107], [0.18, 0.337, -0.06], 0.006), M.steel], [H.cyl([0.11, 0.311, -0.107], [0.11, 0.311, -0.06], 0.006), M.steel]], { ex: [0, 0, -0.3], rig: 'swing' });

  // ======================================================================
  // MOTOR: Einzylinder, 510,4 cm³
  // ======================================================================
  const MO = 'Motor', cc = [0.642, 0.524];
  P('Kurbelgehäuse', MO, 'Silbergraues Druckguss-Gehäuse mit Kurbelwelle und Sechsganggetriebe.',
    [[H.extrude(shp([[0.572, 0.462], [0.59, 0.41], [0.645, 0.374], [0.745, 0.368], [0.82, 0.396], [0.853, 0.45], [0.858, 0.52], [0.838, 0.572], [0.75, 0.59], [0.68, 0.61], [0.606, 0.592], [0.578, 0.532]], 0.03), -0.074, 0.076, 0.01), M.cast],
     [H.extrude(shp([[0.584, 0.42], [0.634, 0.38], [0.712, 0.374], [0.718, 0.41], [0.67, 0.434], [0.622, 0.442]], 0.014), -0.092, -0.07, 0.006), M.cast], [H.extrude(shp([[0.672, 0.556], [0.638, 0.588], [0.69, 0.614], [0.732, 0.598], [0.722, 0.556]], 0.012), -0.094, -0.07, 0.005), M.cast],
     ...[0, 1, 2].map(k => [H.at(H.box(0.05, 0.005, 0.02, 0.002), [0.668 - k * 0.004, 0.468 - k * 0.015, -0.078], [0, 0, -0.55]), M.cast]), ...[[0.68, 0.562], [0.65, 0.586], [0.69, 0.606], [0.722, 0.594], [0.7, 0.448], [0.718, 0.414], [0.584, 0.452], [0.62, 0.38]].map(q => bolt(q[0], q[1], -0.093, -1, 0.0055, M.steel))]);
  const rcv = [[0.566, 0.524], [0.58, 0.448], [0.62, 0.39], [0.69, 0.366], [0.775, 0.38], [0.822, 0.428], [0.842, 0.5], [0.83, 0.56], [0.78, 0.578], [0.742, 0.6], [0.688, 0.612], [0.62, 0.61], [0.58, 0.576]];
  P('Motordeckel rechts', MO, 'Rechter Motordeckel aus Aluminium über Kupplung, Ölpumpe und Wasserpumpe.', [[H.extrude(shp(rcv, 0.03), 0.074, 0.104, 0.012), M.cast], [H.lathe([[0.072, 0.1], [0.094, 0.1], [0.092, 0.112], [0.086, 0.116], [0.072, 0.116]], 72).translate(...cc, 0), M.cast], ...rcv.filter((_, i) => i % 2 === 0).flatMap(q => { const x = 0.705 + (q[0] - 0.705) * 0.95, y = 0.492 + (q[1] - 0.492) * 0.93; return [[H.cyl([x, y, 0.09], [x, y, 0.108], 0.0088, 0.008, 20), M.cast], bolt(x, y, 0.108, 1, 0.005, M.steel)]; })]);
  const boy = K.print(tex(1024, 1024, (c, w) => {
    c.clearRect(0, 0, w, w); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = c.strokeStyle = '#e8ebee';
    c.save(); c.translate(w / 2, w * 0.4); c.scale(1, 1.05); c.font = '900 158px "Arial Black", Arial'; c.fillText('Boyesen', 0, 0, w * 0.68); c.restore(); c.lineWidth = 12; c.beginPath(); c.moveTo(w * 0.2, w * 0.52); c.quadraticCurveTo(w * 0.5, w * 0.485, w * 0.8, w * 0.52); c.stroke();
    c.font = '900 116px "Arial Black", Arial'; c.fillText('FACTORY', w / 2, w * 0.61, w * 0.56); c.fillText('RACING', w / 2, w * 0.725, w * 0.44);
    c.lineWidth = 9; c.beginPath(); c.moveTo(w * 0.5, w * 0.17); c.lineTo(w * 0.57, w * 0.27); c.lineTo(w * 0.43, w * 0.27); c.closePath(); c.stroke(); c.beginPath(); c.arc(w / 2, w / 2, w * 0.455, 0, 7); c.stroke();
  }), { roughness: 0.45 });
  P('Kupplungsdeckel (Boyesen, schwarz)', MO, 'Schwarzer Zubehör-Kupplungsdeckel mit weisser Schrift „Boyesen FACTORY RACING“.', [[H.lathe([[0.078, 0.112], [0.0785, 0.13], [0.0745, 0.1365], [0.066, 0.1385], [0.062, 0.1355], [0.03, 0.1365], [0, 0.137]], 96).translate(...cc, 0), mk({ color: 0x0f1012, metalness: 0.5, roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.25 })], [new THREE.PlaneGeometry(0.128, 0.128).translate(...cc, 0.1374), boy], ...[15, 75, 135, 195, 255, 315].map(a => bolt(cc[0] + Math.cos(a * D) * 0.0722, cc[1] + Math.sin(a * D) * 0.0722, 0.1355, 1, 0.0046, M.steel))], { ex: [0, 0, 0.25] });
  P('Öleinfüllschraube', MO, 'Schwarze Einfüllschraube oben am rechten Deckel.', [[H.cyl([0.7, 0.6, 0.098], [0.705, 0.61, 0.114], 0.0145, 0.014, 24), M.black]], { ex: [0, 0.05, 0.25] });
  P('Wasserpumpe', 'Kühlung', 'Silberne Wasserpumpe vorne rechts am Motor, mit zwei Rohrstutzen nach vorne.', [[H.cyl([0.768, 0.478, 0.1], [0.768, 0.478, 0.128], 0.029, 0.026, 36), M.aluMatt], [H.cyl([0.768, 0.478, 0.128], [0.768, 0.478, 0.134], 0.015, 0.0145, 24), M.alu], [H.tube([[0.772, 0.498, 0.116], [0.79, 0.522, 0.12], [0.815, 0.54, 0.12], [0.85, 0.556, 0.114]], 0.0135, 30, 18), M.aluMatt],
    [H.cyl([0.712, 0.592, 0.108], [0.838, 0.562, 0.112], 0.0185, 0.0165, 30), M.aluMatt], [H.cyl([0.722, 0.59, 0.1083], [0.738, 0.586, 0.1088], 0.0225, 0.0225, 30), M.alu], [H.cyl([0.826, 0.565, 0.1115], [0.84, 0.5615, 0.112], 0.019, 0.019, 30), M.alu], [H.cyl([0.712, 0.592, 0.108], [0.705, 0.594, 0.09], 0.02, 0.024, 24), M.cast], [H.tube([[0.838, 0.562, 0.112], [0.868, 0.566, 0.114], [0.885, 0.59, 0.116], [0.895, 0.625, 0.118]], 0.0155, 30, 16), M.hose],
    ...[[0.745, 0.5], [0.79, 0.456], [0.744, 0.456], [0.792, 0.5]].map(q => bolt(q[0], q[1], 0.118, 1, 0.0055, M.steel))], { ex: [0, 0, 0.25] });
  P('Ölfilterdeckel', MO, 'Verschraubter Deckel des Ölfilters.', [[H.cyl([0.79, 0.412, 0.104], [0.79, 0.412, 0.117], 0.0195, 0.018, 28), M.cast], [H.cyl([0.79, 0.412, 0.117], [0.79, 0.412, 0.121], 0.0075, 0.0075, 6), M.steel]], { ex: [0, 0, 0.25] });
  const gen = [0.788, 0.476];
  P('Lichtmaschinendeckel (silber)', MO, 'Glatter, runder Deckel über der Lichtmaschine, links.', [[H.extrude(shp([[0.842, 0.49], [0.828, 0.43], [0.79, 0.404], [0.74, 0.414], [0.712, 0.456], [0.706, 0.52], [0.724, 0.558], [0.776, 0.56], [0.826, 0.54]], 0.025), -0.1, -0.074, 0.007), M.cast], [H.lathe([[0.061, -0.098], [0.0615, -0.114], [0.057, -0.1225], [0.045, -0.1265], [0, -0.128]].reverse(), 72).translate(...gen, 0), M.aluMatt], [H.cyl([...gen, -0.127], [...gen, -0.1295], 0.013, 0.012, 24), M.alu], ...[30, 90, 150, 210, 270, 330].map(a => bolt(gen[0] + Math.cos(a * D) * 0.0635, gen[1] + Math.sin(a * D) * 0.0635, -0.1, -1, 0.0052, M.steel))], { ex: [0, 0, -0.25] });
  P('Kettenspanner-Deckel', MO, 'Orange Zierschraube vorne links am Zylinderfuss.', [[H.cyl([0.862, 0.528, -0.07], [0.862, 0.528, -0.09], 0.022, 0.02, 32), M.cast], [H.cyl([0.862, 0.528, -0.09], [0.862, 0.528, -0.095], 0.0145, 0.0135, 24), M.orange]], { ex: [0, 0, -0.25] });
  const ct = -8 * D, cy = (t, f = 0) => [C[0] + 0.004 + Math.sin(8 * D) * t + Math.cos(8 * D) * f, C[1] + Math.cos(8 * D) * t - Math.sin(8 * D) * f], cbox = (w, h, d, t, f, m, z = 0, r = 0.008) => [H.at(H.box(w, h, d, r, 3), [...cy(t, f), z], [0, 0, ct]), m];
  P('Zylinder (Bohrung 95 mm)', MO, 'Flüssigkeitsgekühlter Aluminiumzylinder, 95 × 72 mm, zusammen 510,4 cm³.', [cbox(0.114, 0.09, 0.122, 0.128, 0, M.cast), cbox(0.124, 0.007, 0.132, 0.1, 0, M.cast, 0, 0.003), cbox(0.124, 0.006, 0.132, 0.168, 0, M.castD, 0, 0.002), ...S.flatMap(s => [-0.03, 0.022].map(f => cbox(0.007, 0.062, 0.01, 0.13, f, M.cast, 0.063 * s, 0.003))), ...S.flatMap(s => [-0.05, 0.05].map(f => { const q = cy(0.105, f); return bolt(q[0], q[1], 0.064 * s, s, 0.006, M.steel); }))]);
  P('Zylinderkopf (SOHC, 4 Ventile)', MO, 'Zylinderkopf mit einer obenliegenden Nockenwelle und vier Ventilen.', [cbox(0.132, 0.062, 0.144, 0.204, 0, M.cast, 0, 0.012), cbox(0.05, 0.05, 0.07, 0.202, 0.072, M.cast, 0, 0.014), cbox(0.05, 0.05, 0.07, 0.212, -0.07, M.cast, 0, 0.014), ...S.flatMap(s => [-0.045, -0.015, 0.015, 0.045].map(f => cbox(0.005, 0.052, 0.008, 0.204, f, M.castD, 0.072 * s, 0.002))), ...S.flatMap(s => [-0.052, 0.052].map(f => { const q = cy(0.222, f); return bolt(q[0], q[1], 0.073 * s, s, 0.0068, M.steel); }))]);
  P('Ventildeckel', MO, 'Schwarzer Ventildeckel über der Nockenwelle.', [cbox(0.12, 0.036, 0.124, 0.252, 0, M.satin, 0, 0.013), ...S.flatMap(s => [-0.045, 0.045].map(f => { const q = cy(0.268, f); return [H.cyl([q[0], q[1], 0.048 * s], [q[0] + 0.001, q[1] + 0.008, 0.048 * s], 0.006, 0.006, 6), M.steel]; }))]);
  P('Zündspule mit Kerzenstecker', 'Elektrik & Licht', 'Zündspule direkt auf der Zündkerze.', [[H.cyl([...cy(0.262)], [...cy(0.3)], 0.0155), M.black]]);
  P('Motorhalter oben', RF, 'Silberne Laschen zwischen Zylinderkopf und Rahmen.', S.map(s => [H.extrude(shp([[0.718, 0.672, 0.008], [0.706, 0.708, 0.02], [0.678, 0.738, 0.01], [0.65, 0.738, 0.01], [0.646, 0.72, 0.01], [0.668, 0.716, 0.01], [0.69, 0.684, 0.02], [0.7, 0.662, 0.006]]), s > 0 ? 0.086 : -0.093, s > 0 ? 0.093 : -0.086, 0.002), M.alu]));
  P('Elektrostarter', MO, 'Anlasser hinter dem Zylinder.', [[H.cyl([0.63, 0.63, -0.08], [0.63, 0.63, 0.03], 0.028, 0.028, 32), M.black], [H.cyl([0.63, 0.63, -0.092], [0.63, 0.63, -0.08], 0.02, 0.026, 32), M.black]]);
  P('Kickstarter', MO, 'Silberner Kickhebel: Klemme hinter dem Kupplungsdeckel, S-förmig vor dem Krümmer nach oben, flache gerippte Trittfläche.', [[H.cyl([0.548, 0.592, 0.1], [0.548, 0.592, 0.146], 0.0165, 0.0155, 28), M.strut], [H.at(H.box(0.044, 0.03, 0.026, 0.008, 3), [0.557, 0.596, 0.139], [0, 0, 0.35]), M.strut], bolt(0.542, 0.578, 0.152, 1, 0.006, M.steel),
    [H.sweep([[0.556, 0.594, 0.142], [0.578, 0.607, 0.15], [0.601, 0.632, 0.161], [0.612, 0.664, 0.169], [0.63, 0.693, 0.173], [0.664, 0.7065, 0.174], [0.7, 0.71, 0.174]], t => 0.0125 - 0.0035 * t, 0.0075, { e: 0.7, seg: 70 }), M.strut], [H.at(H.box(0.066, 0.011, 0.02, 0.004, 3), [0.718, 0.71, 0.175], [0, 0, 0.03]), M.strut], ...[0, 1, 2, 3, 4].map(i => [H.at(H.box(0.004, 0.004, 0.02, 0.001), [0.698 + i * 0.0105, 0.7168 + i * 0.0003, 0.175]), M.alu])], { ex: [0, 0.05, 0.3] });
  // Dichte Füllung zwischen Rahmenträger, Zylinder und Federbein
  P('Entlüftung und Kabelstrang rechts', MO, 'Schwarzes Entlüftungsrohr hinter dem Rahmenträger, dazu Kabel und Schläuche unter dem Tank.', [[H.tube([[0.573, 0.79, 0.1], [0.569, 0.755, 0.104], [0.567, 0.7, 0.104], [0.57, 0.652, 0.1], [0.585, 0.6, 0.088]], 0.0088, 50, 14), M.frame],
    [H.tube([[0.64, 0.78, 0.085], [0.622, 0.72, 0.09], [0.612, 0.66, 0.086], [0.62, 0.612, 0.08]], 0.0062, 40, 10), M.hose], [H.tube([[0.6, 0.79, 0.07], [0.59, 0.72, 0.08], [0.6, 0.65, 0.076], [0.65, 0.62, 0.07]], 0.0045, 40, 8), M.hose], [H.tube([[0.88, 0.745, 0.098], [0.82, 0.752, 0.104], [0.75, 0.735, 0.1], [0.69, 0.742, 0.096], [0.64, 0.765, 0.09]], 0.005, 50, 8), M.hose],
    [H.cyl([0.566, 0.728, 0.104], [0.566, 0.736, 0.104], 0.0104, 0.0104, 20), M.steel], [H.at(H.box(0.05, 0.034, 0.03, 0.006), [0.608, 0.712, 0.082], [0, 0, 0.5]), M.black], [H.cyl([0.587, 0.645, 0.09], [0.587, 0.645, 0.132], 0.0085, 0.0085, 20), M.black], bolt(0.587, 0.645, 0.132, 1, 0.0095, M.steel)], { ex: [0, 0.05, 0.2] });
  P('Spritzschutz hinter dem Motor', MO, 'Schwarze Gummimatte zwischen Motor und Federbein.', [[K.shell((u, v) => [0.556 - 0.012 * Math.sin(u * Math.PI) + 0.05 * u * u, 0.5 + 0.25 * u, (2 * v - 1) * lerp(0.098, 0.086, u)], 14, 6, 0.004), [M.rubber, M.rubber]]], { ex: [-0.1, 0, 0] });
  P('Motorhalter unten und Kleinteile', RF, 'Silberne Lasche und Schrauben zwischen Rahmenträger und Zylinder.', S.flatMap(s => [[H.extrude(shp([[0.6, 0.625, 0.01], [0.566, 0.662, 0.01], [0.584, 0.676, 0.01], [0.668, 0.65, 0.01], [0.672, 0.628, 0.01]]), s > 0 ? 0.078 : -0.086, s > 0 ? 0.086 : -0.078, 0.002), M.strut], bolt(0.655, 0.64, 0.087 * s, s, 0.007, M.steel)]));
  P('Kupplungsnehmerzylinder', MO, 'Nehmerzylinder der hydraulischen Kupplung.', [[H.cyl([0.655, 0.52, -0.074], [0.655, 0.52, -0.104], 0.0185, 0.0165, 28), M.aluBlack], [H.cyl([0.655, 0.52, -0.104], [0.655, 0.52, -0.107], 0.007, 0.007, 6), M.steel]], { ex: [0, 0, -0.3] });
  P('Kupplungsleitung', MO, 'Helle Leitung im Bogen über der Maske und am Rahmen entlang zum Nehmerzylinder.', [[H.tube([o3([1.01, 1.205, -0.165]), [1.03, 1.268, -0.12], [1.07, 1.3, -0.05], [1.087, 1.297, 0.02], [1.083, 1.258, 0.078], [1.07, 1.19, 0.084], [1.066, 1.09, 0.062]], 0.0037, 110, 8), M.hoseL]], { rig: 'steer' });
  P('Kupplungsleitung unten', MO, 'Führung vom Lenkkopf unter dem Tank zum Nehmerzylinder.', [[H.tube([[1.066, 1.09, 0.062], [1.03, 0.98, 0.04], [0.96, 0.9, -0.05], [0.86, 0.82, -0.092], [0.74, 0.74, -0.1], [0.69, 0.62, -0.1], [0.657, 0.54, -0.1]], 0.0037, 110, 8), M.hose]]);
  // Motorschutz: grosse Wanne, vorne bis unter den Krümmer hochgezogen
  const dense = pts => { const o = []; pts.forEach((p, i) => { if (!i) { o.push(p); return; } const a = pts[i - 1], n = Math.max(1, Math.ceil(Math.hypot(p[0] - a[0], p[1] - a[1]) / 0.004)); for (let k = 1; k <= n; k++) o.push([lerp(a[0], p[0], k / n), lerp(a[1], p[1], k / n)]); }); return o; };
  const openR = pts => { const q = rp([...pts, [pts[pts.length - 1][0] - 0.001, 3, 0], [pts[0][0], 3, 0]]); return q.filter(p => p[1] < 2); };
  const skC = H.curve(dense(openR([[0.56, 0.336, 0], [0.606, 0.308, 0.008], [0.8, 0.307, 0.014], [0.888, 0.358, 0.014], [0.951, 0.434, 0.014], [0.974, 0.5, 0.012], [0.966, 0.545, 0]]))), skE = H.curve(dense([[0.564, 0.376], [0.62, 0.4], [0.69, 0.449], [0.765, 0.476], [0.88, 0.503], [0.908, 0.53], [0.94, 0.558]]));
  const skRib = [0.0255, -0.0255], trap = (d, w, e) => 1 - clamp((d - w) / e, 0, 1);
  const skMap = (u, v) => {
    const p = skC.getPointAt(u), T = skC.getTangentAt(u), e = skE.getPointAt(u), w = 2 * v - 1, a = Math.abs(w), sg = Math.sign(w), hb = lerp(0.066, 0.058, ss(0.4, 1, u)), hc = hb + 0.03, he = lerp(0.126, 0.1, ss(0.45, 1, u));
    // Querschnitt aus drei ebenen Flächen: Boden, schräge Kante, steile Seitenwand
    if (a < 0.56) { const z = a / 0.56 * hb * sg, k = skRib.reduce((m, r) => Math.max(m, trap(Math.abs(z - r), 0.0125, 0.003)), 0) * ss(0.02, 0.07, u) * ss(1, 0.94, u) * 0.009; return [p.x + T.y * k, p.y - T.x * k, z]; }
    if (a < 0.72) { const q = (a - 0.56) / 0.16; return [lerp(p.x, e.x, q * 0.2), lerp(p.y, e.y, q * 0.2), lerp(hb, hc, q) * sg]; }
    const q = (a - 0.72) / 0.28; return [lerp(p.x, e.x, 0.2 + 0.8 * q), lerp(p.y, e.y, 0.2 + 0.8 * q), lerp(hc, he, Math.pow(q, 0.8)) * sg];
  };
  const skT = tex(1024, 1024, (c, w, h) => { c.fillStyle = '#17181a'; c.fillRect(0, 0, w, h); c.fillStyle = '#020203'; for (let i = 0; i < 7; i++) { const v = 0.5 + (i - 3) * 0.066; c.beginPath(); c.roundRect(w * 0.075, h * v - 9, w * 0.055, 18, 9); c.fill(); } [0.16, 0.84].forEach(v => { for (let i = 0; i < 3; i++) { c.beginPath(); c.roundRect(w * (0.08 + i * 0.075), h * v - 11, w * 0.055, 22, 11); c.fill(); } }); for (let i = 0; i < 420; i++) { c.strokeStyle = 'rgba(190,195,200,.04)'; c.lineWidth = 1 + Math.random() * 2; const y = h * (0.25 + Math.random() * 0.5), x = Math.random() * w; c.beginPath(); c.moveTo(x, y); c.lineTo(x + 60 + Math.random() * 160, y + (Math.random() - 0.5) * 10); c.stroke(); } });
  const skB = bumpTex(256, 256, (c, w, h) => K.noise(c, w, h, 110, 146), [6, 6]);
  P('Motorschutz', MO, 'Grosse, mattschwarze Wanne: flacher Boden, vorne in ebenen Flächen schräg hochgezogen bis unter den Krümmer, zwei breite Längsrippen und Schlitze hinten unten.', [[K.shell(skMap, 110, 150, 0.004), [mk({ map: skT, bumpMap: skB, bumpScale: 0.6, roughness: 0.52, envMapIntensity: 1.1 }), M.matte]], ...S.map(s => bolt(0.918, 0.517, 0.1 * s, s, 0.0075, M.steel))], { ex: [0, -0.25, 0] });

  // ======================================================================
  // ANSAUGUNG UND TANK
  // ======================================================================
  const AS = 'Ansaugung & Kraftstoff', inA = cy(0.214, -0.092);
  P('Ansaugstutzen', AS, 'Gummistutzen am Zylinderkopf.', [[H.cyl([inA[0], inA[1], 0], [0.66, 0.727, 0], 0.029, 0.027), M.rubber], [H.cyl([0.672, 0.72, 0], [0.68, 0.717, 0], 0.0315, 0.0315), M.steel]]);
  P('Drosselklappenkörper (Keihin, 42 mm)', AS, 'Keihin-Einspritzung mit 42-mm-Drosselklappe.', [[H.cyl([0.665, 0.725, 0], [0.602, 0.75, 0], 0.0295, 0.0295, 32), M.alu], [H.at(H.box(0.045, 0.045, 0.034, 0.008), [0.634, 0.738, 0.044]), M.black], [H.cyl([0.63, 0.738, -0.03], [0.63, 0.738, -0.052], 0.018, 0.016, 24), M.black]]);
  P('Einspritzdüse', AS, 'Kraftstoffeinspritzdüse.', [[H.cyl([0.655, 0.752, -0.01], [0.649, 0.79, -0.012], 0.0075), M.orange]]);
  P('Luftfilterkasten-Stutzen', AS, 'Gummiverbindung zum Luftfilterkasten.', [[H.cyl([0.602, 0.75, 0], [0.47, 0.79, 0], 0.034, 0.042), M.rubber]]);
  P('Luftfilterkasten', AS, 'Schwarzer Luftfilterkasten unter der Sitzbank.', [[H.at(H.box(0.27, 0.085, 0.15, 0.03), [0.335, 0.835, 0], [0, 0, -0.14]), M.plasticIn]], { rise: true });
  P('Luftfilter (Schaumstoff)', AS, 'Geölter Schaumstofffilter, im Röntgenmodus sichtbar.', [[H.cyl([0.24, 0.848, 0], [0.42, 0.823, 0], 0.036, 0.036, 30), M.filter]], { rise: true });
  const tTop = fn([[0.6, 0.875], [0.68, 0.918], [0.76, 0.962], [0.83, 0.99], [0.9, 1.0], [0.955, 0.985], [0.992, 0.945]]), tBot = fn([[0.6, 0.79], [0.8, 0.782], [0.992, 0.815]]), tHw = fn([[0.6, 0.06], [0.7, 0.084], [0.82, 0.108], [0.9, 0.112], [0.992, 0.085]]);
  const lobR = rp([[0.518, 0.818, 0.006], [0.54, 0.836, 0.012], [0.6, 0.849, 0.03], [0.705, 0.868, 0.012], [0.785, 0.874, 0.012], [0.838, 0.857, 0.012], [0.866, 0.792, 0.012], [0.848, 0.752, 0.012], [0.74, 0.731, 0.02], [0.67, 0.732, 0.02], [0.575, 0.768, 0.02], [0.53, 0.798, 0.01]]), lobL = rp([[0.545, 0.832, 0.006], [0.6, 0.846, 0.03], [0.7, 0.861, 0.02], [0.82, 0.863, 0.012], [0.87, 0.846, 0.01], [0.874, 0.74, 0.02], [0.846, 0.676, 0.03], [0.79, 0.655, 0.03], [0.728, 0.672, 0.03], [0.685, 0.74, 0.04], [0.61, 0.792, 0.02]]);
  // Facetten: zwei ebene Flächen treffen sich in einer schrägen Kante
  const lobZ = s => (x, y) => { const k = (x - 0.775) * 0.83 + (y - 0.83) * 0.55, a = 0.166 + 0.16 * Math.min(0, k + 0.02), b = 0.166 - 0.34 * Math.max(0, k - 0.012), lowp = 0.176 - 0.34 * Math.max(0, (s > 0 ? 0.80 : 0.755) - y); if (s > 0) { const m = (0.812 + (x - 0.52) * 0.02), up = 0.1385 + 0.034 * ss(0.5, 0.74, x), f1 = up - 0.34 * Math.max(0, y - m), f2 = up - 0.4 * Math.max(0, m - y), f3 = 0.1715 - 0.6 * Math.max(0, (x - 0.742) + (y - 0.8) * 0.62); return smin(smin(f1, f2, 0.004), f3, 0.004); } return smin(smin(a, b, 0.006), lowp, 0.008) - 0.012 * ss(0.71, 0.6, x); };
  P('Tank, Carbon-Optik', AS, 'Tank mit deutlich sichtbarem Carbon-Gewebe oben und kantig geformten Flanken unter der Verkleidung. Links reicht er tiefer hinunter, dort ist vorne auch der helle Rohtank zu sehen.',
    [[K.weaveUV(H.loft({ x0: 0.6, x1: 0.992, nx: 46, na: 44, e: 0.5, endP: 6, top: tTop, bot: tBot, half: tHw })), carbonF], ...S.map(s => [H.skin({ out: s > 0 ? lobR : lobL, z: lobZ(s), t: 0.075, round: 0.008, cell: 0.005, axis: ax(s) }), [carbon, M.plasticIn]]),
     [H.loft({ x0: 0.9, x1: 1.0, nx: 16, na: 28, e: 0.6, endP: 5, top: () => 0.965, bot: () => 0.86, half: () => 0.03, zc: () => -0.1 }), M.tankRaw], [H.lathe([[0.066, 0], [0.066, 0.01], [0.062, 0.015], [0.03, 0.016]], 48).rotateX(-Math.PI / 2).rotateZ(-0.05).translate(0.922, 0.991, 0), M.plastic]], { ex: [0, 0.25, 0] });
  const capS = (() => { const s = new THREE.Shape(), N = 10; for (let i = 0; i <= 200; i++) { const a = i / 200 * Math.PI * 2, r = 0.0435 - 0.0042 * Math.pow(Math.abs(Math.sin(a * N / 2)), 6); i ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(r, 0); } return s; })(), capY = 1.004;
  P('Tankdeckel', AS, 'Schwarzer Schraubdeckel mit gezacktem Rand, orangem Tropfen und Entlüftung.',
    [[H.at(H.extrudeY(capS, 0, 0.026, 0.004), [0.922, capY, 0], [0, 0, -0.05]), M.black], [H.at(H.extrudeY(H.smoothXZ([[0.022, 0], [0.008, 0.0115], [-0.014, 0.0105], [-0.027, 0], [-0.014, -0.0105], [0.008, -0.0115]].map(p => [-p[0], p[1]])), 0.0245, 0.031, 0.0025), [0.926, capY, 0.004], [0, 0.3, -0.05]), M.orange], [H.cyl([0.936, capY + 0.026, 0.003], [0.937, capY + 0.043, 0.003], 0.0075, 0.0055, 18), M.black],
     [H.tube([[0.937, capY + 0.04, 0.003], [0.949, capY + 0.064, 0.004], [0.975, capY + 0.058, 0.008], [0.996, 1.022, 0.014]], 0.003, 40, 8), M.hose]], { ex: [0, 0.35, 0] });
  P('Kraftstoffpumpe', AS, 'Im Tank eingebaute Kraftstoffpumpe, im Röntgenmodus sichtbar.', [[H.cyl([0.75, 0.8], [0.755, 0.92], 0.03, 0.03, 24), M.black]], { ex: [0, 0.2, 0] });
  P('Gaszüge', AS, 'Zwei Züge im grossen Bogen rechts vor dem Polster, dann unter den Tank.', [0, 0.012].map(d => [H.tube([[0.988, 1.217 + d * 0.5, 0.268], [1.018, 1.247 + d, 0.2], [1.024, 1.262 + d, 0.12], [1.0, 1.262 + d, 0.062 - d], [0.965, 1.23, 0.04 - d], [0.952, 1.16, 0.036 - d], [0.968, 1.08, 0.045 - d * 0.6]], 0.0034, 120, 8), M.hose]), { rig: 'steer' });
  P('Gaszüge unten', AS, 'Fortsetzung der Züge unter dem Tank zur Drosselklappe.', [0, 0.012].map(d => [H.tube([[0.968, 1.08, 0.045 - d * 0.6], [0.985, 1.0, 0.055], [0.93, 0.9, 0.075], [0.77, 0.81, 0.07], [0.645, 0.752, 0.052 + d * 0.4]], 0.0034, 80, 8), M.hose]));

  // ======================================================================
  // AUSPUFF
  // ======================================================================
  const AU = 'Auspuffanlage', hdr = [[0.842, 0.676, 0.0], [0.893, 0.679, 0.008], [0.945, 0.662, 0.03], [0.978, 0.626, 0.062], [0.985, 0.592, 0.096], [0.965, 0.572, 0.126], [0.927, 0.574, 0.145], [0.88, 0.598, 0.153], [0.82, 0.633, 0.156], [0.75, 0.649, 0.151], [0.685, 0.656, 0.138], [0.622, 0.662, 0.113], [0.56, 0.66, 0.088], [0.48, 0.654, 0.088], [0.4, 0.648, 0.104], [0.34, 0.65, 0.12], [0.29, 0.667, 0.126]];
  const heat = tex(2048, 32, (c, w, h) => { const g = c.createLinearGradient(0, 0, w, 0); [[0, '#6d5a4c'], [0.08, '#7d5f44'], [0.2, '#93703f'], [0.34, '#a07c45'], [0.5, '#a3814c'], [0.64, '#99805a'], [0.8, '#8d8170'], [1, '#8b8781']].forEach(q => g.addColorStop(...q)); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${Math.random() > 0.5 ? '255,225,170' : '40,25,20'},.05)`; c.fillRect(Math.random() * w, 0, 1 + Math.random() * 9, h); } }), heatM = mk({ map: heat, metalness: 1, roughness: 0.32 });
  P('Krümmer (goldbraun angelaufen)', AU, 'Kurzer Krümmer: vom Zylinderkopf nach vorne, im Bogen nach rechts und über dem Kupplungsdeckel nach hinten. Vom Fahren goldbraun verfärbt.', [[H.tube(hdr, 0.0192, 260, 24), heatM], [H.cyl([0.838, 0.676, 0], [0.852, 0.677, 0], 0.031, 0.031, 6), M.steel], ...[0.0, 1].map(k => [H.sweep([[0.792 - k * 0.55, 0.641 + k * 0.055, 0.1555 - k * 0.026], [0.778 - k * 0.55, 0.644 + k * 0.057, 0.1545 - k * 0.024]], 0.0215, 0.0215, { na: 24 }), k ? M.alu : heatM])]);
  const mP = [[-0.014, 0.859, 0.132], [0.06, 0.81, 0.132], [0.13, 0.7625, 0.1315], [0.2, 0.7155, 0.13], [0.26, 0.6795, 0.1285], [0.304, 0.66, 0.127]], mRy = t => lerp(0.0535, 0.0515, ss(0, 0.45, t)) * (1 - 0.6 * Math.pow(ss(0.45, 1, t), 1.2)), mRz = t => lerp(0.0455, 0.044, ss(0, 0.45, t)) * (1 - 0.48 * Math.pow(ss(0.45, 1, t), 1.2)), mC = H.curve(mP), mAt = t => mC.getPointAt(t), mDir = mAt(0.02).sub(mAt(0)).normalize(), mUp = new V3(-mDir.y, mDir.x, 0).normalize();
  const mB = q => mAt(0).addScaledVector(mDir, -q).toArray();
  P('Endtopf (silber)', AU, 'Mattsilberner Endtopf, sitzt mit Luft unter dem Heck, seitlich eng am Seitenteil, und läuft nach vorne spitz zu. Dunkle Naht an der Endkappe, kleine schwarze Schrauben.', [[H.sweep(mP, mRy, mRz, { seg: 60, na: 48, e: 0.74 }), M.can], [H.sweep([mB(-0.006), mB(0.004)], 0.0548, 0.0466, { seg: 4, na: 48, e: 0.74 }), M.black], ...[0.14, 0.62].map((t, i) => { const p = mAt(t); return bolt(p.x, p.y - 0.004, p.z + mRz(t) - 0.001, 1, 0.0052, M.black, 0.004 + i * 0.001); }), ...[-0.03, 0.03].map(q => { const p = mAt(0.03).addScaledVector(mUp, q); return bolt(p.x, p.y, 0.1665, 1, 0.004, M.black, 0.0045); })], { ex: [0, 0, 0.3] });
  P('Endkappe (bronze)', AU, 'Konische, bronzefarbene Endkappe mit rundem Auslass.', [[H.sweep([mB(0.003), mB(0.024), mB(0.05), mB(0.072)], t => lerp(0.0528, 0.0345, clamp((t - 0.12) / 0.88, 0, 1)), t => lerp(0.0448, 0.0325, clamp((t - 0.12) / 0.88, 0, 1)), { seg: 26, na: 48, e: 0.8, open: true }), M.bronze], [H.cyl(mB(0.055), mB(0.0745), 0.0225, 0.0225, 36, true), M.bronzeI], [H.lathe([[0.0225, -0.001], [0.0245, 0.0012], [0.0315, 0.0008], [0.0338, -0.0045]], 48).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 0, 1), mDir.clone().negate())).translate(...mB(0.0725)), M.bronze], [H.cyl(mB(0.05), mB(0.0555), 0.0232, 0.0232, 32), M.hole]], { ex: [-0.15, 0, 0.3] });
  P('Endtopf-Halter', AU, 'Halter am Heckrahmen, die silberne Schraube ist hinten über dem Topf zu sehen.', [[H.at(H.box(0.034, 0.05, 0.01, 0.004), [0.07, 0.86, 0.098], [0, 0, -0.5]), M.black], [H.cyl([0.066, 0.861, 0.08], [0.066, 0.861, 0.112], 0.007), M.steel], [H.cyl([0.066, 0.861, 0.112], [0.066, 0.861, 0.119], 0.012, 0.0115, 24), M.alu], [H.cyl([0.066, 0.861, 0.119], [0.066, 0.861, 0.122], 0.006, 0.006, 6), M.steel]], { rise: true });

  // ======================================================================
  // KÜHLUNG
  // ======================================================================
  const KU = 'Kühlung', rA = -0.41, rUp = [-Math.sin(rA), Math.cos(rA)], rC = [0.958, 0.782];
  const coreT = rep => mk({ map: tex(256, 256, (c, w, h) => { c.fillStyle = '#17181a'; c.fillRect(0, 0, w, h); c.strokeStyle = '#7d8388'; c.lineWidth = 2; for (let y = 0; y < h; y += 32) for (let x = 0; x < w; x += 8) { c.beginPath(); c.moveTo(x, y + 6); c.lineTo(x + 4, y + 28); c.lineTo(x + 8, y + 6); c.stroke(); } c.fillStyle = '#a3a8ac'; for (let y = 0; y < h; y += 32) c.fillRect(0, y, w, 5); }, rep), color: 0x5c5f62, metalness: 0.5, roughness: 0.6, envMapIntensity: 0.6 }), radCore = coreT([2, 4]);
  S.forEach(s => {
    const z = 0.12 * s;
    P(`Kühler ${side(s)}`, KU, 'Aluminiumkühler hinter der weissen Verkleidung.', [[H.at(H.box(0.034, 0.24, 0.104, 0.003), [...rC, z], [0, 0, rA]), radCore], ...[0.13, -0.13].map(q => [H.at(H.box(0.04, 0.022, 0.11, 0.008, 3), [rC[0] + rUp[0] * q, rC[1] + rUp[1] * q, z], [0, 0, rA]), M.satin])], { ex: [0.05, 0, 0.25 * s] });
    P(`Kühlerschlauch oben ${side(s)}`, KU, 'Schlauch vom Zylinderkopf zum Kühler.', [[H.tube([[...cy(0.21, 0.05), 0.07 * s], [0.872, 0.73, 0.095 * s], [0.893, 0.795, 0.1 * s], [0.951, 0.882, 0.112 * s]], 0.012, 50, 12), M.hose]]);
    P(`Kühlergitter ${side(s)}`, KU, 'Schwarze Lamellen vor dem Kühler.', Array.from({ length: 8 }, (_, k) => { const q = -0.108 + k * 0.031; return [H.at(H.box(0.03, 0.005, 0.112, 0.002), [rC[0] + 0.03 + rUp[0] * q, rC[1] + rUp[1] * q, z], [0, 0, -0.75]), M.dark]; }).concat([-0.054, 0.054].map(d => [H.sweep([[rC[0] + 0.04 + rUp[0] * -0.12, rC[1] + rUp[1] * -0.12, z + d], [rC[0] + 0.04 + rUp[0] * 0.12, rC[1] + rUp[1] * 0.12, z + d]], 0.014, 0.0025, { e: 0.5 }), M.dark])), { ex: [0.12, 0, 0.2 * s] });
    P(`Luftleitblech ${side(s)}`, KU, 'Schwarzes Leitblech zwischen Kühler und Tank.', [[H.skin({ out: rp([[0.868, 0.85, 0.01], [0.955, 0.86, 0.01], [0.95, 0.72, 0.012], [0.915, 0.652, 0.01], [0.872, 0.672, 0.012]]), z: (x, y) => 0.122 + 0.045 * ss(0.87, 0.95, x) + 0.0028 * Math.sin(y * 330), t: 0.02, round: 0.004, cell: 0.0045, axis: ax(s) }), [M.plasticIn, M.plasticIn]]], { ex: [0.05, 0, 0.2 * s] });
  });
  P('Kühlerdeckel (silber)', KU, 'Runder silberner Kühlerdeckel, vom Fahrer aus rechts neben dem Tankdeckel zu sehen.', [[H.cyl([0.994, 0.904, 0.112], [0.986, 0.937, 0.112], 0.021, 0.021, 32), M.alu], [H.cyl([0.986, 0.936, 0.112], [0.983, 0.948, 0.112], 0.031, 0.0305, 40), M.alu], [H.cyl([0.983, 0.948, 0.112], [0.9822, 0.9515, 0.112], 0.0215, 0.0205, 32), M.aluMatt], [H.cyl([0.9822, 0.9512, 0.112], [0.9815, 0.954, 0.112], 0.01, 0.009, 20), M.steel]], { ex: [0, 0.15, 0.15] });
  P('Kühlerschlauch unten rechts', KU, 'Rücklauf vom rechten Kühler zur Wasserpumpe.', [[H.tube([[0.918, 0.666, 0.122], [0.908, 0.648, 0.12], [0.898, 0.628, 0.118]], 0.0165, 30, 14), M.hose], [H.sweep([[0.951, 0.662, 0.14], [0.918, 0.675, 0.145], [0.887, 0.693, 0.143]], 0.017, 0.013, { na: 24, e: 0.7 }), M.castD], [H.cyl([0.886, 0.687, 0.14], [0.886, 0.687, 0.16], 0.0125, 0.0115, 6), M.brass], [H.tube([[0.887, 0.7, 0.13], [0.862, 0.7, 0.124], [0.845, 0.72, 0.118], [0.842, 0.752, 0.112]], 0.0145, 36, 14), M.hose], [H.cyl([0.869, 0.698, 0.126], [0.876, 0.699, 0.1275], 0.0168, 0.0168, 24), M.steel]]);
  P('Kühlerschlauch unten links', KU, 'Verbindung vom linken Kühler zum Motor.', [[H.tube([[0.913, 0.666, -0.122], [0.895, 0.62, -0.108], [0.868, 0.59, -0.072]], 0.0125, 30, 12), M.hose]]);

  // ======================================================================
  // VERKLEIDUNG
  // ======================================================================
  const VK = 'Verkleidung & Sitzbank';
  const seatLine = [[0.045, 0.9885], [0.08, 0.993], [0.14, 0.991], [0.25, 0.9825], [0.4, 0.974], [0.5, 0.972], [0.6, 0.9755], [0.7, 0.985], [0.8, 0.997], [0.872, 1.004]], seatF = fn(seatLine), seatT = x => seatF(x) - rise(x), seatB = fn([[0.045, 0.936], [0.12, 0.923], [0.22, 0.903], [0.33, 0.877], [0.42, 0.853], [0.475, 0.8475], [0.53, 0.864], [0.58, 0.894], [0.63, 0.926], [0.68, 0.953], [0.74, 0.97], [0.8, 0.981], [0.872, 0.993]]);
  // Kanten der Teile, aus mehreren Fotos zurückgerechnet:
  // tE = Unterkante des oberen Teils (Heck), tC = Knick zwischen Heckplatte und Flanke, darunter der schwarze Spalt und das untere Seitenteil
  const tEp = [[-0.181, 0.8785], [-0.15, 0.8835], [-0.106, 0.891], [-0.05, 0.898], [0.012, 0.902], [0.08, 0.9], [0.13, 0.892], [0.18, 0.8775], [0.23, 0.857], [0.272, 0.8325], [0.31, 0.7985], [0.345, 0.752], [0.374, 0.701], [0.405, 0.652]], tE = fn(tEp);
  const tC = fn([[-0.183, 0.8885], [-0.14, 0.9025], [-0.09, 0.9145], [-0.04, 0.924], [0.0, 0.9295], [0.045, 0.9345], [0.09, 0.927]]), tU = x => x < 0.075 ? tC(x) : seatB(x) - 0.0015;
  /** Grosser Schriftzug FIVE HUNDRED als kantige, stark geneigte Umrissschrift: Mittellinie und Höhe je Teil, läuft über die Fugen weiter */
  const bC = fn([[0.0, 0.857], [0.04, 0.848], [0.12, 0.8185], [0.2, 0.786], [0.28, 0.752], [0.33, 0.772], [0.4, 0.79], [0.46, 0.7985], [0.52, 0.8225], [0.56, 0.846], [0.62, 0.8645], [0.68, 0.8835], [0.74, 0.895], [0.8, 0.8965], [0.86, 0.884]]), bH = fn([[0.0, 0.016], [0.04, 0.026], [0.12, 0.05], [0.2, 0.058], [0.28, 0.054], [0.36, 0.074], [0.44, 0.082], [0.5, 0.058], [0.56, 0.029], [0.62, 0.0265], [0.68, 0.028], [0.74, 0.031], [0.8, 0.035], [0.86, 0.037]]);
  const band = (c, X, Y, k, s, T, x0, x1, o = {}) => {
    const n = G.blockLen(T), [a0, a1] = s > 0 ? [x0, x1] : [x1, x0], m = (q, t) => { const u = lerp(a0, a1, q / n), h = bH(u) * (o.h || 1), x = u + (t - 0.5) * h * 0.62 * s; return [X(x), Y(bC(u) + (o.dy || 0) + (t - 0.5) * h)]; };
    G.block(c, T, m, { w: 0.00118 * k, inner: '#4d545b', fill: '#0a0b0c', ...o });
    // schräge Schnitte und Begleitlinien in Laufrichtung der Buchstaben, wie im Original
    if (!o.plain) for (let i = 0; i < 6; i++) { const u = lerp(x0, x1, (i + 0.35 + 0.3 * ((i * 7) % 3) / 2) / 6), h = bH(u) * (o.h || 1), y = bC(u) + (o.dy || 0), a = -0.62 + 0.2 * (i % 3), b = 0.5 + 0.12 * ((i * 5) % 3); lin(c, X, Y, [[u + a * h * 0.62 * s, y + a * h], [u + b * h * 0.62 * s, y + b * h]], (i % 2 ? 0.0006 : 0.001) * k, i % 3 ? '#8b939b' : '#d9dee3'); }
  };
  /** Dünne, geknickte Linien wie im Original: gerade, schräger Versatz, gerade */
  const kink = (c, X, Y, k, a, b, d, w = 0.0011, col = '#c9cfd5') => { const m = lerp(a[0], b[0], 0.45), q = Math.sign(b[0] - a[0]) * Math.abs(d); lin(c, X, Y, [a, [m, lerp(a[1], b[1], 0.45)], [m + q, lerp(a[1], b[1], 0.45) + d], [b[0], b[1] + d]], w * k, col); };

  // ---------- Tankverkleidung ----------
  const shOut = rp([[0.536, 0.864, 0.004], [0.565, seatB(0.565) - 0.0015, 0.01], [0.6, seatB(0.6) - 0.0015, 0.02], [0.64, seatB(0.64) - 0.0015, 0.02], [0.685, seatB(0.685) + 0.002, 0.01], [0.735, 0.984, 0.012], [0.81, 0.983, 0.03], [0.895, 0.968, 0.04], [1.0, 0.934, 0.03], [1.056, 0.911, 0.02], [1.104, 0.878, 0.004], [1.066, 0.861, 0.02], [1.018, 0.833, 0.014], [0.989, 0.792, 0.02], [0.95, 0.731, 0.02], [0.9215, 0.6825, 0.005], [0.887, 0.703, 0.006], [0.8785, 0.73, 0.01], [0.871, 0.79, 0.02], [0.868, 0.843, 0.01], [0.787, 0.869, 0.03], [0.68, 0.859, 0.03], [0.595, 0.834, 0.02], [0.549, 0.822, 0.004]]);
  // Öffnung zwischen Keil und vorderem Flügel, dahinter Tank und Rahmen
  const shHole = rp([[0.686, 0.9385, 0.005], [0.7415, 0.965, 0.01], [0.803, 0.9605, 0.014], [0.866, 0.937, 0.008], [0.886, 0.9085, 0.005], [0.82, 0.9125, 0.02], [0.755, 0.927, 0.02]]);
  const shS = fn([[0.53, 0.1335], [0.58, 0.136], [0.68, 0.149], [0.78, 0.17], [0.87, 0.189], [0.95, 0.209], [1.02, 0.228], [1.1, 0.255]]), shC = fn([[0.53, 0.84], [0.62, 0.87], [0.7, 0.895], [0.82, 0.92], [0.9, 0.935], [0.98, 0.922], [1.06, 0.893], [1.1, 0.876]]), shK = fn([[0.53, 0.25], [0.65, 0.4], [0.75, 0.6], [0.88, 1.0], [0.98, 1.0], [1.06, 0.8], [1.1, 0.6]]);
  const shZ = (x, y) => { const s0 = shS(x) - 0.06 * Math.max(0, 0.87 - y), top = shS(x) - (y - shC(x)) * shK(x); return smin(s0, top, 0.012); };
  const shM = s => deco([[0.53, 0.67], [1.115, 1.02]], (c, X, Y, k) => {
    const f = s < 0, L = (pts, w, col) => lin(c, X, Y, pts, w * k, col), Q = (pts, col) => pth(c, X, Y, pts, col); c.fillStyle = WHT; c.fillRect(0, 0, 9999, 9999);
    // schwarzes Band unter dem weissen Keil: darin läuft der grosse Schriftzug
    Q([[0.52, 0.8], [0.52, 0.862], [0.6, 0.878], [0.68, 0.898], [0.76, 0.9085], [0.83, 0.9065], [0.9, 0.898], [0.99, 0.906], [1.048, 0.913], [1.026, 0.877], [0.962, 0.8285], [0.87, 0.8235], [0.7, 0.8]], '#0b0c0e');
    band(c, X, Y, k, s, f ? 'FIVE' : 'RED', f ? 0.59 : 0.556, 0.85, { w: 0.00115 * k }); L([[0.55, 0.8285], [0.6, 0.838], [0.69, 0.8625], [0.787, 0.8715], [0.866, 0.8465]], 0.0009, '#c9cfd5');
    // schräge schwarze Balken im weissen Keil, alle in derselben Richtung
    Q([[0.659, 0.9535], [0.688, 0.9385], [0.74, 0.979], [0.764, 0.98], [0.746, 1.03], [0.6, 1.03], [0.625, 0.985]], '#0b0c0e'); for (let i = 0; i < 6; i++) { const x = 0.606 + i * 0.0205, y = 0.893 + i * 0.0038; Q([[x, y], [x + 0.0095, y + 0.001], [x + 0.0235, y + 0.0185], [x + 0.014, y + 0.0175]], '#0d0e10'); }
    L([[0.56, 0.873], [0.62, 0.8895], [0.7, 0.9075], [0.76, 0.914]], 0.0011, '#0d0e10');
    // vorne ineinanderliegende Winkel: waagrecht nach vorne, dann schräg hoch zur Spitze
    [[0, 0.0034, WHT], [0.0085, 0.0012, '#aab1b8'], [0.0185, 0.0042, WHT], [0.029, 0.0012, '#aab1b8'], [0.039, 0.003, WHT]].forEach(([d, w, col]) => L([[0.862, 0.8225 + d], [0.96 - d * 0.42, 0.8275 + d], [1.026 - d * 0.7, 0.8765 + d * 0.75], [1.053 - d * 0.6, 0.914 + d * 0.3]], w, col));
    // äussere Kante hell mit grauen Linien bis in die Spitze
    Q([[0.962, 0.8285], [1.026, 0.877], [1.05, 0.914], [1.12, 0.9], [1.12, 0.86], [1.02, 0.82], [0.99, 0.79]], WHT); L([[0.98, 0.829], [1.04, 0.874], [1.066, 0.908]], 0.0022, '#0d0e10'); L([[0.996, 0.829], [1.054, 0.873], [1.078, 0.9]], 0.0009, GRY); G.text(c, 'Slick', X(1.076), Y(0.881), 0.017 * k, { rot: f ? -0.55 : -0.68, flip: f, col: '#50565d', style: 'italic 700', font: 'Georgia, serif' });
    // vorderer Flügel oben: weiss mit dünnen schwarzen Keilen nach hinten
    spike(c, X, Y, [0.985, 0.921], [0.79, 0.977], 0.0085, '#0d0e10'); spike(c, X, Y, [1.03, 0.9115], [0.84, 0.972], 0.003, '#8d949b'); L([[0.74, 0.977], [0.812, 0.9725], [0.88, 0.9475]], 0.001, '#aab1b8');
    G.text(c, 'SLICK DESIGN CO.', X(0.94), Y(0.949), 0.0092 * k, { rot: f ? 0.4 : 0.4, flip: f, col: '#141518', sx: 0.95 });
    // Spitze unten: weiss, schwarze Trennlinie, schräger Schriftzug und Rosen
    Q([[0.86, 0.8145], [0.965, 0.8175], [0.985, 0.832], [0.962, 0.8285], [0.86, 0.8235]], '#0d0e10'); L([[0.866, 0.8085], [0.985, 0.8115]], 0.0009, GRY); const g = c.createLinearGradient(X(0.88), Y(0.8), X(0.93), Y(0.7)); g.addColorStop(0, 'rgba(160,168,178,0)'); g.addColorStop(1, 'rgba(150,158,168,.35)'); c.fillStyle = g; c.beginPath(); c.rect(X(0.86), Y(0.8), 0.16 * k, 0.13 * k); c.fill();
    Q([[0.86, 0.7645], [0.982, 0.7935], [0.977, 0.7865], [0.86, 0.7585]], '#8d949b'); { const n = G.blockLen('SLICK'), [a, b] = s > 0 ? [[0.886, 0.7475], [0.962, 0.767]] : [[0.962, 0.767], [0.886, 0.7475]]; G.block(c, 'SLICK', (q, t) => [X(lerp(a[0], b[0], q / n) + (t - 0.5) * 0.011 * s), Y(lerp(a[1], b[1], q / n) + (t - 0.5) * 0.0155)], { w: 0.0008 * k, col: '#141518', fill: '#141518' }); }
    Q([[0.86, 0.733], [0.955, 0.7565], [0.948, 0.7455], [0.86, 0.7235]], '#0d0e10');
    G.rose(c, X(0.913), Y(0.7125), 0.0165 * k, { seed: 5, fill: '#d5dade', mid: '#aab1b8', line: '#4c5258' }); G.rose(c, X(0.94), Y(0.73), 0.0095 * k, { seed: 6, fill: '#dfe4e8', mid: '#b5bcc3', line: '#4c5258', rot: 1.2 });
  }, glossW, 2300);
  S.forEach(s => P(`Tankverkleidung ${side(s)}`, VK, 'Weisse Verkleidung: hinten ein Keil am Sitzbankrand mit schrägen schwarzen Balken, in der Mitte eine Öffnung zum Tank, vorne ein langer Flügel bis zur nach aussen gebogenen Spitze. Schwarzes Band mit dem Schriftzug, ineinanderliegende Winkelstreifen, unten „SLICK“ und Rosen.',
    [[H.skin({ out: shOut, holes: [shHole], z: shZ, t: 0.004, round: 0.0045, cell: 0.0044, axis: ax(s) }), [shM(s), M.plasticIn]], [H.skin({ out: rp([[0.648, 0.935, 0.01], [0.722, 0.976, 0.02], [0.83, 0.972, 0.02], [0.905, 0.93, 0.01], [0.9, 0.892, 0.01], [0.81, 0.892, 0.02], [0.72, 0.915, 0.02]]), z: (x, y) => shZ(x, y) - 0.021, t: 0.004, round: 0.002, cell: 0.007, axis: ax(s) }), [M.dark, M.dark]], bolt(0.79, 0.9735, shZ(0.79, 0.9735) * s, s, 0.0062, M.black, 0.003), bolt(0.908, 0.6985, shZ(0.908, 0.6985) * s, s, 0.0052, M.steel, 0.003)], { rise: true, ex: [0.04, 0.03, 0.3 * s] }));

  // ---------- Heck und Seitenteile ----------
  // Oberes Teil: eine durchgehende Schale je Seite, vom Rahmen unter der Sitzbank entlang bis zur Heckspitze
  const upTop = [[-0.183, 0.8875, 0.002], ...[-0.15, -0.11, -0.07, -0.03, 0.01, 0.045, 0.075, 0.11, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.531].map(x => [x, tU(x), 0])], upBot = tEp.slice().reverse().map(p => [p[0], p[1], 0.004]);
  const upR = rp([...upTop, [0.544, 0.824, 0.004], [0.508, 0.814, 0.012], [0.476, 0.779, 0.02], [0.455, 0.727, 0.02], [0.447, 0.65, 0.01], [0.424, 0.628, 0.01], ...upBot]), upL = rp([...upTop, [0.544, 0.824, 0.006], [0.534, 0.77, 0.03], [0.526, 0.71, 0.03], [0.512, 0.65, 0.02], [0.486, 0.6, 0.01], [0.462, 0.596, 0.012], [0.428, 0.628, 0.01], ...upBot]);
  const zT = fn([[-0.183, 0.039], [-0.1, 0.055], [0.0, 0.0715], [0.045, 0.0795], [0.09, 0.091], [0.18, 0.106], [0.32, 0.119], [0.45, 0.1245], [0.55, 0.1235], [0.62, 0.121]]), zB = fn([[-0.183, 0.05], [-0.1, 0.075], [0.0, 0.095], [0.09, 0.109], [0.2, 0.123], [0.3, 0.131], [0.42, 0.137]]);
  const upZ = s => (x, y) => { const T = tU(clamp(x, -0.183, 0.583)), E = tE(clamp(x, -0.181, 0.405)), q = clamp((T - y) / Math.max(0.006, T - E), 0, 1.4), d = T - y, tail = lerp(zT(x), zB(x), Math.pow(q, 0.8)), leg = zT(x) + 0.013 * ss(0, 0.045, d) - 0.004 * ss(0.07, 0.2, d) - (s < 0 ? 0.06 * Math.max(0, 0.7 - y) : 0); return lerp(tail, leg, ss(0.2, 0.36, x)); };
  // Unteres Seitenteil: rechts wölbt es sich über den Endtopf
  const loR = rp([[0.056, 0.866, 0.004], [0.1, 0.869, 0.02], [0.165, 0.8545, 0.03], [0.222, 0.8295, 0.03], [0.268, 0.7955, 0.03], [0.304, 0.754, 0.03], [0.333, 0.706, 0.03], [0.357, 0.662, 0.02], [0.386, 0.64, 0.006], [0.372, 0.63, 0.006], [0.31, 0.645, 0.03], [0.25, 0.668, 0.03], [0.189, 0.722, 0.03], [0.126, 0.788, 0.02], [0.07, 0.849, 0.008]]);
  const loL = rp([[-0.004, 0.874, 0.004], [0.06, 0.8735, 0.03], [0.13, 0.859, 0.03], [0.2, 0.832, 0.03], [0.262, 0.79, 0.03], [0.304, 0.741, 0.03], [0.337, 0.687, 0.03], [0.357, 0.655, 0.02], [0.388, 0.636, 0.006], [0.37, 0.628, 0.006], [0.3, 0.652, 0.03], [0.233, 0.682, 0.03], [0.165, 0.728, 0.03], [0.094, 0.784, 0.03], [0.02, 0.85, 0.01]]);
  const loB = fn([[-0.01, 0.088], [0.06, 0.103], [0.14, 0.117], [0.25, 0.128], [0.4, 0.134]]);
  const loZ = s => (x, y) => loB(x) + (s < 0 ? 0.016 * ss(0.0, 0.07, tE(x) - 0.03 - y) : 0.02 * ss(0.245, 0.32, x) * ss(0.02, 0.06, tE(x) - y));
  const upM = s => deco([[-0.19, 0.58], [0.62, 0.95]], (c, X, Y, k) => {
    const f = s < 0; c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, 9999, 9999); const L = (pts, w, col) => lin(c, X, Y, pts, w * k, col), off = d => [-0.18, -0.14, -0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3].map(x => [x, tU(x) - d]);
    // heller Streifen entlang der Heckkante, nach vorne auslaufend, darunter feine Linien
    pth(c, X, Y, [...[-0.176, -0.14, -0.09, -0.04, 0.0, 0.05, 0.1].map(x => [x, tU(x) - 0.0035]), [0.17, tU(0.17) - 0.006], ...[0.1, 0.05, 0, -0.04, -0.09, -0.14, -0.176].map(x => [x, tU(x) - 0.0035 - 0.0052 * ss(0.17, 0.0, x)])], '#dfe5ea');
    L(off(0.0125), 0.0008, '#9aa1a8'); [[0.1, 0.2], [0.17, 0.27], [0.24, 0.34]].forEach(([a, b], i) => kink(c, X, Y, k, [a, tU(a) - 0.011 - i * 0.002], [b, tU(b) - 0.013], -0.008 - i * 0.003, 0.0011, i % 2 ? '#8b939b' : WHT));
    // Linienbündel über und unter dem Schriftzug
    [[0.0, 0.0018, WHT], [0.0055, 0.0009, '#9aa1a8']].forEach(([d, w, col]) => { L([0.3, 0.36, 0.42, 0.48].map(x => [x, bC(x) + bH(x) / 2 + 0.005 + d]), w, col); L([0.36, 0.42, 0.48, 0.54].map(x => [x, bC(x) - bH(x) / 2 - 0.006 - d]), w, col); });
    band(c, X, Y, k, s, f ? 'HUN' : 'HUND', f ? 0.345 : 0.325, 0.527, { w: 0.0013 * k, dy: f ? 0.007 : 0, h: f ? 0.86 : 1 });
    if (!f) { kink(c, X, Y, k, [0.37, 0.735], [0.47, 0.735], 0.014, 0.0012); kink(c, X, Y, k, [0.38, 0.727], [0.47, 0.727], 0.014, 0.0008, '#8b939b'); kink(c, X, Y, k, [0.4, 0.69], [0.47, 0.684], -0.012, 0.0011); }
    if (f) { pth(c, X, Y, [[0.4, 0.738], [0.466, 0.741], [0.478, 0.7], [0.58, 0.69], [0.58, 0.56], [0.4, 0.56]], (() => { const g = c.createLinearGradient(X(0.45), Y(0.745), X(0.49), Y(0.62)); g.addColorStop(0, '#4a4f55'); g.addColorStop(0.55, '#b4bac0'); g.addColorStop(1, '#eef1f3'); return g; })()); pth(c, X, Y, [[0.58, 0.69], [0.522, 0.692], [0.5, 0.64], [0.476, 0.58], [0.58, 0.56]], '#f1f3f5'); L([[0.522, 0.76], [0.522, 0.692], [0.5, 0.64], [0.474, 0.58]], 0.0009, '#6d747b'); [0.0, 0.007].forEach((d, i) => L([[0.56, 0.7705 - d], [0.47, 0.7525 - d], [0.38, 0.7445 - d]], i ? 0.0009 : 0.0018, i ? '#aab1b8' : WHT)); G.rose(c, X(0.452), Y(0.7), 0.0235 * k, { seed: 8, rot: 1 }); G.rose(c, X(0.436), Y(0.65), 0.015 * k, { seed: 9, rot: 2.2 }); G.rose(c, X(0.483), Y(0.719), 0.011 * k, { seed: 4 }); }
    else { G.rose(c, X(0.42), Y(0.6885), 0.021 * k, { seed: 7, hollow: true, fill: '#aab1b8' }); G.rose(c, X(0.443), Y(0.722), 0.011 * k, { seed: 9, rot: 2, hollow: true, fill: '#8b939b' }); }
  }, deep, 2600);
  const loM = s => deco([[-0.02, 0.615], [0.4, 0.885]], (c, X, Y, k) => {
    const f = s < 0; c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, 9999, 9999); const L = (pts, w, col) => lin(c, X, Y, pts, w * k, col); band(c, X, Y, k, s, f ? 'DRED' : 'FIVE', f ? 0.09 : 0.085, f ? 0.292 : 0.296, { w: 0.0013 * k });
    [[0.0, 0.0016, WHT], [0.0055, 0.0009, '#9aa1a8']].forEach(([d, w, col]) => L([0.02, 0.08, 0.14, 0.2, 0.28].map(x => [x, bC(x) - bH(x) / 2 - 0.0055 - d]), w, col));
    if (f) { pth(c, X, Y, [[0.004, 0.864], [0.052, 0.8565], [0.07, 0.824], [0.05, 0.833]], '#c3c9cf'); pth(c, X, Y, [[0.056, 0.8555], [0.064, 0.854], [0.083, 0.817], [0.075, 0.821]], WHT); }
    // Linien entlang der Unterkante, vorne zwei kräftige Winkel
    const bt = f ? [[0.03, 0.853], [0.1, 0.7905], [0.17, 0.7355], [0.236, 0.691], [0.3, 0.6615], [0.36, 0.6385]] : [[0.082, 0.8475], [0.132, 0.7935], [0.194, 0.7285], [0.254, 0.6765], [0.312, 0.6535], [0.36, 0.639]]; L(bt, 0.0011, '#aab1b8');
    if (f) [[0, 0.0022], [0.0065, 0.0012]].forEach(([d, w]) => L([[0.362, 0.6735 + d], [0.338, 0.6985 + d], [0.29, 0.7305 + d]], w, WHT)); else [[0.318, 0.0036], [0.334, 0.0036]].forEach(([x, w]) => L([[x, 0.6635], [x + 0.0165, 0.6715], [x + 0.0055, 0.655], [x + 0.022, 0.66]], w, WHT));
    if (f) {
      G.jagged(c, '500', X(0.291), Y(0.7055), 0.06 * k, 0.027 * k, { flip: f, rot: 0.06, edge: WHT }); G.text(c, 'LEGALIZE', X(0.293), Y(0.683), 0.0112 * k, { flip: f, rot: 0.1 }); G.text(c, 'WHEELIES', X(0.288), Y(0.671), 0.0112 * k, { flip: f, rot: 0.1 });
      G.rose(c, X(0.216), Y(0.7255), 0.0225 * k, { seed: 7 }); G.rose(c, X(0.2465), Y(0.7085), 0.0145 * k, { seed: 10, rot: 1.4 }); G.rose(c, X(0.346), Y(0.668), 0.011 * k, { seed: 4 });
    } else {
      G.jagged(c, '500', X(0.302), Y(0.7175), 0.064 * k, 0.03 * k, { rot: -0.1, edge: WHT }); G.text(c, 'LEGALIZE', X(0.309), Y(0.6945), 0.0104 * k, { rot: -0.12 }); G.text(c, 'WHEELIES', X(0.314), Y(0.683), 0.0104 * k, { rot: -0.12 });
      G.rose(c, X(0.255), Y(0.7205), 0.0135 * k, { seed: 7 });
    }
  }, deep, 2048);
  S.forEach(s => {
    P(`Heck und Seitenteil oben ${side(s)}`, VK, 'Oberes Verkleidungsteil aus einem Stück: beginnt am Rahmen, läuft unter der Sitzbank entlang und geht ohne Absatz in das lange, flache Heck über. Darauf der grosse Schriftzug in weissen Umrisslinien.',
      [[H.skin({ out: s > 0 ? upR : upL, z: upZ(s), t: 0.0038, round: 0.0026, cell: 0.0042, axis: ax(s) }), [upM(s), M.plasticIn]], [H.tube(tEp.map(p => [p[0], p[1] - 0.0006, (upZ(s)(p[0], p[1]) - 0.003) * s]), 0.0028, 120, 8), M.plastic], bolt(s > 0 ? 0.432 : 0.474, s > 0 ? 0.644 : 0.611, upZ(s)(0.44, 0.63) * s + 0.0005 * s, s, 0.0066, M.steel, 0.004)], { rise: true, ex: [0, 0.03, 0.26 * s] });
    P(`Seitenteil unten ${side(s)}`, VK, s > 0 ? 'Unteres Seitenteil, durch einen geschwungenen schwarzen Spalt vom Heck getrennt. Wölbt sich über den Endtopf. Mit Schriftzug, „500“, „LEGALIZE WHEELIES“ und Rosen.' : 'Unteres Seitenteil links mit Schriftzug, „500“, „LEGALIZE WHEELIES“ und Rosen, darunter die silberne Heckrahmenstrebe.',
      [[H.skin({ out: s > 0 ? loR : loL, z: loZ(s), t: 0.004, round: 0.0032, cell: 0.004, axis: ax(s) }), [loM(s), M.plasticIn]]], { rise: true, ex: [0, -0.02, 0.36 * s] });
    // Unterbau: füllt den Spalt mit einer tieferen schwarzen Kante
    const uz = (x, y) => Math.min(upZ(s)(x, Math.max(y, tE(x))), loZ(s)(x, Math.min(y, tE(x) - 0.03))) - 0.0115;
    P(`Unterbau Seitenteil ${side(s)}`, VK, 'Schwarzer Kunststoffrahmen hinter dem Spalt zwischen Heck und Seitenteil, unten mit Schlitzen.',
      [[H.skin({ out: rp([[0.09, 0.899, 0.01], [0.18, 0.883, 0.02], [0.23, 0.863, 0.02], [0.275, 0.838, 0.02], [0.316, 0.8, 0.02], [0.352, 0.752, 0.02], [0.382, 0.7, 0.02], [0.413, 0.656, 0.01], [0.446, 0.626, 0.008], [0.43, 0.6, 0.01], [0.375, 0.612, 0.02], [0.3, 0.638, 0.02], [0.262, 0.668, 0.02], [0.262, 0.735, 0.03], [0.2, 0.8, 0.03], [0.11, 0.845, 0.01]]), holes: [0.318, 0.352, 0.386].map(x => rp([[x, 0.637 - (x - 0.318) * 0.28, 0.003], [x + 0.022, 0.6305 - (x - 0.318) * 0.28, 0.003], [x + 0.024, 0.6235 - (x - 0.318) * 0.28, 0.003], [x + 0.002, 0.63 - (x - 0.318) * 0.28, 0.003]])), z: uz, t: 0.003, round: 0.003, cell: 0.0045, axis: ax(s) }), [M.satin, M.plasticIn]]], { rise: true, ex: [0, 0, 0.2 * s] });
  });

  // ---------- Sitzbank ----------
  const seatW = fn([[0.045, 0.062], [0.09, 0.084], [0.18, 0.1], [0.32, 0.114], [0.45, 0.1215], [0.54, 0.12], [0.62, 0.107], [0.7, 0.088], [0.78, 0.07], [0.872, 0.05]]), sX = u => 0.045 + 0.827 * u;
  // Querschnitt: steile Seiten, klare Kante, leicht gewölbte Oberseite
  const seatMap = (u, v) => { const x = sX(u), a = v * Math.PI, ca = Math.cos(a), sa = Math.sin(a), yb = seatB(x) + 0.001, hh = Math.max(0.003, seatT(x) - yb), k = ss(0.0, 0.03, u) * (1 - ss(0.985, 1, u)), sy = Math.pow(Math.max(0, sa), 0.5); return [x, yb + hh * sy * (0.94 + 0.06 * sa), Math.sign(ca) * Math.pow(Math.abs(ca), 0.4) * seatW(x) * (1 - 0.2 * sy) * (0.72 + 0.28 * k)]; };
  const seatTx = tex(2048, 1024, (c, w, h) => {
    c.fillStyle = '#0f1011'; c.fillRect(0, 0, w, h); const X = x => (x - 0.045) / 0.827 * w;
    c.fillStyle = '#e9ebec'; [0.165, 0.212, 0.259, 0.306, 0.353].forEach((x, i) => { const e = 0.31 - i * 0.012; c.beginPath(); c.moveTo(X(x), h * e); c.lineTo(X(x + 0.017), h * (e - 0.012)); c.lineTo(X(x + 0.017), h * (1 - e + 0.012)); c.lineTo(X(x), h * (1 - e)); c.closePath(); c.fill(); });
    c.save(); c.translate(X(0.108), h * 0.5); c.rotate(-Math.PI / 2); c.scale(1, 0.62); c.font = 'italic 900 118px "Arial Black", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('#1', 0, 0); c.restore();
  }), seatBp = bumpTex(64, 64, (c, w, h) => { c.fillStyle = '#6c6c6c'; c.fillRect(0, 0, w, h); c.fillStyle = '#a8a8a8'; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) { c.beginPath(); c.arc(x * 16 + 8, y * 16 + 8, 6.5, 0, 7); c.fill(); } }, [118, 46]);
  P('Sitzbank', VK, 'Lange, fast gerade Sitzbank, matt schwarzem Bezug mit sehr feinem Gripmuster und fünf weissen Querstreifen hinten.', [[H.shell(seatMap, 120, 72, 0.004), [mk({ map: seatTx, bumpMap: seatBp, bumpScale: 0.45, roughness: 0.8, envMapIntensity: 0.55 }), M.plasticIn]], ...S.map(s => [H.tube(Array.from({ length: 30 }, (_, i) => { const p = seatMap(0.02 + 0.95 * i / 29, s > 0 ? 0.004 : 0.996); return [p[0], p[1] - 0.0005, p[2] + 0.0008 * s]; }), 0.0022, 110, 6), M.black])], { rise: true, ex: [0, 0.4, 0] });

  // ---------- Kotflügel ----------
  // Draufsicht: fast parallele Seiten, leicht breiterer Absatz, dann gerade zur rautenförmigen Spitze. Unterkante aus geraden Stücken
  const yT = fn([[1.12, 0.952], [1.18, 0.968], [1.25, 0.979], [1.35, 0.986], [1.43, 0.984], [1.5, 0.9695], [1.56, 0.944], [1.62, 0.908], [1.685, 0.86]]), soft = (q, r) => { const g = pl(q); return x => { let a = 0; for (let i = -4; i <= 4; i++) a += g(x + r * i / 4); return a / 9; }; }, yB = soft([[1.12, 0.878], [1.2, 0.9], [1.35, 0.922], [1.47, 0.9255], [1.53, 0.907], [1.6, 0.875], [1.66, 0.853], [1.685, 0.8565], [1.75, 0.8565]], 0.012), fW = soft([[1.12, 0.062], [1.2, 0.068], [1.4, 0.0715], [1.46, 0.082], [1.5, 0.0845], [1.565, 0.08], [1.63, 0.046], [1.672, 0.016], [1.685, 0.006], [1.75, 0.006]], 0.01), fPw = pl([[1.12, 0.036], [1.38, 0.0335], [1.48, 0.027], [1.57, 0.01], [1.61, 0.002], [1.685, 0.001]]);
  const ffMap = (u, v) => { const w = 1 - 2 * v, a = Math.abs(w), x = 1.12 + 0.565 * (1 - Math.pow(1 - u, 1.15)), W = Math.max(0.003, fW(x)), pw = Math.min(W * 0.6, fPw(x)), dr = Math.max(0.002, yT(x) - yB(x)), fr = ss(1.48, 1.61, x), sg = Math.min(0.006, W * 0.06), q = clamp((a - 0.42) / 0.58, 0, 1), side = lerp(q < 0.4 ? q / 0.4 * 0.94 : 0.94 + 0.06 * (q - 0.4) / 0.6, q, fr), z = a < 0.32 ? a / 0.32 * pw : a < 0.42 ? pw + (a - 0.32) / 0.1 * sg : pw + sg + side * (W - pw - sg), st = Math.min(0.0085, dr * 0.2) * (1 - fr), wall = q < 0.4 ? 0.13 * Math.pow(q / 0.4, 1.6) : 0.13 + 0.87 * (q - 0.4) / 0.6; return [x, yT(x) - 0.0014 * Math.min(1, z / pw) - st * ss(pw, pw + 0.006, z) - Math.max(0, dr - st - 0.0014) * lerp(wall, 0.6 * q + 0.4 * q * q, fr), z * Math.sign(w)]; };
  const ffUV = p => [p[0], p[2] + Math.sign(p[2]) * Math.max(0, yT(p[0]) - p[1]) * 0.95];
  const ffM = deco([[1.1, -0.19], [1.7, 0.19]], (c, X0, Y0, k) => {
    const X = x => X0(1.12 + (x - 1.12) * 0.954), Y = z => Y0(z * 0.84);      // Zeichnung auf die schlankere Form, Rosen und Schrift bleiben unverzerrt
    c.fillStyle = WHT; c.fillRect(0, 0, 9999, 9999); const Q = (pts, col) => pth(c, X, Y, pts, col), L = (pts, w, col) => lin(c, X, Y, pts, w * k, col);
    S.forEach(s => { const m = q => q.map(p => [p[0], p[1] * s]);
      // schwarze Streifen nur hinten, alle gerade: lange Keile neben der Mitte, aussen ein Feld aus breiten Schrägbalken
      spike(c, X, Y, [1.12, 0.0385 * s], [1.47, 0.0285 * s], 0.0135, '#0d0e10'); spike(c, X, Y, [1.12, 0.024 * s], [1.38, 0.0205 * s], 0.0035, '#4d545b');
      Q(m([[1.13, 0.0535], [1.355, 0.0535], [1.405, 0.0875], [1.13, 0.0875]]), '#0d0e10'); for (let i = 0; i < 9; i++) { const x = 1.105 + i * 0.0295; Q(m([[x, 0.053], [x + 0.0075, 0.053], [x + 0.0535, 0.088], [x + 0.046, 0.088]]), WHT); }
      L(m([[1.12, 0.0505], [1.365, 0.0505], [1.42, 0.0905]]), 0.0009, '#6d747b'); L(m([[1.12, 0.0905], [1.42, 0.0905]]), 0.0009, '#6d747b');
      spike(c, X, Y, [1.13, 0.114 * s], [1.46, 0.108 * s], 0.0115, '#0d0e10'); spike(c, X, Y, [1.13, 0.1275 * s], [1.4, 0.1215 * s], 0.0035, '#7d858d'); spike(c, X, Y, [1.13, 0.14 * s], [1.37, 0.133 * s], 0.0095, '#16181a');
      // feine graue Begleitlinien bis in den breiten Teil
      L(m([[1.4, 0.044], [1.52, 0.06], [1.615, 0.06]]), 0.0009, '#8d959c'); L(m([[1.43, 0.041], [1.53, 0.054], [1.62, 0.05]]), 0.0006, '#aab1b8'); L(m([[1.44, 0.09], [1.52, 0.0885], [1.61, 0.074]]), 0.0009, '#8d959c'); spike(c, X, Y, [1.45, 0.1 * s], [1.57, 0.0965 * s], 0.0045, '#8d959c'); spike(c, X, Y, [1.52, 0.082 * s], [1.6, 0.072 * s], 0.0035, '#8d959c');
      G.rose(c, X(1.62), Y(0.04 * s), 0.03 * k, { seed: 12 + s, fill: '#d9dee2', mid: '#aab1b8', line: '#5a6168', rot: s }); G.rose(c, X(1.402), Y(0.069 * s), 0.0125 * k, { seed: 2 + s, fill: '#cfd5da', mid: '#a4abb2', line: '#4c5258' });
    });
    L([[1.6, 0], [1.712, 0]], 0.0009, '#8d959c'); G.rose(c, X(1.668), Y(0.004), 0.016 * k, { seed: 3, fill: '#d5dade', mid: '#a4abb2', line: '#555c63', rot: 2 }); G.text(c, 'SLICK DESIGN CO.', X(1.26), Y(0), 0.0165 * k, { rot: 0, flip: true, col: '#2c2f33', sx: 0.95 }); G.text(c, 'Slick', X(1.5), Y(0), 0.034 * k, { flip: true, col: '#b4bbc2', style: 'italic 700', font: 'Georgia, serif', sx: 1.7 });
  }, { ...glossW, envMapIntensity: 1.05 }, 2300);
  P('Kotflügel vorne', VK, 'Schlanker Kotflügel in Weiss: hinten fast parallel, davor leicht breiter, nach vorne abfallend mit schmaler Spitze und Mittelkante. Schwarze Schrägbalken und gerade Keile nur hinten, Rosen an der Spitze.', [[K.shell(ffMap, 130, 100, 0.0032, { uv: ffUV }), [ffM, M.whiteIn]]], { ex: [0.1, 0.2, 0], rig: 'steer' });
  const flC = H.curve([[1.125, 0.935], [1.1, 0.878], [1.072, 0.815], [1.052, 0.762]]);
  P('Kotflügel vorne, hinterer Lappen', VK, 'Weisser Spritzlappen hinter der Gabel, seitlich nach vorne gebogen.', [[K.shell((u, v) => { const p = flC.getPointAt(u), t = flC.getTangentAt(u), w = 2 * v - 1, a = Math.abs(w), W = lerp(0.061, 0.05, u), q = Math.pow(Math.max(0, (a - 0.62) / 0.38), 1.3) * lerp(0.04, 0.026, u); return [p.x - t.y * q, p.y + t.x * q, w * W]; }, 34, 44, 0.003), [M.white, M.whiteIn]]], { ex: [-0.05, -0.05, 0], rig: 'steer' });
  // Heck: flache Deckplatte zwischen den beiden Flanken, darunter der dunkle Hohlraum
  const htMap = (u, v) => { const w = 1 - 2 * v, a = Math.abs(w), x = -0.183 + 0.3 * u, W = zT(x) + 0.0012; return [x, tC(Math.min(x, 0.09)) - 0.0012 + 0.0075 * (1 - ss(0.5, 0.86, a)) * ss(-0.19, -0.12, x) * ss(0.12, 0.05, x) + 0.002 * (1 - a * a), w * W]; };
  const htM = deco([[-0.2, -0.125], [0.13, 0.125]], (c, X, Y, k) => {
    c.fillStyle = '#0b0c0e'; c.fillRect(0, 0, 9999, 9999);
    S.forEach(s => { const e = x => zT(x) * s; pth(c, X, Y, [[-0.175, e(-0.175) * 0.93], [-0.1, e(-0.1) * 0.93], [0, e(0) * 0.93], [0.09, e(0.09) * 0.93], [0.09, e(0.09) * 0.86], [0, e(0) * 0.84], [-0.1, e(-0.1) * 0.8], [-0.175, e(-0.175) * 0.78]], '#dfe5ea'); lin(c, X, Y, [[0.09, e(0.09) * 0.78], [0, e(0) * 0.76], [-0.1, e(-0.1) * 0.7]], 0.0008 * k, '#9aa1a8'); });
    [['SLICK', -0.155, 0, 0.0145], ['MOTO', -0.128, 0.014, 0.0095], ['RACE', -0.126, -0.016, 0.0095], ['EXC', -0.096, 0, 0.0145], ['GRIP', -0.066, 0.014, 0.0095], ['OIL', -0.065, -0.016, 0.0105], ['SLICK DESIGN', -0.034, 0, 0.0095], ['500', 0.004, 0, 0.018]].forEach(q => G.text(c, q[0], X(q[1]), Y(q[2]), q[3] * k, { rot: Math.PI / 2, flip: true }));
    c.fillStyle = '#c4161d'; c.fillRect(X(-0.178), Y(-0.006), 0.013 * k, 0.02 * k);
  }, { envMapIntensity: 0.26, roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.16 }, 1600);
  P('Kotflügel hinten', VK, 'Oberseite des langen, schlanken Hecks: flache Mitte mit kleinen weissen Schriftzügen, je Seite ein heller Längsstreifen, stumpfe flache Spitze. Darunter ein dunkler Hohlraum.', [[K.shell(htMap, 70, 60, 0.003, { uv: (p, u, v) => [p[0], (1 - 2 * v) * zT(p[0])] }), [htM, M.plasticIn]],
    [H.at(H.box(0.006, 0.0095, 0.096, 0.0025), [-0.1805, 0.8835, 0]), M.satin],
    [K.shell((u, v) => { const x = lerp(-0.178, 0.2, u), w = 2 * v - 1; return [x, tE(x) + 0.0015 - 0.01 * (1 - w * w) * ss(-0.18, -0.12, x), w * (zB(x) - 0.004)]; }, 40, 14, 0.002), [M.plasticIn, M.plasticIn]]], { rise: true, ex: [-0.2, 0.25, 0] });
  P('Heck-Unterschale', VK, 'Schwarze Innenverkleidung unter dem Heck, schliesst den Hohlraum neben dem Endtopf nach innen ab.', [[H.loft({ x0: -0.145, x1: 0.33, nx: 40, na: 36, e: 0.5, endP: 7, top: x => tE(x) - 0.004, bot: fn([[-0.145, 0.876], [-0.1, 0.8765], [-0.04, 0.876], [0.04, 0.868], [0.1, 0.862], [0.17, 0.838], [0.25, 0.79], [0.33, 0.745]]), half: fn([[-0.145, 0.03], [-0.05, 0.05], [0.05, 0.064], [0.33, 0.07]]) }), M.plasticIn]], { rise: true, ex: [-0.12, 0.12, 0] });
  P('Innenkotflügel', VK, 'Schwarzer Spritzschutz zwischen Federbein und Hinterrad.', [[K.shell((u, v) => { const w = 1 - 2 * v, p = H.curve([[0.327, 0.508], [0.334, 0.598], [0.322, 0.677], [0.283, 0.748], [0.215, 0.815], [0.12, 0.86], [0.03, 0.882]]).getPoint(1 - u); return [p.x - 0.02 * w * w * (u > 0.5 ? 1 : 0.3), p.y - 0.012 * w * w, w * lerp(0.062, 0.073, ss(0.1, 0.5, u))]; }, 24, 16, 0.003), [M.plastic, M.plasticIn]]], { rise: true });

  // ======================================================================
  // LAMPENMASKE UND SCHEINWERFER – Frontansicht: a = quer (+ = linke Fahrzeugseite), b = Höhe, Tiefe = x
  // ======================================================================
  const EL = 'Elektrik & Licht', mirA = h => h.concat(h.slice().reverse().filter(q => Math.abs(q[0]) > 1e-6).map(q => [-q[0], ...q.slice(1)]));
  const mxF = fn([[0.985, 1.234], [1.04, 1.21], [1.1, 1.181], [1.15, 1.155], [1.2, 1.127], [1.2525, 1.095]]);
  const mZ = (a, b) => { const q = Math.abs(a); return mxF(b) - 1.35 * a * a - 0.55 * Math.max(0, q - 0.1) * Math.max(0, q - 0.1) * 10 + 0.0075 * ss(1.146, 1.128, b) * ss(0.13, 0.07, q); };
  const mOut = rp(mirA([[0, 1.2275, 0.05], [0.085, 1.2395, 0.03], [0.1165, 1.2435, 0.009], [0.139, 1.1575, 0.006], [0.1215, 1.1385, 0.003], [0.1445, 1.1405, 0.005], [0.1435, 1.108, 0.012], [0.118, 1.058, 0.03], [0.0635, 0.9925, 0.012], [0, 0.99, 0.03]]));
  const lgO = mirA([[0, 1.1135, 0.03], [0.0725, 1.1345, 0.004], [0.0875, 1.1125, 0.005], [0.0825, 1.086, 0.012], [0.0465, 1.0085, 0.004], [0, 0.9965, 0.004]]), scale = (h, k, m = 1.068) => h.map(q => [q[0] * k, m + (q[1] - m) * k, (q[2] || 0) * k]);
  /** Startnummer 500: stark geneigte, blockige Ziffern in Schwarz, Grau und Kupfer mit weissen Fugen und Zacken */
  const num = (c, x, y, w, h) => {
    c.save(); c.translate(x, y); c.transform(1, 0, -0.95, 1, 0, 0); c.lineJoin = 'miter'; c.miterLimit = 6; const m0 = a => a.map(p => [p[0] * w, p[1] * h]);
    // gezackter weisser Rahmen mit doppelter dunkler Linie
    const jag = [[-0.62, 0.1], [-0.53, 0.0], [-0.6, -0.08], [-0.49, -0.24], [-0.55, -0.36], [-0.45, -0.62], [-0.27, -0.62], [-0.225, -0.98], [-0.14, -0.62], [0.07, -0.62], [0.115, -1.0], [0.2, -0.62], [0.4, -0.62], [0.455, -0.92], [0.51, -0.56], [0.62, -0.52], [0.55, -0.26], [0.63, -0.1], [0.54, 0.02], [0.6, 0.26], [0.49, 0.34], [0.47, 0.63], [0.3, 0.63], [0.23, 1.0], [0.165, 0.63], [-0.04, 0.63], [-0.115, 0.98], [-0.17, 0.63], [-0.37, 0.63], [-0.45, 0.95], [-0.5, 0.63], [-0.72, 0.56], [-0.58, 0.36]];
    G.poly(c, m0(jag.map(p => [p[0] * 1.05, p[1] * 1.1])), '#f4f6f8', '#7d858d', h * 0.022); G.poly(c, m0(jag), '#f7f9fa', '#24272a', h * 0.045);
    // zersplitterte graue Flächen hinter der ersten und letzten Ziffer
    [[[-0.6, 0.5], [-0.47, 0.5], [-0.44, 0.1], [-0.54, 0.16]], [[-0.55, 0.02], [-0.47, 0.06], [-0.44, -0.24], [-0.52, -0.18]], [[-0.5, -0.32], [-0.42, -0.24], [-0.34, -0.54], [-0.45, -0.54]], [[0.5, -0.46], [0.57, -0.42], [0.52, -0.12], [0.48, -0.1]], [[0.49, 0.0], [0.55, -0.02], [0.51, 0.26], [0.47, 0.3]]].forEach((q, i) => G.poly(c, m0(q), ['#565c62', '#7d848b', '#3a3e42', '#565c62', '#8b929a'][i]));
    const dw = 0.318, five = [[0, 0], [1, 0], [1, 0.24], [0.4, 0.24], [0.4, 0.38], [1, 0.38], [1, 0.87], [0.88, 1], [0, 1], [0, 0.76], [0.62, 0.76], [0.62, 0.62], [0, 0.62]], nul = [[0.08, 0], [1, 0], [1, 0.92], [0.92, 1], [0, 1], [0, 0.08]], slot = [[0.41, 0.16], [0.58, 0.16], [0.58, 0.84], [0.41, 0.84]];
    [[five, ['#5b6167', '#26292c', '#101113', '#33373b']], [nul, ['#111214', '#08090a', '#0c0d0e', '#121315']], [nul, ['#0c0d0e', '#0d0e10', '#26292c', '#4b5157']]].forEach(([s, cols], i) => {
      const x0 = -0.5 + i * 0.341, m = a => a.map(p => [(x0 + p[0] * dw) * w, (p[1] - 0.5) * h * 1.12]), g = c.createLinearGradient(x0 * w, -h / 2, (x0 + dw) * w, h / 2); cols.forEach((v, j) => g.addColorStop(j / 3, v)); G.poly(c, m(s), g, '#f7f9fa', h * 0.045); if (s === nul) G.poly(c, m(slot), '#f3f5f7', '#0a0b0c', h * 0.018);
    });
    // weisse Zacken schneiden in die Ziffern
    [[[-0.225, -0.98], [-0.255, -0.5], [-0.17, -0.2], [-0.15, -0.6]], [[0.115, -1.0], [0.085, -0.5], [0.175, -0.16], [0.19, -0.6]], [[0.23, 1.0], [0.175, 0.6], [0.15, 0.14], [0.26, 0.55]], [[-0.115, 0.98], [-0.16, 0.6], [-0.19, 0.16], [-0.075, 0.55]], [[0.455, -0.92], [0.42, -0.5], [0.47, -0.24], [0.5, -0.56]], [[-0.45, 0.95], [-0.49, 0.6], [-0.46, 0.24], [-0.41, 0.55]]].forEach(q => G.poly(c, m0(q), '#f7f9fa'));
    c.restore();
  };
  const mM = deco([[-0.15, 0.985], [0.15, 1.25]], (c, X, Y, k) => {
    c.fillStyle = WHT; c.fillRect(0, 0, 9999, 9999);
    num(c, X(0.002), Y(1.1775), 0.158 * k, 0.064 * k);
    G.text(c, 'LUAN', X(-0.074), Y(1.2275), 0.0125 * k, { col: '#17181b', sx: 1.2, rot: 0.08 });
    S.forEach(s => {
      for (let i = 0; i < 4; i++) wedge(c, X, Y, [0.142 * s, 1.127 - i * 0.0115], [(0.096 - i * 0.003) * s, 1.093 - i * 0.0125], 0.006 - i * 0.0006, i % 2 ? '#5b6168' : BLK);
      wedge(c, X, Y, [0.137 * s, 1.081], [0.078 * s, 1.005], 0.006, BLK); wedge(c, X, Y, [0.12 * s, 1.071], [0.075 * s, 1.013], 0.0022, GRY); wedge(c, X, Y, [0.128 * s, 1.1385], [0.09 * s, 1.1275], 0.0035, '#8d949b'); wedge(c, X, Y, [0.108 * s, 1.235], [0.13 * s, 1.17], 0.0025, GRY);
    });
    G.rose(c, X(0.099), Y(1.057), 0.012 * k, { seed: 3, fill: '#d9dee2', mid: '#b2b9bf', line: '#5d646b' }); G.text(c, 'RACING', X(-0.083), Y(1.035), 0.0095 * k, { rot: 0.87, col: '#2a2d31' });
    c.strokeStyle = 'rgba(40,44,48,.5)'; c.lineWidth = 0.0012 * k; const o = rp(scale(lgO, 1.1)); c.beginPath(); o.forEach((p, i) => i ? c.lineTo(X(p[0]), Y(p[1])) : c.moveTo(X(p[0]), Y(p[1]))); c.closePath(); c.stroke();
  }, glossW, 2048);
  P('Lampenmaske (weiss, Startnummer 500)', VK, 'Breites weisses Schild mit „LUAN“ links oben und grosser, kantiger „500“ im gezackten Rahmen. Darunter umfassen zwei schmale Flügel mit schwarzen Streifen den Scheinwerfer.',
    [[H.skin({ out: mOut, holes: [rp(lgO)], z: mZ, t: 0.0036, round: 0.0036, cell: 0.0038, axis: 'x' }), [mM, M.whiteIn]], ...S.flatMap(s => { const n = q => q.map(p => [p[0], p[1], p[2]]); return [[H.extrude(shp(n([[1.108, 1.172, 0.006], [1.134, 1.13, 0.008], [1.122, 1.1, 0.008], [1.062, 1.112, 0.01], [1.056, 1.146, 0.01]])), s > 0 ? 0.1325 : -0.1365, s > 0 ? 0.1365 : -0.1325, 0.0015), M.white], bolt(1.075, 1.134, 0.1365 * s, s, 0.0058, M.black, 0.002), bolt(1.082, 1.118, 0.1365 * s, s, 0.0045, M.black, 0.002)]; })], { ex: [0.42, 0.2, 0], rig: 'steer' });
  const lgB = rp(scale(lgO, 1.03)), gZ = (a, b) => mZ(a, b) - 0.0045, hZ = (a, b) => mZ(a, b) - 0.034 + 0.012 * ss(0.03, 0.08, Math.abs(a)), ledP = [[0.031, 1.099, 0.0112], [-0.031, 1.099, 0.0112], [0, 1.086, 0.0102], [0.026, 1.0675, 0.0092], [-0.026, 1.0675, 0.0092]];
  const onF = (a, b, d) => { const e = 1e-3, z = mZ(a, b) - 0.034 + d, sx = (mZ(a, b + e) - mZ(a, b - e)) / (2 * e), l = Math.hypot(1, sx); return { p: [z, b, -a], n: [1 / l, -sx / l, 0] }; }, sh2 = (o, q) => [o.p[0] + o.n[0] * q, o.p[1] + o.n[1] * q, o.p[2]];
  P('Scheinwerfer (LED)', EL, 'LED-Scheinwerfer hinter dunklem Glas: fünf runde Linsen oben, zwei Reflektoren und ein heller V-förmiger Rand unten.',
    [[H.skin({ out: rp(scale(lgO, 1.05)), z: hZ, t: 0.002, round: 0, cell: 0.006, axis: 'x' }), [mk({ color: 0x1b1f22, roughness: 0.32, metalness: 0.4, envMapIntensity: 0.9 }), M.black]],
     ...ledP.flatMap(([a, b, r]) => { const o = onF(a, b, 0); return [[H.cyl(sh2(o, -0.004), sh2(o, 0.009), r * 1.32, r * 1.24, 26), M.aluBlack], [H.cyl(sh2(o, 0.002), sh2(o, 0.0105), r * 1.1, r * 1.14, 26, true), M.chrome], [new THREE.SphereGeometry(r, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).rotateZ(-Math.PI / 2 + Math.atan2(o.n[1], o.n[0])).translate(...sh2(o, 0.004)), M.lens]]; }),
     ...S.map(s => [H.skin({ out: rp([[0.0085 * s, 1.051], [0.051 * s, 1.0545], [0.038 * s, 1.027], [0.0085 * s, 1.0185]], 0.003), z: (a, b) => mZ(a, b) - 0.019, t: 0.003, round: 0.001, cell: 0.004, axis: 'x' }), [M.reflector, M.black]]),
     [H.skin({ out: rp([[-0.006, 1.058], [0.006, 1.058], [0.006, 1.015], [-0.006, 1.015]], 0.001), z: (a, b) => mZ(a, b) - 0.015, t: 0.004, round: 0.001, cell: 0.003, axis: 'x' }), [M.reflector, M.black]],
     ...S.flatMap(s => [
       // V-förmiger heller Einsatz: je Seite ein gerader Schenkel und ein Fussstück zur Mitte
       [H.skin({ out: rp([[0.0785 * s, 1.0885, 0.001], [0.0665 * s, 1.0815, 0.001], [0.0365 * s, 1.0245, 0.002], [-0.0012 * s, 1.0142, 0], [-0.0012 * s, 1.0022, 0], [0.0432 * s, 1.013, 0.002]]), z: (a, b) => mZ(a, b) - 0.0105, t: 0.003, round: 0.001, cell: 0.0035, axis: 'x' }), [M.vlight, M.black]],
       // oberes Reflektorband, in der Mitte nach unten gezogen
       [H.skin({ out: rp([[0, 1.1085, 0], [0.069, 1.1275, 0.003], [0.082, 1.1105, 0.003], [0.0785, 1.0925, 0.003], [0.05, 1.0795, 0.004], [0, 1.0745, 0]].map(q => [q[0] * s, q[1], q[2]])), z: (a, b) => mZ(a, b) - 0.026, t: 0.002, round: 0.0008, cell: 0.004, axis: 'x' }), [M.refD, M.black]]]),
     [K.shell((u, v) => { const n = lgB.length, i = u * n, a = lgB[Math.floor(i) % n], b = lgB[(Math.floor(i) + 1) % n], q = i % 1, A = lerp(a[0], b[0], q), B = lerp(a[1], b[1], q); return [mZ(A, B) - 0.004 - 0.034 * v, B, -A]; }, 160, 3, 0.0015), [M.black, M.black]], [H.skin({ out: rp(scale(lgO, 1.035)), z: gZ, t: 0.0016, round: 0, cell: 0.007, axis: 'x' }), [M.smoke, M.smoke]]], { ex: [0.3, 0.17, 0], rig: 'steer' });
  P('Tacho', EL, 'Längliches dunkles Gehäuse mit Digitalanzeige, links Fernlicht- und Tanksymbol, rechts Blinker und „FI“.', (() => {
    const c0 = [1.0455, 1.2305], n = [-0.5, 0.866], t = [0.866, 0.5], q = d => [c0[0] + n[0] * d, c0[1] + n[1] * d], lcd = tex(512, 160, (c, w, h) => { c.fillStyle = '#8f9784'; c.fillRect(0, 0, w, h); c.fillStyle = '#23271f'; c.font = 'bold 104px "Consolas", monospace'; c.textBaseline = 'middle'; c.fillText('39', 60, h * 0.52); c.font = 'bold 58px "Consolas", monospace'; c.fillText('1665.9', 255, h * 0.6); c.font = 'bold 26px Arial'; c.fillText('km/h', 180, h * 0.25); c.fillText('ODO', 420, h * 0.22); }), oval = H.poly(H.rpoly([[-0.019, -0.085], [0.019, -0.085], [0.021, 0.085], [-0.021, 0.085]].map(p => [p[0], p[1], 0.018]), 0.018));
    const b = H.extrude(oval, -0.02, 0.002, 0.005); b.applyMatrix4(new THREE.Matrix4().makeBasis(new V3(...t, 0), new V3(0, 0, 1), new V3(...n, 0).negate()).setPosition(...c0, 0)); if (b.index) { /* Ausrichtung unten */ }
    return [[b, mk({ color: 0x15171a, roughness: 0.4, clearcoat: 0.7 })], plane(0.082, 0.0235, [...q(0.0208), 0], [0, 0, 1], [...t, 0], mk({ map: lcd, emissive: 0x3a4035, emissiveIntensity: 0.4, roughness: 0.12, clearcoat: 1, polygonOffset: true, polygonOffsetFactor: -2 })), ...[[-0.066, 0.008, M.blue], [-0.066, -0.009, M.red], [0.066, 0.008, M.green], [0.066, -0.009, M.red]].map(([z, d, m]) => { const p = [c0[0] + t[0] * d, c0[1] + t[1] * d]; return [H.cyl([p[0] + n[0] * 0.018, p[1] + n[1] * 0.018, z], [p[0] + n[0] * 0.0215, p[1] + n[1] * 0.0215, z], 0.0056, 0.005, 16), m]; }), [H.at(H.box(0.03, 0.03, 0.04, 0.006), [1.04, 1.198, 0]), M.black]];
  })(), { ex: [0.15, 0.25, 0], rig: 'steer' });
  P('Hupe', EL, 'Elektrische Hupe hinter der Maske.', [[H.cyl([1.13, 1.03, 0.04], [1.15, 1.03, 0.04], 0.022), M.black]], { rig: 'steer' });
  P('Rücklicht', EL, 'Kleines rotes Rücklicht unter der Heckspitze.', [[H.at(H.box(0.02, 0.007, 0.05, 0.003, 3), [-0.163, 0.8745, 0], [0, 0, 0.12]), M.tail], [H.at(H.box(0.032, 0.009, 0.056, 0.003), [-0.15, 0.8785, 0], [0, 0, 0.14]), M.black]], { rise: true, ex: [-0.3, 0.1, 0] });
  P('Batterie', EL, 'Batterie unter der Sitzbank.', [[H.at(H.box(0.08, 0.04, 0.09, 0.005), [0.42, 0.842, 0]), M.black]], { rise: true, ex: [0, 0.35, 0] });
  P('Motorsteuergerät (ECU)', EL, 'Steuergerät für Einspritzung und Zündung.', [[H.at(H.box(0.1, 0.02, 0.07, 0.004), [0.15, 0.888, 0]), M.aluBlack]], { rise: true, ex: [0, 0.3, 0] });

  // ======================================================================
  // RASTEN, HEBEL, STÄNDER
  // ======================================================================
  const BE = 'Fußrasten & Bedienung';
  S.forEach(s => P(`Fussraste ${side(s)}`, BE, 'Schwarze Fussraste mit scharfen Zacken.',
    [[H.extrudeY((() => { const o = H.polyXZ(rp([[pg[0] - 0.024, 0.128 * s, 0.006], [pg[0] + 0.024, 0.128 * s, 0.006], [pg[0] + 0.03, 0.2 * s, 0.012], [pg[0] + 0.014, 0.224 * s, 0.012], [pg[0] - 0.014, 0.224 * s, 0.012], [pg[0] - 0.03, 0.2 * s, 0.012]])); o.holes = [[0.14, 0.17], [0.178, 0.21]].map(([a, b]) => { const h = new THREE.Path(); [[-0.018, a], [0.018, a], [0.018, b], [-0.018, b]].forEach(([dx, z], i) => i ? h.lineTo(pg[0] + dx, -z * s) : h.moveTo(pg[0] + dx, -z * s)); h.closePath(); return h; }); return o; })(), pg[1] - 0.004, pg[1] + 0.01, 0.002), M.aluBlack],
     ...[-0.024, 0.024].flatMap(dx => Array.from({ length: 9 }, (_, k) => [[H.cyl([pg[0] + dx * (1 + k * 0.02), pg[1] + 0.008, (0.137 + k * 0.0095) * s], [pg[0] + dx * (1 + k * 0.02), pg[1] + 0.0175, (0.137 + k * 0.0095) * s], 0.0036, 0.0018, 6), M.aluBlack], [H.cyl([pg[0] + dx * (1 + k * 0.02), pg[1] + 0.0165, (0.137 + k * 0.0095) * s], [pg[0] + dx * (1 + k * 0.02), pg[1] + 0.0195, (0.137 + k * 0.0095) * s], 0.0021, 0.0012, 6), M.steel]]).flat()), [H.at(H.box(0.036, 0.03, 0.03, 0.006), [pg[0], pg[1], 0.121 * s]), M.aluBlack], [H.cyl([pg[0] - 0.024, pg[1], 0.121 * s], [pg[0] + 0.024, pg[1], 0.121 * s], 0.005), M.steel]], { ex: [0, 0, 0.3 * s] }));
  P('Fussbremshebel', BE, 'Silberner Fussbremshebel rechts, läuft unter dem Kupplungsdeckel nach vorne, schwarze gezackte Trittfläche.', [[H.sweep([[0.5, 0.424, 0.138], [0.53, 0.46, 0.147], [0.565, 0.4495, 0.154], [0.6, 0.4405, 0.158], [0.64, 0.444, 0.16], [0.672, 0.455, 0.162]], 0.0078, 0.0055, { e: 0.7, seg: 60 }), M.strut], [H.cyl([0.5, 0.424, 0.122], [0.5, 0.424, 0.144], 0.013), M.strut], [H.at(H.box(0.034, 0.012, 0.034, 0.004), [0.684, 0.457, 0.165], [0, 0, 0.15]), M.aluBlack], ...[0, 1, 2].flatMap(i => [0, 1, 2].map(j => [H.cyl([0.673 + i * 0.011, 0.461 + i * 0.0016, 0.154 + j * 0.011], [0.673 + i * 0.011, 0.467 + i * 0.0016, 0.154 + j * 0.011], 0.0036, 0.002, 6), M.aluBlack]))], { ex: [0.1, -0.05, 0.3] });
  P('Fussbremszylinder mit Behälter', RB, 'Silberner hinterer Bremszylinder, steht senkrecht hinter dem Rahmen, darüber der Ausgleichsbehälter.', [[H.cyl([0.476, 0.455, 0.134], [0.4555, 0.53, 0.132], 0.0125, 0.0125, 28), M.strut], [H.cyl([0.4555, 0.53, 0.132], [0.4525, 0.541, 0.1318], 0.0148, 0.0135, 28), M.alu], [H.cyl([0.471, 0.473, 0.1335], [0.4695, 0.479, 0.1334], 0.0148, 0.0148, 28), M.alu], [H.at(H.box(0.034, 0.016, 0.02, 0.005), [0.478, 0.503, 0.128], [0, 0, -0.27]), M.strut], [H.cyl([0.476, 0.455, 0.134], [0.483, 0.428, 0.135], 0.0052, 0.0052, 14), M.steel], [H.at(H.box(0.016, 0.022, 0.016, 0.004), [0.485, 0.424, 0.135], [0, 0, 0.26]), M.steel], [H.cyl([0.425, 0.585, 0.088], [0.425, 0.625, 0.088], 0.0145), M.satin], [H.tube([[0.425, 0.586, 0.088], [0.428, 0.57, 0.1], [0.44, 0.555, 0.12], [0.4535, 0.54, 0.13]], 0.0048, 24, 8), M.hose], [H.cyl([0.425, 0.625, 0.088], [0.425, 0.632, 0.088], 0.0155), M.black]], { ex: [0, 0, 0.3] });
  P('Bremsleitung hinten', RB, 'Leitung entlang der Schwinge zum hinteren Sattel.', [[H.tube([[0.452, 0.538, 0.13], [0.43, 0.512, 0.12], [0.31, 0.473, 0.112], [0.19, 0.442, 0.11], [0.125, 0.436, 0.102], [0.095, 0.424, 0.096]], 0.0034, 60, 8), M.hose]], { rig: 'swing' });
  P('Schalthebel', BE, 'Schalthebel links mit klappbarer Spitze.', [[H.sweep([[0.604, 0.418, -0.106], [0.66, 0.436, -0.13], [0.722, 0.458, -0.14]], 0.0075, 0.005, { e: 0.7 }), M.alu], [H.cyl([0.722, 0.458, -0.138], [0.722, 0.458, -0.176], 0.0085, 0.0085, 16), M.black], [H.cyl([0.604, 0.418, -0.09], [0.604, 0.418, -0.113], 0.011), M.alu]], { ex: [0.1, -0.05, -0.3] });
  P('Seitenständer', BE, 'Silberner Seitenständer links, nach hinten oben geklappt, mit ringförmigem Fuss.', [[H.sweep([[0.534, 0.392, -0.128], [0.45, 0.452, -0.143], [0.262, 0.612, -0.158]], 0.0105, 0.009, { na: 18 }), M.alu], [new THREE.TorusGeometry(0.0165, 0.0058, 12, 28).scale(1, 1.35, 1).rotateZ(0.86).translate(0.246, 0.627, -0.158), M.alu], [H.at(H.box(0.05, 0.034, 0.016, 0.006), [0.538, 0.392, -0.122]), M.aluBlack], [H.cyl([0.538, 0.392, -0.112], [0.538, 0.392, -0.137], 0.0085, 0.0085, 6), M.steel], [H.helix([0.5, 0.548, -0.15], [0.495, 0.452, -0.15], 0.0058, 0.0013, 16), M.steel]], { ex: [0, -0.1, -0.35] });

  const pitch = ((F[1] - TFr.R) - (R[1] - TRr.R)) / F[0];
  return { parts, materials: M, radii: { front: TFr.R, rear: TRr.R, sprocket: 0.1264, teeth: [14, 50] }, pose: { pitch, y: -(R[1] - TRr.R) }, geo: { TH, F, R, PIV, PIN, bar, shTop, shBot, peg: pg, steerX: SX, pds: true, seat: seatLine, lie: [[0.9, 1.225, 0.44], [0.44, 0.36, 0.27], [0, 0.03, 0.05], [1.48, 0.03, 0.04], [-0.22, 0.965, 0.07], [0, 0.65, 0.04]] } };
};

/* Technische Daten: nachgeschlagen (Datenblätter 2012), sonst mit ca. oder als Umbau gekennzeichnet */
window.KTM_SPECS = [
  ['Motor'],
  ['Bauart', 'Einzylinder-Viertakt, flüssigkeitsgekühlt'],
  ['Hubraum', '510,4 cm³'],
  ['Bohrung × Hub', '95 mm × 72 mm'],
  ['Ventiltrieb', 'SOHC, 4 Ventile'],
  ['Gemischaufbereitung', 'Keihin-Einspritzung, Drosselklappe ca. 42 mm'],
  ['Leistung am Hinterrad', '50 PS bei 8800/min (Prüfstandstest)'],
  ['Getriebe', '6 Gänge, 14:36 · 17:32 · 19:28 · 22:26 · 24:23 · 26:21'],
  ['Primär / Endübersetzung', '32:76 / 14:50'],
  ['Kupplung', 'Ölbad, hydraulisch betätigt'],
  ['Fahrwerk'],
  ['Rahmen', 'Stahlrahmen, schwarz, Heckrahmen Aluminium'],
  ['Gabel', 'WP Upside-Down, ca. 48 mm'],
  ['Federbein', 'WP PDS, direkt auf der Schwinge, Feder orange'],
  ['Bremsen (Umbau)', 'vorne Wave ca. 320 mm, Sattel orange / hinten ca. 220 mm'],
  ['Räder (Umbau)', 'Supermoto 17 Zoll, schwarz, silberne Speichen'],
  ['Reifen (Umbau)', 'ca. 120/70 ZR17 vorne, ca. 160/60 ZR17 hinten'],
  ['Auspuff (Umbau)', 'silberner Endtopf, bronzefarbene Endkappe'],
  ['Maße & Gewicht'],
  ['Lenkkopfwinkel', 'ca. 63,5°'],
  ['Radstand', '1482 mm'],
  ['Sitzhöhe (Serie)', '970 mm'],
  ['Tankinhalt', '9,5 l'],
  ['Gewicht ohne Kraftstoff', '111,5 kg']
];

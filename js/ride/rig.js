/* =====================================================================
   Fahr-Rig: zerlegt das Garage-Modell in bewegliche Baugruppen
   (Lenkung, Gabel-Gleitrohre, Schwinge, Federbein, Hebel, Räder, Kette)
   und setzt einen Fahrer mit Gewicht darauf.
   ---------------------------------------------------------------------
   Zeichenaufrufe:  Einfarbige Materialien einer Baugruppe liegen in ein
     bis drei Meshes (Farbe, Rauheit, Metall, Klarlack je Eckpunkt).
     Texturierte, durchsichtige und mit userData.keep markierte
     Materialien bleiben eigene Meshes. Der Fahrer ist EIN Mesh mit
     Knochen, der Schatten von Motorrad und Fahrer EIN grober Körper.
   Bewegung:  Hüfte, Oberkörper und Kopf hängen an gedämpften Federn und
     bleiben träge zurück, wenn sich das Motorrad unter ihnen bewegt.
     Hände und Füsse sitzen fest (Griffe, Hebel, Rasten, Boden).
   Alle Maße in Modellkoordinaten (x vorne, y oben, z rechts).
   ===================================================================== */
(function () {
  const PI = Math.PI;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v, mix = (a, b, t) => a + (b - a) * t;
  const ss = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

  // ---------- Körpermasse ----------
  const ARM1 = 0.3, ARM2 = 0.275, LEG1 = 0.44, LEG2 = 0.43;           // Oberarm, Unterarm, Oberschenkel, Unterschenkel
  const SPINE1 = 0.17, SPINE2 = 0.33, NECK = [0.022, 0.545], SHZ = 0.178, SHY = 0.425, HIPZ = 0.092;
  const SOLE = 0.104;                                                 // Knöchel über der Sohle
  const R_GRIP = 0.0172;
  const FZ = [-0.031, -0.011, 0.009, 0.0275], FR = [0.0104, 0.0108, 0.0102, 0.0092];     // Finger: 0 = Zeigefinger (innen) … 3 = kleiner Finger (aussen)
  const FL = [[0.044, 0.027, 0.022], [0.047, 0.03, 0.024], [0.044, 0.028, 0.022], [0.036, 0.022, 0.019]];
  // Knochen: je Seite 27 (Arm 3, Handgelenk + Hand 2, Finger 14, Bein 3, Stiefel 2), Rumpf 5, Baugruppen 7
  const B = { pel: 0, mid: 1, che: 2, nck: 3, hed: 4, asm: 5 }, SB = 12, SN = 24;
  const side = s => { const o = SB + (s > 0 ? 0 : SN); return { up: o, elb: o + 1, lo: o + 2, cuf: o + 3, hnd: o + 4, fin: o + 5, th1: o + 17, th2: o + 18, thi: o + 19, kne: o + 20, shi: o + 21, foo: o + 22, shf: o + 23 }; };
  const NB = SB + SN * 2;

  window.RideRig = {
    /** bike: Werte aus js/bikes.js (ride.rig); fehlt etwas, gelten die Masse der FE 501. lite: Raster in m, vereinfacht fremde Bikes */
    build(THREE, built, assembled, bike = {}) {
      const V = (x, y, z) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4();
      const { parts } = assembled, geo = built.geo;
      const TH = geo.TH, cT = Math.cos(TH), sT = Math.sin(TH), F = geo.F, PIV = geo.PIV, barTbl = geo.bar, RY = (geo.R || [0, 0.34])[1], TEETH = built.radii.teeth;
      const fp = (x, y) => [x * cT - y * sT + F[0], x * sT + y * cT + F[1]];
      const barPt = z => {
        const a = Math.abs(z);
        for (let i = 1; i < barTbl.length; i++) if (a <= barTbl[i][0]) {
          const [z0, x0, y0] = barTbl[i - 1], [z1, x1, y1] = barTbl[i], t = (a - z0) / (z1 - z0);
          return [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, z];
        }
        const e = barTbl[barTbl.length - 1]; return [e[1], e[2], z];
      };
      const LV = bike.lever || [1.03, 1.19, 0.222], LHB = bike.lhb === undefined ? [1.015, 1.163, -0.236] : bike.lhb, HAND = bike.hand || [0.856, 1.262];      // Drehpunkte der Hebel (LHB null = kein eigener Hebel), Griffpunkt der Hände
      const RD = Object.assign({ num: '501', glove: 'HUSQVARNA', accent: '#1f4fd6', lens: [0x101c3a, 0x16357e, 0x0d1428] }, bike.rider);
      const PEG = geo.peg || [0.574, 0.385];

      // ---------- Hierarchie ----------
      const outer = new THREE.Group();            // Bodenpunkt unter dem Schwerpunkt, Gieren + Schräglage
      outer.rotation.order = 'YXZ';
      const lift = new THREE.Group(); outer.add(lift);            // Höhe des Schwerpunkts
      const pitch = new THREE.Group(); lift.add(pitch);           // Nicken
      const cgOff = new THREE.Group(); pitch.add(cgOff);          // -Schwerpunkt
      const posed = new THREE.Group(); cgOff.add(posed);          // Grundlage des Modells
      if (built.pose) { posed.rotation.z = -built.pose.pitch; posed.position.y = built.pose.y; }
      const chassis = new THREE.Group(); posed.add(chassis);

      // Lenkung: Drehung um die Lenkachse
      const S0 = fp(geo.steerX === undefined ? -0.022 : geo.steerX, 0), axis = V(-sT, cT, 0);
      const steerPivot = new THREE.Group(); steerPivot.position.set(S0[0], S0[1], 0); chassis.add(steerPivot);
      const steerIn = new THREE.Group(); steerIn.position.set(-S0[0], -S0[1], 0); steerPivot.add(steerIn);
      const lower = new THREE.Group(); steerIn.add(lower);        // Gleitrohre + Vorderrad gleiten entlang der Achse
      // Schwinge
      const swPivot = new THREE.Group(); swPivot.position.set(PIV[0], PIV[1], 0); chassis.add(swPivot);
      const swIn = new THREE.Group(); swIn.position.set(-PIV[0], -PIV[1], 0); swPivot.add(swIn);
      // Federbein (wird entlang seiner Achse gestaucht)
      const sTop = V(geo.shTop[0], geo.shTop[1], 0), sBot = V(geo.shBot[0], geo.shBot[1], 0);
      const sq = new THREE.Quaternion().setFromUnitVectors(V(0, -1, 0), sBot.clone().sub(sTop).normalize());
      const shockPivot = new THREE.Group(); shockPivot.position.copy(sTop); shockPivot.quaternion.copy(sq); chassis.add(shockPivot);
      const shockA = new THREE.Group(); shockA.quaternion.copy(sq.clone().invert()); shockPivot.add(shockA);
      const shockB = new THREE.Group(); shockB.position.copy(sTop).negate(); shockA.add(shockB);

      let chainUpdate = null;
      const levers = {}, spinParts = { front: [], rear: [], pinion: [] }, hosts = new Map();
      const put = (host, g) => { if (!hosts.has(host)) hosts.set(host, []); hosts.get(host).push(g); host.add(g); };
      const INNER = /^(Kraftstoffpumpe|Luftfilter \(Schaumstoff\)|Batterie|Motorsteuergerät)/;       // sitzt unsichtbar im Inneren (nur im Röntgenmodus der Garage zu sehen)
      parts.forEach(p => {
        if (p.opts.chain) chainUpdate = p.opts.chain;
        const key = p.opts.spin && p.opts.spin.key, rig = p.opts.rig;
        if (INNER.test(p.name)) return;
        if (key && spinParts[key]) { spinParts[key].push(p); (key === 'front' ? lower : key === 'rear' ? swIn : chassis).add(p.group); return; }
        if (rig === 'leverR' || rig === 'leverL' || rig === 'leverLHB') {
          const s = rig === 'leverR' ? 1 : -1, name = s > 0 ? 'brake' : rig === 'leverL' ? 'clutch' : 'lhb', pv = name === 'lhb' ? V(...LHB) : V(LV[0], LV[1], LV[2] * s);
          if (!levers[name]) { const lp = new THREE.Group(); lp.position.copy(pv); steerIn.add(lp); const li = new THREE.Group(); li.position.copy(pv).negate(); lp.add(li); levers[name] = { pivot: lp, inner: li, s }; }
          put(levers[name].inner, p.group); return;
        }
        put({ lower, steer: steerIn, swing: swIn, shock: shockB }[rig] || chassis, p.group);
      });

      // ---------- Material mit Farbe, Rauheit, Metall und Klarlack je Eckpunkt ----------
      const patch = (mat, kind) => {
        mat.onBeforeCompile = sh => {
          sh.vertexShader = 'attribute vec4 aPbr; varying vec4 vPbr;\n' + (kind === 'e' ? 'attribute vec3 aEm; varying vec3 vEm;\n' : '') + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPbr = aPbr;' + (kind === 'e' ? ' vEm = aEm;' : ''));
          let f = 'varying vec4 vPbr;\n' + (kind === 'e' ? 'varying vec3 vEm;\n' : '') + sh.fragmentShader;
          f = f.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vPbr.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vPbr.y;');
          f = f.replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = vPbr.z;').replace('material.clearcoatRoughness = clearcoatRoughness;', 'material.clearcoatRoughness = vPbr.w;'));
          if (kind === 'b') f = f.replace('#include <bumpmap_pars_fragment>', THREE.ShaderChunk.bumpmap_pars_fragment.replace(/bumpScale \* texture2D/g, 'vPbr.z * texture2D'));     // Kanal z trägt hier die Tiefe des Reliefs
          if (kind === 'e') f = f.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive + vEm;');
          sh.fragmentShader = f;
        };
        mat.customProgramCacheKey = () => 'rig-' + kind; return mat;
      };
      const shared = new Map();
      const kindOf = m => {
        if (!m.isMeshStandardMaterial || m.transparent || m.map || m.normalMap || m.roughnessMap || m.metalnessMap || m.emissiveMap || m.aoMap || m.alphaTest > 0 || m.sheen > 0 || m.transmission > 0 || m.iridescence > 0 || m.anisotropy > 0 || m.polygonOffset || m.vertexColors || m.flatShading || m.userData.keep || m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) return null;
        const em = m.emissive && m.emissiveIntensity * Math.max(m.emissive.r, m.emissive.g, m.emissive.b) > 0;
        if (m.bumpMap) return em || m.clearcoat > 0 ? null : 'b' + m.bumpMap.uuid;
        return em ? 'e' : m.clearcoat > 0 ? 'c' : 'p';
      };
      const sharedMat = (k, src) => {
        const key = k + src.side; if (shared.has(key)) return shared.get(key);
        const cc = k === 'c' || k === 'e', m = new THREE[cc ? 'MeshPhysicalMaterial' : 'MeshStandardMaterial']({ color: 0xffffff, vertexColors: true, side: src.side });
        if (cc) m.clearcoat = 1; if (k[0] === 'b') { m.bumpMap = src.bumpMap; m.bumpScale = 1; }
        shared.set(key, patch(m, k[0])); return m;
      };

      // ---------- Zusammenfassen: starre Teile einer Baugruppe -> wenige Meshes + grober Schattenkörper ----------
      const inv = M4(), rel = M4(), nm = new THREE.Matrix3(), tv = V(0, 0, 0);
      const proxy = { p: [], b: [], i: [] };                              // Schatten: alle Baugruppen gemeinsam
      const CELL = 0.018;                                                 // Schattenpixel sind über 3 cm gross, feiner lohnt nicht
      // Doppelte und praktisch gleiche Eckpunkte verschweissen (viele Bauteile kommen ohne gemeinsame Eckpunkte): halbiert die Last je Bild.
      // Einfarbige Teile runden auf 0,6 mm, alles mit Textur nur auf 0,02 mm (sonst wandern Aufdrucke)
      const weld = (b, d, I) => {
        const n = b.nv, q = b.k && b.k[0] !== 'b' ? bike.lite || 0.0006 : 0.00002, nq = q > 0.0001 ? (bike.lite ? 3 : 7) : 60, { P, N, U, Q, C, E } = d, f = 1 / q, W = 6 + (U ? 2 : 0) + (C ? 7 : 0) + (E ? 3 : 0), K = new Int32Array(n * W);
        let size = 16; while (size < n * 2) size *= 2; const slot = new Int32Array(size).fill(-1), re = new Uint32Array(n), keepV = [];      // Streutabelle mit Zahlen statt Textschlüsseln
        for (let i = 0; i < n; i++) {
          const o = i * W, a = i * 3; let w = o, h = 0;
          for (let k = 0; k < 3; k++) { K[w++] = Math.round(P[a + k] * f); K[w++] = Math.round(N[a + k] * nq); }
          if (U) { K[w++] = Math.round(U[i * 2] * 4096); K[w++] = Math.round(U[i * 2 + 1] * 4096); }
          if (C) { for (let k = 0; k < 3; k++) K[w++] = C[a + k]; for (let k = 0; k < 4; k++) K[w++] = Q[i * 4 + k]; }
          if (E) for (let k = 0; k < 3; k++) K[w++] = Math.round(E[a + k] * 1000);
          for (let k = o; k < w; k++) { h = Math.imul(h ^ K[k], 0x9E3779B1); h ^= h >>> 15; }
          let s = h & (size - 1), r;
          for (; (r = slot[s]) >= 0; s = (s + 1) & (size - 1)) { const v = keepV[r] * W; let k = 0; while (k < W && K[v + k] === K[o + k]) k++; if (k === W) break; }
          if (r < 0) { r = keepV.length; slot[s] = r; keepV.push(i); } re[i] = r;
        }
        const pick = (A, m) => { if (!A) return null; const o = new A.constructor(keepV.length * m); for (let i = 0; i < keepV.length; i++) for (let k = 0; k < m; k++) o[i * m + k] = A[keepV[i] * m + k]; return o; };
        const J = new (keepV.length > 65535 ? Uint32Array : Uint16Array)(I.length); let m = 0;
        for (let k = 0; k < I.length; k += 3) { const a = re[I[k]], c = re[I[k + 1]], e = re[I[k + 2]]; if (a === c || c === e || a === e) continue; J[m++] = a; J[m++] = c; J[m++] = e; }
        return { P: pick(P, 3), N: pick(N, 3), U: pick(U, 2), C: pick(C, 3), Q: pick(Q, 4), E: pick(E, 3), I: J.slice(0, m) };
      };
      const mergeInto = (target, groups, bone) => {
        chassis.updateMatrixWorld(true); inv.copy(target.matrixWorld).invert();
        const buckets = new Map(), keep = [];
        groups.forEach(g => g.traverse(m => {
          if (!m.isMesh) return;
          if (m.isInstancedMesh) { keep.push([m, M4().multiplyMatrices(inv, m.matrixWorld)]); return; }
          const g0 = m.geometry, mats = [].concat(m.material), idx = g0.index, cnt = idx ? idx.count : g0.attributes.position.count;
          (Array.isArray(m.material) && g0.groups.length ? g0.groups : [{ start: 0, count: cnt, materialIndex: 0 }]).forEach(gr => {
            const mt = mats[gr.materialIndex] || mats[0], k = kindOf(mt), key = k ? k + mt.side : mt;
            if (!buckets.has(key)) buckets.set(key, { mt, k, list: [], nv: 0, ni: 0 });
            const b = buckets.get(key), end = Math.min(cnt, gr.start + gr.count), use = new Int32Array(g0.attributes.position.count).fill(-1), ord = [];
            for (let q = gr.start; q < end; q++) { const v = idx ? idx.getX(q) : q; if (use[v] < 0) { use[v] = ord.length; ord.push(v); } }
            b.list.push({ g0, idx, mt, start: gr.start, end, use, ord, mw: M4().multiplyMatrices(inv, m.matrixWorld) }); b.nv += ord.length; b.ni += end - gr.start;
          });
        }));
        groups.forEach(g => g.removeFromParent());
        const cells = new Map(), base = proxy.p.length / 3, sum = [];
        buckets.forEach(b => {
          const P = new Float32Array(b.nv * 3), N = new Float32Array(b.nv * 3), needUV = !b.k || b.k[0] === 'b', U = needUV ? new Float32Array(b.nv * 2) : null, I = b.nv > 65535 ? new Uint32Array(b.ni) : new Uint16Array(b.ni);
          const C = b.k ? new Uint16Array(b.nv * 3) : null, Q = b.k ? new Uint8Array(b.nv * 4) : null, E = b.k === 'e' ? new Float32Array(b.nv * 3) : null, cast = !b.mt.transparent, cell = new Int32Array(b.nv); let vo = 0, io = 0;
          b.list.forEach(({ g0, idx, mt, start, end, use, ord, mw }) => {
            const p = g0.attributes.position, n = g0.attributes.normal, u = g0.attributes.uv; nm.getNormalMatrix(mw);
            const q = b.k ? [mt.roughness, mt.metalness, b.k[0] === 'b' ? mt.bumpScale : mt.clearcoat || 0, mt.clearcoatRoughness || 0].map(x => Math.round(clamp(x, 0, 1) * 255)) : null, c = b.k ? [mt.color.r, mt.color.g, mt.color.b].map(x => Math.round(clamp(x, 0, 1) * 65535)) : null;
            ord.forEach((v, j) => {
              const o = vo + j; tv.fromBufferAttribute(p, v).applyMatrix4(mw); P[o * 3] = tv.x; P[o * 3 + 1] = tv.y; P[o * 3 + 2] = tv.z;
              if (cast) { const kk = (Math.round(tv.x / CELL) + 512) + (Math.round(tv.y / CELL) + 512) * 1024 + (Math.round(tv.z / CELL) + 512) * 1048576; let ci = cells.get(kk); if (ci === undefined) { ci = sum.length; cells.set(kk, ci); sum.push([0, 0, 0, 0]); } const s = sum[ci]; s[0] += tv.x; s[1] += tv.y; s[2] += tv.z; s[3]++; cell[o] = ci; }
              tv.fromBufferAttribute(n, v).applyMatrix3(nm).normalize(); N[o * 3] = tv.x; N[o * 3 + 1] = tv.y; N[o * 3 + 2] = tv.z;
              if (U) { U[o * 2] = u ? u.getX(v) : 0; U[o * 2 + 1] = u ? u.getY(v) : 0; }
              if (C) { C.set(c, o * 3); Q.set(q, o * 4); } if (E) { const e = mt.emissive, k = mt.emissiveIntensity; E[o * 3] = e.r * k; E[o * 3 + 1] = e.g * k; E[o * 3 + 2] = e.b * k; }
            });
            for (let k = start; k < end; k++) I[io++] = vo + use[idx ? idx.getX(k) : k]; vo += ord.length;
          });
          const g = new THREE.BufferGeometry(), w = weld(b, { P, N, U, C, Q, E }, I); g.setAttribute('position', new THREE.BufferAttribute(w.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(w.N, 3)); if (U) g.setAttribute('uv', new THREE.BufferAttribute(w.U, 2));
          if (C) { g.setAttribute('color', new THREE.BufferAttribute(w.C, 3, true)); g.setAttribute('aPbr', new THREE.BufferAttribute(w.Q, 4, true)); } if (E) g.setAttribute('aEm', new THREE.BufferAttribute(w.E, 3)); g.setIndex(new THREE.BufferAttribute(w.I, 1));
          const m = new THREE.Mesh(g, b.k ? sharedMat(b.k, b.mt) : b.mt); m.castShadow = false; m.receiveShadow = true; target.add(m);
          if (cast) { const seen = proxy.seen || (proxy.seen = new Set()); for (let k = 0; k + 2 < I.length; k += 3) { const a = cell[I[k]] + base, c = cell[I[k + 1]] + base, d = cell[I[k + 2]] + base; if (a === c || c === d || a === d) continue; const lo = Math.min(a, c, d), hi = Math.max(a, c, d), id = (lo * 131072 + (a + c + d - lo - hi)) * 131072 + hi; if (seen.has(id)) continue; seen.add(id); proxy.i.push(a, c, d); } }
        });
        sum.forEach(s => { proxy.p.push(s[0] / s[3], s[1] / s[3], s[2] / s[3]); proxy.b.push(bone); });
        keep.forEach(([m, mx]) => { mx.decompose(m.position, m.quaternion, m.scale); m.castShadow = false; target.add(m); });
      };
      const spinOf = (key, host, bone) => {     // alle drehenden Teile eines Rades an EINEN Drehpunkt
        const ps = spinParts[key]; if (!ps.length) return null;
        const c = ps[0].opts.spin.c, pv = new THREE.Group(); pv.position.set(c[0], c[1], 0); host.add(pv); mergeInto(pv, ps.map(p => p.group), bone); return pv;
      };
      const asm = [chassis, steerIn, lower, swIn, shockB], pF = spinOf('front', lower, B.asm + 5), pR = spinOf('rear', swIn, B.asm + 6), pP = spinOf('pinion', chassis, B.asm);
      asm.push(pF, pR);
      hosts.forEach((gs, host) => { const i = asm.indexOf(host); mergeInto(host, gs, B.asm + (i < 0 ? 1 : i)); });     // Hebel: Schatten fährt mit der Lenkung

      // =================================================================
      // FAHRER: Geometrie
      // =================================================================
      const G = { p: [], n: [], u: [], c: [], q: [], si: [], sw: [], fp: [], body: [], sh: [] };
      // ---- Bildtafel für Stoff und Handschuhe ----
      const AW = 2048, AH = 1024, REG = { sleeve: [8, 8, 496, 1008], torso: [520, 8, 752, 1008], leg: [1288, 8, 240, 1008], glove: [1544, 8, 496, 330], plain: [1700, 900, 40, 40] };
      const uvR = (r, u, t) => { const q = REG[r]; return [(q[0] + clamp(u, 0, 1) * q[2]) / AW, 1 - (q[1] + clamp(t, 0, 1) * q[3]) / AH]; };
      const JB = '#1a1b1e', BLUE = RD.accent, WHT = '#e9e9e4';
      const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
      const inReg = (g, r, f) => { const q = REG[r]; g.save(); g.beginPath(); g.rect(q[0] - 7, q[1] - 7, q[2] + 14, q[3] + 14); g.clip(); g.translate(q[0], q[1]); f(q[2], q[3]); g.restore(); };
      let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const colC = canvas(AW, AH, g => {
        g.fillStyle = '#fff'; g.fillRect(0, 0, AW, AH);
        inReg(g, 'sleeve', (w, h) => {
          g.fillStyle = JB; g.fillRect(-8, -8, w + 16, h + 16);
          g.fillStyle = '#232428'; g.fillRect(-8, h * 0.56, w * 0.28, h * 0.3); g.fillRect(w * 0.76, h * 0.56, w * 0.3, h * 0.3);     // Netzeinsatz innen am Ellbogen
          const slash = (t, d, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(-8, h * (t + 0.035)); g.lineTo(w * 0.5, h * (t - 0.035)); g.lineTo(w + 8, h * (t + 0.035)); g.lineTo(w + 8, h * (t + 0.035 + d)); g.lineTo(w * 0.5, h * (t - 0.035 + d)); g.lineTo(-8, h * (t + 0.035 + d)); g.closePath(); g.fill(); };
          slash(0.375, 0.062, BLUE); slash(0.448, 0.012, WHT); slash(0.79, 0.034, BLUE); slash(0.832, 0.008, WHT);
          g.fillStyle = WHT; g.fillRect(-8, h * 0.968, w + 16, h * 0.05);
        });
        inReg(g, 'torso', (w, h) => {
          g.fillStyle = JB; g.fillRect(-8, -8, w + 16, h + 16);
          g.fillStyle = '#232428'; g.fillRect(w * 0.17, h * 0.42, w * 0.09, h * 0.5); g.fillRect(w * 0.74, h * 0.42, w * 0.09, h * 0.5);
          g.fillStyle = BLUE; g.fillRect(-8, h * 0.655, w + 16, h * 0.075); g.fillStyle = WHT; g.fillRect(-8, h * 0.742, w + 16, h * 0.014);
          g.fillStyle = WHT; g.save(); g.translate(w * 0.5, h * 0.485); g.scale(0.44, 1); g.font = '900 250px "Archivo", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(RD.num, 0, 0); g.restore();
        });
        inReg(g, 'leg', (w, h) => {
          g.fillStyle = '#121316'; g.fillRect(-8, -8, w + 16, h + 16);
          g.fillStyle = '#303238'; g.beginPath(); g.moveTo(w * 0.36, h * 0.56); g.lineTo(w * 0.64, h * 0.56); g.lineTo(w * 0.7, h * 0.7); g.lineTo(w * 0.64, h * 0.86); g.lineTo(w * 0.36, h * 0.86); g.lineTo(w * 0.3, h * 0.7); g.closePath(); g.fill();
          g.fillStyle = '#121316'; for (let i = 0; i < 4; i++) g.fillRect(w * 0.28, h * (0.6 + i * 0.055), w * 0.44, 4);
          [0.25, 0.75].forEach(u => { g.fillStyle = '#26282d'; g.fillRect(w * u - 12, h * 0.12, 24, h * 0.4); g.fillStyle = BLUE; g.fillRect(w * u - 2.5, h * 0.12, 5, h * 0.4); });
        });
        inReg(g, 'glove', (w, h) => {
          g.fillStyle = '#f1f1ec'; g.fillRect(-8, -8, w + 16, h + 16);
          g.fillStyle = BLUE; g.beginPath(); g.moveTo(-8, h * 0.79); g.lineTo(w + 8, h * 0.62); g.lineTo(w + 8, h * 0.76); g.lineTo(-8, h * 0.93); g.closePath(); g.fill();
          g.fillStyle = '#16171a'; g.beginPath(); g.moveTo(-8, h * 0.965); g.lineTo(w + 8, h * 0.795); g.lineTo(w + 8, h * 0.84); g.lineTo(-8, h * 1.01); g.closePath(); g.fill();
          if (RD.glove) { g.font = '800 72px "Archivo", "Arial Narrow", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w * 0.5, h * 0.43); g.scale(0.84 * w / g.measureText(RD.glove).width, 1.12); g.fillText(RD.glove, 0, 0); g.restore(); }
        });
      });
      const bmpC = canvas(AW / 2, AH / 2, g => {
        g.scale(0.5, 0.5); g.fillStyle = '#808080'; g.fillRect(0, 0, AW, AH);
        // Falten: weiche Bögen quer zum Glied, dichter an Ellbogen, Knie und Taille
        const folds = (w, h, list) => list.forEach(([t0, t1, n, dep, tilt]) => { for (let i = 0; i < n; i++) { const y = h * mix(t0, t1, rnd()), x = w * rnd(), l = w * (0.16 + rnd() * 0.32), k = (rnd() - 0.5) * 2 * tilt * h, b = 5 + rnd() * 9; for (const o of [-w, 0, w]) { g.lineCap = 'round'; g.lineWidth = b; g.strokeStyle = `rgba(255,255,255,${dep})`; g.beginPath(); g.moveTo(x + o - l / 2, y); g.quadraticCurveTo(x + o, y + k, x + o + l / 2, y + k * 0.3); g.stroke(); g.strokeStyle = `rgba(0,0,0,${dep})`; g.beginPath(); g.moveTo(x + o - l / 2, y + b); g.quadraticCurveTo(x + o, y + k + b, x + o + l / 2, y + k * 0.3 + b); g.stroke(); } } });
        g.filter = 'blur(2.5px)';
        inReg(g, 'sleeve', (w, h) => folds(w, h, [[0.1, 0.95, 46, 0.16, 0.03], [0.5, 0.68, 30, 0.2, 0.035], [0.82, 0.95, 16, 0.18, 0.015]]));
        inReg(g, 'torso', (w, h) => folds(w, h, [[0.2, 0.95, 44, 0.13, 0.04], [0.68, 0.98, 34, 0.18, 0.02]]));
        inReg(g, 'leg', (w, h) => folds(w, h, [[0.08, 0.95, 40, 0.15, 0.03], [0.6, 0.85, 14, 0.12, 0.02]]));
        g.filter = 'none';
        inReg(g, 'glove', (w, h) => { g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3; g.strokeRect(w * 0.04, h * 0.2, w * 0.92, h * 0.44); });
      });
      const texOf = (c, srgb) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
      const riderMat = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide, map: texOf(colC, true), bumpMap: texOf(bmpC, false), bumpScale: 1.1 }), 'r');

      // ---- Bausteine: Schlauch aus Ringen (Loft) und starre Körper ----
      const linC = new Map(), lin = h => { if (!linC.has(h)) { const c = new THREE.Color(h); linC.set(h, [c.r, c.g, c.b]); } return linC.get(h); };
      const pw = (v, e) => Math.sign(v) * Math.pow(Math.abs(v), e);
      const ringY = (y, cx, rx, rz, e = 1, cz = 0) => ({ c: [cx, y, cz], f: a => [cx + rx * pw(Math.cos(a), e), y, cz + rz * pw(Math.sin(a), e)] });
      const ringX = (x, cy, ry, rz, e = 1, cz = 0) => ({ c: [x, cy, cz], f: a => [x, cy + ry * pw(Math.cos(a), e), cz + rz * pw(Math.sin(a), e)] });
      const vert = (p, n, uv, c, q, w) => {
        G.p.push(p[0], p[1], p[2]); G.n.push(n[0], n[1], n[2]); G.u.push(uv[0], uv[1]); G.c.push(c[0], c[1], c[2]); G.q.push(q[0], q[1], 0, 0);
        const l = w.filter(x => x[1] > 0.001).slice(0, 4), t = l.reduce((s, x) => s + x[1], 0); for (let k = 0; k < 4; k++) { G.si.push(l[k] ? l[k][0] : 0); G.sw.push(l[k] ? l[k][1] / t : 0); }
      };
      const PLAIN = uvR('plain', 0.5, 0.5);
      // rows: Ringe mit {f, c, w (Knochengewichte), col, r, m, t, fp, hard}; reg: Bereich der Bildtafel
      function loft(rows, seg, o = {}) {
        const a0 = o.a0 === undefined ? 0 : o.a0, a1 = o.a1 === undefined ? PI * 2 : o.a1, closed = Math.abs(a1 - a0 - PI * 2) < 1e-6, n = rows.length, P = rows.map(R => Array.from({ length: seg + 1 }, (_, j) => R.f(a0 + (a1 - a0) * j / seg)));
        const same = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6, base = G.p.length / 3, NN = []; let out = 0;
        for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) {
          let ip = i, im = i; const jp = j < seg ? j + 1 : closed ? 1 : seg, jm = j > 0 ? j - 1 : closed ? seg - 1 : 0;
          while (ip < n - 1 && !rows[ip + 1].hard) { ip++; if (!same(P[ip][j], P[i][j])) break; } while (im > 0 && !rows[im].hard) { im--; if (!same(P[im][j], P[i][j])) break; }
          const a = P[i][jp], b = P[i][jm], c = P[ip][j], d = P[im][j], u = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], v = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
          let x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...x);
          if (l < 1e-9) { x = null; } else { x = x.map(q => q / l); const k = rows[i].c; out += x[0] * (P[i][j][0] - k[0]) + x[1] * (P[i][j][1] - k[1]) + x[2] * (P[i][j][2] - k[2]); }
          NN.push(x);
        }
        const sg = out < 0 ? -1 : 1;
        for (let i = 0; i < n; i++) for (let j = 0; j <= seg; j++) {
          const R = rows[i], a = a0 + (a1 - a0) * j / seg; let x = NN[i * (seg + 1) + j];
          if (!x) { const q = rows[i > n / 2 ? Math.max(0, i - 1) : Math.min(n - 1, i + 1)].c, d = [P[i][j][0] - q[0], P[i][j][1] - q[1], P[i][j][2] - q[2]], l = Math.hypot(...d) || 1; x = d.map(k => k / l); } else x = x.map(k => k * sg);
          const col = typeof R.col === 'function' ? R.col(a, P[i][j]) : R.col, uv = R.uv ? R.uv(a, P[i][j], x) : R.t !== undefined ? uvR(o.reg, o.flip ? 1 - a / (2 * PI) : a / (2 * PI), R.t) : PLAIN;
          vert(P[i][j], x, uv, R.t !== undefined && !R.col ? [1, 1, 1] : lin(col), [R.r === undefined ? 0.85 : R.r, R.m || 0], typeof R.w === 'function' ? R.w(P[i][j]) : R.w);
        }
        for (let i = 0; i < n - 1; i++) {
          if (rows[i].gap) continue; const dst = rows[i].fp && rows[i + 1].fp ? G.fp : G.body;
          for (let j = 0; j < seg; j++) { const a = base + i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1, t = sg > 0 ? [a, b, c, b, d, c] : [a, c, b, b, c, d]; dst.push(...t); if (!o.noShadow) G.sh.push(...t); }
        }
      }
      const solid = (g, mx, w, col, r, m, fpv) => {
        g.applyMatrix4(mx); const p = g.attributes.position, n = g.attributes.normal, base = G.p.length / 3, c = lin(col); if (mx.determinant() < 0) throw new Error('gespiegelt');
        for (let i = 0; i < p.count; i++) vert([p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], PLAIN, c, [r, m || 0], w); const I = g.index; for (let i = 0; i < I.count; i++) (fpv ? G.fp : G.body).push(base + I.getX(i));
      };
      const at = (x, y, z, rx = 0, ry = 0, rz = 0) => M4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z);
      // Gewichte entlang eines Glieds mit Zwischenknochen im Gelenk (hält das Volumen beim Beugen)
      const joint = (y, y0, w, a, h, b) => { const t = clamp((y - y0) / w, -1, 1); if (t < 0) { const k = ss(-1, 0, t); return [[a, 1 - k], [h, k]]; } const k = ss(0, 1, t); return [[h, 1 - k], [b, k]]; };

      // ---- Rumpf: Becken mit Hose, Trikot, Hals ----
      {
        const wT = y => y < SPINE1 ? joint(y, SPINE1 - 0.05, 0.07, B.pel, B.mid, B.mid) : y < SPINE2 + 0.08 ? joint(y, SPINE2, 0.08, B.mid, B.che, B.che) : y < 0.5 ? [[B.che, 1]] : [[B.che, 1 - ss(0.5, 0.58, y)], [B.nck, ss(0.5, 0.58, y)]];
        const R = (y, cx, rx, rz, e, o) => Object.assign(ringY(y, cx, rx, rz, e), { w: wT(y), fp: y < 0.2 }, o), pt = { col: 0x121316, r: 0.8 };
        loft([[-0.098, 0, 0.001, 0.001], [-0.094, 0, 0.055, 0.075], [-0.075, 0, 0.09, 0.128], [-0.045, -0.004, 0.112, 0.155], [0, -0.008, 0.121, 0.166], [0.05, -0.006, 0.118, 0.163], [0.1, 0, 0.108, 0.15]].map(q => R(...q, 0.92, pt)), 26);
        const J = [[0.062, -0.004, 0.112, 0.158], [0.058, -0.004, 0.123, 0.17], [0.07, -0.004, 0.126, 0.172], [0.11, -0.001, 0.12, 0.163], [0.16, 0.002, 0.117, 0.157], [0.21, 0.003, 0.118, 0.158], [0.26, 0.002, 0.122, 0.163], [0.31, 0, 0.127, 0.17], [0.36, -0.002, 0.128, 0.175], [0.4, -0.004, 0.123, 0.174], [0.435, -0.005, 0.112, 0.162], [0.465, -0.003, 0.097, 0.134], [0.488, 0.002, 0.082, 0.1], [0.508, 0.008, 0.069, 0.076], [0.525, 0.014, 0.062, 0.064], [0.545, 0.02, 0.059, 0.059]];
        loft(J.map(q => R(...q, 0.9, { t: (0.6 - q[0]) / 0.545, r: 0.86 })), 34, { reg: 'torso', flip: true });
        loft([[0.53, 0.016, 0.052, 0.052], [0.57, 0.028, 0.053, 0.053], [0.62, 0.04, 0.055, 0.055]].map(q => R(...q, 1, { col: 0x101113, r: 0.9 })), 18);
        loft([[0.196, 0.003, 0.114, 0.154], [0.222, 0.003, 0.1, 0.135], [0.242, 0.003, 0.07, 0.095], [0.25, 0.003, 0.001, 0.001]].map(q => R(...q, 0.9, { col: 0x1a1b1e, r: 0.9, fp: true })), 26, { noShadow: true });      // Deckel: in der Ego-Sicht ist der Oberkörper ausgeblendet
        [1, -1].forEach(s => {     // Schulterblatt / Kapuzenmuskel: füllt den Übergang zum Ärmel
          const g = new THREE.SphereGeometry(1, 16, 12); g.scale(0.07, 0.056, 0.092); solid(g, at(-0.004, SHY + 0.012, s * 0.118, 0, 0, 0).multiply(at(0, 0, 0, s * 0.32)), [[B.che, 1]], 0x1a1b1e, 0.86, 0, true);
        });
      }
      // ---- Helm mit Schirm und Brille ----
      {
        const w = [[B.hed, 1]], HX = 0.018, HY = 0.152, blk = 0x0b0b0d;
        const shell = (y, Rf, Rb, Rz, port, o) => Object.assign({ c: [HX, HY + y, 0], f: a => { const c = Math.cos(a), s = Math.sin(a), aa = Math.abs(wrap(a)), k = port ? ss(1.2, 1.04, aa) : 0; let x = c > 0 ? c * mix(Rf, port || 0, k) : c * Rb, z = s * Rz; if (k > 0) z *= 1 - 0.06 * k; return [HX + x, HY + y, z]; }, w, col: blk, r: 0.16, fp: false }, o);
        loft([shell(-0.112, 0.105, 0.085, 0.078, 0, { col: 0x08080a, r: 0.9 }), shell(-0.128, 0.142, 0.098, 0.094, 0, { col: 0x101012, r: 0.6 }), shell(-0.118, 0.17, 0.118, 0.106), shell(-0.095, 0.187, 0.132, 0.115), shell(-0.07, 0.19, 0.139, 0.12), shell(-0.05, 0.182, 0.143, 0.1235), shell(-0.037, 0.171, 0.1445, 0.125), shell(-0.0345, 0.166, 0.1445, 0.125),
          shell(-0.032, 0.15, 0.1445, 0.125, 0.112, { hard: 1 }), shell(0, 0.147, 0.1455, 0.126, 0.119), shell(0.044, 0.146, 0.143, 0.1235, 0.114), shell(0.048, 0.146, 0.143, 0.1235, 0, { hard: 1 }), shell(0.066, 0.142, 0.138, 0.119), shell(0.088, 0.128, 0.124, 0.107), shell(0.108, 0.105, 0.102, 0.087), shell(0.122, 0.074, 0.073, 0.062), shell(0.131, 0.038, 0.038, 0.032), shell(0.1335, 0.001, 0.001, 0.001)], 48);
        const arc = (y, R, Rz, o) => Object.assign({ c: [HX, HY + y, 0], f: a => [HX + R * Math.cos(a), HY + y, Rz * Math.sin(a)], w, fp: false }, o);
        loft([arc(-0.031, 0.121, 0.121, { col: 0x15161a, r: 0.5 }), arc(-0.022, 0.13, 0.126, { col: 0x15161a, r: 0.5 }), arc(0.034, 0.129, 0.125, { col: 0x15161a, r: 0.5 }), arc(0.043, 0.12, 0.12, { col: 0x15161a, r: 0.5 })], 20, { a0: -1.03, a1: 1.03 });      // Brillenrahmen
        loft([arc(-0.02, 0.1315, 0.127, { col: RD.lens[0], r: 0.06, m: 0.75 }), arc(0.006, 0.1345, 0.128, { col: RD.lens[1], r: 0.05, m: 0.8 }), arc(0.032, 0.131, 0.1265, { col: RD.lens[2], r: 0.06, m: 0.75 })], 20, { a0: -0.86, a1: 0.86 });     // Glas
        loft([arc(-0.014, 0.1475, 0.1272, { col: BLUE, r: 0.55 }), arc(0.004, 0.1482, 0.128, { col: BLUE, r: 0.55 }), arc(0.022, 0.1475, 0.1268, { col: BLUE, r: 0.55 })], 34, { a0: 1.06, a1: 2 * PI - 1.06 });     // Brillenband
        loft([arc(-0.1, 0.1885, 0.1155, { col: 0x050506, r: 0.9 }), arc(-0.08, 0.1915, 0.1195, { col: 0x050506, r: 0.9 }), arc(-0.066, 0.1905, 0.121, { col: 0x050506, r: 0.9 })], 10, { a0: -0.3, a1: 0.3 });     // Lufteinlass am Kinn
        [1, -1].forEach(s => loft([arc(-0.098, 0.1885, 0.1155, { col: WHT, r: 0.25 }), arc(-0.088, 0.1905, 0.1185, { col: WHT, r: 0.25 })], 8, s > 0 ? { a0: 0.42, a1: 1.15 } : { a0: -1.15, a1: -0.42 }));
        // Schirm: gewölbte Platte, vorne schmaler
        const pk = (x, y, t, z, o) => Object.assign({ c: [HX + x, HY + y, 0], f: a => { const zz = z * pw(Math.sin(a), 0.7); return [HX + x - 1.1 * zz * zz * (x > 0.2 ? 3 : 1), HY + y + t * pw(Math.cos(a), 0.7) - 3.6 * zz * zz, zz]; }, w, col: 0x0c0c0e, r: 0.3, fp: false }, o);
        loft([pk(0.035, 0.124, 0.0005, 0.03), pk(0.036, 0.125, 0.006, 0.082), pk(0.09, 0.121, 0.006, 0.09), pk(0.15, 0.115, 0.0055, 0.09), pk(0.205, 0.112, 0.005, 0.083), pk(0.245, 0.112, 0.004, 0.072), pk(0.25, 0.112, 0.0005, 0.03)], 26);
      }
      // ---- Arme, Hände, Beine, Stiefel ----
      [1, -1].forEach(s => {
        const b = side(s);
        const wA = y => joint(y, ARM1, 0.055, b.up, b.elb, b.lo), LA = ARM1 + ARM2;
        const A = [[-0.066, 0, 0.001, 0.001], [-0.063, 0, 0.026, 0.024], [-0.05, 0, 0.049, 0.046], [-0.028, 0, 0.064, 0.059], [0, 0, 0.071, 0.065], [0.03, 0, 0.0715, 0.065], [0.07, 0, 0.067, 0.061], [0.12, 0.001, 0.061, 0.057], [0.17, 0.001, 0.056, 0.053], [0.22, -0.001, 0.052, 0.05], [0.26, -0.005, 0.0515, 0.049], [0.285, -0.009, 0.053, 0.0495], [0.305, -0.01, 0.0535, 0.05], [0.33, -0.007, 0.053, 0.05], [0.37, -0.001, 0.0525, 0.05], [0.42, 0.001, 0.0495, 0.0475], [0.47, 0.001, 0.0452, 0.0435], [0.515, 0, 0.041, 0.04], [0.54, 0, 0.0398, 0.039], [0.556, 0, 0.0392, 0.0386], [0.558, 0, 0.0375, 0.037], [0.55, 0, 0.0345, 0.034]];
        loft(A.map(q => Object.assign(ringY(...q), { w: wA(q[0]), t: clamp((q[0] + 0.066) / (0.558 + 0.066), 0, 1), r: 0.86, fp: true })), 22, { reg: 'sleeve' });   // auch in der Ego-Sicht bis zur Schulter geschlossen

        // Handschuh: x = zu den Knöcheln, y = Handrücken, z = nach rechts (Seite über s gespiegelt)
        const wrX = -0.1, wH = x => { const k = ss(wrX - 0.018, wrX + 0.022, x); return [[b.cuf, 1 - k], [b.hnd, k]]; };
        const palm = 0x4c4f55, gl = 0xf1f1ec, neo = 0x17181b;
        const H = (x, cy, ry, rz, cz, o) => Object.assign({ c: [x, cy, cz * s], f: a => { const c = Math.cos(a), d = Math.sin(a), zz = pw(d, 0.86); return [x, cy + ry * pw(c, 0.8) - (c > 0 ? 0.0025 * d * d : 0), (cz + rz * zz) * s]; }, w: wH(x), r: 0.62, fp: true, col: (a, p) => p[1] > cy - ry * 0.35 ? gl : palm, uv: (a, p, n) => n[1] > 0.25 && p[1] > cy ? uvR('glove', 0.5 + (p[2] + 0.002 * s) / 0.1, (0.012 - x) / 0.092) : PLAIN }, o);
        loft([H(0.0165, 0.0245, 0.0045, 0.03, -0.002), H(0.0155, 0.0245, 0.009, 0.037, -0.002), H(0.009, 0.0268, 0.0118, 0.0402, -0.002), H(-0.004, 0.0295, 0.0135, 0.0425, -0.002), H(-0.0165, 0.0285, 0.0178, 0.0435, -0.002), H(-0.026, 0.026, 0.0215, 0.0435, -0.0025), H(-0.042, 0.0245, 0.0235, 0.0425, -0.003), H(-0.058, 0.0255, 0.0225, 0.039, -0.004), H(-0.072, 0.0275, 0.0215, 0.0345, -0.005), H(-0.084, 0.029, 0.0212, 0.0312, -0.006),
          H(-0.0842, 0.029, 0.0212, 0.0312, -0.006, { col: neo, r: 0.85, uv: null }), H(-0.0852, 0.0293, 0.024, 0.0335, -0.006, { col: neo, r: 0.85, uv: null }), H(-0.1, 0.03, 0.0245, 0.032, -0.006, { col: neo, r: 0.85, uv: null }), H(-0.118, 0.03, 0.0258, 0.0318, -0.006, { col: neo, r: 0.85, uv: null }), H(-0.135, 0.03, 0.0278, 0.0318, -0.004, { col: neo, r: 0.85, uv: null }), H(-0.165, 0.03, 0.0285, 0.0305, -0.002, { col: neo, r: 0.85, uv: null })], 28);
        // Klettriegel in Blau
        const T = (x, o) => Object.assign({ c: [x, 0.03, -0.006 * s], f: a => [x, 0.03 + 0.0272 * Math.cos(a), (-0.006 + 0.0348 * Math.sin(a)) * s], w: wH(x), col: BLUE, r: 0.5, fp: true }, o);
        loft([T(-0.0895), T(-0.09), T(-0.108), T(-0.1085)], 16, { a0: -1.35, a1: 1.05 });
        // Knöchelschutz: vier flache Polster
        FZ.forEach((z, i) => { const g = new THREE.SphereGeometry(1, 12, 8); g.scale(0.0125, 0.0058, 0.0086); solid(g, at(0.0035, 0.0408 - (i === 3 ? 0.003 : 0), (z * 1.02) * s, 0, 0, -0.32), [[b.hnd, 1]], 0x1a1b1e, 0.5, 0, true); });
        // Daumenballen
        { const g = new THREE.SphereGeometry(1, 14, 10); g.scale(0.03, 0.016, 0.0165); solid(g, at(-0.042, 0.006, -0.032 * s, 0, -0.35 * s, -0.42), [[b.hnd, 1]], palm, 0.92, 0, true); }

        // Finger: durchgehender Schlauch über drei Knochen, Rücken weiss, Innenseite dunkel
        const finger = (len, r0, bones, o) => {
          const cum = [0]; len.forEach(l => cum.push(cum[cum.length - 1] + l)); const Lf = cum[cum.length - 1], xs = [];
          xs.push([-0.004, 0.95]); for (let k = 0; k < len.length; k++) { if (k > 0) xs.push([cum[k] - 0.0065, 0.97], [cum[k], 1.03], [cum[k] + 0.0065, 0.97]); xs.push([cum[k] + len[k] * 0.5, 0.985]); }
          xs.push([Lf - 0.004, 0.95], [Lf + r0 * 0.45, 0.8], [Lf + r0 * 0.8, 0.5], [Lf + r0 * 0.93, 0.02]);
          const wF = x => { for (let k = 1; k < len.length; k++) if (Math.abs(x - cum[k]) < 0.0085) { const q = ss(-0.0085, 0.0085, x - cum[k]); return [[bones + k - 1, 1 - q], [bones + k, q]]; } let k = 0; while (k < len.length - 1 && x > cum[k + 1]) k++; return [[bones + k, 1]]; };
          loft(xs.map(([x, k]) => { const r = r0 * k * (1 - 0.13 * clamp(x / Lf, 0, 1)); return Object.assign(ringX(x, 0, r, r), { w: wF(x), r: 0.62, fp: true, col: (a, p) => Math.cos(a) > -0.3 ? (o.pad && x > cum[1] + 0.007 && x < cum[2] - 0.007 && Math.cos(a) > 0.55 ? 0x1a1b1e : gl) : palm }); }), 14, { noShadow: true });
        };
        FL.forEach((l, i) => finger(l, FR[i], b.fin + i * 3, { pad: true }));
        finger([0.036, 0.03], 0.0118, b.th1, {});

        // ---- Bein ----
        const wL = y => joint(y, LEG1, 0.075, b.thi, b.kne, b.shi);
        const L = [[-0.088, 0, 0.001, 0.001], [-0.083, 0, 0.035, 0.034], [-0.066, 0, 0.064, 0.062], [-0.038, 0, 0.086, 0.081], [0, 0, 0.097, 0.09], [0.06, 0.002, 0.097, 0.089], [0.13, 0.003, 0.091, 0.083], [0.21, 0.002, 0.083, 0.076], [0.29, 0, 0.075, 0.069], [0.35, -0.003, 0.0695, 0.0655], [0.395, -0.008, 0.0685, 0.064], [0.425, -0.013, 0.0695, 0.0635], [0.45, -0.014, 0.0695, 0.063], [0.475, -0.01, 0.067, 0.0625], [0.51, -0.003, 0.0635, 0.061], [0.55, 0.003, 0.0625, 0.0585], [0.6, 0.005, 0.058, 0.054], [0.66, 0.004, 0.05, 0.047]];
        loft(L.map(q => Object.assign(ringY(...q), { w: wL(q[0]), t: (q[0] + 0.088) / 0.748, r: 0.8, fp: true })), 22, { reg: 'leg' });

        // ---- Stiefel: x = Zehen, y = oben, Ursprung im Knöchel ----
        const wS = y => { const k = ss(0.0, 0.085, y); return [[b.foo, 1 - k], [b.shf, k]]; }, wh = 0xeeeeea, bk = 0x17181a, gy = 0x55585e;
        const Y = (y, cx, rx, rz, o) => Object.assign(ringY(y, cx, rx, rz, 0.92), { w: wS(y), col: wh, r: 0.4, fp: true }, o);
        loft([Y(-0.05, -0.012, 0.05, 0.043), Y(-0.02, -0.01, 0.056, 0.046), Y(0.015, -0.006, 0.0575, 0.0475), Y(0.045, -0.006, 0.0565, 0.048, { col: bk, r: 0.7 }), Y(0.055, -0.007, 0.0555, 0.0485, { col: bk, r: 0.7 }), Y(0.0555, -0.007, 0.0565, 0.0495), Y(0.09, -0.01, 0.0585, 0.0515), Y(0.14, -0.012, 0.0625, 0.0555), Y(0.19, -0.013, 0.0665, 0.059), Y(0.24, -0.012, 0.0695, 0.0615), Y(0.285, -0.009, 0.0715, 0.0635), Y(0.2852, -0.009, 0.0725, 0.0645, { col: bk, r: 0.75 }), Y(0.31, -0.007, 0.074, 0.066, { col: bk, r: 0.75 }), Y(0.316, -0.007, 0.071, 0.063, { col: bk, r: 0.75 }), Y(0.3, -0.007, 0.064, 0.056, { col: bk, r: 0.9 })], 26);
        // Schienbeinplatte vorne, Hitzeschutz innen
        const sh = (y, d, o) => { const k = y < 0.12 ? 0.0605 + (y - 0.09) * 0.08 : 0.0625 + (y - 0.14) * 0.075; return Object.assign({ c: [-0.011, y, 0], f: a => [-0.011 + (k + d) * Math.cos(a), y, (k - 0.007 + d) * Math.sin(a)], w: wS(y), r: 0.35, fp: true, col: wh }, o); };
        loft([sh(0.078, 0.0005, { col: gy }), sh(0.082, 0.0055, { col: gy }), sh(0.13, 0.007), sh(0.2, 0.007), sh(0.262, 0.006), sh(0.268, 0.0005)], 12, { a0: -0.95, a1: 0.95, noShadow: true });
        loft([sh(0.06, 0.001, { col: gy, r: 0.9 }), sh(0.066, 0.0032, { col: gy, r: 0.9 }), sh(0.24, 0.003, { col: gy, r: 0.9 }), sh(0.246, 0.0005, { col: gy, r: 0.9 })], 10, { a0: -s * PI / 2 - 0.62, a1: -s * PI / 2 + 0.62, noShadow: true });
        // Schnallen und Riemen aussen
        [0.075, 0.135, 0.195, 0.25].forEach(y => { loft([sh(y - 0.0045, 0.0076, { col: 0x3a3d43, r: 0.6 }), sh(y + 0.0045, 0.0076, { col: 0x3a3d43, r: 0.6 })], 12, { a0: s > 0 ? 0.35 : PI + 0.75, a1: s > 0 ? PI - 0.75 : 2 * PI - 0.35, noShadow: true }); const g = new THREE.BoxGeometry(0.03, 0.017, 0.007); solid(g, at(0.006, y, (0.0675 + (y - 0.075) * 0.075) * s, 0, 0.12 * s, 0), wS(y), 0xb8bec6, 0.28, 0.9, true); });
        // Fuss: unten flach, vorne runder, graue Zehenkappe
        const Ft = (x, top, rz, o) => { const bot = -0.09, cy = (top + bot) / 2, ry = (top - bot) / 2; return Object.assign({ c: [x, cy, 0], f: a => { const c = Math.cos(a), d = Math.sin(a); return [x, c > 0 ? cy + ry * pw(c, 0.8) : cy + ry * pw(c, 0.45), rz * pw(d, c > 0 ? 0.8 : 0.5)]; }, w: [[b.foo, 1]], col: wh, r: 0.4, fp: true }, o); };
        loft([Ft(-0.0845, -0.03, 0.002), Ft(-0.083, -0.02, 0.02), Ft(-0.075, 0.0, 0.035), Ft(-0.055, 0.02, 0.0435), Ft(-0.02, 0.034, 0.047), Ft(0.02, 0.036, 0.047), Ft(0.05, 0.02, 0.046), Ft(0.08, -0.002, 0.0465), Ft(0.11, -0.018, 0.049), Ft(0.14, -0.028, 0.0505), Ft(0.1405, -0.0265, 0.052, { col: gy, r: 0.55 }), Ft(0.17, -0.034, 0.0505, { col: gy, r: 0.55 }), Ft(0.195, -0.043, 0.044, { col: gy, r: 0.55 }), Ft(0.21, -0.054, 0.033, { col: gy, r: 0.55 }), Ft(0.2175, -0.07, 0.016, { col: gy, r: 0.55 }), Ft(0.219, -0.08, 0.002, { col: gy, r: 0.55 })], 22);
        const So = (x, rz, y0 = -SOLE) => Object.assign(ringX(x, (y0 - 0.084) / 2, (-0.084 - y0) / 2, rz, 0.4), { w: [[b.foo, 1]], col: bk, r: 0.85, fp: true });
        loft([So(-0.09, 0.002), So(-0.0895, 0.028), So(-0.078, 0.04), So(-0.03, 0.049), So(0.02, 0.0485, -0.098), So(0.04, 0.0475, -0.098), So(0.07, 0.05), So(0.12, 0.0535), So(0.165, 0.052), So(0.2, 0.041), So(0.219, 0.022), So(0.223, 0.002)], 16);
      });

      // ---- Meshes: Fahrer und gemeinsamer Schatten, ein Skelett im Raum des Rahmens ----
      const skel = new THREE.Skeleton(Array.from({ length: NB }, () => new THREE.Bone())); skel.computeBoneTexture(); skel.update = () => {};      // Matrizen werden unten direkt geschrieben (nah am Ursprung, dadurch kein Zittern weit weg vom Start)
      const skinned = (g, m) => { const o = new THREE.SkinnedMesh(g, m); o.bindMode = 'detached'; o.bind(skel, M4()); o.frustumCulled = false; return o; };
      const gR = new THREE.BufferGeometry(), nFP = G.fp.length;
      gR.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); gR.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3)); gR.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); gR.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3)); gR.setAttribute('aPbr', new THREE.Float32BufferAttribute(G.q, 4)); gR.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(G.si, 4)); gR.setAttribute('skinWeight', new THREE.Float32BufferAttribute(G.sw, 4)); gR.setIndex(G.fp.concat(G.body));
      const rider = skinned(gR, riderMat); rider.receiveShadow = true; chassis.add(rider);
      {
        const n0 = proxy.p.length / 3, si = new Uint16Array((n0 + G.p.length / 3) * 4), sw = new Float32Array(si.length); proxy.b.forEach((b, i) => { si[i * 4] = b; sw[i * 4] = 1; }); si.set(G.si, n0 * 4); sw.set(G.sw, n0 * 4);
        const g = new THREE.BufferGeometry(), P = new Float32Array(n0 * 3 + G.p.length); P.set(proxy.p); P.set(G.p, n0 * 3); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
        const I = new Uint32Array(proxy.i.length + G.sh.length); I.set(proxy.i); I.set(G.sh.map(i => i + n0), proxy.i.length); g.setIndex(new THREE.BufferAttribute(I, 1));
        const m = skinned(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false, depthWrite: false })); m.castShadow = true; m.name = 'Schatten';
        m.onBeforeRender = () => { g.setDrawRange(0, -1); };                // im Hauptbild wird nichts gezeichnet …
        m.onBeforeShadow = () => { g.setDrawRange(0, Infinity); };          // … nur in der Schattenkarte
        m.onAfterRender = () => { g.setDrawRange(0, Infinity); };
        chassis.add(m);
      }

      // =================================================================
      // FAHRER: Bewegung
      // =================================================================
      const headG = new THREE.Group(); chassis.add(headG);                 // Aufhängung der Helmkamera: weich, folgt dem Kopf nur zum Teil
      const eye = new THREE.Object3D(); headG.add(eye); eye.position.set(-0.2, 0.05, 0);
      const HEAD0 = V(...(bike.head || [0.6, 1.606, 0]));

      // Griffe: Koordinatensystem je Hand (x = vorne, y = oben, z = nach rechts entlang des Griffs)
      const hands = {};
      [1, -1].forEach(s => {
        const c0 = barPt(0.3 * s), c1 = barPt(0.43 * s), cm = barPt(0.366 * s), zA = V(c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]).normalize().multiplyScalar(s), yA = V(0, 1, 0).addScaledVector(zA, -zA.y).normalize(), xA = V(0, 0, 0).crossVectors(yA, zA).normalize();
        const frame = M4().makeBasis(xA, yA, zA).setPosition(cm[0], cm[1], cm[2]);
        hands[s > 0 ? 'R' : 'L'] = { s, frame, inv: frame.clone().invert(), m: M4(), twist: 0, cover: 1, pull: 0, c2: 0, p2: 0, w: V(0, 0, 0), sh: V(0, 0, 0), el: V(0, 0, 0) };
      });

      const LIE = geo.lie || bike.lie || [[0.92, 1.22, 0.45], [0.44, 0.36, 0.26], [0, 0.03, 0.05], [1.48, 0.03, 0.04], [-0.42, 0.86, 0.08], [0, 0.65, 0.04]];      // Auflagepunkte im Sturz
      const spr = (x = 0) => ({ x, v: 0 });
      const st = { ok: false, src: null, t: 0, steer: 0, x: 0, z: 0, vy: 0, phi: 0, th: 0, yaw: 0, gear: 0, crashed: false, ax: 0, axS: 0, ay: 0, dphi: 0, dth: 0, dpsi: 0, psi: 0, air: 0, whe: 0, sto: 0, idle0: 1, idle: 1, cor: 0, brk: 0, gas: 0, wr: 0, bf: 0, lie: 0, shiftT: 9, shiftD: 1, rb: 0, bh: 0, upR: 0, upL: 0, out: [[0.4, 0.4], [0.4, -0.4]] };
      const q = { px: spr(0.445), py: spr(1.04), pz: spr(), pr: spr(), tl: spr(0.34), tr: spr(), ty: spr(), hy: spr(), hp: spr(), hr: spr(), eR: spr(0.45), eL: spr(0.45), gR: spr(), gL: spr(), cx: spr(), cy: spr(), cz: spr() };
      const ST = geo.seat || bike.seat, seatY = ST ? x => { if (x <= ST[0][0]) return ST[0][1]; for (let i = 1; i < ST.length; i++) if (x <= ST[i][0]) { const a = ST[i - 1], b = ST[i]; return a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); } return ST[ST.length - 1][1]; } : x => x < 0.3 ? 0.938 + (0.3 - x) * 0.05 : x < 0.462 ? 0.938 : x < 0.63 ? 0.939 + (x - 0.462) * 0.137 : 0.962 + (x - 0.63) * 0.19;

      const Ls = Math.hypot(PIV[0], PIV[1] - RY), a00 = Math.atan2(RY - PIV[1], -PIV[0]), a0 = a00 < 0 ? a00 + 2 * PI : a00;
      const bm = skel.boneMatrices, setB = (i, m) => m.toArray(bm, i * 16);
      const mP = M4(), mM = M4(), mC = M4(), mH = M4(), mS = M4(), mF = M4(), mT = M4(), mA = M4(), iW = M4(), eu = new THREE.Euler(), v1 = V(0, 0, 0), v2 = V(0, 0, 0), v3 = V(0, 0, 0), X = V(0, 0, 0), Y = V(0, 0, 0), Z = V(0, 0, 0), Yu = V(0, 0, 0), Yl = V(0, 0, 0), nrm = V(0, 0, 0), dir = V(0, 0, 0), push = V(0, 0, 0), qA = new THREE.Quaternion(), qB = new THREE.Quaternion();
      const T = (m, x, y, z) => { const e = m.elements; e[12] += e[0] * x + e[4] * y + e[8] * z; e[13] += e[1] * x + e[5] * y + e[9] * z; e[14] += e[2] * x + e[6] * y + e[10] * z; return m; };
      // Rahmen aus Längsrichtung Y und Scharnierachse n; Ursprung o, danach um -y entlang des Glieds verschoben
      const frameY = (o, y, n, back) => { Z.copy(n).addScaledVector(y, -n.dot(y)).normalize(); X.crossVectors(y, Z); mT.makeBasis(X, y, Z).setPosition(o); return T(mT, 0, -back, 0); };
      // 2-Gelenk-IK: setzt Gelenk k zwischen a und c (Länge l1, l2), Richtung pole; nrm = Scharnierachse; c wird gekürzt, falls zu weit
      const ik2 = (a, c, l1, l2, pole, k) => {
        dir.subVectors(c, a); let d = dir.length(); dir.multiplyScalar(1 / d); const mx = (l1 + l2) * 0.9985; if (d > mx) { d = mx; c.copy(a).addScaledVector(dir, d); } d = Math.max(d, Math.abs(l1 - l2) + 0.02);
        const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); nrm.crossVectors(dir, pole).normalize();
        v3.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize(); k.copy(a).addScaledVector(dir, x).addScaledVector(v3, h);
      };
      const limb = (a, k, c, l1, bu, bh, bl) => {
        Yu.subVectors(k, a).normalize(); Yl.subVectors(c, k).normalize(); setB(bu, frameY(a, Yu, nrm, 0)); Y.addVectors(Yu, Yl).normalize(); setB(bh, frameY(k, Y, nrm, l1)); setB(bl, frameY(k, Yl, nrm, l1));
      };

      // ---------- Finger: um den Griff gelegt oder mit zwei Gliedern am Hebel ----------
      const pc = [[0, 0], [0, 0], [0, 0], [0, 0]], pl = [[0, 0], [0, 0], [0, 0], [0, 0]], fZ = V(0, 0, 1);
      const segBone = (i, hm, ax, ay, dx, dy, z, cum) => { const e = mF.elements; e[0] = dx; e[1] = dy; e[2] = 0; e[3] = 0; e[4] = -dy; e[5] = dx; e[6] = 0; e[7] = 0; e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0; e[12] = ax - dx * cum; e[13] = ay - dy * cum; e[14] = z; e[15] = 1; setB(i, mT.multiplyMatrices(hm, mF)); };
      function poseFingers(h, b) {
        const s = h.s, ang = -s * 0.32 * h.pull, ct = Math.cos(h.twist), sn = Math.sin(h.twist), px = LV[0], pz = LV[2] * s;
        for (let i = 0; i < 4; i++) {
          const l = FL[i], r = FR[i], z = FZ[i] * s, R = R_GRIP + r * 0.97; let a = 74 * PI / 180; pc[0][0] = R * Math.cos(a); pc[0][1] = R * Math.sin(a);
          for (let k = 0; k < 3; k++) { a -= 2 * Math.asin(Math.min(0.99, l[k] / (2 * R))); pc[k + 1][0] = R * Math.cos(a); pc[k + 1][1] = R * Math.sin(a); }
          const lb = i === 0 ? h.c2 : 0, cov = Math.max(i < 2 ? h.cover : 0, lb); let P = pc;
          if (cov > 0.001) {
            v1.set(0, 0, z).applyMatrix4(h.frame); const lz = v1.z - pz, lx = 0.02; v1.set(px + lx * Math.cos(ang) + lz * Math.sin(ang), LV[1] - 0.009, pz - lx * Math.sin(ang) + lz * Math.cos(ang));
            if (lb > 0) { v2.set(0, 0, z).applyMatrix4(h.frame); const a2 = 0.3 * h.p2, l2 = v2.z - LHB[2], x2 = -0.006; v1.lerp(v2.set(LHB[0] + x2 * Math.cos(a2) + l2 * Math.sin(a2), LHB[1] + 0.003, LHB[2] - x2 * Math.sin(a2) + l2 * Math.cos(a2)), lb); }      // Zeigefinger am Hebel der Left-Hand Brake
            v1.applyMatrix4(h.inv);
            const lxh = v1.x * ct + v1.y * sn, lyh = -v1.x * sn + v1.y * ct, K = pl[0]; K[0] = 0.006; K[1] = R; pc[0][0] = mix(pc[0][0], K[0], cov);
            const tx = lxh + 0.012, ty = lyh + 0.009, d = Math.min(Math.hypot(tx - K[0], ty - K[1]), l[0] + l[1] - 1e-4), a1 = Math.atan2(ty - K[1], tx - K[0]) + Math.acos(clamp((l[0] * l[0] + d * d - l[1] * l[1]) / (2 * l[0] * d), -1, 1));
            pl[1][0] = K[0] + Math.cos(a1) * l[0]; pl[1][1] = K[1] + Math.sin(a1) * l[0]; const a2 = Math.atan2(ty - pl[1][1], tx - pl[1][0]); pl[2][0] = pl[1][0] + Math.cos(a2) * l[1]; pl[2][1] = pl[1][1] + Math.sin(a2) * l[1]; const a3 = a2 - mix(0.75 + 0.5 * h.pull, 0.35 + 0.4 * h.p2, lb); pl[3][0] = pl[2][0] + Math.cos(a3) * l[2]; pl[3][1] = pl[2][1] + Math.sin(a3) * l[2];
            for (let k = 0; k < 4; k++) { pl[k][0] = mix(pc[k][0], pl[k][0], cov); pl[k][1] = mix(pc[k][1], pl[k][1], cov); } P = pl;
          }
          let ax = P[0][0], ay = P[0][1], cum = 0; for (let k = 0; k < 3; k++) { let dx = P[k + 1][0] - ax, dy = P[k + 1][1] - ay; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; segBone(b.fin + i * 3 + k, h.m, ax, ay, dx, dy, z, cum); ax += dx * l[k]; ay += dy * l[k]; cum += l[k]; }
        }
        // Daumen von hinten unter den Griff
        const th = (i, x0, y0, z0, x1, y1, z1, cum) => { X.set(x1 - x0, y1 - y0, (z1 - z0) * s).normalize(); Y.set(0.2, -1, -0.4 * s); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X); mF.makeBasis(X, Y, Z).setPosition(x0, y0, z0 * s); T(mF, -cum, 0, 0); setB(i, mT.multiplyMatrices(h.m, mF)); };
        th(b.th1, -0.031, -0.003, -0.041, -0.0035, -0.0265, -0.0405, 0); th(b.th2, -0.0035, -0.0265, -0.0405, 0.0235, -0.0175, -0.034, 0.036);
      }

      // ---------- Aktualisierung pro Bild ----------
      let fpMode = false;
      function update(ph, dt) {
        const S = ph.S, cg = ph.cg;
        // ===== Lage des Motorrads =====
        // Reifen sind rund: in Schräglage rollt das Rad auf der Flanke, die Achse liegt höher als bei einer Scheibe (hinten breiter als vorne)
        // Sturz: die Physik führt gR/gF nicht mehr nach, die Bodenhöhe steckt dann in S.y (Schwerpunkt 0,32 m darüber)
        const kc = S.crashed ? 1 - Math.exp(-7 * (S.crashT || 0)) : 0, hgR = mix(S.gR, S.y - 0.32, kc), hgF = mix(S.gF, S.y - 0.32, kc), roll = S.crashed ? clamp(S.phi, -1.2, 1.2) : S.phi;
        const gy = (hgR + hgF) * 0.5, cph = Math.cos(Math.min(1.05, Math.abs(S.phi))), crR = 0.1 * (1 - cph), crF = 0.066 * (1 - cph);
        outer.position.set(S.x, gy + mix(crR, crF, 0.43), S.z);
        outer.rotation.set(roll, S.psi - S.beta, 0);
        lift.position.y = S.y - gy;
        pitch.rotation.z = S.th - (crR - crF) / (1.48 * cph);
        cgOff.position.set(-cg[0], -cg[1], 0);
        if (S.crashed) {     // liegt auf Lenkerende, Raste, Rädern oder Heck, nichts davon im Asphalt
          outer.updateMatrixWorld(true); const e = chassis.matrixWorld.elements; let lo = 9; for (const [x, y, z] of LIE) lo = Math.min(lo, e[1] * x + e[5] * y - Math.abs(e[9] * z) + e[13] - mix(hgR, hgF, clamp(x / 1.48, 0, 1)));
          st.lie += (Math.max(0, -lo) - st.lie) * (1 - Math.exp(-dt * 22)); outer.position.y += st.lie;
        } else st.lie = 0;

        // ===== Zeit und Sprünge =====
        // In Clips läuft die Zeit langsamer als dt. Der gefahrene Weg verrät die wahre Zeit, der Körper bewegt sich dann mit.
        const av = Math.abs(S.v), dist = Math.hypot(S.x - st.x, S.z - st.z), yaw = S.psi - S.beta;
        const snap = !st.ok || st.src !== ph || dist > av * Math.max(dt, 1 / 60) * 2.5 + 1 || Math.abs(S.th - st.th) > 0.6 || Math.abs(S.phi - st.phi) > 0.8 || Math.abs(wrap(yaw - st.yaw)) > 0.9 || (st.crashed && !S.crashed);
        const t = snap ? 0 : av > 2 ? clamp(dist / av, 0, dt * 1.25) : clamp(dt, 0, 0.1), lp = k => snap ? 1 : 1 - Math.exp(-t * k);
        const dth = snap ? 0 : S.th - st.th, dphi = snap ? 0 : S.phi - st.phi, dyaw = snap ? 0 : wrap(yaw - st.yaw), dpsi = snap ? 0 : wrap(S.psi - st.psi);
        st.t += snap ? 0 : t; const tm = st.t;
        if (snap) { st.ax = st.axS = 0; st.ay = st.dpsi = 0; st.shiftT = 9; st.gear = S.gear; st.steer = S.steerVis; st.wr = 0; }
        else if (t > 1e-4) {
          st.ax += (clamp(S.ax || 0, -14, 14) - st.ax) * lp(16); st.axS += (st.ax - st.axS) * lp(2.6);
          st.ay += (clamp((S.vy - st.vy) / t, -14, 55) - st.ay) * lp(26); st.dpsi += (clamp(dpsi / t, -3, 3) - st.dpsi) * lp(7);
        }
        st.ok = true; st.src = ph; st.x = S.x; st.z = S.z; st.vy = S.vy || 0; st.th = S.th; st.phi = S.phi; st.yaw = yaw; st.psi = S.psi; st.crashed = !!S.crashed;

        // ===== Fahrwerk =====
        st.steer += (S.steerVis - st.steer) * (snap ? 1 : Math.min(1, dt * 18));
        steerPivot.quaternion.setFromAxisAngle(axis, -st.steer);
        const fk = Math.max(-0.2, Math.min(0.27, S.cFv / cT));             // Gabel: vertikale Einfederung -> entlang der Gabelachse
        lower.position.set(axis.x * fk, axis.y * fk, 0);
        swPivot.rotation.z = PI - Math.asin(clamp(((RY - PIV[1]) + S.cRv) / Ls, -0.99, 0.99)) - a0;
        shockPivot.scale.set(1, 1 - Math.max(-0.08, S.cRv) * 0.33 / 0.43, 1);
        if (pF) pF.rotation.z = -S.aF; if (pR) pR.rotation.z = -S.aR; if (pP) pP.rotation.z = -S.aR * TEETH[1] / TEETH[0];
        if (chainUpdate) chainUpdate(-S.chain);

        // ===== Was passiert gerade? (alles aus Lage und Beschleunigung, damit es auch in Clips stimmt) =====
        const crash = !!S.crashed, a = S.th - S.gp, inAir = (S.airT || 0) > 0.07 && !crash, body = clamp(S.body || 0, -1, 1);
        const go = (k, target, up, down) => { st[k] += (target - st[k]) * lp(target > st[k] ? up : down); return st[k]; };
        const air = go('air', inAir ? 1 : 0, 7, 3.2), whe = go('whe', inAir || crash ? 0 : ss(0.09, 0.42, a), 9, 6), sto = go('sto', inAir || crash ? 0 : ss(0.05, 0.34, -a), 9, 5);
        const cs = go('cor', crash ? 0 : Math.sign(S.phi) * ss(0.14, 0.72, Math.abs(S.phi)) * (1 - whe), 8, 8), cor = Math.abs(cs), idle = go('idle', go('idle0', !crash && av < (st.idle > 0.5 ? 2.4 : 0.9) && st.shiftT > 0.32 ? 1 : 0, 10, 16), 9, 13);      // zweistufig: der Fuss hebt weich ab
        const brk = go('brk', clamp(-st.ax / 8.5, 0, 1.15) * (1 - air), 10, 5), gas = go('gas', clamp(st.ax / 6.5, 0, 1) * (1 - air), 6, 5), fast = ss(12, 40, av), sd = Math.sign(S.phi) || 1, inner = s => Math.max(0, s * cs), outerS = s => Math.max(0, -s * cs), dr = ss(0.1, 0.42, Math.abs(S.beta)) * (1 - air), mv = ss(1, 8, av);
        const jerk = st.ax - st.axS, sway = Math.sin(tm * 1.7) * 0.6 + Math.sin(tm * 2.9 + 1.3) * 0.4, sway2 = Math.sin(tm * 1.1 + 2) * 0.6 + Math.sin(tm * 2.3) * 0.4, breath = Math.sin(tm * 1.9);
        // Steigt oder sinkt die Front? Live sagt es die Physik (Absicht von Gas und Fuss), in Clips verrät es der Nickwinkel
        if (!snap && t > 1e-4) st.wr += (clamp(S.wHold && Number.isFinite(S.wRate) ? S.wRate : dth / t, -1.8, 1.8) - st.wr) * lp(9);
        const rise = whe * ss(0.08, 1.1, st.wr), sink = whe * ss(0.08, 1.1, -st.wr), over = ss(0.6, 1, a);      // Front kommt / Front geht / jenseits des Kipppunkts
        const BPk = whe * ss(0.35, 0.6, a) * (1 - 0.6 * Math.max(rise, sink));      // nahe am Kipppunkt: feine Korrekturen, wenn sonst nichts passiert

        // ===== Ziele =====
        let px = 0.455 + 0.07 * body - 0.02 * fast + 0.045 * cor + 0.035 * brk - 0.02 * gas; px = mix(px, 0.335 + 0.05 * body - 0.04 * ss(0.7, 1.1, a) - 0.025 * rise * (1 - over) + 0.035 * sink, whe); px = mix(px, 0.42 + 0.06 * body, sto); px = mix(px, 0.37 + 0.07 * body, air);
        const sy = seatY(px) + 0.098; let py = sy + 0.03 * sto + 0.02 * dr * cor; py = mix(py, 1.21 - 0.05 * Math.abs(body), air);
        let pz = -0.062 * cs - 0.05 * idle + BPk * sway * 0.014, pr = -S.phi * 0.2 * cor - 0.13 * idle + BPk * sway2 * 0.03;
        let tl = 0.33 + 0.2 * fast + 0.13 * gas - 0.15 * brk - 0.08 * cor + 0.2 * Math.max(0, body) - 0.1 * Math.max(0, -body) - 0.08 * idle; tl = mix(tl, 0.2 + 0.16 * body + 0.25 * Math.max(0, a - 0.72) - 0.1 * rise * (1 - over) + 0.12 * rise * over + 0.13 * sink, whe); tl = mix(tl, 0.08 + 0.12 * body, sto); tl = mix(tl, 0.84 + 0.14 * body, air);
        let tr = -S.phi * mix(0.3, 0.52, cor) - S.beta * 0.12 * dr + sway * 0.012 * mv + BPk * sway * 0.035, look = clamp(st.dpsi * 0.34 - S.phi * 0.26, -0.6, 0.6) + clamp(S.beta, -0.8, 0.8) * 0.85 + idle * 0.16 * Math.sin(tm * 0.43) * ss(0.2, 0.9, Math.sin(tm * 0.21)); look = clamp(look, -0.85, 0.85);
        let ty = look * 0.3 - st.steer * 0.3 - 0.1 * cs;
        // ===== Posen: Knee Knock (linkes Knie auf dem Sattel, rechter Fuss auf der Bremse) und Stand-Up (beide Füsse auf dem Sattel) =====
        const kn = crash ? 0 : clamp(S.kn || 0, 0, 1), su = crash ? 0 : clamp(S.su || 0, 0, 1), ke = ss(0, 1, kn), se = ss(0, 0.75, su), hi = clamp(a, -0.3, 1.5);
        const footX = 0.215 - 0.1 * ss(0.2, 0.9, hi) - 0.03 * se;
        if (ke > 0) {      // Hüfte über dem hinteren Sattel, das rechte Bein fast gestreckt auf der Raste
          const kx = 0.275 + 0.075 * body - 0.075 * ss(0.15, 0.75, hi) + 0.11 * ss(0.95, 1.45, hi) + 0.035 * sink - 0.02 * rise, dx = 0.53 - kx, ky = 0.505 + Math.sqrt(Math.max(0.2, 0.698 - dx * dx - 0.012)) - 0.05 * air - 0.03 * brk;
          px = mix(px, kx, ke); py = mix(py, ky, ke); pz = mix(pz, 0.018 - 0.04 * cs + BPk * sway * 0.02, ke); pr = mix(pr, 0.15 - S.phi * 0.12 * cor + BPk * sway2 * 0.03, ke);
        }
        if (se > 0) {      // Beine leicht gebeugt; im Wheelie richtet er sich zur Senkrechten hin auf und hängt an langen Armen
          const lg = 0.63 + 0.1 * ss(0.15, 0.7, hi) - 0.12 * air - 0.06 * brk - 0.045 * sink + 0.012 * breath * (1 - air), an_ = 0.5 * hi - 0.02 + 0.1 * body - 0.06 * gas * (1 - whe) + BPk * sway * 0.03;
          px = mix(px, footX + 0.02 + lg * Math.sin(an_), se); py = mix(py, seatY(footX) + 0.108 + lg * Math.cos(an_), se); pz = mix(pz, -0.05 * cs - S.phi * 0.05 + BPk * sway * 0.03 + 0.008 * sway * mv, se); pr = mix(pr, -S.phi * 0.25 + BPk * sway2 * 0.04, se);
        }
        const up = Math.max(ke, se);
        if (up > 0) {      // Oberkörper so weit vor, dass die Hände den Lenker mit fast gestreckten Armen halten
          const X0 = mix(px, q.px.x, 0.7), Y0 = mix(py, q.py.x, 0.7), reach = 0.505 - 0.05 * sink - 0.03 * brk; let L1 = 0.05, d0 = 9;
          for (let i = 0; i < 34; i++) { const l = 0.05 + i * 0.05, d = Math.hypot(X0 + 0.17 * Math.sin(0.6 * l - 0.04) + 0.16 * Math.sin(l) + 0.095 * Math.sin(1.32 * l + 0.05) - HAND[0], Y0 + 0.17 * Math.cos(0.6 * l - 0.04) + 0.16 * Math.cos(l) + 0.095 * Math.cos(1.32 * l + 0.05) - HAND[1]); if (d <= reach || d > d0) { L1 = l - (d <= reach && d0 < 9 ? 0.05 * (reach - d) / Math.max(1e-4, d0 - d) : 0.05); break; } d0 = d; L1 = l; }
          tl = mix(tl, clamp(Math.max(L1, Math.min(hi - 0.1, 1.45)), 0.05, 1.5), up); tr = mix(tr, -S.phi * 0.3 + sway * 0.02 * mv + BPk * sway * 0.05, up);
        }
        if (crash) { px = 0.4; py = 1.06; pz = -sd * 0.12; pr = -sd * 0.25; tl = 0.75; tr = -sd * 0.55; ty = 0; look = 0; }

        // ===== Trägheit: der Körper bleibt zurück, wenn sich das Motorrad unter ihm dreht =====
        const n = Math.max(1, Math.ceil(t * 120)), h = t / n;
        const run = (o, target, w, z, ext) => { if (snap) { o.x = target; o.v = 0; return o.x; } for (let i = 0; i < n; i++) { o.v += ((target - o.x) * w * w - 2 * z * w * o.v + (ext || 0)) * h; o.x += o.v * h; } return o.x; };
        q.tl.x += dth * 0.55; q.tr.x -= dphi * 0.45; q.ty.x -= dyaw * 0.4 * (1 - 0.5 * dr); q.hp.x -= dth * 0.8; q.hr.x -= dphi * 0.7; q.hy.x -= dyaw * 0.7;
        const soft = Math.max(air, 0);                                      // stehend federn Knie und Ellbogen weich
        run(q.px, px, 9, 0.78, clamp(-jerk, -9, 9) * 0.35); run(q.py, py, mix(17, 9.5, soft), mix(0.55, 0.62, soft), clamp(-st.ay, -45, 12) * mix(0.16, 0.42, soft));
        q.py.x = clamp(q.py.x, seatY(q.px.x) + 0.082, mix(1.3, 1.95, up)); if (q.py.x <= seatY(q.px.x) + 0.0821 && q.py.v < 0) q.py.v = 0;
        run(q.pz, pz, 10, 0.8); run(q.pr, pr, 10, 0.8);
        run(q.tl, tl, 9, 0.62, clamp(-jerk, -10, 10) * 1.9 + clamp(st.ay, -10, 45) * 0.42); q.tl.x = clamp(q.tl.x, -0.12, mix(1.25, 1.5, up));
        run(q.tr, tr, 9, 0.7); q.tr.x = clamp(q.tr.x, -0.75, 0.75); run(q.ty, clamp(ty, -0.45, 0.45), 8, 0.75); q.ty.x = clamp(q.ty.x, -0.55, 0.55);
        // Kopf: Blick bleibt ruhig am Horizont und dreht in die Kurve
        run(q.hy, look, 7.5, 0.85); run(q.hp, -S.th * 0.9 - 0.06 - 0.1 * whe + breath * 0.004, 11, 0.8, clamp(-st.ay, -40, 10) * 0.25); run(q.hr, -S.phi * 0.62, 9, 0.8);
        const HY_ = clamp(q.hy.x, -1, 1), HP = clamp(q.hp.x, -1.15, 0.7), HR = clamp(q.hr.x, -0.8, 0.8);
        const lift0 = 0.5 + 0.2 * fast + 0.4 * air + 0.18 * gas + 0.25 * brk - 0.45 * idle; const inn = s => -0.45 * inner(s) + outerS(s) * mix(0.42, -0.25, ss(0.6, 1, Math.abs(S.phi)));
        run(q.eR, mix(lift0 + inn(1), 0.25 + BPk * sway * 0.1 + 0.22 * sink, Math.max(whe, up)), 8, 0.7); run(q.eL, mix(lift0 + inn(-1), 0.25 - BPk * sway * 0.1 + 0.22 * sink, Math.max(whe, up)), 8, 0.7);

        // ===== Hände: Gas, Bremse, Kupplung =====
        st.shiftT += t; if (!snap && S.gear !== st.gear) { st.shiftD = (S.gear > st.gear) === (S.gear > 0 && st.gear > 0) ? 1 : -1; st.shiftT = -0.26 * idle; }      // Leerlauf liegt über dem Ersten: 0 -> 1 wird getreten, 1 -> 0 gezogen; im Stand kommt der Fuss erst vom Boden hoch
        st.gear = S.gear;
        const shE = st.shiftT > 0 && st.shiftT < 0.34 ? ss(0, 0.06, st.shiftT) * (1 - ss(0.16, 0.34, st.shiftT)) : 0, hR = hands.R, hL = hands.L, thr = clamp(S.thr || 0, 0, 1);
        go('bf', S.bF || 0, 40, 22); hR.pull = Math.min(1, st.bf * 1.05);      // im Wheelie fällt S.bF schlagartig auf 0, die Finger lassen trotzdem weich los
        go('bh', S.bH || 0, 34, 20); hL.pull = Math.max(clamp(S.clutch || 0, 0, 1), shE * 0.45, LHB ? 0 : Math.min(1, st.bh * 1.6) * 0.42); hL.p2 = st.bh; if (LHB) hL.c2 += (Math.max(ss(0.25, 0.8, su), S.bH > 0.02 ? 1 : 0) - hL.c2) * lp(S.bH > 0.02 ? 26 : 8);      // Zeigefinger liegt im Stand-Up immer am Handbremshebel; ohne eigenen Hebel bleiben die Finger am Kupplungshebel
        hR.cover += ((S.bF > 0.02 || (thr < 0.62 && whe < 0.5) || inAir ? 1 : 0) - hR.cover) * lp(S.bF > 0.02 ? 22 : 7); hL.cover += ((hL.pull > 0.02 || (!LHB && (S.bH > 0.02 || su > 0.25)) || whe > 0.3 || av < 7 || S.bF > 0.1 ? 1 : 0) - hL.cover) * lp(hL.pull > 0.02 || (!LHB && S.bH > 0.02) ? 26 : 6);
        if (levers.brake) levers.brake.pivot.rotation.y = -0.32 * hR.pull; if (levers.clutch) levers.clutch.pivot.rotation.y = 0.36 * hL.pull; if (levers.lhb) levers.lhb.pivot.rotation.y = 0.3 * hL.p2;

        // ===== Rumpf =====
        outer.updateMatrixWorld(true); iW.copy(chassis.matrixWorld).invert(); steerPivot.updateMatrix(); mS.multiplyMatrices(steerPivot.matrix, steerIn.matrix);
        push.set(0, 0, 0);
        const L = q.tl.x, RR = q.tr.x, YY = q.ty.x, bone = (m, x, y, z, r, yw, l) => m.makeRotationFromEuler(eu.set(r, 0, -l, 'XZY')).multiply(mA.makeRotationY(yw)).setPosition(x, y, z);
        for (let it = 0; it < 6; it++) {
          bone(mP, q.px.x + push.x, Math.max(q.py.x + push.y, seatY(q.px.x + push.x) + 0.08), q.pz.x + push.z, q.pr.x + RR * 0.18, YY * 0.3, L * 0.6 - 0.04);
          v1.set(0, SPINE1, 0).applyMatrix4(mP); bone(mM, v1.x, v1.y, v1.z, q.pr.x * 0.4 + RR * 0.65, YY * 0.65, L);
          v1.set(0, SPINE2 - SPINE1, 0).applyMatrix4(mM); bone(mC, v1.x, v1.y, v1.z, RR, YY, L * 1.32 + 0.05);
          let need = 0;
          for (const hd of [hR, hL]) {
            const s = hd.s; hd.sh.set(0, SHY - SPINE2, SHZ * s).applyMatrix4(mC);
            // Handgelenk dreht mit dem Unterarm um den Griff, rechts zusätzlich mit dem Gas
            mA.multiplyMatrices(mS, hd.frame); v1.copy(hd.sh).applyMatrix4(mT.copy(mA).invert()); const el = Math.atan2(v1.y, -v1.x); hd.twist = -clamp(el * 0.42 - 0.2, -0.15, 0.3) + (s > 0 ? thr * 0.5 : 0);
            hd.m.copy(mA).multiply(mT.makeRotationZ(hd.twist)); hd.w.set(-0.1, 0.03, -0.006 * s).applyMatrix4(hd.m);
            // Schulterblatt geht mit, wenn der Arm lang wird; reicht es nicht, kommt der Oberkörper nach
            v2.subVectors(hd.w, hd.sh); const d = v2.length(); v2.multiplyScalar(1 / d); const rch = 0.035 * ss(0.47, 0.57, d); hd.sh.addScaledVector(v2, rch); const over = d - rch - (ARM1 + ARM2) * 0.982, near = 0.27 - d;
            if (over > 0.0005) { push.addScaledVector(v2, over); need = 1; } else if (near > 0) { push.addScaledVector(v2, -near * 0.9); need = 1; }
          }
          if (!need) break;
        }
        for (const hd of [hR, hL]) { v2.subVectors(hd.w, hd.sh); const d = v2.length(), o = d - (ARM1 + ARM2) * 0.996; if (o > 0) hd.sh.addScaledVector(v2, Math.min(o, 0.06) / d); }      // Rest holt die Schulter allein
        setB(B.pel, mP); mT.copy(mM); setB(B.mid, T(mT, 0, -SPINE1, 0)); mT.copy(mC); setB(B.che, T(mT, 0, -SPINE2, 0));
        v1.set(NECK[0], NECK[1] - SPINE2, 0).applyMatrix4(mC); mH.makeRotationFromEuler(eu.set(HR, HY_, HP, 'XYZ')).setPosition(v1); setB(B.hed, mH); mT.copy(mH); setB(B.nck, T(mT, -NECK[0], -NECK[1], 0));

        // Helmkamera: folgt dem Kopf gedämpft und nur zum Teil
        v2.set(0.018, 0.152, 0).applyMatrix4(mH); run(q.cx, mix(clamp((v2.x - 0.66) * 0.5, -0.1, 0.09), clamp(v2.x - 0.66, -0.5, 0.35), up), mix(9, 14, up), 1); run(q.cy, mix(clamp((v2.y - 1.69) * 0.45, -0.07, 0.06), clamp(v2.y - 1.69, -0.2, 0.6), up), mix(9, 14, up), 1); run(q.cz, clamp(v2.z * 0.85, -0.3, 0.3), 9, 1);
        headG.position.set(HEAD0.x + q.cx.x, HEAD0.y + q.cy.x, q.cz.x); headG.rotation.set(HR, HY_, HP);

        // ===== Arme =====
        for (const hd of [hR, hL]) {
          const s = hd.s, b = side(s), e = clamp(s > 0 ? q.eR.x : q.eL.x, -0.4, 1.35);
          v1.set(-0.42 + 0.12 * e, mix(-0.75, 0.62, e), s); ik2(hd.sh, hd.w, ARM1, ARM2, v1, hd.el); limb(hd.sh, hd.el, hd.w, ARM1, b.up, b.elb, b.lo);
          setB(b.hnd, hd.m); X.subVectors(hd.w, hd.el).normalize(); const he = hd.m.elements; Z.set(he[8], he[9], he[10]).addScaledVector(X, -X.dot(Z)).normalize(); Y.crossVectors(Z, X); mT.makeBasis(X, Y, Z).setPosition(hd.w); setB(b.cuf, T(mT, 0.1, -0.03, 0.006 * s)); poseFingers(hd, b);
        }

        // ===== Beine =====
        { const fb = Math.max(0, (S.bR || 0) - (S.bH || 0)); st.rb = snap ? fb : st.rb + (fb - st.rb) * lp(16); }      // nur was der Fuss bremst
        const floorY = x => mix(hgR, hgF, clamp(x / 1.48, -0.3, 1.4)), cw = chassis.matrixWorld.elements, up1 = Math.max(0.35, cw[5]), ground = (x, z, hgt) => (floorY(x) + hgt - cw[1] * x - cw[9] * z - cw[13]) / up1;      // Höhe im Rahmen, bei der ein Punkt hgt über dem Asphalt liegt
        for (const s of [1, -1]) {
          const b = side(s), lg = s > 0 ? q.gR : q.gL, k = lg.x = clamp(run(lg, S.legOut === s && !crash ? (1 - ss(0.35, 0.75, air)) * (1 - ss(0.12, 0.35, Math.abs(a))) : 0, S.legOut === s ? 12 : 9, 0.95), 0, 1), hip = v2.set(-0.005, 0, HIPZ * s).applyMatrix4(mP).clone();
          // auf der Raste; Bremse bzw. Schalthebel holt den Fuss nach vorn
          const use = s > 0 ? Math.max(ss(0, 0.25, st.rb), 0.35 * whe) : shE, press = s > 0 ? st.rb : 0, squash = clamp((q.py.x - py) * 0.5, -0.05, 0.05);
          let fpi = s > 0 ? mix(-0.02, 0.05 - 0.2 * press, use) : mix(-0.02, st.shiftD > 0 ? -0.1 + 0.3 * ss(0.05, 0.13, st.shiftT) : 0.16 - 0.24 * ss(0.05, 0.13, st.shiftT), use), off = mix(-0.095, -0.045, use), fy = -0.1 * s, fr = 0; fpi += air * 0.02 - squash * 2;
          const ck = Math.cos(fpi), sk = Math.sin(fpi), an = v3.set(PEG[0] + off * ck - SOLE * sk, PEG[1] + 0.014 + SOLE * ck + off * sk, 0.198 * s).clone();       // Sohle bleibt auf der Raste, der Fuss kippt darum
          const kn = V(0, 0, 0), pole = v1.set(1, 0.32, (0.4 + 0.1 * air + 0.5 * inner(s) - 0.06 * outerS(s) + BPk * (0.12 + 0.1 * sway * s)) * s).clone();
          if (k > 0.002) {      // Bein raus: erst nach aussen, dann nach vorn, Sohle knapp über dem Asphalt
            const e = ss(0, 1, k), kz = ss(0, 0.65, k), kx = ss(0.15, 1, k), ox = mix(an.x, 1.04 - 0.06 * dr, kx), oz = mix(an.z, (0.44 + 0.03 * dr - 0.09 * ss(0.6, 1.05, Math.abs(S.phi))) * s, kz), lift1 = 0.07 * Math.sin(PI * e), buzz = 0.012 * Math.sin(tm * 9) * mv;
            const g = ground(ox, oz, SOLE + 0.055 + buzz), o = st.out[s > 0 ? 0 : 1], ff = k < 0.03 ? 1 : lp(13); o[0] += (mix(g, 0.42, air) - o[0]) * ff; o[1] += (oz - o[1]) * ff; an.set(ox, mix(an.y, o[0], ss(0.05, 1, k)) + lift1, mix(an.z, o[1], kz)); fpi = mix(fpi, 0.2, e); fy = mix(fy, -0.24 * s, e); fr = mix(0, -S.phi * 0.6, e); const dp = ss(0.55, 1, Math.abs(S.phi)); pole.lerp(v3.set(mix(0.75, 0.4, dp), mix(0.8, 0.12, dp), mix(0.75, 1, dp) * s), e);
          }
          if (s < 0 && idle > 0.002) {       // Stand: linker Fuss auf dem Boden, Ballen zuerst
            const e = ss(0, 1, idle), tp = 0.42, g = ground(0.52, -0.3, SOLE * Math.cos(tp) + 0.21 * Math.sin(tp)); an.set(mix(an.x, 0.52, e), mix(an.y, g, e) + 0.05 * Math.sin(PI * e), mix(an.z, -0.3, ss(0, 0.6, idle)) - 0.05 * Math.sin(PI * e)); fpi = mix(fpi, -tp - S.th, e); fy = mix(fy, 0.18, e); fr = mix(fr, -S.phi, e); pole.lerp(v3.set(1, 0.2, -0.5), e);
          }
          let kne = 0;
          if (s < 0 && ke > 0.002) {         // linkes Knie auf dem Sattel, Schienbein nach hinten, der Fuss hängt locker am Heck
            let kx = 0.5, ky = 1.01; const kz = -0.045; for (let i = 0; i < 4; i++) { ky = Math.max(seatY(kx) + 0.06, hip.y - 0.43); const dy = hip.y - ky, dz = hip.z - kz; kx = clamp(hip.x + Math.sqrt(Math.max(0.0004, LEG1 * LEG1 - dy * dy - dz * dz)), 0.2, 0.68); }
            const e = ss(0, 1, ke), ln = LEG2 / Math.hypot(1, 0.03, 0.13); v3.set(kx - ln, ky + 0.03 * ln, kz - 0.13 * ln); an.lerp(v3, e); an.y += 0.1 * Math.sin(PI * e); an.z -= 0.13 * Math.sin(PI * e);
            pole.lerp(v3.set(kx - hip.x, ky - hip.y, kz - hip.z).normalize(), ss(0, 0.8, ke)); kne = e;
          }
          if (su > 0.002) {                  // Füsse auf den Sattel: links zuerst, rechts gleich danach
            const e = ss(s < 0 ? 0.12 : 0.36, s < 0 ? 0.68 : 0.95, su), fxs = footX - 0.028 * s, heel = 0.1 * ss(0.3, 1, hi) + 0.05 * air;
            v3.set(fxs + 0.03 * heel, seatY(fxs + 0.08) + SOLE + 0.004 + 0.12 * heel, 0.062 * s); an.lerp(v3, e); an.y += 0.12 * Math.sin(PI * e); an.z += 0.13 * s * Math.sin(PI * e); an.x -= 0.08 * Math.sin(PI * e);
            fpi = mix(fpi, -heel, e); fy = mix(fy, -0.16 * s, e); pole.lerp(v3.set(1, 0.35, (0.3 + BPk * 0.1 * sway * s) * s), e); kne *= 1 - e;
          }
          if (crash) { const e = clamp((S.crashT || 0) * 3, 0, 1); if (s === sd) { an.x += 0.25 * e; an.z += 0.1 * s * e; } }
          { const nd = clamp(ground(an.x, an.z, SOLE * 0.92) - an.y, 0, crash ? 0.3 : 0.6), up = s > 0 ? 'upR' : 'upL'; go(up, nd, 45, 9); an.y += Math.max(st[up], nd * 0.6); }      // nie durch den Boden
          { v3.subVectors(an, hip); const d = v3.length(), r = d / (LEG1 + LEG2); if (r > 0.93) an.copy(hip).addScaledVector(v3, (0.93 + 0.07 * (1 - Math.exp(-(r - 0.93) / 0.07))) / r); }      // Knie streckt weich aus, statt durchzuschlagen
          ik2(hip, an, LEG1, LEG2, pole, kn); limb(hip, kn, an, LEG1, b.thi, b.kne, b.shi);
          mF.makeRotationFromEuler(eu.set(fr, fy, fpi, 'XYZ'));
          if (kne > 0) { qA.setFromRotationMatrix(mF); X.set(-0.85, -0.44, -0.3).normalize(); Y.subVectors(kn, an).normalize(); Y.addScaledVector(X, -X.dot(Y)).normalize(); Z.crossVectors(X, Y); qB.setFromRotationMatrix(mT.makeBasis(X, Y, Z)); mF.makeRotationFromQuaternion(qA.slerp(qB, kne)); }      // Zehen nach hinten gestreckt
          mF.setPosition(an); setB(b.foo, mF); Y.subVectors(kn, an).normalize(); const f = mF.elements; Z.set(f[8], f[9], f[10]).addScaledVector(Y, -Y.dot(Z)).normalize(); X.crossVectors(Y, Z); setB(b.shf, mT.makeBasis(X, Y, Z).setPosition(an));
        }

        // ===== Baugruppen für den Schatten =====
        mT.identity(); setB(B.asm, mT);
        for (let i = 1; i < 7; i++) if (asm[i]) setB(B.asm + i, mT.multiplyMatrices(iW, asm[i].matrixWorld));
        skel.boneTexture.needsUpdate = true;
      }
      // Ego-Sicht: Kopf und Oberkörper ausblenden (die Kamera sitzt darin), der Schatten bleibt vollständig
      function setFP(on) { fpMode = !!on; gR.setDrawRange(0, on ? nFP : Infinity); }

      return { root: outer, chassis, eye, headG, steerIn, update, setFP, hands, rider, state: st, body: q };
    }
  };
})();

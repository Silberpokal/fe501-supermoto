/* =====================================================================
   Geometrie-Helfer. Alle Funktionen liefern Geometrien in Weltkoordinaten:
   x = nach vorne, y = nach oben, z = rechte Fahrzeugseite (Meter).
   ===================================================================== */
window.makeHelpers = function (THREE, A) {
  const H = {};
  const V3 = THREE.Vector3;

  H.v = p => (p && p.isVector3) ? p.clone() : new V3(p[0], p[1], p[2] || 0);

  H.curve = (pts, closed = false) =>
    new THREE.CatmullRomCurve3(pts.map(H.v), closed, 'centripetal');

  /** Rohr entlang einer Punktliste */
  H.tube = (pts, r, seg, rad = 12, closed = false) =>
    new THREE.TubeGeometry(H.curve(pts, closed), seg || Math.max(24, pts.length * 14), r, rad, closed);

  /** Zylinder (optional konisch) zwischen zwei Punkten */
  H.cyl = (a, b, r1, r2 = r1, seg = 24, open = false) => {
    a = H.v(a); b = H.v(b);
    const d = b.clone().sub(a);
    const len = d.length();
    const g = new THREE.CylinderGeometry(r2, r1, len, seg, 1, open);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), d.normalize()));
    const m = a.add(b).multiplyScalar(0.5);
    g.translate(m.x, m.y, m.z);
    return g;
  };

  /** Abgerundeter Quader */
  H.box = (w, h, d, r = 0.004, seg = 2) => {
    const rr = Math.max(0.0002, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
    return new A.RoundedBoxGeometry(w, h, d, seg, rr);
  };

  /** Geometrie drehen (X, Y, Z) und verschieben */
  H.at = (g, pos, rot = [0, 0, 0]) => {
    if (rot[0]) g.rotateX(rot[0]);
    if (rot[1]) g.rotateY(rot[1]);
    if (rot[2]) g.rotateZ(rot[2]);
    g.translate(pos[0], pos[1], pos[2] || 0);
    return g;
  };

  /** Polygon-Shape */
  H.poly = pts => {
    const s = new THREE.Shape();
    s.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
    s.closePath();
    return s;
  };

  /** Weich gerundete, geschlossene Kontur durch Stützpunkte */
  H.smoothPts = (pts, n = 90) => {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new V3(p[0], p[1], 0)), true, 'centripetal');
    return c.getPoints(n).slice(0, -1).map(p => [p.x, p.y]);
  };
  H.smooth = (pts, n) => H.poly(H.smoothPts(pts, n));

  /** Draufsicht-Konturen (x, z) für extrudeY */
  H.polyXZ = pts => H.poly(pts.map(p => [p[0], -p[1]]));
  H.smoothXZ = (pts, n) => H.poly(H.smoothPts(pts, n).map(p => [p[0], -p[1]]));
  /** Frontansicht-Konturen (z, y) für extrudeX */
  H.polyZY = pts => H.poly(pts.map(p => [-p[0], p[1]]));
  H.smoothZY = (pts, n) => H.poly(H.smoothPts(pts, n).map(p => [-p[0], p[1]]));

  H.circlePath = (x, y, r) => {
    const p = new THREE.Path();
    p.absarc(x, y, r, 0, Math.PI * 2, true);
    return p;
  };

  /** Seitenprofil (x, y) in z-Richtung von z0 bis z1 extrudieren, mit Fase */
  H.extrude = (shape, z0, z1, bevel = 0.003, curveSegments = 16) => {
    const t = z1 - z0;
    const b = Math.min(bevel, t * 0.45);
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: Math.max(1e-4, t - 2 * b),
      bevelEnabled: b > 0,
      bevelThickness: b,
      bevelSize: b,
      bevelOffset: -b,
      bevelSegments: 3,
      curveSegments
    });
    g.translate(0, 0, z0 + b);
    return g;
  };
  /** Draufsicht-Shape in y-Richtung extrudieren (von y0 bis y1) */
  H.extrudeY = (shape, y0, y1, bevel) => { const g = H.extrude(shape, y0, y1, bevel); g.rotateX(-Math.PI / 2); return g; };
  /** Frontansicht-Shape in x-Richtung extrudieren (von x0 bis x1) */
  H.extrudeX = (shape, x0, x1, bevel) => { const g = H.extrude(shape, x0, x1, bevel); g.rotateY(Math.PI / 2); return g; };

  /** Rotationskörper um die z-Achse; Profil = [radius, axial] */
  H.lathe = (prof, seg = 64) => {
    const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg);
    g.rotateX(Math.PI / 2);
    return g;
  };

  /** Gewölbte Schale entlang eines Pfads (Kotflügel). Pfad mit steigendem x angeben. */
  H.sweepShell = (path, halfW, drop, seg = 70, across = 18) => {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new V3(p[0], p[1], 0)), false, 'centripetal');
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= seg; i++) {
      const t = i / seg;
      const p = curve.getPointAt(t), T = curve.getTangentAt(t);
      const n = new V3(-T.y, T.x, 0);
      const w = typeof halfW === 'function' ? halfW(t) : halfW;
      const d = typeof drop === 'function' ? drop(t) : drop;
      for (let j = 0; j <= across; j++) {
        const s = -1 + 2 * j / across;
        const off = -d * Math.pow(Math.abs(s), 2.4);
        pos.push(p.x + n.x * off, p.y + n.y * off, s * w);
        uv.push(t, j / across);
      }
    }
    const row = across + 1;
    for (let i = 0; i < seg; i++) for (let j = 0; j < across; j++) {
      const a = i * row + j, b = a + row;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  /** Viele dünne Stäbe als InstancedMesh (Speichen) */
  H.instRods = (segs, r, mat, radial = 6) => {
    const g = new THREE.CylinderGeometry(r, r, 1, radial, 1, true);
    const im = new THREE.InstancedMesh(g, mat, segs.length);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new V3(0, 1, 0);
    segs.forEach(([a, b], i) => {
      a = H.v(a); b = H.v(b);
      const d = b.clone().sub(a);
      const L = d.length();
      q.setFromUnitVectors(up, d.normalize());
      m.compose(a.clone().add(b).multiplyScalar(0.5), q, new V3(1, L, 1));
      im.setMatrixAt(i, m);
    });
    im.computeBoundingSphere();
    return im;
  };

  /** Helix (Federn), lokal entlang y, dann auf Achse a→b gelegt */
  H.helix = (a, b, radius, wire, turns, segPerTurn = 28) => {
    a = H.v(a); b = H.v(b);
    const axis = b.clone().sub(a); const L = axis.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), axis.clone().normalize());
    const pts = [];
    const N = Math.round(turns * segPerTurn);
    for (let i = 0; i <= N; i++) {
      const t = i / N, ang = t * turns * Math.PI * 2;
      pts.push(new V3(Math.cos(ang) * radius, t * L, Math.sin(ang) * radius).applyQuaternion(q).add(a));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N * 2, wire, 8, false);
  };

  H.canvasTex = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  /** Dekor-Textur, deren Zeichen-Koordinaten direkt Meter im Seitenprofil sind */
  H.decal = (pts, draw, pxW = 1400) => {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    pts.forEach(p => { minX = Math.min(minX, p[0]); maxX = Math.max(maxX, p[0]); minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); });
    const w = maxX - minX, h = maxY - minY;
    const W = pxW, Hh = Math.round(pxW * h / w);
    const tex = H.canvasTex(W, Hh, ctx => {
      const X = x => (x - minX) / w * W;
      const Y = y => (1 - (y - minY) / h) * Hh;
      draw(ctx, X, Y, W / w, W, Hh);
    });
    tex.repeat.set(1 / w, 1 / h);
    tex.offset.set(-minX / w, -minY / h);
    return tex;
  };

  /** Glatte Funktion y = f(x) durch Stützpunkte [[x,y],...] (Catmull-Rom) */
  H.fn = pts => x => {
    const n = pts.length;
    if (x <= pts[0][0]) return pts[0][1];
    if (x >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (pts[i + 1][0] < x) i++;
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    const t = (x - p1[0]) / (p2[0] - p1[0]);
    const m1 = (p2[1] - p0[1]) / (p2[0] - p0[0] || 1) * (p2[0] - p1[0]);
    const m2 = (p3[1] - p1[1]) / (p3[0] - p1[0] || 1) * (p2[0] - p1[0]);
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2[1] + (t3 - t2) * m2;
  };
  H.smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  /**
   * Gekrümmte Fläche mit Materialstärke. map(u,v) -> [x,y,z] (u,v in 0..1).
   * off = Verschiebung der Innenseite [dx,dy,dz]. uvFn(p,u,v) -> [a,b] für Dekore.
   * Gruppe 0 = Außenseite (Dekor), Gruppe 1 = Innenseite + Kanten.
   */
  H.surface = (map, nu, nv, off, uvFn) => {
    const pos = [], uv = [], idx0 = [], idx1 = [];
    const P = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(map(i / nu, j / nv));
    const row = nu + 1, N = P.length;
    const pushV = (p, u, v) => { pos.push(p[0], p[1], p[2]); const t = uvFn ? uvFn(p, u, v) : [p[0], p[1]]; uv.push(t[0], t[1]); };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) pushV(P[j * row + i], i / nu, j / nv);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = P[j * row + i]; pushV([p[0] + off[0], p[1] + off[1], p[2] + off[2]], i / nu, j / nv); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * row + i, b = a + 1, c = a + row, d = c + 1;
      idx0.push(a, b, d, a, d, c);
      idx1.push(N + a, N + d, N + b, N + a, N + c, N + d);
    }
    const edge = list => { for (let k = 0; k < list.length - 1; k++) { const a = list[k], b = list[k + 1]; idx1.push(a, N + a, b, b, N + a, N + b); } };
    const e1 = [], e2 = [], e3 = [], e4 = [];
    for (let i = 0; i <= nu; i++) { e1.push(i); e3.push(nv * row + nu - i); }
    for (let j = 0; j <= nv; j++) { e2.push(j * row + nu); e4.push((nv - j) * row); }
    [e1, e2, e3, e4].forEach(edge);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx0.concat(idx1));
    g.addGroup(0, idx0.length, 0);
    g.addGroup(idx0.length, idx1.length, 1);
    g.computeVertexNormals();
    return g;
  };

  /**
   * Seitenteil-Fläche: Kontur über x von x0..x1 zwischen bot(x) und top(x), Außenfläche z(x,y,u,v).
   * side = +1 (rechts) / -1 (links). Liefert Geometrie mit Gruppen für Dekor.
   */
  H.sidePanel = (o, side) => H.surface((u, v) => {
    const x = o.x0 + (o.x1 - o.x0) * u, b = o.bot(x), t = o.top(x), y = b + (t - b) * v;
    return [x, y, side * o.z(x, y, u, v)];
  }, o.nu || 48, o.nv || 20, [0, 0, -side * (o.t || 0.0035)]);

  /**
   * Loft-Körper entlang x: Querschnitt = Superellipse zwischen bot(x) und top(x),
   * halbe Breite half(x, s) (s = -1 unten … +1 oben). e < 1 = kantiger.
   */
  H.loft = (o) => {
    const nx = o.nx || 48, na = o.na || 40, e = o.e || 0.6, pe = o.endP || 5;
    const pos = [], uv = [], idx = [];
    const zc = o.zc || (() => 0);
    for (let i = 0; i <= nx; i++) {
      const u = i / nx, x = o.x0 + (o.x1 - o.x0) * u;
      const endF = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(2 * u - 1), pe)), 1 / pe);
      const b = o.bot(x), t = o.top(x), yc = (b + t) / 2, ry = (t - b) / 2;
      for (let k = 0; k < na; k++) {
        const a = k / na * Math.PI * 2, sa = Math.sin(a), ca = Math.cos(a);
        const sy = Math.sign(sa) * Math.pow(Math.abs(sa), e), sz = Math.sign(ca) * Math.pow(Math.abs(ca), e);
        const y = yc + ry * sy * (o.capY ? endF : 1);
        const hz = o.half(x, sy) * endF;
        pos.push(x, y, zc(x) + hz * sz);
        uv.push(x, y);
      }
    }
    const base = pos.length / 3;
    [0, nx].forEach((i, n) => { const x = o.x0 + (o.x1 - o.x0) * i / nx; pos.push(x, (o.bot(x) + o.top(x)) / 2, zc(x)); uv.push(x, 0); });
    for (let i = 0; i < nx; i++) for (let k = 0; k < na; k++) {
      const a = i * na + k, b = i * na + (k + 1) % na, c = a + na, d = b + na;
      idx.push(a, c, b, b, c, d);
    }
    for (let k = 0; k < na; k++) {
      idx.push(base, (k + 1) % na, k);
      idx.push(base + 1, nx * na + k, nx * na + (k + 1) % na);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  };

  /** Loft entlang einer beliebigen Achse a→b mit elliptischem Querschnitt (ry, rz) */
  H.ovalTube = (a, b, ry0, rz0, ry1, rz1, e = 0.8, nx = 24, na = 36) => {
    a = H.v(a); b = H.v(b);
    const L = a.distanceTo(b);
    const g = H.loft({ x0: 0, x1: L, nx, na, e, endP: 30, top: x => (ry0 + (ry1 - ry0) * x / L), bot: x => -(ry0 + (ry1 - ry0) * x / L), half: x => rz0 + (rz1 - rz0) * x / L });
    const d = b.clone().sub(a);
    g.rotateZ(Math.atan2(d.y, Math.hypot(d.x, d.z)));
    g.rotateY(-Math.atan2(d.z, d.x));
    g.translate(a.x, a.y, a.z);
    return g;
  };

  // ====================================================================
  //  Panel-Verfahren: Kontur aus Foto-Massen + Tiefenfunktion -> glatte Schale
  // ====================================================================
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k / 4; };
  H.smin = smin; H.smax = (a, b, k) => -smin(-a, -b, k);

  /** Kontur aus [x, y, r]-Punkten: gerade Kanten, Ecken mit Radius r gerundet */
  H.rpoly = (pts, rDef = 0.006, n = 5) => {
    const out = [], N = pts.length;
    for (let i = 0; i < N; i++) {
      const p = pts[i], a = pts[(i + N - 1) % N], b = pts[(i + 1) % N];
      const la = Math.hypot(a[0] - p[0], a[1] - p[1]), lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
      const r = Math.min(p[2] === undefined ? rDef : p[2], la * 0.49, lb * 0.49);
      if (r < 1e-5) { out.push([p[0], p[1]]); continue; }
      const A0 = [p[0] + (a[0] - p[0]) / la * r, p[1] + (a[1] - p[1]) / la * r], B0 = [p[0] + (b[0] - p[0]) / lb * r, p[1] + (b[1] - p[1]) / lb * r];
      for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; out.push([u * u * A0[0] + 2 * u * t * p[0] + t * t * B0[0], u * u * A0[1] + 2 * u * t * p[1] + t * t * B0[1]]); }
    }
    return out;
  };
  /** Vorzeichenbehafteter Abstand zu einem Polygon (innen positiv) */
  H.sdPoly = pts => {
    const n = pts.length, P = new Float64Array(n * 2); pts.forEach((p, i) => { P[i * 2] = p[0]; P[i * 2 + 1] = p[1]; });
    return (x, y) => {
      let d = 1e9, inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = P[i * 2], yi = P[i * 2 + 1], xj = P[j * 2], yj = P[j * 2 + 1];
        const ex = xj - xi, ey = yj - yi, wx = x - xi, wy = y - yi;
        const h = Math.max(0, Math.min(1, (wx * ex + wy * ey) / (ex * ex + ey * ey || 1)));
        const bx = wx - ex * h, by = wy - ey * h, q = bx * bx + by * by; if (q < d) d = q;
        if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
      }
      return (inside ? 1 : -1) * Math.sqrt(d);
    };
  };
  /**
   * Schale mit Materialstärke. o.out = Kontur [[a,b],..], o.holes = [Konturen], o.z(a,b) = Tiefe,
   * o.cell = Rasterweite, o.t = Dicke, o.round = Kantenradius, o.axis = 'z+','z-','x' (Frontansicht a = z), 'y' (Draufsicht a = x, b = z)
   */
  H.skin = o => {
    const cell = (o.cell || 0.006) * (H.detail || 1), t = o.t || 0.0035, rd = o.round === undefined ? 0.005 : o.round, axis = o.axis || 'z+', KB = rd > 0 ? (o.kb || 4) : 0;
    const so = H.sdPoly(o.out), sh = (o.holes || []).map(H.sdPoly);
    const sd = (x, y) => { let d = so(x, y); for (let i = 0; i < sh.length; i++) d = Math.min(d, -sh[i](x, y)); return d; };
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; o.out.forEach(p => { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
    x0 -= cell * 0.37; y0 -= cell * 0.41; const nx = Math.ceil((x1 - x0) / cell) + 1, ny = Math.ceil((y1 - y0) / cell) + 1;
    const S = new Float64Array((nx + 1) * (ny + 1)); for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) S[j * (nx + 1) + i] = sd(x0 + i * cell, y0 + j * cell) - rd;
    const pos = [], nor = [], uv = [], i0 = [], i1 = [], map = new Map(), flip = axis === 'z-';
    const place = axis === 'z+' ? (a, b, c) => [a, b, c] : axis === 'z-' ? (a, b, c) => [a, b, -c] : axis === 'x' ? (a, b, c) => [c, b, -a] : (a, b, c) => [a, c, -b];
    const normal = (x, y) => { const e = 0.0014, gx = (o.z(x + e, y) - o.z(x - e, y)) / (2 * e), gy = (o.z(x, y + e) - o.z(x, y - e)) / (2 * e), L = Math.hypot(gx, gy, 1); return [-gx / L, -gy / L, 1 / L]; };
    const add = (x, y, z, n) => { pos.push(...place(x, y, z)); nor.push(...place(n[0], n[1], n[2])); uv.push(x, y); return pos.length / 3 - 1; };
    const inPts = [], vert = (key, x, y) => { let k = map.get(key); if (k === undefined) { k = add(x, y, o.z(x, y), normal(x, y)); inPts[k] = [x, y]; map.set(key, k); } return k; };
    const rim = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], s = c.map(q => S[q[1] * (nx + 1) + q[0]]);
      if (s[0] <= 0 && s[1] <= 0 && s[2] <= 0 && s[3] <= 0) continue;
      const poly = [], cut = [];
      for (let k = 0; k < 4; k++) {
        const a = c[k], b = c[(k + 1) % 4], sa = s[k], sb = s[(k + 1) % 4];
        if (sa > 0) { poly.push(vert(a[1] * 4096 + a[0], x0 + a[0] * cell, y0 + a[1] * cell)); cut.push(0); }
        if ((sa > 0) !== (sb > 0)) {
          const f = sa / (sa - sb), lo = a[1] * 4096 + a[0], hi = b[1] * 4096 + b[0], key = 1e8 + Math.min(lo, hi) * 2 + (k % 2 ? 1 : 0);
          poly.push(vert(key, x0 + (a[0] + (b[0] - a[0]) * f) * cell, y0 + (a[1] + (b[1] - a[1]) * f) * cell)); cut.push(sa > 0 ? 1 : 2);
        }
      }
      for (let k = 1; k < poly.length - 1; k++) i0.push(poly[0], poly[k], poly[k + 1]);
      // Randkante: Austritt (1) -> Eintritt (2)
      for (let k = 0; k < poly.length; k++) { const n = (k + 1) % poly.length; if (cut[k] === 1 && cut[n] === 2) rim.push(poly[k], poly[n]); }
    }
    const nTop = pos.length / 3, bot = Math.max(t, rd + 0.0006);
    for (let k = 0; k < nTop; k++) { const p = inPts[k], n = normal(p[0], p[1]); add(p[0], p[1], o.z(p[0], p[1]) - bot, [-n[0], -n[1], -n[2]]); }
    const tri = (arr, a, b, c) => flip ? arr.push(a, c, b) : arr.push(a, b, c), f0 = [];
    for (let k = 0; k < i0.length; k += 3) { tri(f0, i0[k], i0[k + 1], i0[k + 2]); tri(i1, nTop + i0[k], nTop + i0[k + 2], nTop + i0[k + 1]); }
    // Fase als eigene Ringe: Position und Normale drehen sauber von der Fläche zur Kante
    const ring = new Map(), ringOf = k => {
      let r = ring.get(k); if (r) return r; r = [k]; const p = inPts[k], e = 5e-4;
      let gx = sd(p[0] + e, p[1]) - sd(p[0] - e, p[1]), gy = sd(p[0], p[1] + e) - sd(p[0], p[1] - e); const gl = Math.hypot(gx, gy) || 1; gx /= gl; gy /= gl;
      for (let q = 1; q <= KB; q++) { const th = q / KB * Math.PI / 2, x = p[0] - gx * rd * Math.sin(th), y = p[1] - gy * rd * Math.sin(th), n = normal(x, y), cs = Math.cos(th), sn = Math.sin(th), nn = [n[0] * cs - gx * sn, n[1] * cs - gy * sn, n[2] * cs], l = Math.hypot(...nn); r.push(add(x, y, o.z(x, y) - rd * (1 - cs), nn.map(v => v / l))); }
      const last = pos.length / 3 - 1, x = p[0] - gx * rd, y = p[1] - gy * rd, zz = o.z(x, y);
      r.push(add(x, y, zz - rd, [-gx, -gy, 0]), add(x, y, zz - bot, [-gx, -gy, 0])); ring.set(k, r); return r;
    };
    for (let k = 0; k < rim.length; k += 2) {
      const A0 = ringOf(rim[k]), B0 = ringOf(rim[k + 1]);
      for (let q = 0; q < KB; q++) { tri(f0, A0[q], A0[q + 1], B0[q + 1]); tri(f0, A0[q], B0[q + 1], B0[q]); }
      const u = KB + 1; tri(i1, A0[u], A0[u + 1], B0[u + 1]); tri(i1, A0[u], B0[u + 1], B0[u]);
      const a = nTop + rim[k], b = nTop + rim[k + 1]; tri(i1, A0[u + 1], a, b); tri(i1, A0[u + 1], b, B0[u + 1]);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(f0.concat(i1)); g.addGroup(0, f0.length, 0); g.addGroup(f0.length, i1.length, 1);
    return g;
  };

  /**
   * Profilrohr mit Superellipsen-Querschnitt entlang einer Punktliste. ry = in der Bahnebene, rz = quer dazu
   * (Zahl oder Funktion von t), e = Kantigkeit (1 = Ellipse, 0.5 = fast rechteckig). Enden geschlossen.
   */
  H.sweep = (pts, ry, rz, o = {}) => {
    const seg = o.seg || Math.max(16, pts.length * 12), na = o.na || 20, e = o.e || 1, c = H.curve(pts), ref = new V3(...(o.ref || [0, 0, 1]));
    const pos = [], uv = [], idx = [], fy = typeof ry === 'function' ? ry : () => ry, fz = typeof rz === 'function' ? rz : () => rz;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, p = c.getPointAt(t), T = c.getTangentAt(t), B = ref.clone().addScaledVector(T, -ref.dot(T)).normalize(), N = new V3().crossVectors(B, T);
      for (let k = 0; k <= na; k++) {
        const a = k / na * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
        const u = Math.sign(sa) * Math.pow(Math.abs(sa), e) * fy(t), w = Math.sign(ca) * Math.pow(Math.abs(ca), e) * fz(t);
        pos.push(p.x + N.x * u + B.x * w, p.y + N.y * u + B.y * w, p.z + N.z * u + B.z * w); uv.push(t, k / na);
      }
    }
    const row = na + 1;
    for (let i = 0; i < seg; i++) for (let k = 0; k < na; k++) { const a = i * row + k, b = a + 1, d = a + row, f = d + 1; idx.push(a, d, b, b, d, f); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    // Naht glätten
    const nr = g.attributes.normal; for (let i = 0; i <= seg; i++) { const a = i * row, b = a + na, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = Math.hypot(x, y, z) || 1; nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l); }
    if (o.open) return g;
    // Deckel mit eigenen Normalen
    const P2 = Array.from(g.attributes.position.array), N2 = Array.from(nr.array), U2 = Array.from(g.attributes.uv.array), I2 = Array.from(g.index.array);
    [0, seg].forEach((i, s) => {
      const T = c.getTangentAt(i / seg).multiplyScalar(s ? 1 : -1), p = c.getPointAt(i / seg), b = P2.length / 3;
      P2.push(p.x, p.y, p.z); N2.push(T.x, T.y, T.z); U2.push(s, 0);
      for (let k = 0; k <= na; k++) { const q = (i * row + k) * 3; P2.push(P2[q], P2[q + 1], P2[q + 2]); N2.push(T.x, T.y, T.z); U2.push(s, k / na); }
      for (let k = 0; k < na; k++) s ? I2.push(b, b + 2 + k, b + 1 + k) : I2.push(b, b + 1 + k, b + 2 + k);
    });
    const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(P2, 3)); h.setAttribute('normal', new THREE.Float32BufferAttribute(N2, 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(U2, 2)); h.setIndex(I2);
    return h;
  };

  /** Freie Fläche mit Dicke: map(u,v) -> [x,y,z]; Aussenseite = Richtung du × dv; UV = (u,v) */
  H.shell = (map, nu, nv, t, o = {}) => {
    const e = 1e-3, P = [], Nn = [], uv = [], idx0 = [], idx1 = [];
    const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
    const cl = v => Math.min(1, Math.max(0, v));
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = map(u, v);
      const du = sub(map(cl(u + e), v), map(cl(u - e), v)), dv = sub(map(u, cl(v + e)), map(u, cl(v - e)));
      const n = [du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]], l = Math.hypot(...n) || 1;
      P.push(p); Nn.push([n[0] / l, n[1] / l, n[2] / l]); uv.push(o.uv ? o.uv(p, u, v) : [u, v]);
    }
    const N = P.length, row = nu + 1, pos = [], nor = [], U = [];
    P.forEach((p, i) => { pos.push(...p); nor.push(...Nn[i]); U.push(...uv[i]); });
    P.forEach((p, i) => { const n = Nn[i]; pos.push(p[0] - n[0] * t, p[1] - n[1] * t, p[2] - n[2] * t); nor.push(-n[0], -n[1], -n[2]); U.push(...uv[i]); });
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * row + i, b = a + 1, c = a + row, d = c + 1; idx0.push(a, b, d, a, d, c); idx1.push(N + a, N + d, N + b, N + a, N + c, N + d); }
    const edge = l => {
      const base = pos.length / 3;
      l.forEach((a, k) => { const p = P[l[Math.max(0, k - 1)]], q = P[l[Math.min(l.length - 1, k + 1)]], T = sub(q, p), n = Nn[a]; let m = [T[1] * n[2] - T[2] * n[1], T[2] * n[0] - T[0] * n[2], T[0] * n[1] - T[1] * n[0]]; const L = Math.hypot(...m) || 1; m = m.map(v => v / L); [a, N + a].forEach(i => { pos.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); nor.push(...m); U.push(U[i * 2], U[i * 2 + 1]); }); });
      for (let k = 0; k < l.length - 1; k++) { const a = base + k * 2; idx1.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    };
    const e1 = [], e2 = [], e3 = [], e4 = []; for (let i = 0; i <= nu; i++) { e1.push(i); e3.push(nv * row + nu - i); } for (let j = 0; j <= nv; j++) { e2.push(j * row + nu); e4.push((nv - j) * row); }
    [e1, e2, e3, e4].forEach(edge);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(idx0.concat(idx1)); g.addGroup(0, idx0.length, 0); g.addGroup(idx0.length, idx1.length, 1);
    return g;
  };

  /** Studio-Umgebung für Glanzlack: dunkler Raum mit grossen Lichtflächen und Lichtbändern */
  H.studioEnv = (renderer, o = {}) => {
    const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), k = o.k || 1;
    const room = new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false,
      vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: 'varying vec3 d; void main(){ float h = normalize(d).y; vec3 c = mix(vec3(.035,.036,.04), vec3(.13,.135,.15), smoothstep(-.1,.9,h)); c = mix(c, vec3(.02), smoothstep(0.,-.25,h)); gl_FragColor = vec4(c*' + (o.amb || 1).toFixed(2) + ',1.); }' }));
    s.add(room);
    const soft = (w, h, p, i, col = [1, 1, 1], lo = 0.55) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Vector3(...col).multiplyScalar(i * k) } },
        vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: 'varying vec2 u; uniform vec3 c; void main(){ vec2 q = min(u,1.-u); float a = smoothstep(0.,.10,q.x)*smoothstep(0.,.10,q.y); gl_FragColor = vec4(c*mix(' + lo.toFixed(3) + ',1.,u.y*u.y),a); }' }));
      m.position.set(...p); m.lookAt(0, 0, 0); s.add(m);
    };
    soft(12, 2.0, [0, 9, 0.01], 8); soft(10, 0.45, [0, 6.6, 6.4], 22); soft(10, 0.45, [0, 6.6, -6.4], 22);
    soft(17, 6.5, [0.5, 4.6, 10], 5.2, [1, 0.985, 0.96], 0.03); soft(17, 6.5, [0.5, 4.6, -10], 4.8, [0.93, 0.965, 1], 0.03);
    soft(7, 6.5, [11, 4.4, 0], 4.2, [1, 1, 1], 0.05); soft(7, 6.5, [-11, 4.4, 0], 4.0, [0.92, 0.96, 1], 0.05);
    soft(0.4, 6, [8, 3, 6.5], 16); soft(0.4, 6, [-8, 3, -6.5], 14); soft(0.4, 6, [8, 3, -6.5], 14); soft(0.4, 6, [-8, 3, 6.5], 16);
    const rt = pm.fromScene(s, 0.006, 0.1, 60); pm.dispose(); return rt.texture;
  };

  return H;
};
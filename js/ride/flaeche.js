/* =====================================================================
   Fahrbahnfläche eines ganzen Strassennetzes
   ---------------------------------------------------------------------
   Eine einzige Formel S(x, z) gibt die Höhe des Belags: Längsprofil plus
   Querneigung der nächsten Strassen, an Einmündungen weich gemischt.
   Netz, Physik und Gelände benutzen dieselbe Formel, darum gibt es an
   Kreuzungen weder Lücken noch Kanten. Läuft im Spiel UND im Erzeuger
   (tools/karte-wolfertswil.js).
   Strasse: { w, rang, pts: [{ x, z, h, b, tx, tz }] }, Punkte etwa alle 1 m;
   b = Querneigung (Höhe je Meter nach rechts), lat nach rechts positiv.
   ===================================================================== */
(function (root) {
  const HC = 8, key = (i, j) => i * 73856 + j, MIX = 3;             // so weit über den Rand hinaus wird gemischt (m)
  function Flaeche(roads) {
    const hash = new Map();
    roads.forEach((r, ri) => {
      const P = r.pts, n = P.length;
      P.forEach((p, i) => { const a = P[Math.max(0, i - 2)], b = P[Math.min(n - 1, i + 2)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.tx = (b.x - a.x) / l; p.tz = (b.z - a.z) / l; if (p.b === undefined) p.b = 0; if (p.h === undefined) p.h = 0; });
      P.forEach((p, pi) => { const k = key(Math.floor(p.x / HC), Math.floor(p.z / HC)); let a = hash.get(k); if (!a) hash.set(k, a = []); a.push(ri, pi); });
    });
    // Fusspunkt auf einer Strasse, ausgehend vom nächsten Stützpunkt
    const fuss = (ri, pi, x, z) => {
      const P = roads[ri].pts, n = P.length; let bd = 1e18, bs = pi;
      for (let i = pi - 1; i <= pi; i++) { if (i < 0 || i >= n - 1) continue; const a = P[i], b = P[i + 1], dx = b.x - a.x, dz = b.z - a.z; let t = ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const d = (a.x + dx * t - x) ** 2 + (a.z + dz * t - z) ** 2; if (d < bd) { bd = d; bs = i + t; } }
      const i = Math.min(n - 2, Math.floor(bs)), u = bs - i, a = P[i], b = P[i + 1], tx = a.tx + (b.tx - a.tx) * u, tz = a.tz + (b.tz - a.tz) * u, px = a.x + (b.x - a.x) * u, pz = a.z + (b.z - a.z) * u, lat = (x - px) * -tz + (z - pz) * tx, along = (x - px) * tx + (z - pz) * tz;
      return { ri, s: bs, lat, over: Math.abs(along), dist: Math.sqrt(bd), h: a.h + (b.h - a.h) * u, b: a.b + (b.b - a.b) * u, tx, tz };
    };
    /** Alle Strassen in der Nähe, je zusammenhängendes Stück der nächste Punkt (Kehren liefern beide Äste) */
    const nahe = (x, z, rad = 1) => {
      const cx = Math.floor(x / HC), cz = Math.floor(z / HC), L = [];
      for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) { const a = hash.get(key(cx + i, cz + j)); if (a) for (let k = 0; k < a.length; k += 2) { const p = roads[a[k]].pts[a[k + 1]]; L.push([a[k], a[k + 1], (p.x - x) ** 2 + (p.z - z) ** 2]); } }
      if (!L.length) return L; L.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const out = []; let best = null, last = null;
      for (const q of L) { if (last && q[0] === last[0] && q[1] - last[1] < 7) { if (q[2] < best[2]) best = q; } else { if (best) out.push(best); best = q; } last = q; } out.push(best);
      return out.map(q => { const f = fuss(q[0], q[1], x, z); f.road = roads[q[0]]; f.pi = Math.round(f.s); f.e = Math.max(0, Math.abs(f.lat) - f.road.w / 2, f.over > 0.02 ? f.dist - f.road.w / 2 : 0, f.over); return f; });
    };
    /** nur die nächste Strasse: { ri, road, s, pi, lat, dist, d, h, p } oder null */
    const naechste = (x, z, rad = 1) => {
      const cx = Math.floor(x / HC), cz = Math.floor(z / HC); let bd = 1e18, br = -1, bp = 0;
      for (let i = -rad; i <= rad; i++) for (let j = -rad; j <= rad; j++) { const a = hash.get(key(cx + i, cz + j)); if (a) for (let k = 0; k < a.length; k += 2) { const p = roads[a[k]].pts[a[k + 1]], d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; br = a[k]; bp = a[k + 1]; } } }
      if (br < 0) return null; const f = fuss(br, bp, x, z); f.road = roads[br]; f.pi = bp; f.p = f.road.pts[bp]; f.d = Math.abs(f.lat); return f;
    };
    const lim = (v, m) => v < -m ? -m : v > m ? m : v;
    const hoehe = f => f.h + f.b * lim(f.lat, f.road.w / 2 + 2.5);
    /** Belaghöhe an (x, z), gemischt; L = Ergebnis von nahe() */
    const S = (x, z, L = nahe(x, z)) => { let sw = 0, sh = 0, best = null; for (const f of L) { const t = 1 - f.e / MIX; if (!best || f.e < best.e) best = f; if (t <= 0) continue; const w = t * t; sw += w; sh += w * hoehe(f); } return sw > 0 ? sh / sw : best ? hoehe(best) : 0; };
    /** Abstand zum Belagrand aller Strassen (negativ = auf der Strasse) */
    const rand = (x, z, L = nahe(x, z)) => { let b = 1e9; for (const f of L) { const e = f.over > 0.02 ? f.dist - f.road.w / 2 : Math.abs(f.lat) - f.road.w / 2; if (e < b) b = e; } return b; };
    return { roads, hash, key, HC, fuss, nahe, naechste, hoehe, S, rand };
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = Flaeche; else root.RideFlaeche = Flaeche;
})(typeof window !== 'undefined' ? window : globalThis);

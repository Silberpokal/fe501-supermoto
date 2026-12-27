/* =====================================================================
   Glas: Brechung am Rand und Lichtfleck unter der Maus
   ---------------------------------------------------------------------
   Elemente mit data-lens bekommen eine Linse: Das Bild dahinter wird zum
   Rand hin gebogen wie bei dickem Glas. Das geht nur in Browsern mit
   Chromium, alle anderen zeigen dieselbe Fläche mit Unschärfe (ui.css).
   In der Fahrt macht das die Grafikkarte im Bild selbst (js/ride/main.js).
   ===================================================================== */
window.Glass = (function () {
  const NS = 'http://www.w3.org/2000/svg', lens = !!(window.chrome || /Chrom(e|ium)|Edg/.test(navigator.userAgent)) && window.CSS && CSS.supports('backdrop-filter', 'url(#a)');
  let defs = null, n = 0; const done = new WeakMap();
  const make = (tag, at, up) => { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (up) up.append(e); return e; };

  /** Verschiebung je Bildpunkt: Rot = waagrecht, Grün = senkrecht, 128 = nichts */
  function map(w, h, r, band) {
    const c = document.createElement('canvas'), k = 0.5, W = c.width = Math.max(2, Math.round(w * k)), H = c.height = Math.max(2, Math.round(h * k)), g = c.getContext('2d'), im = g.createImageData(W, H), d = im.data; r = Math.min(r, w / 2, h / 2);
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const px = (x + 0.5) / k - w / 2, py = (y + 0.5) / k - h / 2, ex = Math.abs(px) - w / 2 + r, ey = Math.abs(py) - h / 2 + r, corner = ex > 0 && ey > 0, l = corner ? Math.hypot(ex, ey) : Math.max(ex, ey), t = Math.min(1, Math.max(0, 1 - (r - l) / band)), m = t * t * (corner && l > r ? 0 : 1);
      const nx = corner ? ex / l : ex > ey ? 1 : 0, ny = corner ? ey / l : ex > ey ? 0 : 1;
      d[i] = 128 - Math.sign(px) * nx * m * 127; d[i + 1] = 128 - Math.sign(py) * ny * m * 127; d[i + 2] = 128; d[i + 3] = 255;
    }
    g.putImageData(im, 0, 0); return c.toDataURL();
  }
  function shape(el) {
    const w = el.offsetWidth, h = el.offsetHeight, L = done.get(el); if (!w || !h || (L.w === w && L.h === h)) return; L.w = w; L.h = h;
    const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, id = 'lens' + (++n), f = make('filter', { id, x: 0, y: 0, width: w, height: h, filterUnits: 'userSpaceOnUse', primitiveUnits: 'userSpaceOnUse', 'color-interpolation-filters': 'sRGB' }, defs), band = Math.min(30, h * 0.42);
    make('feImage', { href: map(w, h, r, band), x: 0, y: 0, width: w, height: h, result: 'm', preserveAspectRatio: 'none' }, f);
    make('feGaussianBlur', { in: 'SourceGraphic', stdDeviation: L.blur, result: 'b' }, f);
    make('feDisplacementMap', { in: 'b', in2: 'm', scale: band * 2.6, xChannelSelector: 'R', yChannelSelector: 'G' }, f);
    el.style.backdropFilter = `url(#${id}) saturate(1.7)`; if (L.f) L.f.remove(); L.f = f;      // neue Kennung je Form, sonst behält der Browser die alte Linse
  }
  const ro = lens && window.ResizeObserver ? new ResizeObserver(list => list.forEach(e => shape(e.target))) : null;
  function add(root) {
    if (!ro) return; if (!defs) { const s = make('svg', { width: 0, height: 0, 'aria-hidden': 'true' }); s.style.position = 'absolute'; defs = make('defs', {}, s); document.body.append(s); }
    root.querySelectorAll('[data-lens]').forEach(el => { if (done.has(el)) return; done.set(el, { w: 0, h: 0, blur: +el.dataset.lens || 9, f: null }); ro.observe(el); });
  }
  // Lichtfleck: nur Beleuchtung, keine Bewegung der Fläche
  let hot = null; addEventListener('pointermove', e => {
    const el = e.target.closest && e.target.closest('.glass'); if (hot && hot !== el) { hot.style.removeProperty('--mx'); hot.style.removeProperty('--my'); } hot = el; if (!el) return;
    const b = el.getBoundingClientRect(), k = el.offsetWidth / b.width || 1; el.style.setProperty('--mx', Math.round((e.clientX - b.left) * k) + 'px'); el.style.setProperty('--my', Math.round((e.clientY - b.top) * k) + 'px');
  }, { passive: true });
  add(document); return { add, lens: !!ro };
})();

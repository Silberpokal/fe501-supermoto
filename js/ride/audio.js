/* =====================================================================
   Sound – jede Zündung ist echt.
   ---------------------------------------------------------------------
   Grundlage ist eine Aufnahme mit dem Mikrofon am Auspuff eines fahrenden
   Viertakt-Einzylinders (CC0). Daraus wurden rund 1750 einzelne
   Arbeitsspiele geschnitten: unter Last, im Schiebebetrieb, im Leerlauf.
   Zu jeder Zündung im Spiel sucht die Engine das passende Arbeitsspiel
   (Drehzahl + Last), legt es phasengleich an und überblendet mit dem
   vorherigen – so bleibt der Klang bei jeder Drehzahl eine echte
   Aufnahme und nichts wird "hochgepitcht".
   Danach: offener Endtopf (Druck, Biss, Übersteuerung), Fehlzündungen
   aus echten Verbrennungsstössen, Zündunterbrechung beim Schalten,
   harter Begrenzer, Echo von Wänden und Tunnel.
   ===================================================================== */
/** voice: eigene Stimme eines Bikes aus js/bikes.js (ride.audio); ohne Angaben klingt es wie die FE 501 */
window.RideAudio = function (voice = {}) {
  const tune = v => ({ core: Object.assign({ form: 1, rough: 1, sub: 1, sf: 58, pops: 1, popRate: 1, idle: 1800, red: 9000 }, v.core), eq: Object.assign({ lo: [105, 5], mud: [330, -2.5], bark: [1250, 4], bite: [2600, 3.5], top: 11500 }, v.eq), pipe: v.pipe, out: v.out || 0.62, bark0: v.bark0 || 0, bite0: v.bite0 || 0 }), OWN = tune(voice), VC = OWN.core, BK0 = OWN.bark0, BT0 = OWN.bite0;
  let ctx = null, N = {}, on = false, vol = 0.9, ready = false, bellT = 0, birdT = 4, starting = null;

  const CORE = `
class EngineCore {
  constructor(sr) {
    this.c = { form: 1, rough: 1, sub: 1, sf: 58, pops: 1, popRate: 1 }; this.sr = sr; this.ph = 0.99; this.rpm = 1800; this.thr = 0; this.lv = 0; this.B = null; this.per = 1;
    this.V = Array.from({ length: 18 }, () => ({ on: false, pos: 0, rate: 1, i: 0, n: 0, a: 0, k: 0, wp: 0, dw: 0 }));
    this.win = new Float32Array(1025); for (let i = 0; i <= 1024; i++) this.win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / 1024);
    this.prev = { load: -1, coast: -1, idle: -1 }; this.streak = { load: 0, coast: 0, idle: 0 }; this.used = []; this.sT = 9; this.sA = 0; this.sF = 62; this.popQ = 0; this.wasThr = 0; this.dc = 0; this.over = 0; this.fires = 0; this.lc = 0; this.ln = 0;
  }
  setBank(b) { if (b.voice) this.c = b.voice; // x: Float32Array, k: Abtastraten-Verhältnis, banks: {name: [[pos,per,link,gain],...]}
    const B = { x: b.x }; for (const n of ['load', 'coast', 'idle']) { const l = b.banks[n], m = l.length, o = { pos: new Float32Array(m), per: new Float32Array(m), link: new Uint8Array(m), g: new Float32Array(m) }; for (let i = 0; i < m; i++) { o.pos[i] = l[i][0] * b.k; o.per[i] = l[i][1] * b.k; o.link[i] = l[i][2]; o.g[i] = l[i][3]; } o.ord = Array.from({ length: m }, (_, i) => i).sort((p, q) => o.per[p] - o.per[q]); B[n] = o; } this.B = B;
  }
  pick(n, T) {
    const b = this.B[n], p = this.prev[n]; let c = -1;
    if (p >= 0 && b.link[p]) { const r = b.per[p + 1] / T; if (r > 0.94 && r < 1.064 && this.streak[n] < 40) { c = p + 1; this.streak[n]++; } }
    if (c < 0) {
      const O = b.ord; let lo = 0, hi = O.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (b.per[O[m]] < T) lo = m + 1; else hi = m; }
      for (let k = 0; k < 6; k++) { const w = 9 + k * 3, q = O[Math.max(0, Math.min(O.length - 1, lo + Math.round((Math.random() * 2 - 1) * w)))]; c = q; if (!this.used.includes(n + q) && b.link[q]) break; }
      this.streak[n] = 0;
    }
    this.prev[n] = c; this.used.push(n + c); if (this.used.length > 14) this.used.shift(); return c;
  }
  voice() { let v = this.V.find(q => !q.on); if (!v) { v = this.V.reduce((a, q) => q.n - q.i < a.n - a.i ? q : a); } return v; }
  grain(n, T, a, al) { // ganzer Zyklus davor + danach, Fenster gipfelt auf dem Druckstoss
    const b = this.B[n], c = this.pick(n, T), p = b.per[c], rate = Math.pow(p / T, al) * this.c.form, half = p / rate, v = this.voice();
    v.on = true; v.k = 0; v.pos = b.pos[c] - p; v.rate = rate; v.i = 0; v.n = Math.floor(half * 2); v.wp = 0; v.dw = 1024 / v.n; v.a = a * b.g[c] * Math.min(1.25, T / half); v.lead = Math.max(0, half - T); if (v.lead > 0) { v.pos += v.lead * rate; v.i = Math.floor(v.lead); v.wp = v.dw * v.i; }
  }
  pop(a, delay) { // Fehlzündung: echter Verbrennungsstoss mit hartem Einsatz
    const b = this.B.load, O = b.ord, c = O[Math.floor(O.length * (0.72 + Math.random() * 0.26))], p = b.per[c], v = this.voice();
    v.on = true; v.k = 1; v.rate = (0.72 + Math.random() * 0.55) * this.c.popRate; v.pos = b.pos[c] - p * 0.10; v.i = -Math.floor(delay * this.sr); v.n = Math.floor(this.sr * (0.05 + Math.random() * 0.05)); v.a = a * b.g[c] * this.c.pops; v.dec = 1 / (this.sr * (0.012 + Math.random() * 0.016));
  }
  fire(cut, run, lim) {
    // Drehzahlbegrenzer: die Zündung setzt zwei bis drei Arbeitsspiele aus, dann zündet das angesammelte Gemisch hart
    let hit = 0;
    if (lim && !cut) { if (this.lc <= 0) { this.lc = this.ln = Math.random() < 0.3 ? 7 : 6; } const k = this.ln - this.lc--, off = this.ln - 3; if (k < off) cut = 2; else if (k === off) hit = 1; } else this.lc = 0;
    const rpm = this.rpm, thr = this.thr, T = this.sr * 120 / rpm * this.per, r = Math.min(1.15, rpm / 9000), S = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    const idle = 1 - S(2100, 3100, rpm), w = S(0.03, 0.6, thr) * (cut ? 0 : 1), ld = Math.sin(w * Math.PI / 2), co = Math.cos(w * Math.PI / 2);
    this.per = 1 + (Math.random() - 0.5) * (0.035 * idle * (1 - w) + 0.006) * this.c.rough; this.fires++;
    const al = 0.62, dyn = 1 + (Math.random() - 0.5) * (0.16 * idle + 0.07) * this.c.rough;
    if (ld > 0.03) this.grain('load', T, ld * dyn * run * (0.7 + 0.62 * r) * (1 + 0.22 * hit), rpm < 3800 ? 0.45 : al);
    if (co > 0.03) { const k = cut === 2 ? 0.16 : cut ? 0.35 : 1; if (idle < 0.97) this.grain('coast', T, co * (1 - idle) * dyn * run * k * (0.44 + 0.46 * r), al); if (idle > 0.03) this.grain('idle', T, co * idle * dyn * run * k * 0.85, 0.7); }
    // Tiefbass-Schlag im Takt der Zündung (das Mikrofon hat unter 60 Hz kaum etwas aufgenommen)
    this.sT = 0; this.sA = run * (cut ? 0 : 1) * (0.16 * idle + ld * (0.55 - 0.3 * r) * (1 + 1.1 * hit) + co * 0.08) * this.c.sub; this.sF = this.c.sf + 16 * r;
    // Knallen im Schiebebetrieb, beim Schalten und im Begrenzer
    if (run > 0.5) {
      if (hit) this.pop(0.85 + Math.random() * 0.45, 0);
      else if (cut === 2) { if (Math.random() < 0.14) this.pop(0.4 + Math.random() * 0.5, Math.random() * 0.004); }
      else if (cut) { if (Math.random() < 0.6) this.pop(0.7 + Math.random() * 0.9, Math.random() * 0.004); }
      else if (thr < 0.05 && rpm > 3000 && this.over > 0) { this.over -= 1; if (Math.random() < 0.16 + 0.34 * Math.min(1, this.over / 34)) { const n = Math.random() < 0.28 ? 2 : 1; for (let k = 0; k < n; k++) this.pop((0.35 + Math.random() * 0.95) * (0.6 + 0.5 * r), Math.random() * 0.6 * 120 / rpm); } }
    }
  }
  render(out, n, P) {
    if (!this.B) { for (let i = 0; i < n; i++) out[i] = 0; return; }
    const X = this.B.x, L = X.length - 3, sr = this.sr;
    if (P.thr > 0.5) this.over = Math.min(46, this.over + 0.25); // unter Last sammelt sich "Vorrat" fürs Knallen
    for (let i = 0; i < n; i++) {
      this.rpm += (Math.max(500, P.rpm) - this.rpm) * 0.0045; this.thr += (P.thr - this.thr) * 0.004;
      this.ph += this.rpm / 120 / sr; if (this.ph >= 1) { this.ph -= 1; this.fire(P.cut > 0.5 ? 1 : 0, P.run, P.lim > 0.5); }
      let s = 0;
      for (let q = 0; q < this.V.length; q++) {
        const v = this.V[q]; if (!v.on) continue; if (v.i < 0) { v.i++; continue; }
        const f = Math.floor(v.pos); if (v.i >= v.n || f >= L || f < 1) { v.on = false; continue; }
        const t = v.pos - f, a = X[f - 1], b = X[f], c = X[f + 1], d = X[f + 2]; const y = b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
        let g; if (v.k === 0) { const wi = Math.min(1023, v.wp | 0); g = this.win[wi]; v.wp += v.dw; } else { g = Math.min(1, v.i / 26) * Math.exp(-v.i * v.dec); }
        s += y * g * v.a; v.pos += v.rate; v.i++;
      }
      this.sT += 1 / sr; if (this.sT < 0.16) s += Math.sin(6.28318 * this.sF * this.sT) * Math.exp(-this.sT / 0.021) * this.sA * 0.16;
      this.dc += (s - this.dc) * 0.0009; out[i] = (s - this.dc) * 0.95;
    }
  }
}`;
  const WORKLET = CORE + `
class Thumper extends AudioWorkletProcessor {
  static get parameterDescriptors() { return ['rpm', 'thr', 'cut', 'run', 'lim'].map((n, i) => ({ name: n, defaultValue: [1800, 0, 0, 1, 0][i], minValue: 0, maxValue: 20000, automationRate: 'k-rate' })); }
  constructor() { super(); this.c = new EngineCore(sampleRate); this.port.onmessage = e => { if (e.data === 0) this.off = true; else this.c.setBank(e.data); }; }
  process(i, o, p) { this.c.render(o[0][0], o[0][0].length, { rpm: p.rpm[0], thr: p.thr[0], cut: p.cut[0], run: p.run[0], lim: p.lim[0] }); return !this.off; }
}
registerProcessor('thumper', Thumper);`;

  const noiseBuf = (c, k) => { const b = c.createBuffer(1, c.sampleRate * 3, c.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * k + w * (1 - k); d[i] = l / (1 - k) * 0.55; } return b; };
  // Impulsantworten: Tunnel (lang, metallisch-dumpf) und Strasse (kurze Echos von Mauern und Fels)
  const tunnelIR = c => { const sr = c.sampleRate, n = Math.floor(sr * 2.4), b = c.createBuffer(2, n, sr); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { const t = i / sr, k = Math.exp(-t / 0.62), a = 0.55 * Math.exp(-t * 2.2) + 0.05; l += ((Math.random() * 2 - 1) - l) * a; d[i] = l * k * (t < 0.008 ? t / 0.008 : 1) * 0.9; } [0.011, 0.019, 0.027, 0.041, 0.058].forEach((t, i) => { d[Math.floor((t + ch * 0.0017) * sr)] += (i % 2 ? -1 : 1) * 0.55 / (1 + i * 0.5); }); } return b; };
  const wallIR = c => { const sr = c.sampleRate, n = Math.floor(sr * 0.5), b = c.createBuffer(2, n, sr); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch);[[0.021, 0.6], [0.034, 0.42], [0.063, 0.3], [0.108, 0.2], [0.171, 0.12], [0.26, 0.07]].forEach(([t, g], k) => { const i0 = Math.floor((t * (1 + (ch ? 0.09 : -0.05) * (k % 2 ? 1 : -1))) * sr), w = 24 + k * 34; for (let i = 0; i < w * 3 && i0 + i < n; i++) d[i0 + i] += g * (Math.random() * 0.7 + 0.3) * Math.exp(-i / w) * (i % 2 ? 0.55 : 1) * 0.25; }); } return b; };

  const banks = new WeakMap(), mods = new WeakMap(), once = (map, c, f) => { if (!map.has(c)) map.set(c, f(c)); return map.get(c); };      // je Tonausgabe nur einmal laden, auch wenn mehrere Motoren laufen
  async function loadBank(c) {
    const [w, j] = await Promise.all([fetch('audio/fe501_engine.wav?v=10').then(r => r.arrayBuffer()), fetch('audio/fe501_cycles.json?v=10').then(r => r.json())]);
    // WAV selbst lesen: exakte Abtastwerte, keine Verschiebung durch Decoder
    const dv = new DataView(w), n = (w.byteLength - 44) >> 1, x = new Float32Array(n), g = 1 / 32768 * (j.peak || 1); for (let i = 0; i < n; i++) x[i] = dv.getInt16(44 + i * 2, true) * g;
    if (c.sampleRate === j.sr) return { x, k: 1, banks: j.banks };
    const o = new OfflineAudioContext(1, Math.ceil(n * c.sampleRate / j.sr), c.sampleRate), b = o.createBuffer(1, n, j.sr); b.copyToChannel(x, 0); const s = o.createBufferSource(); s.buffer = b; s.connect(o.destination); s.start();
    return { x: (await o.startRendering()).getChannelData(0), k: c.sampleRate / j.sr, banks: j.banks };
  }
  /** Motor + "offener Auspuff"-Kette; auch für die Offline-Prüfung verwendbar */
  async function buildEngine(c, dest, tn = OWN) {
    const G = v => { const g = c.createGain(); g.gain.value = v; return g; }, F = (t, f, q = 0.8, g = 0) => { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = f; b.Q.value = q; b.gain.value = g; return b; };
    const EQ = tn.eq; let node, params, bank = Object.assign({}, await once(banks, c, loadBank), { voice: tn.core });
    try {
      await once(mods, c, () => c.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }))));
      node = new AudioWorkletNode(c, 'thumper', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] }); node.port.postMessage(bank); params = n => node.parameters.get(n);
    } catch (e) { // ohne AudioWorklet: gleicher Rechenkern im ScriptProcessor
      const Core = new Function(CORE + ';return EngineCore')(), core = new Core(c.sampleRate); core.setBank(bank); node = c.createScriptProcessor(1024, 0, 1);
      const P = { rpm: 1800, thr: 0, cut: 0, run: 1, lim: 0 }, pr = {}; Object.keys(P).forEach(k => { pr[k] = { setTargetAtTime: v => { P[k] = v; }, set value(v) { P[k] = v; } }; }); node.onaudioprocess = e => core.render(e.outputBuffer.getChannelData(0), 1024, P); params = n => pr[n];
    }
    const half = G(0.5), pre = G(1.4), sh = c.createWaveShaper(), cv = new Float32Array(4096); for (let i = 0; i < 4096; i++) { const x = (i / 2048 - 1) * 2; cv[i] = (Math.tanh(x + 0.08) - Math.tanh(0.08)) * 0.95; } sh.curve = cv; sh.oversample = '4x';
    const lo = F('lowshelf', EQ.lo[0], 0.7, EQ.lo[1]), mud = F('peaking', EQ.mud[0], 0.9, EQ.mud[1]), bark = F('peaking', EQ.bark[0], 0.75, EQ.bark[1]), bite = F('highshelf', EQ.bite[0], 0.7, EQ.bite[1]), top = F('lowpass', EQ.top, 0.5), hp = F('highpass', 32, 0.7), out = G(tn.out);
    node.connect(half).connect(pre).connect(sh).connect(lo).connect(mud).connect(bark).connect(bite).connect(top).connect(hp).connect(out); out.connect(dest);
    if (tn.pipe) { const d = c.createDelay(0.05), g = G(tn.pipe.g), l = F('lowpass', tn.pipe.lp, 0.5); d.delayTime.value = tn.pipe.t; sh.connect(d); d.connect(l).connect(g).connect(d); g.connect(lo); }      // Rohrlänge des Endtopfs: kurzer, gedämpfter Nachhall im Rohr
    return { node, params, pre, bark, bite, lo, out };
  }

  function start() { if (ctx) { ctx.resume(); return starting; } return starting = init(); }
  async function init() {
    ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
    const master = ctx.createGain(); master.gain.value = vol;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.14; comp.knee.value = 10;
    const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -2; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.05; lim.knee.value = 0;
    master.connect(comp).connect(lim).connect(ctx.destination);
    const nb = noiseBuf(ctx, 0.9), wb = noiseBuf(ctx, 0);
    const loop = (buf, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * 2); return s; };
    const filt = (type, f, q = 1) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; }, gain = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
    N = { master, comp, lim, nb, wb, filt, gain };
    // Räume
    const bus = gain(1); bus.connect(master); const tun = ctx.createConvolver(), wal = ctx.createConvolver(); tun.buffer = tunnelIR(ctx); wal.buffer = wallIR(ctx);
    const tS = gain(0), wS = gain(0.12); bus.connect(tS).connect(tun).connect(master); bus.connect(wS).connect(wal).connect(master); N.bus = bus; N.tS = tS; N.wS = wS;
    const eg = gain(0); eg.connect(bus); N.eg = eg;
    // Reifen: Quietschen als unruhiger Ton + Schaben
    const sq = ctx.createOscillator(); sq.type = 'triangle'; sq.frequency.value = 880; const jit = loop(nb, 0.05), jg = gain(150); jit.connect(jg).connect(sq.frequency); const jit2 = loop(wb, 0.02), jg2 = gain(60); jit2.connect(jg2).connect(sq.frequency); sq.start();
    const sqS = ctx.createWaveShaper(), sc = new Float32Array(256); for (let i = 0; i < 256; i++) sc[i] = Math.tanh((i / 128 - 1) * 3.2); sqS.curve = sc; const tG = gain(0), tB = filt('bandpass', 1500, 0.8); sq.connect(sqS).connect(tB).connect(tG).connect(bus);
    const suG = gain(0), suB = filt('bandpass', 1900, 0.9); loop(wb, 0.8).connect(suB).connect(suG).connect(bus);
    const rG = gain(0), rlp = filt('lowpass', 240, 0.7); loop(nb, 0.6).connect(rlp).connect(rG).connect(master);
    const gG = gain(0), gbp = filt('bandpass', 2600, 0.8); loop(wb, 1).connect(gbp).connect(gG).connect(master);
    const scG = gain(0), scbp = filt('bandpass', 2900, 1.4); loop(wb, 0.9).connect(scbp).connect(scG).connect(bus);
    // Wind im GoPro-Mikrofon: tiefes Rumpeln mit Böen + Rauschen
    const wG = gain(0), wlp = filt('lowpass', 300, 0.5), gust = gain(0.75), gl = loop(nb, 0.004), gg = gain(0.35); gl.connect(gg).connect(gust.gain); loop(nb, 0.55).connect(wlp).connect(gust).connect(wG).connect(master);
    const whG = gain(0), whp = filt('bandpass', 1500, 0.4); loop(wb, 1).connect(whp).connect(whG).connect(master);
    // Verkehr: Reifen- und Fahrgeräusch mit Doppler, nur wenig Motor
    const traffic = [0, 1].map(() => { const o = ctx.createOscillator(); o.type = 'sawtooth'; const lp = filt('lowpass', 220, 0.8), g = gain(0), pan = ctx.createStereoPanner(); o.connect(lp).connect(g).connect(pan).connect(master); const nz = loop(nb, 1.4), nf = filt('bandpass', 750, 0.5), ng = gain(0); nz.connect(nf).connect(ng).connect(pan); o.start(); return { o, lp, g, pan, nf, nzg: ng, prevD: null }; });
    Object.assign(N, { tG, sq, suG, suB, rG, rlp, gG, wG, wlp, whG, scG, scbp, traffic }); on = true;
    try { N.E = await buildEngine(ctx, eg); ready = true; } catch (e) { console.error('Motorsound nicht geladen:', e); }
  }
  const set = (p, v, tc = 0.03) => p.setTargetAtTime(v, ctx.currentTime, tc);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- Motor eines Mitfahrers: eigene Stimme, leiser und dumpfer mit dem Abstand ----------
  async function remote(v = {}) {
    if (!on || !ready) return null; const tn = tune(v), g = N.gain(0), lp = N.filt('lowpass', 9000, 0.4), pan = ctx.createStereoPanner(); g.connect(lp).connect(pan).connect(N.bus); const E = await buildEngine(ctx, g, tn); let limT = 0, last = 0;
    return {
      update(S, o) {
        const t = ctx.currentTime, dt = Math.min(0.1, t - last), thr = S.thrUse, dop = 343 / (343 - o.cl), run = S.crashed && S.crashT > 0.6 ? 0 : 1; last = t; limT = S.limiter && thr > 0.3 ? 0.3 : limT - dt; const lim = limT > 0 && thr > 0.3 && S.rpm > tn.core.red && !(S.cutT > 0);
        set(E.params('rpm'), S.rpm * dop, 0.02); set(E.params('thr'), clamp(thr, 0, 1), 0.02); E.params('lim').value = lim ? 1 : 0; E.params('cut').value = S.cutT > 0 || (S.limiter && !lim) ? 1 : 0; E.params('run').value = run;
        set(E.pre.gain, 1.15 + thr * 1.15 + S.rpm / 9000 * 0.35, 0.04); set(E.bark.gain, tn.bark0 + 2 + thr * 4, 0.05); set(E.bite.gain, tn.bite0 + 2 + thr * 2.5 - Math.min(9, o.d * 0.09), 0.08);
        set(g.gain, o.mute || o.d > 420 ? 0 : (0.72 + thr * 0.25) / (1 + Math.pow(o.d / 6.5, 1.3)), 0.05); set(lp.frequency, 12000 / (1 + o.d / 45), 0.08); set(pan.pan, o.side, 0.05);
      },
      stop() { set(g.gain, 0, 0.05); setTimeout(() => { try { E.node.port && E.node.port.postMessage(0); E.node.disconnect(); pan.disconnect(); } catch (e) { /* schon weg */ } }, 400); }
    };
  }

  // ---------- Einzelgeräusche ----------
  function tone(freqs, dur, v, type = 'sine', attack = 0.005, when = 0, pan = 0) {
    const t = ctx.currentTime + when, g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + attack); g.gain.exponentialRampToValueAtTime(0.0005, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(N.master);
    freqs.forEach(([f, a]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; const og = ctx.createGain(); og.gain.value = a; o.connect(og).connect(g); o.start(t); o.stop(t + dur + 0.05); });
  }
  function noiseHit(f, q, dur, v, when = 0, type = 'bandpass', buf = N.wb) {
    const t = ctx.currentTime + when, s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; const b = N.filt(type, f, q), g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0005, t + dur); s.connect(b).connect(g).connect(N.master); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }
  const sfx = {
    horn(o = {}) { const v = (o.v || 0.25); if (o.bus) { [0, 0.42, 0.84].forEach((w, i) => tone([[[554, 659, 440][i], 1], [[554, 659, 440][i] * 2, 0.3]], 0.42, v, 'sawtooth', 0.02, w, o.pan || 0)); } else { tone([[392, 1], [494, 0.8]], 0.32, v, 'square', 0.01, 0, o.pan || 0); tone([[392, 1], [494, 0.8]], 0.5, v, 'square', 0.01, 0.42, o.pan || 0); } },
    cowbell(o = {}) { const f = 520 + Math.random() * 260; tone([[f, 1], [f * 2.32, 0.5], [f * 3.91, 0.25], [f * 5.4, 0.12]], 0.9 + Math.random() * 0.5, (o.v || 0.1) * (0.6 + Math.random() * 0.4), 'sine', 0.002, 0, (Math.random() - 0.5) * 0.8); },
    churchbell(o = {}) { const f = 196; for (let k = 0; k < 6; k++) tone([[f * 0.5, 0.6], [f, 1], [f * 1.19, 0.5], [f * 1.5, 0.35], [f * 2, 0.4], [f * 2.52, 0.2], [f * 3.01, 0.15]], 4.5, o.v || 0.1, 'sine', 0.003, k * 1.6); },
    cheer(o = {}) { const v = o.big ? 0.32 : 0.22; noiseHit(1100, 0.7, 2.8, v, 0); noiseHit(2400, 1.2, 2.2, v * 0.5, 0.1); for (let k = 0; k < 9; k++) { const t = ctx.currentTime + Math.random() * 1.2, os = ctx.createOscillator(), g = ctx.createGain(); os.type = 'sawtooth'; os.frequency.setValueAtTime(380 + Math.random() * 300, t); os.frequency.linearRampToValueAtTime(700 + Math.random() * 400, t + 0.5); const lp = N.filt('lowpass', 1400); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.9); os.connect(lp).connect(g).connect(N.master); os.start(t); os.stop(t + 1); } },
    radar() { noiseHit(3000, 0.6, 0.12, 0.25); tone([[1800, 1]], 0.15, 0.06, 'sine', 0.002, 0.05); },
    bird(o = {}) { const t0 = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2800 + Math.random() * 2000; for (let k = 0; k < n; k++) { const t = t0 + k * (0.09 + Math.random() * 0.08), os = ctx.createOscillator(), g = ctx.createGain(); os.frequency.setValueAtTime(base, t); os.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.7), t + 0.07); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(o.v || 0.03, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0003, t + 0.08); os.connect(g).connect(N.master); os.start(t); os.stop(t + 0.1); } },
    gravel() { noiseHit(3500, 0.6, 0.06, 0.05); },
    thud(o = {}) { const v = o.v || 0.4; tone([[52, 1], [83, 0.5]], 0.32, v, 'sine', 0.002); noiseHit(260, 0.6, 0.18, v * 0.9, 0, 'lowpass', N.nb); noiseHit(1400, 0.5, 0.07, v * 0.25); },
    chirp(o = {}) { noiseHit(1700, 2.2, 0.13, 0.16 * (o.v || 1)); },                       // Reifen beisst beim Aufsetzen
    whoosh(o = {}) { noiseHit(520, 0.7, 0.5, 0.35 * (o.v || 1), 0, 'bandpass', N.nb); },   // knapp vorbei
    tick() { tone([[1650, 1]], 0.05, 0.05, 'square', 0.001); },
    score(o = {}) { const b = 330 * Math.pow(2, clamp(o.n || 0, 0, 12) / 12); tone([[b, 1], [b * 1.5, 0.5]], 0.22, 0.06, 'triangle', 0.003); tone([[b * 2, 1]], 0.3, 0.045, 'triangle', 0.003, 0.06); }
  };
  let myHorn = null;
  function setHorn(onH) {
    if (!on) return;
    if (onH && !myHorn) { const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 415; const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 422; const lp = N.filt('bandpass', 900, 0.8), g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.16, ctx.currentTime, 0.01); o.connect(lp); o2.connect(lp); lp.connect(g).connect(N.master); o.start(); o2.start(); myHorn = { o, o2, g }; }
    if (!onH && myHorn) { const h = myHorn; myHorn = null; h.g.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => { h.o.stop(); h.o2.stop(); }, 150); }
  }

  // ---------- pro Bild ----------
  let limT = 0;
  function update(ph, dt, paused, env = {}) {
    if (!on) return;
    const S = ph.S, slow = env.slow || 1, rpm = Math.max(0, ph.rpm) * (slow < 1 ? 0.45 + 0.55 * slow : 1), m = paused ? 0 : 1, kill = S.crashed && S.crashT > 0.6 ? 0 : 1, v = Math.abs(S.v), thr = S.thrUse;
    const far = env.fp === false ? 1 / (1 + Math.max(0, (env.camD || 4) - 4) * 0.07) : 1;
    if (ready) {
      const E = N.E; set(E.params('rpm'), rpm, 0.006); set(E.params('thr'), clamp(thr, 0, 1), 0.008); limT = S.limiter && thr > 0.3 ? 0.3 : limT - dt; const lim = limT > 0 && thr > 0.3 && rpm > VC.red && !(S.cutT > 0); E.params('lim').value = lim ? 1 : 0; E.params('cut').value = S.cutT > 0 || (S.limiter && !lim) ? 1 : 0; E.params('run').value = kill;
      set(E.pre.gain, 1.15 + thr * 1.15 + rpm / 9000 * 0.35, 0.03);                 // unter Last tiefer in die Übersteuerung
      set(E.bark.gain, BK0 + 2 + thr * 4, 0.04); set(E.bite.gain, BT0 + (env.fp === false ? 5 : 2.5) + thr * 2.5 - (far < 1 ? (1 - far) * 14 : 0), 0.05);
      set(N.eg.gain, m * far * (0.72 + thr * 0.2), 0.03);
    }
    const tn = env.tunnel || 0; set(N.tS.gain, tn * 0.85, 0.08); set(N.wS.gain, 0.1 + (env.walls || 0) * 0.5, 0.15);
    const slide = clamp(S.slideR * 0.9 + S.slideF * 1.2 + Math.abs(S.beta || 0) * 1.3 + (Math.abs(S.slipR) > 2.5 && S.NR > 0 ? 0.35 : 0), 0, 1) * (v > 2 || Math.abs(S.slipR) > 3 ? 1 : 0) * (S.NR > 1 || S.NF > 1 ? 1 : 0), hard = S.onRoad !== false && !env.gravel;
    set(N.tG.gain, m * smooth(0.18, 0.8, slide) * (hard ? 0.085 : 0), 0.04); set(N.sq.frequency, 700 + slide * 260 + v * 5, 0.06); set(N.suG.gain, m * slide * (hard ? 0.12 : 0.05), 0.05);
    set(N.rG.gain, m * Math.min(0.3, v * 0.009) * (hard ? 0.6 : 1.7), 0.1); set(N.rlp.frequency, hard ? 150 + v * 5 : 360 + v * 9);
    set(N.gG.gain, m * (hard ? 0 : Math.min(0.12, v * 0.007)), 0.08);
    const w = Math.pow(v / 36, 2); set(N.wG.gain, m * (env.fp === false ? 0.35 : 1) * Math.min(0.95, w * 0.8) * (1 - tn * 0.4), 0.1); set(N.wlp.frequency, 180 + v * 13); set(N.whG.gain, m * Math.min(0.06, w * v / 36 * 0.05), 0.1);
    const scr = Math.min(1, (S.tailN || 0) / 2500) * Math.min(1, (S.tailV || 0) / 3); set(N.scG.gain, m * scr * 0.3, 0.03); set(N.scbp.frequency, 2200 + (S.tailV || 0) * 90, 0.05);
    N.traffic.forEach((T, i) => {
      const tv = (env.traffic || [])[i]; if (!tv) { set(T.g.gain, 0, 0.1); set(T.nzg.gain, 0, 0.1); T.prevD = null; return; }
      const veh = tv.v, d = Math.max(2, tv.d), cl = T.prevD == null ? 0 : (T.prevD - d) / Math.max(dt, 1e-3); T.prevD = d; const dop = 343 / (343 - clamp(cl, -45, 45)), big = veh.type === 'bus' || veh.type === 'tractor', q = veh.type === 'cyclist';
      set(T.o.frequency, (big ? 34 : 46) * (0.8 + Math.abs(veh.v) * 0.045) * dop, 0.05); set(T.g.gain, m * (q ? 0 : big ? 0.14 : 0.05) * Math.min(1, 8 / d), 0.08); set(T.nf.frequency, 700 * dop * dop, 0.04); set(T.nzg.gain, m * Math.min(1.2, 7 / d) * (q ? 0.02 : 0.2) * Math.min(1, (Math.abs(veh.v) + v) / 18), 0.05);
      if (env.listener) { const L = env.listener, r = (veh.x - L.x) * L.rx + (veh.z - L.z) * L.rz; T.pan.pan.setTargetAtTime(clamp(r / Math.max(4, d), -0.9, 0.9), ctx.currentTime, 0.05); }
    });
    if (!paused) {
      if (env.bell > 0 && Math.random() < dt * (0.6 + env.bell * 3)) sfx.cowbell({ v: 0.03 + env.bell * 0.16 });
      bellT -= dt; if (env.town && bellT <= 0) { bellT = 70 + Math.random() * 80; if (Math.random() < 0.6) sfx.churchbell({ v: 0.07 }); }
      birdT -= dt; if (birdT <= 0) { birdT = 2 + Math.random() * 6; if (v < 12 && !tn) sfx.bird({ v: env.town ? 0.025 : 0.018 }); }
    }
  }
  return {
    start, update, sfx: (name, o) => { if (on && sfx[name]) sfx[name](o); }, setHorn, buildEngine, remote,
    setVolume(v) { vol = v; if (ctx && N.master) N.master.gain.value = v; },
    suspend() { if (ctx) ctx.suspend(); }, resume() { if (ctx) ctx.resume(); },
    /** Tonspur für die Clip-Aufnahme */
    stream() { if (!ctx) return null; if (!N.rec) { N.rec = ctx.createMediaStreamDestination(); N.lim.connect(N.rec); } return N.rec.stream; },
    get started() { return on; }, get modeled() { return ready; }
  };
};

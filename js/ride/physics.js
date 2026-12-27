/* =====================================================================
   Fahrphysik Supermoto – "Full Send"
   Grundwerte = FE 501, andere Bikes überschreiben sie (js/bikes.js)
   ---------------------------------------------------------------------
   Physikalisch gerechnet:  Motor (Drehmomentkurve, Schwungmasse, Motor-
     bremse, Begrenzer), Kupplung, 6 Gänge, Reifenschlupf, Federung
     vorne/hinten, Nickbewegung am Boden, Stoppie, Heck als Kufe.
   Auf Fahrgefühl gebaut:   Schräglage (schnell, ohne Nachlauf), Wheelie-
     Balance rund um den Kipppunkt, Drift (Hinterradbremse oder Gas),
     Flugphase mit Whip, dezente Linienhilfe auf der Strasse.
   Einheiten: SI (m, kg, s, N, Nm, rad)
   ===================================================================== */
(function () {
  const g = 9.81;
  const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const approach = (v, t, up, down, dt) => v < t ? Math.min(t, v + up * dt) : Math.max(t, v - down * dt);

  // Volllast-Drehmoment an der Kurbelwelle (Nm) über Drehzahl (1/min) – offener Auspuff, freier Einlass
  const TQ0 = [[0, 0], [1000, 30], [2000, 44], [3000, 51], [4000, 55], [5000, 58], [6000, 60], [6750, 60.5], [7500, 59], [8500, 55], [9500, 48], [10200, 40]];

  window.RidePhysics = function (geo, world, spec = {}) {
    const TQ = spec.TQ || TQ0;
    const torqueAt = rpm => {
      if (rpm <= 0) return 0;
      for (let i = 1; i < TQ.length; i++) if (rpm <= TQ[i][0]) { const [r0, t0] = TQ[i - 1], [r1, t1] = TQ[i]; return t0 + (t1 - t0) * (rpm - r0) / (r1 - r0); }
      return TQ[TQ.length - 1][1];
    };
    const P = Object.assign({
      m: 185, I: 46, Jr: 1.0, Jf: 0.62, Je: 0.024,
      primary: 76 / 31, final: 50 / 14, ratios: [2.143, 1.667, 1.333, 1.08, 0.88, 0.74],
      idle: 1800, limiter: 9850, clutchCap: 185, CdA: 0.52, crr: 0.012,
      kR: 16500, F0R: 250, cR: 1350, rR: 2300, TR: 0.27,
      kF: 9800, F0F: 160, cF: 850, rF: 1500, TF: 0.25, kBump: 260000,
      brakeF: 1100, brakeR: 420, Cx: 26000,
      // Wheelie-Balance: W2 = Kippneigung (1/s²) um den Balancepunkt, kleiner als in echt -> mehr Zeit zum Spielen
      W2: 5.0,
      eb0: 4.5, eb1: 0.0024                                         // Motorbremse: Grundwert + Anteil je 1/min (Nm)
    }, spec.P), CHR = geo.sprocket || 0.1264, TL = spec.tail || [-0.42, 0.86];
    const L = geo.front[0] - geo.rear[0], cg0 = [geo.cg[0], geo.cg[1]];
    const BP = Math.atan2(cg0[0] - geo.rear[0], cg0[1]);            // Balancepunkt auf dem Hinterrad (~39°)
    const TAIL = [geo.rear[0] + TL[0], TL[1]];                      // Heckkante, setzt bei der FE bei ~64° auf
    const NR0 = P.m * g * (geo.front[0] - cg0[0]) / L, NF0 = P.m * g * (cg0[0] - geo.rear[0]) / L;
    const sagR = (NR0 - P.F0R) / P.kR, sagF = (NF0 - P.F0F) / P.kF;

    const S = {
      x: 0, z: 0, y: 0, psi: 0, v: 0, vy: 0, th: 0, wth: 0, phi: 0, wphi: 0, beta: 0,
      wR: 0, wF: 0, we: P.idle * Math.PI / 30, aR: 0, aF: 0, chain: 0,
      gear: 1, locked: false, shiftT: 0, cutT: 0, boost: 1, auto: false, autoT: 0, autoG: 0,
      thr: 0, thrUse: 0, clutchUse: 0, bF: 0, bFUse: 0, bR: 0, bRUse: 0, clutch: 0, steer: 0, body: 0,
      cRv: 0, cFv: 0, pcR: 0, pcF: 0, NR: NR0, NF: NF0, slipR: 0, slideR: 0, slideF: 0, limiter: false,
      pose: 0, kn: 0, su: 0, bH: 0, pY: 0, bpN: BP,                     // Pose: 0 sitzt, 1 Knee Knock, 2 Stand-Up; kn / su = wie weit eingenommen; bH = Left-Hand Brake
      crashed: false, crashT: 0, crashMsg: '', legOut: 0, spin: 0, scrape: 0, scrapeSide: 0,
      wheelie: { on: false, t: 0, d: 0, maxA: 0, best: 0, bestD: 0, last: null },
      stoppie: { on: false, t: 0, d: 0, best: 0, last: null }, drift: { on: false, t: 0, d: 0, maxB: 0, last: null },
      assist: 1, gp: 0, bump: 0, wTgt: 0.3, wHold: false, pop: 0, tailN: 0, tailV: 0, pcT: 0, odo: 0, airT: 0, airV: 0, steerVis: 0, yawRate: 0,
      gR: 0, gF: 0, ax: 0, onRoad: true, mu: 1.15, ev: []
    };
    const event = (t, d) => { if (S.ev.length < 24) S.ev.push(Object.assign({ t }, d)); };

    const reset = (x, z, psi) => {
      const gr = world.ground(x, z);
      Object.assign(S, { x, z, psi, y: gr.h + cg0[1], v: 0, vy: 0, th: 0, wth: 0, phi: 0, wphi: 0, beta: 0, wR: 0, wF: 0, we: P.idle * Math.PI / 30, gear: 1, locked: false, thr: 0, bF: 0, bR: 0, clutch: 0, steer: 0, body: 0,
        pose: 0, kn: 0, su: 0, bH: 0, pY: 0, bpN: BP, crashed: false, crashT: 0, pcR: sagR, pcF: sagF, airT: 0, gp: 0, wHold: false, wTgt: 0.3, pop: 0, tailN: 0, tailV: 0, pcT: 0, legOut: 0, scrape: 0, slideR: 0, slideF: 0, spin: 0 });
      const hx = Math.cos(psi), hz = -Math.sin(psi);
      const gR = world.ground(x + hx * (geo.rear[0] - cg0[0]), z + hz * (geo.rear[0] - cg0[0])).h, gF = world.ground(x + hx * (geo.front[0] - cg0[0]), z + hz * (geo.front[0] - cg0[0])).h;
      S.gp = S.th = Math.atan2(gF - gR, L); S.y = (gR + gF) / 2 + cg0[1] / Math.cos(S.th) + 0.02;
      S.wheelie.on = S.stoppie.on = S.drift.on = false;
    };

    let cgx = cg0[0], cgy = cg0[1];
    const rel = (px, py) => { const dx = px - cgx, dy = py - cgy, c = Math.cos(S.th), s = Math.sin(S.th); return [dx * c - dy * s, dx * s + dy * c]; };
    const In = { body: 0, steer: 0 };                               // geglättete/rohe Eingaben für sub()

    function step(dt, inp) {
      if (S.crashed) {
        S.crashT += dt; S.v *= Math.max(0, 1 - 1.7 * dt);
        S.phi = approach(S.phi, Math.sign(S.phi || 1) * 1.38, 3.2, 3.2, dt); S.th = approach(S.th, S.gp, 2, 2, dt); S.beta += Math.sign(S.phi || 1) * S.v * 0.06 * dt;
        S.x += Math.cos(S.psi) * S.v * dt; S.z -= Math.sin(S.psi) * S.v * dt;
        const gr = world.ground(S.x, S.z); S.y = lerp(S.y, gr.h + 0.32, 1 - Math.exp(-7 * dt));
        S.wR *= 0.97; S.wF *= 0.97; S.we = approach(S.we, 0, 200, 260, dt); S.thr = S.thrUse = 0; S.aR += S.wR * dt; S.aF += S.wF * dt; return;
      }
      const pro = S.assist === 0, v = Math.abs(S.v), rpm = S.we * 30 / Math.PI, thR = S.th - S.gp, rear = S.NR > 1, front = S.NF > 1;
      // ---------- Pose: Knie auf den Sattel oder ganz aufstehen ----------
      const poseOk = p => v > 1.6 && Math.abs(S.phi) < (p === 2 ? 0.62 : 0.86);
      if (inp.pose) { if (S.pose === inp.pose) S.pose = 0; else if (v > 2.4 && poseOk(inp.pose)) { S.pose = inp.pose; event('pose', { p: inp.pose }); } else event('poseNo', { slow: v <= 2.4 }); }
      else if (S.pose && !poseOk(S.pose)) S.pose = 0;              // fast im Stand oder tief in der Kurve setzt er sich von selbst
      S.kn = approach(S.kn, S.pose === 1 ? 1 : 0, 2.6, 3, dt); S.su = approach(S.su, S.pose === 2 ? 1 : 0, 1.7, 2.2, dt);
      const hand = S.su > 0.3; S.bpN = BP - 0.03 * S.kn - 0.065 * S.su;     // höherer Schwerpunkt: der Kipppunkt kommt früher
      // ---------- Hände: schnell, aber nicht digital ----------
      S.thr = inp.analog ? inp.throttle : approach(S.thr, inp.throttle, 6.5, 12, dt);
      S.bF = inp.analog ? inp.brakeF : approach(S.bF, inp.brakeF, S.bF < 0.55 ? 6 : 1.4, 12, dt);
      S.bR = approach(S.bR, Math.max(inp.brakeR, inp.brakeH || 0), 9, 12, dt);
      if (S.wHold && !front) { S.bR = Math.max(S.bR, approach(S.bRw || 0, inp.brakeF, 9, 12, dt)); S.bRw = inp.brakeF ? S.bR : 0; S.bF = 0; } else S.bRw = 0;
      S.bH = Math.min(S.bR, hand ? S.bR : approach(S.bH, inp.brakeH || 0, 9, 12, dt));      // im Stand-Up steht kein Fuss am Pedal: alles läuft über die linke Hand
      const wasClutch = S.clutch; S.clutch = approach(S.clutch, inp.clutch, 16, 14, dt);
      { const turn = S.steer * inp.steer < 0 || Math.abs(inp.steer) < Math.abs(S.steer), sr = inp.analog ? 11 : turn ? 8.5 : Math.abs(S.steer) < 0.55 ? 6.5 : 2.8; S.steer = approach(S.steer, inp.steer, sr, sr, dt); }
      S.body = approach(S.body, clamp(inp.body + (S.wHold ? 0 : 0) + (front && !rear ? 0 : 0), -1, 1), 5, 5, dt);
      In.body = inp.body; In.steer = inp.steer;
      S.thrUse = S.thr; S.bRUse = S.bR; S.bFUse = S.bF; S.clutchUse = S.clutch;

      // ---------- Schalten ----------
      S.shiftT -= dt; S.cutT -= dt;
      // Von Hand oder automatisch (S.auto). Leerlauf nur im Stand mit gezogener Kupplung.
      let up = inp.shiftUp, down = inp.shiftDown; S.autoT -= dt; S.autoG = Math.max(inp.throttle, S.autoG - 0.35 * dt);     // autoG: wie sportlich gerade gefahren wird, klingt langsam ab
      if (up || down) S.autoT = 2.5;                                // wer selbst schaltet, hat kurz Vorrang
      else if (S.auto && S.autoT <= 0 && S.clutch < 0.3) {
        if (S.gear === 0) up = S.thr > 0.05;
        else if (rear) {
          // Drehzahl aus dem Tempo über Grund: ein durchdrehendes oder blockiertes Rad löst nichts aus
          const at = q => v / geo.rR * P.primary * P.final * P.ratios[q - 1] * 30 / Math.PI, hi = (S.wheelie.on ? 0.94 : lerp(0.47, 0.94, S.autoG)) * P.limiter, now = at(S.gear);
          if (S.gear < 6 && inp.throttle > 0.05 && S.thr > 0.1 && rpm > hi && now > hi * 0.8) up = true;
          else if (S.gear > 1 && now < (S.wheelie.on ? 2600 : lerp(3000, 5200, S.autoG)) && at(S.gear - 1) < hi * 0.86) down = true;
          if (up || down) S.autoT = up ? 0.35 : 0.22;
        }
      }
      if (up && S.shiftT <= 0.05 && S.gear < 6) { S.gear++; S.shiftT = 0.12; S.cutT = 0.06; S.locked = false; event('up'); }
      if (down && S.shiftT <= 0.05 && (S.gear > 1 || (S.gear === 1 && v < 1 && S.clutch > 0.5))) {
        const nr = S.gear > 1 ? S.wR * P.primary * P.final * P.ratios[S.gear - 2] * 30 / Math.PI : 0;
        if (nr > P.limiter + 700) event('deny');                   // würde den Motor überdrehen
        else { S.gear--; S.shiftT = 0.12; S.locked = false; event('down'); if (S.gear > 0 && S.thr < 0.3) S.we = Math.min(P.limiter * 0.105, S.we + 160); }   // Zwischengas
      }

      // ---------- Wheelie: Absicht, Zielhöhe, Aufreissen ----------
      const back = inp.body < -0.3, fwd = inp.body > 0.3;
      if (wasClutch > 0.6 && inp.clutch < 0.5 && S.thr > 0.4 && rpm > 4200 && S.gear > 0 && S.gear < 5 && v < 26 && !S.popped) { S.pop = 1; S.popped = true; S.wWant = 1.2; }   // Kupplung schnalzen
      if (S.clutch > 0.6) S.popped = false;
      if (back && S.thr > 0.35 && v > 1.2 && rear && front) { S.pop = Math.min(1, S.pop + dt * (v < 24 ? 5 : 3)); S.wWant = 0.7; } else S.pop = Math.max(0, S.pop - dt * 5);
      S.wWant = Math.max(0, (S.wWant || 0) - dt);
      const up1 = !front && (rear || S.tailN > 1);
      if (up1 && thR > 0.045) {
        if (!S.wHold && (S.wWant > 0 || back)) { S.wHold = true; S.wTgt = thR + 0.06; }
        if (S.wHold) {
          // Drehgeschwindigkeit aus dem, was Hände und Füsse gerade tun (rad/s)
          const d = thR - S.bpN, pull = clamp(S.ax / 5, 0.62, 1), soft = S.assist === 2 ? 0.75 : 1;
          const gas = S.thr * (0.5 + 1.5 * clamp(-d, 0, 0.6)) * pull * soft * (1 - S.clutch);           // Gas: Front kommt höher, oben sanfter
          const fall = d < -0.035 ? -(0.06 + 1.5 * (-d - 0.035)) : d > 0.035 ? (0.05 + 0.6 * (d - 0.035)) * (S.assist === 2 ? 0.5 : 1) : 0;   // Schwerkraft: am Kipppunkt neutral
          const foot = -1.5 * S.bR * Math.min(1, v / 2.5), body = -inp.body * (fwd ? 0.6 : 0.48), sway = S.assist === 2 ? 0 : (0.085 * Math.sin(S.wPh = (S.wPh || 0) + dt * 1.5) + 0.05 * Math.sin(S.wPh * 2.3 + 1)) * Math.min(1, v / 4);   // steht nie ganz still
          S.wRate = gas + fall + foot + body + sway;
          S.wTgt = clamp(S.wTgt + S.wRate * dt, thR - 0.3, thR + 0.3); S.wTgt = clamp(S.wTgt, -0.05, 2.1);
        }
      } else if (front && S.wWant <= 0) S.wHold = false;
      // Kontrolle beim Bremsen: Heck bleibt handhabbar (Körper nach vorn = Stoppie gewollt)
      if (!pro) { const want = fwd ? clamp(1 - (-thR - 0.2) / 0.42 * 1.3 + S.wth * 0.3, 0.1, 1) : clamp(0.16 + S.NR / (NR0 * 0.3) * 0.84 + Math.min(0, S.wth) * 0.3 - Math.max(0, -thR - 0.11) * 4, 0.04, 1); S.bMod = approach(S.bMod === undefined ? 1 : S.bMod, want, 5, 9, dt); S.bFUse = S.bF * S.bMod; }
      if (S.v < 0.5) S.bRUse = S.bR;

      const n = Math.max(1, Math.ceil(dt / (1 / 480))), h = dt / n;
      for (let i = 0; i < n; i++) { sub(h); if (S.crashed) break; }

      // ---------- Bein raus: rein in die Kurve, Fuss nach vorn ----------
      const side = Math.sign(S.phi || 0), ent = Math.abs(S.phi) > 0.5 || Math.abs(S.beta) > 0.16;
      if (S.pose || S.kn > 0.05 || S.su > 0.05) S.legOut = 0;
      else if (ent && v > 5 && v < 27 && S.thr < 0.95 && !up1 && (S.bF > 0.15 || S.bR > 0.15 || Math.abs(S.beta) > 0.16 || Math.abs(S.phi) > 0.68)) S.legOut = side; else if (Math.abs(S.phi) < 0.24 || v < 4 || up1) S.legOut = 0;

      // ---------- Wertung ----------
      const tR2 = S.th - S.gp, rec = (o, on, start, tick, end) => { if (on) { if (!o.on) { o.on = true; o.t = o.d = 0; start(); } o.t += dt; o.d += v * dt; o.grace = 0.18; tick(); } else if (o.on) { o.grace -= dt; if (o.grace <= 0) { o.on = false; end(); } } };
      const W = S.wheelie, St = S.stoppie, Dr = S.drift;
      rec(W, S.NF < 1 && (S.NR > 0 || S.tailN > 0) && tR2 > (W.on ? 0.05 : 0.12) && v > 2, () => { W.maxA = 0; }, () => { W.maxA = Math.max(W.maxA, tR2); }, () => { if (W.t > 0.6) { W.last = { t: W.t, d: W.d, a: W.maxA, rec: W.d > W.bestD }; W.best = Math.max(W.best, W.t); W.bestD = Math.max(W.bestD, W.d); } });
      rec(St, S.NR < 1 && S.NF > 0 && tR2 < -0.06 && v > 1, () => {}, () => {}, () => { if (St.t > 0.35) { St.last = { t: St.t, d: St.d }; St.best = Math.max(St.best, St.d); } });
      rec(Dr, Math.abs(S.beta) > (Dr.on ? 0.12 : 0.2) && S.NR > 1 && v > 5, () => { Dr.maxB = 0; }, () => { Dr.maxB = Math.max(Dr.maxB, Math.abs(S.beta)); }, () => { if (Dr.t > 0.45) Dr.last = { t: Dr.t, d: Dr.d, b: Dr.maxB }; });
    }

    function crash(msg) { if (S.crashed) return; S.crashed = true; S.crashT = 0; S.crashMsg = msg; S.wheelie.on = S.stoppie.on = S.drift.on = false; S.legOut = 0; S.pose = S.kn = S.su = S.bH = S.pY = 0; cgx = cg0[0]; cgy = cg0[1]; }

    function sub(h) {
      cgx = cg0[0] + S.body * 0.085; const pY = 0.07 * sstep(0, 1, S.kn) + 0.15 * sstep(0, 1, S.su), dY = pY - S.pY; cgy = cg0[1] - Math.abs(S.body) * 0.035 + pY;
      if (dY) { S.pY = pY; S.y += dY * Math.cos(S.th); S.x -= Math.cos(S.psi) * dY * Math.sin(S.th); S.z += Math.sin(S.psi) * dY * Math.sin(S.th); }      // der Schwerpunkt wandert, das Motorrad bleibt, wo es ist
      const pro = S.assist === 0, hx = Math.cos(S.psi), hz = -Math.sin(S.psi), cth = Math.max(0.3, Math.cos(S.th)), v = S.v, av = Math.abs(v);

      // ---------- Federung & Bodenkontakt ----------
      const wheel = (ax, ay, sag, r, k, F0, cd, cr, T, prevKey) => {
        const top = rel(ax, ay - sag), gx = S.x + hx * top[0], gz = S.z + hz * top[0], gr = world.ground(gx, gz);
        const slope = (world.ground(gx + hx * 0.4, gz + hz * 0.4).h - world.ground(gx - hx * 0.4, gz - hz * 0.4).h) / 0.8, c = ((gr.h + r) - (S.y + top[1])) / cth;
        let N = 0, cv = 0;
        if (c > 0) { const vel = (c - S[prevKey]) / h; let F = F0 + k * Math.min(c, T) + (c > T ? P.kBump * (vel > 0 ? 1 : 0.16) * (c - T) : 0) + (vel > 0 ? cd : cr) * vel; N = Math.min(60000, Math.max(0, F) / cth); cv = Math.min(c, T + 0.01); }
        S[prevKey] = Math.max(c, 0); return { N, c: cv, rx: top[0], ry: top[1], gh: gr.h, mu: gr.mu, road: gr.road, slope };
      };
      const wr = wheel(geo.rear[0], geo.rear[1], sagR, geo.rR, P.kR, P.F0R, P.cR, P.rR, P.TR, 'pcR'), wf = wheel(geo.front[0], geo.front[1], sagF, geo.rF, P.kF, P.F0F, P.cF, P.rF, P.TF, 'pcF');
      const wasAir = S.NR === 0 && S.NF === 0 && S.tailN === 0, wasFront = S.NF > 0;
      S.gp += (Math.atan2(wf.gh - wr.gh, Math.max(0.5, wf.rx - wr.rx)) - S.gp) * Math.min(1, h * 12);
      S.cRv = wr.c - sagR; S.cFv = wf.c - sagF; S.NR = wr.N; S.NF = wf.N; S.gR = wr.gh; S.gF = wf.gh; S.onRoad = wr.road; S.mu = wr.mu;
      const air = wr.N === 0 && wf.N === 0 && S.tailN === 0;
      if (!wasFront && wf.N > 0 && av > 3) event('front', { hit: Math.max(0, -S.wth) });

      // ---------- Reifen längs ----------
      const tanPhi = Math.abs(Math.tan(S.phi)) * 0.48;
      const tire = (N, mu, w, r, J, vAx) => {
        if (N <= 0) return { F: 0, sat: 0 };
        const Ks = P.Cx / Math.max(Math.abs(vAx), 2.5), Ke = Ks / (1 + h * Ks * (r * r / J + 1 / P.m)), want = Ke * (w * r - vAx), A = mu * N * Math.sqrt(Math.max(0.12, 1 - Math.pow(tanPhi / mu, 2))), sat = N > 250 ? Math.abs(want) / Math.max(A, 1) : 0;
        return { F: Math.abs(want) <= A ? want : Math.sign(want) * A * 0.92, sat };
      };
      const G = S.gear > 0 ? P.primary * P.ratios[S.gear - 1] * P.final : 0, JrEff = S.locked && G > 0 ? P.Jr + P.Je * G * G : P.Jr;
      const vAxR = v - S.wth * wr.ry, vAxF = v - S.wth * wf.ry, tR = tire(wr.N, wr.mu, S.wR, geo.rR, JrEff, vAxR), tF = tire(wf.N, wf.mu, S.wF, geo.rF, P.Jf, vAxF);
      S.slipR = S.wR * geo.rR - vAxR; S.slideR = lerp(S.slideR, clamp(tR.sat - 1, 0, 1.5), 0.02); S.slideF = lerp(S.slideF, clamp(tF.sat - 1, 0, 1.5), 0.02);

      // ---------- Motor, Kupplung, Getriebe ----------
      const rpm = S.we * 30 / Math.PI;
      if (rpm > P.limiter) S.limiter = true; else if (rpm < P.limiter - 420) S.limiter = false;      // hörbar harter Begrenzer
      let thrE = S.cutT > 0 || S.limiter ? 0 : S.thrUse;
      if (!pro && S.slipR > 5 && !S.beta && tR.sat > 1) thrE *= clamp(1 - (S.slipR - 5) / 9, 0.35, 1);        // sinnloses Durchdrehen dämpfen
      const thrMap = 1 - Math.pow(1 - thrE, 1 + 2.4 * clamp(1 - rpm / 10000, 0, 1));
      let Te = torqueAt(rpm) * S.boost * thrMap - (P.eb0 + P.eb1 * rpm) * Math.pow(1 - thrE, 2) * (S.wHold && S.NF === 0 ? 0.55 : 1); if (rpm < P.idle) Te += (P.idle - rpm) * 0.04;
      const engage = Math.max(sstep(1900, 3400, rpm), sstep(2000, 2900, G * S.wR * 30 / Math.PI)) * (1 - S.clutchUse) * (S.wR < -1 ? 0.3 : 1), cap = P.clutchCap * engage, roll = P.crr * wr.N * geo.rR * Math.tanh(S.wR * 3), TwR = -tR.F * geo.rR - roll;
      let Tdrive = 0, Tcl = 0;
      if (G > 0 && cap > 0.5) {
        if (S.locked) { const al = (Te * G + TwR) / (P.Jr + P.Je * G * G), Tc = Te - P.Je * G * al; if (Math.abs(Tc) > cap) S.locked = false; else { S.wR += al * h; S.we = G * S.wR; Tdrive = Tc * G; Tcl = Tc; } }
        if (!S.locked) {
          const slip = S.we - G * S.wR, Tc = cap * Math.tanh(slip / 2); S.we += (Te - Tc) / P.Je * h; S.wR += (Tc * G + TwR) / P.Jr * h; Tdrive = Tc * G; Tcl = Tc;
          const ns = S.we - G * S.wR; if (Math.sign(ns) !== Math.sign(slip) || Math.abs(ns) < 0.6) { const wc = (P.Je * G * S.we + P.Jr * S.wR) / (P.Je * G * G + P.Jr); S.wR = wc; S.we = G * wc; S.locked = true; }
        }
      } else { S.locked = false; S.we += Te / P.Je * h; S.wR += TwR / P.Jr * h; }
      if (S.we < 0) S.we = 0;
      const brake = (key, J, Tb) => { const w = S[key], dw = Math.min(Math.abs(w), Tb / J * h); S[key] = w - Math.sign(w) * dw; return -Math.sign(w) * dw * J / h; };
      const drifting = Math.abs(S.beta) > 0.1, TbR = brake('wR', S.locked ? JrEff : P.Jr, P.brakeR * S.bRUse * (drifting ? 0.55 : 1)); if (S.locked && G > 0) S.we = G * S.wR;
      S.wF += (-tF.F * geo.rF - P.crr * wf.N * geo.rF * Math.tanh(S.wF * 3)) / P.Jf * h; const TbF = brake('wF', P.Jf, P.brakeF * S.bFUse); if (wf.N === 0) S.wF *= 1 - 0.15 * h;

      // ---------- Längs & vertikal ----------
      const FsR = -wr.N * wr.slope, FsF = -wf.N * wf.slope, scrub = !air ? -Math.sign(v) * P.m * g * wr.mu * Math.min(0.5, Math.abs(Math.sin(S.beta))) * (S.thr > 0.5 ? 0.12 : 0.42) : 0;
      const Fx = tR.F + tF.F + FsR + FsF - 0.6 * P.CdA * v * av + scrub; S.ax = Fx / P.m; S.v += S.ax * h; S.vy += ((wr.N + wf.N) / P.m - g) * h;
      let tau = wr.rx * wr.N + wf.rx * wf.N - wr.ry * (tR.F + FsR) - wf.ry * (tF.F + FsF) + Tdrive + (Te - Tcl) + TbR + TbF;

      // Heck schleift
      { const tp = rel(TAIL[0], TAIL[1]), tgx = S.x + hx * tp[0], tgz = S.z + hz * tp[0], tg = world.ground(tgx, tgz).h, c = tg - (S.y + tp[1]); let N = 0;
        if (c > 0) { const vel = (c - S.pcT) / h; N = clamp(52000 * c + (vel > 0 ? 2600 : 900) * vel, 0, 40000); const vT = v - S.wth * tp[1], Ft = -Math.tanh(vT * 4) * 0.34 * N; S.v += Ft / P.m * h; S.vy += N / P.m * h; tau += tp[0] * N - tp[1] * Ft * 0.35; S.tailV = Math.abs(vT); S.tailP = [tgx, tg, tgz]; } else S.tailV = 0;
        S.pcT = Math.max(c, 0); S.tailN = N; }

      // ---------- Nicken ----------
      const thR = S.th - S.gp, bodyIn = In.body, thr = S.thr;
      if (air && S.tailN === 0) {
        // Flug: Körper steuert die Nase, vor der Landung richtet sich die Maschine zum Hang aus
        const tl = S.vy < 0 ? clamp((S.y - cgy - Math.max(wr.gh, wf.gh)) / Math.max(1, -S.vy), 0, 2) : 2, k = pro ? 0.25 : lerp(1.6, 0.55, sstep(0.15, 0.9, tl));
        S.wth += ((S.gp + 0.05 - S.th) * 13 * k - S.wth * 4.2 - bodyIn * 6.5 * (tl > 0.25 ? 1 : 0.4)) * h;
      } else if (wf.N === 0 && wr.N > 0 && S.tailN === 0 && thR > 0.03) {
        // Wheelie: umgekehrtes Pendel um den Kipppunkt + Reflexe des Fahrers
        const over = thR - S.bpN;
        if (S.wHold && !pro) S.wth += (62 * (S.wTgt - thR) + 13.5 * ((S.wRate || 0) - S.wth) + 0.12 * Math.sin(S.odo * 0.9)) * h;      // folgt Gas, Bremse und Körper ohne Verzögerung
        else {
        const tgt = 0;
        const grav = P.W2 * Math.sin(over), brk = -8.5 * S.bRUse * Math.min(1, av / 3), base = grav + 4.6 * clamp(tR.F / (P.m * g), -1, 1) + brk - bodyIn * 1.6 - 1.6 * S.wth;
        const want = 21 * (tgt - thR) - 7.6 * S.wth, fade = lerp(1, 0.42, sstep(0.1, 0.65, over));
        const uUp = (S.wHold ? 0.75 + 8 * thr : 0.2) * (S.v > 0.5 ? 1 : 0.3), uDn = (pro ? 3 : S.assist === 2 ? 9 : 6) * (bodyIn > 0.3 ? Math.max(0.8, fade) + 0.35 : fade);
        S.wth += (S.wHold ? base : base + clamp(want - base, -uDn, uUp)) * h; }
        if (thR < 0.12) S.wth = Math.max(S.wth, -1.9);                // weich absetzen
      } else {
        tau -= 16 * S.wth;
        if (S.pop <= 0 && !S.wHold && !air && thR > 0.05) tau -= P.m * g * L * clamp((thR - 0.05) * 4, 0, 0.5) * (Math.abs(S.phi) > 0.35 || Math.abs(S.beta) > 0.1 ? 1 : 0.4);   // kein ungewolltes Steigen, vor allem nicht in Schräglage
        if (S.pop > 0 && wr.N > 0 && S.v > 0.5 && thR < 0.16) tau += S.pop * P.m * g * 0.66 * (S.gear > 3 ? 1.12 : 1);   // Vorderrad hochreissen
        if (S.tailN > 0) { const t2 = S.wHold ? S.wTgt : 1; tau += P.I * clamp(46 * (t2 - thR) - 9 * S.wth, -(pro ? 6 : 10) * (bodyIn > 0.3 ? 1.5 : 1), (S.wHold ? 8 : 2) + 9 * thr * sstep(1.2, 1.45, S.wTgt) + (bodyIn < -0.3 ? 5 : 0) + 6 * (1 - sstep(3, 11, av))) - S.bRUse * 520; }
        S.wth += tau / P.I * h;
      }
      S.wth = clamp(S.wth, -7, 7); S.th += S.wth * h; S.y += S.vy * h;

      // ---------- Landung ----------
      if (air) { S.airT += h; S.airV = S.vy; }
      else { if (wasAir && S.airT > 0.22) { event('land', { air: S.airT, vy: -S.airV }); S.phi *= 0.7; if (!pro) { S.vy = Math.max(S.vy, -9); } } if (!wasAir) S.airT = 0; }

      // ---------- Schräglage, Drift, Gieren ----------
      const mu = Math.max(wr.mu, 0.4), wUp = wf.N === 0 && !air ? sstep(0.09, 0.2, S.th - S.gp) : 0, grip = mu * g * (wr.road ? 1.46 : 1.12), lowV = sstep(1.0, 7, av), st = S.steer;
      let aT = st * grip * lerp(1, 0.9, sstep(26, 46, av)) * lowV;
      const fl = S.assist > 0 && world.flow ? world.flow(S.x, S.z, hx, hz, av) : null;
      if (fl && !air) {                                                        // Linienhilfe: Strasse "zieht" sanft mit, Lenken wirkt relativ dazu
        const A = (S.assist === 2 ? 0.8 : 0.26) * (1 - sstep(0.4, 0.85, Math.abs(fl.he))) * sstep(5, 12, av), same = st * fl.k >= 0 ? 1 : 1 - 0.75 * Math.abs(st), free = 1 - Math.min(1, Math.abs(st) * 1.3);
        const edge = Math.abs(fl.lat) - (fl.w / 2 - 1.1);
        aT += A * (clamp(fl.k * av * av, -grip, grip) * same - fl.he * av * 1.9 * free - (edge > 0 ? Math.sign(fl.lat) * Math.min(1.4, edge) * 2.6 : 0));
      }
      aT *= lerp(1, 0.58, wUp);                              // im Wheelie lenkt man mit dem Körper
      aT = clamp(aT, -grip * 1.04, grip * 1.04);
      let phiT = Math.atan(aT / g); if (air) phiT = st * (pro ? 0.62 : S.vy < -3 ? 0.2 : 0.5) * sstep(0.12, 0.35, S.airT);   // vor der Landung richtet sich der Fahrer auf
      const kphi = air ? 26 : 88, dphi = air ? 9 : 16.5; S.wphi += ((phiT - S.phi) * kphi - S.wphi * dphi) * h; S.wphi = clamp(S.wphi, -4.8, 4.8); S.phi += S.wphi * h;

      // Drift: Hinterradbremse stellt quer, Gas hält den Winkel, Gegenlenken richtet auf
      const dir = Math.abs(st) > 0.15 ? Math.sign(st) : Math.sign(S.beta || S.phi), loose = wr.road ? 1 : 1.35, B = Math.abs(S.beta); let bT = 0;
      if (wr.N > 0 && wUp < 0.3 && av > 4.5) {
        if (B < 0.08) S.slid = false;
        if (S.bR > 0.25 && Math.abs(st) > 0.2) { S.slid = true; bT = (0.3 + 0.46 * Math.abs(st)) * S.bR * sstep(4.5, 9, av); }
        if (S.thr > 0.55 && Math.abs(st) > 0.45) { if (S.slid && B > 0.13 && dir === Math.sign(S.beta)) bT = Math.max(bT, (0.2 + 0.24 * S.thr * Math.abs(st)) * lerp(1, 0.55, sstep(20, 34, av))); }
        bT = Math.min(0.88, bT * loose) * dir;
      }
      if (air) { bT = st * 0.75 * sstep(0.18, 0.4, S.airT) * (S.vy < -2.5 && !pro ? 0.15 : 1); }                                // Whip
      S.beta += (bT - S.beta) * (Math.abs(bT) > B ? (air ? 3.2 : 4.6) : (air ? 4.5 : bT ? 3.6 : 8)) * h; if (Math.abs(S.beta) < 0.002) S.beta = 0;
      if (!air) S.slideR = Math.max(S.slideR, clamp((B - 0.1) * 1.6, 0, 1));

      const rDyn = av > 0.6 ? clamp(1.12 * g * Math.tan(S.phi) / av, -3.4, 3.4) : 0, delta = st * 0.62 * (1 - sstep(2.5, 9, av)), wB = sstep(2.5, 7.5, av);
      let r = air ? (fl && Math.abs(fl.he) < 0.45 ? (clamp(fl.k * av, -0.3, 0.3) * 0.95 - fl.he * 0.55 - clamp(fl.lat / fl.w, -0.7, 0.7) * 0.1) * sstep(0.05, 0.2, S.airT) * sstep(8, 16, av) : 0) : lerp(v * Math.tan(delta) / L, rDyn, Math.max(wB, wUp)); if (!air) r += S.beta * (S.bR > 0.25 ? 0.95 : 0.35);
      S.yawRate = r; S.psi -= r * h;
      S.steerVis = lerp(S.steerVis, clamp(Math.atan(L * r / Math.max(av, 0.5)) * 0.8 - S.beta * 0.75, -0.62, 0.62) + (wB < 1 ? delta * (1 - wB) : 0) * 0.6 + wUp * st * 0.12, 0.045);

      // ---------- Position ----------
      S.x += hx * v * h; S.z += hz * v * h; S.odo += av * h; S.aR += S.wR * h; S.aF += S.wF * h; S.chain += S.wR * h * CHR;

      // ---------- Leitplanke / Tunnelwand: entlangschrammen statt sterben ----------
      S.scrape = Math.max(0, S.scrape - h * 5);
      const wall = world.wall && world.wall(S.x, S.z, S.y - cgy);
      if (wall) {
        const into = -(hx * wall.nx + hz * wall.nz); S.x += wall.nx * wall.pen; S.z += wall.nz * wall.pen;
        if (into > 0) { const hit = into * av; if (hit > (pro ? 9 : 17)) { crash(wall.msg || (wall.tunnel ? 'In die Tunnelwand' : 'In die Leitplanke')); return; }
          const tx = wall.tx * Math.sign(hx * wall.tx + hz * wall.tz || 1), tz = wall.tz * Math.sign(hx * wall.tx + hz * wall.tz || 1); S.psi = Math.atan2(-(tz * 0.985 + wall.nz * 0.17), tx * 0.985 + wall.nx * 0.17); S.v *= 1 - Math.min(0.45, into * 0.55); S.scrape = Math.min(1, 0.4 + hit / 8); S.scrapeSide = Math.sign(-hz * wall.nx + hx * wall.nz) * -1; S.bump = Math.min(1, hit / 8); if (hit > 1.5) event('wall', { hit }); }
      }

      // ---------- Stürze: nur wenn wirklich nichts mehr geht ----------
      const rl = S.th - S.gp;
      if (rl > (pro ? 1.8 : 1.98)) crash('Zu viel Full Send – übers Heck');
      else if (rl < (pro ? -0.85 : -1.05) && !air) crash('Über den Lenker');
      else if (S.vy < (pro ? -12 : -21) && !air) crash('Zu hart gelandet');
      else {
        // Fahrzeuge zuerst: streifen = entlangschrammen, leicht auffahren = Stoss, erst ein harter Aufprall wirft ab
        const b = !air && world.brush && (world.brush(S.x + hx * 0.9, S.z + hz * 0.9, hx * v, hz * v) || world.brush(S.x, S.z, hx * v, hz * v));
        if (b && b.close < (pro ? 6 : b.side ? 15 : 12)) {
          S.x += b.nx * (b.pen + 0.04); S.z += b.nz * (b.pen + 0.04);
          if (b.side) { const s = Math.sign(hx * b.fx + hz * b.fz || 1), tx = b.fx * s + b.nx * 0.09, tz = b.fz * s + b.nz * 0.09; S.psi = Math.atan2(-tz, tx); S.v *= 1 - Math.min(0.3, b.close * 0.03); S.scrape = Math.min(1, 0.45 + b.close / 10); S.scrapeSide = Math.sign(-hz * b.nx + hx * b.nz) * -1; S.bump = Math.min(1, 0.25 + b.close / 10); event('wall', { hit: b.close }); }
          else { S.v = Math.max(-2, (hx * b.fx + hz * b.fz) * b.v - Math.min(2, b.close * 0.2)); S.bump = 0.7; S.th = Math.min(S.th, S.gp + 0.3); S.wth = Math.min(S.wth, 0); event('bonk'); }
          return;
        }
        const hit = world.hitObstacle(S.x + hx * 0.9, S.z + hz * 0.9) || world.hitObstacle(S.x, S.z);
        if (hit) { if (av > (pro ? 6 : 13)) crash('Zusammenstoss'); else { S.v = -Math.sign(v || 1) * Math.min(1.8, av * 0.25); S.x -= hx * 0.2 * Math.sign(v || 1); S.z -= hz * 0.2 * Math.sign(v || 1); S.bump = 0.6; S.th = Math.min(S.th, S.gp + 0.3); S.wth = Math.min(S.wth, 0); event('bonk'); } }
      }
      if (!Number.isFinite(S.x + S.y + S.z + S.th + S.v + S.we)) reset(world.spawn ? world.spawn.x : 0, world.spawn ? world.spawn.z : 0, world.spawn ? world.spawn.heading : 0);
    }
    return { P, S, BP, step, reset, sag: { R: sagR, F: sagF }, get rpm() { return S.we * 30 / Math.PI; }, get speedKmh() { return Math.abs(S.v) * 3.6; }, get cg() { return [cgx, cgy]; }, gearRatio: k => P.primary * P.ratios[k - 1] * P.final, torqueAt };
  };
})();

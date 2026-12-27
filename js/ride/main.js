/* =====================================================================
   Fahrmodus: Szene, GoPro-Kameras, Eingaben, HUD, Karte, Pause, Clips
   ===================================================================== */
window.Ride = {
  async start(THREE, A) {
    const $ = s => document.querySelector(s);
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v, lerp = (a, b, t) => a + (b - a) * t;
    const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
    const H = window.makeHelpers(THREE, A);
    const setLoad = (p, t) => { $('#load').style.width = Math.round(p * 100) + '%'; if (t) $('#loadTxt').textContent = t; };
    const breathe = () => new Promise(r => setTimeout(r, 20));
    // Mit Freunden: Raum aus der Lobby wieder aufnehmen. Ohne ?mp=1 bleibt das Netz ganz aus
    const wantMP = /[?&]mp=1(&|$)/.test(location.search), room = wantMP && window.Net ? window.Net.resume() : null; if (room) room.setStat('laden');

    // ---------- Renderer ----------
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    // Integrierte Grafik startet mit weniger Bildpunkten: flüssig fahren ist wichtiger als die letzte Schärfe
    const gl0 = renderer.getContext(), di = gl0.getExtension('WEBGL_debug_renderer_info'), gpu = di ? String(gl0.getParameter(di.UNMASKED_RENDERER_WEBGL)) : '', weak = /Intel|Iris|UHD|Mali|Adreno|PowerVR|SwiftShader|Radeon(\(TM\))? Graphics/i.test(gpu);
    const RES = { weak, gpu, px: weak ? 1.15e6 : 3.6e6, get max() { return Math.min(devicePixelRatio * (weak ? 1 : 1.15), 1.6, Math.sqrt(this.px / (innerWidth * innerHeight))); }, scale: 1 };
    renderer.setPixelRatio(RES.max); renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.AgXToneMapping; const EXP = 1.5; renderer.toneMappingExposure = EXP;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    $('#view').appendChild(renderer.domElement);
    const canvas = renderer.domElement;

    const scene = new THREE.Scene(), fogCol = new THREE.Color(0xb4c4d4);
    scene.fog = new THREE.Fog(fogCol, 260, 6400); scene.background = fogCol;
    const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.02, 9000);

    // ---------- Welt ----------
    setLoad(0.02, 'Strassen werden vermessen'); await breathe();
    const world = await window.RideWorld.build(THREE, A, (p, t) => setLoad(p * 0.85, t));
    scene.add(world.group);

    // Himmel als Umgebungslicht für Lack und Chrom
    const pmrem = new THREE.PMREMGenerator(renderer), envScene = new THREE.Scene();
    const skyMesh = world.group.children.find(m => m.material && m.material.isShaderMaterial);
    if (skyMesh) envScene.add(new THREE.Mesh(new THREE.SphereGeometry(40, 32, 16), skyMesh.material));
    const disk = new THREE.Mesh(new THREE.CircleGeometry(39, 32), new THREE.MeshBasicMaterial({ color: 0x5c5a50 })); disk.rotation.x = -Math.PI / 2; disk.position.y = -2; envScene.add(disk);
    scene.environment = pmrem.fromScene(envScene, 0.02).texture;
    const ENV = 0.8; scene.environmentIntensity = ENV;

    const sun = new THREE.DirectionalLight(0xffe6c4, 4.4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    const SH = 34, sc = sun.shadow.camera; sc.left = -SH; sc.right = SH; sc.top = SH; sc.bottom = -SH; sc.near = 1; sc.far = 300; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
    scene.add(sun, sun.target);
    const hemi = new THREE.HemisphereLight(0xc4d3ea, 0x5a5a3c, 0.9); scene.add(hemi);
    const lamp = new THREE.PointLight(0xffb45a, 0, 26, 1.6); scene.add(lamp);          // springt im Tunnel von Lampe zu Lampe

    // ---------- Motorrad ----------
    setLoad(0.88, 'Motorrad wird montiert'); await breathe();
    const mine = room && room.members.find(m => m.id === room.id), bike = (mine && window.Bikes.get(mine.bike)) || window.Bikes.current(), BR = bike.ride; window.Bikes.paint(bike); document.title = 'Fahren · ' + bike.name;
    const built = bike.build(THREE, H, { detail: 1.5 });
    const rig = window.RideRig.build(THREE, built, window.assembleBike(THREE, built), BR.rig);
    scene.add(rig.root);
    const geoOf = (b, bk) => { const a = b.pose ? b.pose.pitch : 0, y0 = b.pose ? b.pose.y : 0, at = (x, y) => [x * Math.cos(a) + y * Math.sin(a), -x * Math.sin(a) + y * Math.cos(a) + y0]; return { rear: at(0, 0.34), front: at(...b.geo.F), cg: (bk.ride.physics || {}).cg || [0.64, 0.80], rR: b.radii.rear, rF: b.radii.front, sprocket: b.radii.sprocket }; };
    const geo = geoOf(built, bike), RED = (BR.hud || {}).red || 9000;
    const ph = window.RidePhysics(geo, world, BR.physics), S = ph.S, IDLE = { throttle: 0, brakeF: 0, brakeR: 1, clutch: 0, steer: 0, body: 0 };
    const place = (x, z, psi) => { const a = S.assist; ph.reset(x, z, psi); S.assist = a; for (let i = 0; i < 60; i++) ph.step(1 / 60, IDLE); S.ev.length = 0; st.camInit = false; };
    const audio = window.RideAudio(BR.audio);

    // ---------- Zustand ----------
    const st = { cam: 'fp', paused: false, started: false, look: { yaw: 0, pitch: 0 }, orbit: 0, orbitP: 0, sound: true, msgT: 0, now: 0, slowT: 0, slow: 1, clipHint: 0 };
    place(world.spawn.x, world.spawn.z, world.spawn.heading);

    // ---------- Leben: Verkehr, Menschen, Tiere, Zufallsereignisse ----------
    setLoad(0.94, 'Dorf erwacht'); await breathe();
    const solid = world.hitObstacle, life = window.RideLife.create(THREE, A, world, scene, { onEvent: lifeEvent }, room ? room.seed : 0);
    function lifeEvent(type, d) {
      if (!st.started) return;
      if (type === 'horn') { const dist = Math.hypot(d.x - S.x, d.z - S.z); audio.sfx('horn', { v: 0.28 * Math.min(1, 12 / Math.max(3, dist)), bus: d.bus }); }
      else if (type === 'cheer') { audio.sfx('cheer', d); tricks.send += 12; flash(d.big ? (world.trk.netz ? 'Die Kurve tobt' : 'Die Kehre tobt') : 'Applaus', 'Wheelie vor Publikum', true, 1.8); }
      else if (type === 'radar') { audio.sfx('radar'); const w = $('#flashW'); w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); flash('Geblitzt', `${Math.round(d.kmh)} km/h innerorts · erlaubt 50`, false, 2.6); }
    }

    // ---------- Effekte, Wertung, Clips ----------
    const fx = window.RideFX(THREE, scene, world);
    let friends = null;
    if (room) {
      setLoad(0.96, 'Mitfahrer rollen an'); await breathe(); friends = window.RideFriends({ THREE, H, scene, world, ph, st, fx, audio, camera, room, solid, geoOf, flash }); friends.setLife(life); await friends.prepare(breathe);
      const q = friends.grid(world.spawn); place(q.x, q.z, q.heading);
    }
    /** Fahren gerade Freunde mit? Dann laufen Uhr und Welt für alle weiter: keine Zeitlupe, Pause hält nur das eigene Bike an */
    const shared = () => !!friends && friends.live;
    const clips = window.RideClips({ THREE, ph, life, world, mates: friends });
    const kick = { y: 0, vy: 0, p: 0, vp: 0, r: 0, vr: 0, z: 0 };
    const hitKick = (y, pi = 0, r = 0) => { kick.vy -= y; kick.vp += pi; kick.vr += r; };
    const slowmo = (sec, f) => { if (shared()) return; st.slowT = Math.max(st.slowT, sec); st.slowF = f; };
    const tricks = window.RideTricks({ world, life, on: {
      goal(g) { $('#goalT').textContent = g.text; $('#goalP').textContent = '+' + tricks.num(g.pts); $('#goal').classList.remove('done'); $('#goal').classList.add('show'); },
      goalDone(g) { $('#goal').classList.add('done'); audio.sfx('score', { n: 7 }); audio.sfx('score', { n: 12 }); setTimeout(() => $('#goal').classList.remove('show'), 1700); },
      near(close, s, o) { audio.sfx('whoosh', { v: 0.7 + close * 0.6 }); kick.vr += (Math.random() < 0.5 ? 1 : -1) * 0.5 * close; if (close > 0.62 && s.v > 15) slowmo(0.34, 0.38); },
      chain(kind, n) { audio.sfx('score', { n: Math.min(12, n * 2) }); },
      full(on) { document.body.classList.toggle('full', on); if (on) { flash('Full Send', '12 Sekunden · mehr Leistung · Punkte × 2', true, 1.7); audio.sfx('score', { n: 12 }); slowmo(0.45, 0.35); kick.z = 1; } },
      lost(pts) { if (pts > 400) flash('Combo weg', tricks.num(pts) + ' Punkte verloren', false, 1.6); },
      bank(pts, c, m, rec, now) {
        const w = pts >= 20000 ? 'Absolut krank' : pts >= 9000 ? 'Brutal' : pts >= 4000 ? 'Dick' : pts >= 1500 ? 'Sauber' : null;
        audio.sfx('score', { n: 4 });
        const cb = $('#combo'); cb.classList.add('bank'); $('#cName').textContent = rec && pts > 1500 ? 'Neue Bestleistung' : w || 'Geholt'; $('#cVal').textContent = '+' + tricks.num(pts); $('#cMul').textContent = ''; $('#cDet').textContent = c.list.map(k => tricks.names[k]).join(' + '); st.bankT = 1.9;
        if (pts >= 1500) { const cl = clips.save(c.peak, { score: pts, label: c.list.map(k => tricks.names[k]).slice(0, 3).join(' + ') }); if (cl) { st.clipHint = 7; st.lastClip = cl; $('#clipTxt').textContent = 'Clip gespeichert · ' + keyName(bind.clip[0]) + ' = ansehen'; $('#clipTip').classList.add('show'); } }
      }
    } });

    // ---------- Karte ----------
    const mapC = $('#map'), mctx = mapC.getContext('2d');
    const roadPaths = world.roads.map(r => { const pth = new Path2D(); r.pts.forEach((q, i) => i ? pth.lineTo(q.x, q.z) : pth.moveTo(q.x, q.z)); return { pth, w: r.w, pass: r.pass || r.hell }; });
    const L0 = world.map.id === 'pass' ? window.RideTrack.LOT : null;                          // Trainingsplatz gibt es nur auf dem Bergpass
    function drawMap() {
      const W = mapC.width, k = 0.36 * W / 180;
      mctx.setTransform(1, 0, 0, 1, 0, 0); mctx.clearRect(0, 0, W, W); mctx.translate(W / 2, W / 2 + W * 0.12);
      const al = S.psi - Math.PI / 2; mctx.rotate(al);
      const nl = $('.mapN'); nl.style.left = (90 + Math.sin(al) * 74) + 'px'; nl.style.top = (90 - Math.cos(al) * 74 - 9) + 'px';
      mctx.scale(k, k); mctx.translate(-S.x, -S.z); mctx.lineCap = 'round'; mctx.lineJoin = 'round';
      mctx.fillStyle = 'rgba(226,242,255,.28)'; if (L0) mctx.fillRect(L0.x0, L0.z0, L0.x1 - L0.x0, L0.z1 - L0.z0);
      roadPaths.forEach(r => { mctx.strokeStyle = r.pass ? 'rgba(226,242,255,.9)' : 'rgba(226,242,255,.45)'; mctx.lineWidth = r.w * 0.8 + 3 / k; mctx.stroke(r.pth); });
      mctx.fillStyle = '#7ddcff'; world.trk.jumps.forEach(j => { const q = world.trk.pts[j.i]; mctx.beginPath(); mctx.arc(q.x, q.z, 2.6 / k, 0, 7); mctx.fill(); });
      mctx.setTransform(1, 0, 0, 1, 0, 0); const cx = W / 2, cy = W / 2 + W * 0.12; if (shared()) friends.map(mctx, W, k, al);
      mctx.beginPath(); mctx.moveTo(cx, cy - 17); mctx.lineTo(cx + 11, cy + 11); mctx.lineTo(cx, cy + 5); mctx.lineTo(cx - 11, cy + 11); mctx.closePath(); mctx.lineJoin = 'round'; mctx.lineWidth = 7; mctx.strokeStyle = 'rgba(8,12,17,.9)'; mctx.stroke(); mctx.fillStyle = '#7ddcff'; mctx.fill();
    }
    // Tacho: Bogen über 270°, 0 bis 10'000 Umdrehungen, roter Bereich je Bike
    { const at = (k, r) => { const w = (0.75 + 1.5 * k) * Math.PI; return [88 + Math.cos(w) * r, 88 + Math.sin(w) * r].map(v => v.toFixed(1)); }, arc = `M${at(0, 80)}A80 80 0 1 1 ${at(1, 80)}`, red = RED / 1e4;
      document.querySelectorAll('#tach path').forEach(p => p.setAttribute('d', arc)); $('#rpmZone').style.strokeDasharray = `0 ${red * 100} ${100 - red * 100} 200`;
      const svg = (n, o, x) => { const e = document.createElementNS('http://www.w3.org/2000/svg', n); for (const k in o) e.setAttribute(k, o[k]); if (x !== undefined) e.textContent = x; $('#ticks').append(e); };
      for (let i = 0; i <= 20; i++) { const k = i / 20, big = i % 2 === 0, c = k >= red ? 'red' : '', p = at(k, 74), q = at(k, big ? 68 : 71); svg('line', { x1: p[0], y1: p[1], x2: q[0], y2: q[1], class: c }); if (big) { const n = at(k, 59); svg('text', { x: n[0], y: n[1], class: c }, i / 2); } } }

    // ---------- Eingaben ----------
    const keys = new Set();
    const input = { throttle: 0, brakeF: 0, brakeR: 0, clutch: 0, steer: 0, body: 0, shiftUp: false, shiftDown: false, analog: false, pose: 0, brakeH: 0 }, edge = { shiftUp: false, shiftDown: false, pose: 0 };
    // Tastenbelegung (änderbar, im Browser gespeichert)
    const ACTIONS = [
      ['throttle', 'Gas', ['KeyW']], ['brakeF', 'Vorderradbremse', ['KeyS']], ['brakeR', 'Hinterradbremse / Drift', ['Space']],
      ['left', 'Lenken links', ['KeyA', 'ArrowLeft']], ['right', 'Lenken rechts', ['KeyD', 'ArrowRight']],
      ['clutch', 'Kupplung', ['KeyG']], ['back', 'Körper nach hinten', ['ControlLeft', 'ArrowDown']], ['fwd', 'Körper nach vorne', ['ShiftLeft', 'ArrowUp']],
      ['knee', 'Knee Knock: Knie auf den Sattel', ['KeyX']], ['stand', 'Stand-Up: auf dem Sattel stehen', ['KeyZ']], ['lhb', 'Left-Hand Brake', ['KeyB']],
      ['up', 'Gang hoch', ['KeyE']], ['down', 'Gang runter', ['KeyQ']], ['cam', 'Kamera wechseln', ['KeyC']], ['clip', 'Letzten Clip ansehen', ['KeyV']],
      ['reset', 'Zurück auf die Strasse', ['KeyR']], ['assist', 'Fahrhilfe', ['KeyT']], ['sound', 'Ton an / aus', ['KeyM']],
      ['keys', 'Tastenbelegung', ['KeyH']], ['horn', 'Hupe', ['KeyF']]
    ];
    const DEF = Object.fromEntries(ACTIONS.map(a => [a[0], a[2].slice()]));
    let bind;
    try { bind = Object.assign(JSON.parse(JSON.stringify(DEF)), JSON.parse(localStorage.getItem('fe501.keys') || '{}')); } catch (err) { bind = JSON.parse(JSON.stringify(DEF)); }
    // Gespeicherte Belegung aus der Zeit vor Shift / Strg einmalig umstellen, andere eigene Tasten bleiben
    try { if (localStorage.getItem('fe501.keys') && !['2', '3'].includes(localStorage.getItem('fe501.keysV'))) { const nw = ['back', 'fwd']; bind.clutch = []; nw.forEach(id => { bind[id] = []; }); nw.forEach(id => { DEF[id].forEach(c => { for (const k in bind) bind[k] = bind[k].filter(q => q !== c); }); bind[id] = DEF[id].slice(); }); bind.clutch = ['KeyX', 'KeyG', 'KeyB', 'KeyN'].filter(c => !Object.values(bind).some(l => l.includes(c))).slice(0, 1); localStorage.setItem('fe501.keys', JSON.stringify(bind)); } 
      // X, Y und B gehören jetzt den Posen und der Left-Hand Brake: wer dort etwas anderes liegen hatte, bekommt eine freie Taste
      if (localStorage.getItem('fe501.keys') && localStorage.getItem('fe501.keysV') !== '3') {
        const nw = ['knee', 'stand', 'lhb'], own = nw.flatMap(id => DEF[id]); nw.forEach(id => { bind[id] = DEF[id].slice(); });
        for (const k in bind) if (!nw.includes(k)) { const had = bind[k].length; bind[k] = bind[k].filter(c => !own.includes(c)); if (had && !bind[k].length) bind[k] = ['KeyG', 'KeyN', 'KeyJ', 'KeyK', 'KeyL', 'KeyU'].filter(c => !Object.values(bind).some(l => l.includes(c))).slice(0, 1); }
        localStorage.setItem('fe501.keys', JSON.stringify(bind));
      }
      localStorage.setItem('fe501.keysV', '3'); } catch (err) { /* privat */ }
    const saveBind = () => { try { localStorage.setItem('fe501.keys', JSON.stringify(bind)); } catch (err) { /* privat */ } };
    const is = (act, code) => (bind[act] || []).includes(code), bound = code => ACTIONS.some(a => is(a[0], code));
    // Beschriftung nach der echten Tastatur (Y und Z sind auf deutschen und Schweizer Tastaturen vertauscht)
    const layout = { KeyZ: 'Y', KeyY: 'Z' };
    try { navigator.keyboard.getLayoutMap().then(mp => { ['KeyY', 'KeyZ', 'KeyQ', 'KeyW', 'KeyA'].forEach(c => { if (mp.get(c)) layout[c] = mp.get(c).toUpperCase(); }); renderKeymap(); }).catch(() => {}); } catch (err) { /* nicht unterstützt */ }
    const keyName = c => !c ? '—' : layout[c] ? layout[c] : c.startsWith('Key') ? c.slice(3) : c.startsWith('Digit') ? c.slice(5) : c.startsWith('Numpad') ? 'Num ' + c.slice(6) :
      ({ Space: 'Leertaste', ShiftLeft: 'Shift L', ShiftRight: 'Shift R', ControlLeft: 'Strg L', ControlRight: 'Strg R', AltLeft: 'Alt', AltRight: 'Alt Gr',
         ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Tab: 'Tab', CapsLock: 'Feststell', Backquote: '^', Minus: 'ß', Equal: '´',
         BracketLeft: 'Ü', BracketRight: '+', Semicolon: 'Ö', Quote: 'Ä', Backslash: '#', Comma: ',', Period: '.', Slash: '-', IntlBackslash: '<' })[c] || c;
    const km = { open: false, listen: null, fromPause: false };
    function renderKeymap() {
      const g = $('#kmGrid'); g.innerHTML = '';
      ACTIONS.forEach(([id, label]) => {
        const row = document.createElement('div'); row.className = 'kmRow';
        row.innerHTML = `<span class="t">${label}</span>`;
        for (let s = 0; s < 2; s++) {
          const b = document.createElement('button'), code = bind[id][s], on = km.listen && km.listen.id === id && km.listen.s === s;
          b.className = 'kmSlot' + (code ? '' : ' empty') + (on ? ' listen' : ''); b.textContent = on ? 'Taste …' : keyName(code);
          b.onclick = ev => { ev.stopPropagation(); km.listen = { id, s }; renderKeymap(); }; row.appendChild(b);
        }
        g.appendChild(row);
      });
      $('#keysBtnK').textContent = keyName(bind.keys[0]);
    }
    function captureKey(code) {
      const L = km.listen; km.listen = null;
      if (code !== 'Escape') {
        if (code === 'Delete' || code === 'Backspace') bind[L.id].splice(L.s, 1);
        else { ACTIONS.forEach(a => { bind[a[0]] = bind[a[0]].filter(c => c !== code); }); const arr = bind[L.id]; if (L.s < arr.length) arr[L.s] = code; else arr.push(code); }
        bind[L.id] = bind[L.id].filter(Boolean); saveBind();
      }
      renderKeymap();
    }
    function openKeymap(fromPause) {
      km.open = true; km.fromPause = !!fromPause; km.listen = null; keys.clear();
      if (!st.paused) { st.paused = true; if (document.pointerLockElement) { st.noPauseOnUnlock = true; document.exitPointerLock(); } }
      $('#pause').classList.add('hidden'); $('#keymap').classList.remove('hidden'); renderKeymap();
    }
    function closeKeymap() { km.open = false; km.listen = null; $('#keymap').classList.add('hidden'); if (km.fromPause) togglePause(true); else { st.paused = false; lockPointer(); } }
    $('#kmClose').onclick = closeKeymap;
    // Automatisch schalten: an, solange man es nicht ausschaltet (im Browser gespeichert)
    const setAuto = on => { S.auto = on; S.autoT = 0; $('#kmAuto').setAttribute('aria-checked', on); $('#kmAutoV').textContent = on ? 'An' : 'Aus'; $('#gearL').textContent = on ? 'Auto' : 'Gang'; };
    { let on = true; try { on = localStorage.getItem('fe501.auto') !== '0'; } catch (err) { /* privat */ } setAuto(on); }
    $('#kmAuto').onclick = e => { setAuto(!S.auto); e.currentTarget.blur(); try { localStorage.setItem('fe501.auto', S.auto ? '1' : '0'); } catch (err) { /* privat */ } };
    $('#kmReset').onclick = () => { bind = JSON.parse(JSON.stringify(DEF)); saveBind(); km.listen = null; renderKeymap(); };
    $('#keysBtn').onclick = e => { e.stopPropagation(); if (st.started) openKeymap(false); };
    $('#keymap').addEventListener('click', e => { if (km.listen && !e.target.classList.contains('kmSlot')) { km.listen = null; renderKeymap(); } });

    // Strg + W würde den Tab schliessen: Im Vollbild gehören alle Buchstaben dem Spiel, sonst fragt der Browser vorher nach
    const goFull = () => { const d = document.documentElement; if (document.fullscreenElement || !d.requestFullscreen) return; st.fsT = performance.now(); try { const r = d.requestFullscreen({ navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (e) { /* nicht erlaubt */ } };
    document.addEventListener('fullscreenchange', () => {
      const kb = navigator.keyboard; st.fsT = performance.now();
      if (document.fullscreenElement) { if (kb && kb.lock) kb.lock([...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map(c => 'Key' + c).concat('Escape')).catch(() => {}); if (st.started && !st.paused && !document.pointerLockElement) lockPointer(); }
      else { if (kb && kb.unlock) kb.unlock(); if (st.started && !st.paused && !clips.active) togglePause(true); }
    });
    addEventListener('beforeunload', e => { if (st.started && !st.paused && !st.leave) { e.preventDefault(); e.returnValue = ''; } });
    addEventListener('wheel', e => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });
    addEventListener('keydown', e => {
      if (km.listen) { e.preventDefault(); captureKey(e.code); return; }
      if (bound(e.code) || ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(e.code) || (e.ctrlKey && st.started && e.code.startsWith('Key'))) e.preventDefault();
      if (e.repeat) return; keys.add(e.code);
      if (!st.started) { if (e.code === 'Enter' && !$('#go').classList.contains('hidden')) begin(); return; }
      if (clips.active) { if (e.code === 'KeyS' && !st.capture) return saveVideo(); if (['Escape', 'Enter', 'Space'].includes(e.code) || is('clip', e.code)) endClip(); return; }
      if (km.open) { if (e.code === 'Escape' || e.code === 'Enter' || is('keys', e.code)) closeKeymap(); return; }
      if (e.code === 'Escape' || (e.code === 'KeyP' && !bound('KeyP'))) { if (performance.now() - (st.autoP || -1e9) > 300) togglePause(); return; }
      if (st.paused) { pauseKeys(e); return; }
      if (is('up', e.code)) edge.shiftUp = true;
      if (is('down', e.code)) edge.shiftDown = true;
      if (is('knee', e.code)) edge.pose = 1;
      if (is('stand', e.code)) edge.pose = 2;
      if (is('cam', e.code)) nextCam();
      if (is('clip', e.code)) playClip(st.lastClip || clips.list[0]);
      if (is('reset', e.code)) respawn(true);
      if (is('assist', e.code)) setAssist((S.assist + 2) % 3);
      if (is('keys', e.code)) openKeymap(false);
      if (is('sound', e.code)) setSound(!st.sound);
    });
    addEventListener('keyup', e => keys.delete(e.code));
    addEventListener('blur', () => keys.clear());
    // Maus: Umschauen bzw. Kamera drehen
    const lockPointer = () => { try { const r = canvas.requestPointerLock && canvas.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) { /* Zeigerfang nicht erlaubt */ } };
    canvas.addEventListener('click', () => { if (clips.active) return; if (st.started && !st.paused) lockPointer(); });
    addEventListener('mousemove', e => {
      if (document.pointerLockElement !== canvas) return; st.mouseT = 1.6;
      if (st.cam !== 'tp') { st.look.yaw = clamp(st.look.yaw - e.movementX * 0.0022, -1.5, 1.5); st.look.pitch = clamp(st.look.pitch - e.movementY * 0.0022, -0.8, 0.7); }
      else { st.orbit -= e.movementX * 0.004; st.orbitP = clamp(st.orbitP - e.movementY * 0.003, -0.25, 0.9); }
    });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && st.started && !st.paused && !st.noPauseOnUnlock && !clips.active && performance.now() - (st.fsT || -1e9) > 1500) { st.autoP = performance.now(); togglePause(true); } st.noPauseOnUnlock = false; });

    let pad = null;
    const rumble = (s, w, ms) => { try { pad && pad.vibrationActuator && pad.vibrationActuator.playEffect('dual-rumble', { duration: ms, strongMagnitude: clamp(s, 0, 1), weakMagnitude: clamp(w, 0, 1) }); } catch (e) { /* nicht unterstützt */ } };
    function readInput() {
      input.analog = false; const a = id => bind[id].some(c => keys.has(c)) ? 1 : 0;
      input.throttle = a('throttle'); input.brakeF = a('brakeF'); input.brakeR = a('brakeR'); input.clutch = a('clutch'); input.steer = a('right') - a('left'); input.body = a('fwd') - a('back'); input.horn = a('horn');
      input.shiftUp = edge.shiftUp; input.shiftDown = edge.shiftDown; edge.shiftUp = edge.shiftDown = false; input.pose = edge.pose; edge.pose = 0; input.brakeH = a('lhb');
      if (window.__force) Object.assign(input, window.__force);   // Testzugang
      const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(g => g && g.connected) : null; pad = gp;
      if (gp) {
        const b = i => gp.buttons[i] ? gp.buttons[i].value : 0, ax = i => { const v = gp.axes[i] || 0, m = Math.abs(v); return m > 0.1 ? Math.sign(v) * Math.pow((m - 0.1) / 0.9, 1.35) : 0; }, rt = b(7), lt = b(6);
        if (rt > 0.02 || lt > 0.02 || ax(0)) { input.analog = true; input.throttle = Math.max(input.throttle, rt); input.brakeF = Math.max(input.brakeF, lt); input.steer = clamp(input.steer + ax(0), -1, 1); }
        input.brakeR = Math.max(input.brakeR, b(1)); input.clutch = Math.max(input.clutch, b(0) > 0.5 ? 1 : 0); input.body = clamp(input.body - ax(3), -1, 1);
        const prev = st.gpPrev || [], hit = i => b(i) > 0.5 && !prev[i];
        if (hit(5)) input.shiftUp = true; if (hit(4)) input.shiftDown = true; if (hit(3)) nextCam(); if (hit(13)) input.pose = 1; if (hit(12)) input.pose = 2; if (hit(2)) respawn(true); if (hit(8)) playClip(st.lastClip || clips.list[0]); if (hit(9)) togglePause();
        st.gpPrev = gp.buttons.map(x => x.value > 0.5);
      }
    }

    // ---------- Modi ----------
    const assistNames = ['Profi (aus)', 'Normal', 'Lernen'], camNames = { fp: 'GoPro Helm', low: 'GoPro Rahmen', tp: 'Verfolger' }, camOrder = ['fp', 'low', 'tp'];
    function setCam(c) { st.cam = c; document.body.classList.toggle('fp', c !== 'tp'); $('#mCam').textContent = $('#pCam').textContent = camNames[c]; st.look.yaw = st.look.pitch = 0; st.camInit = false; }
    const nextCam = () => setCam(camOrder[(camOrder.indexOf(st.cam) + 1) % 3]);
    function setAssist(a) { S.assist = a; $('#mAssist').textContent = 'Fahrhilfe: ' + assistNames[a]; $('#pAssist').textContent = assistNames[a]; flash('Fahrhilfe', assistNames[a], false, 1.2); }
    function setSound(on) { st.sound = on; audio.setVolume(on ? 0.9 : 0); $('#pSound').textContent = on ? 'An' : 'Aus'; }
    function flash(t, s, acc, dur = 2.2) { $('#msgT').textContent = t; $('#msgT').classList.toggle('acc', !!acc); $('#msgS').textContent = s || ''; $('#msg').classList.add('show'); st.msgT = dur; }
    function respawn(manual) {
      const q = world.nearestRoadPoint(S.x, S.z), P = q.r.pts; let psi = Math.atan2(-q.p.tz, q.p.tx); if (Math.cos(psi - S.psi) < 0) psi += Math.PI;
      const i = clamp(q.i, q.r.von || 3, q.r.bis || P.length - 4); place(P[i].x, P[i].z, psi); clips.clear();
      if (!manual) { S.v = 7; S.wR = S.wF = 7 / 0.306; }                    // rollend weiter, kein Neuanfang
      if (manual) flash('Weiter', '', false, 0.7);
    }
    // Pause-Menü
    if (friends) { const a = document.querySelector('.prow[data-a="cam"]').previousElementSibling, b = a.cloneNode(true); b.dataset.a = 'mate'; b.querySelector('.t').textContent = 'Zum Mitfahrer'; b.querySelector('.v').textContent = ''; b.querySelector('.v').id = 'pMate'; a.after(b); }
    const prows = [...document.querySelectorAll('.prow')]; let pf = 0;
    const setPF = i => { pf = (i + prows.length) % prows.length; prows.forEach((r, k) => r.classList.toggle('focus', k === pf)); };
    prows.forEach((r, i) => { r.addEventListener('mouseenter', () => setPF(i)); r.addEventListener('click', () => pauseAction(r.dataset.a)); });
    function pauseKeys(e) { if (e.code === 'ArrowDown' || e.code === 'KeyS') setPF(pf + 1); else if (e.code === 'ArrowUp' || e.code === 'KeyW') setPF(pf - 1); else if (e.code === 'Enter' || e.code === 'Space') pauseAction(prows[pf].dataset.a); }
    const go = (x, z, psi, t) => { if (friends) { const q = friends.grid({ x, z, heading: psi }); x = q.x; z = q.z; } place(x, z, psi); clips.clear(); togglePause(false); flash(t, '', false, 1.2); };
    function pauseAction(a) {
      const T = world.trk;
      const ziel = world.map.ziele && world.map.ziele(world).find(z => z.a === a);                // Orte der gewählten Karte
      if (ziel || ['resume', 'reset', 'lot', 'top'].includes(a)) goFull();
      if (a === 'resume') togglePause(false);
      else if (ziel) go(ziel.x, ziel.z, ziel.psi, ziel.t);
      else if (a === 'clip') { if (clips.list.length) { st.clipPause = true; playClip(clips.list[0]); } }
      else if (a === 'reset') go(world.spawn.x, world.spawn.z, world.spawn.heading, 'Dorf');
      else if (a === 'lot') go(0, 540, -Math.PI / 2, 'Trainingsplatz');
      else if (a === 'top') { const q = T.pts[T.tunnel.i0 - 190]; go(q.x, q.z, Math.atan2(-q.tz, q.tx), 'Passhöhe'); }
      else if (a === 'mate') {
        const m = shared() && friends.nearest(); if (!m) { $('#pMate').textContent = 'noch niemand da'; return; }
        const q = world.nearestRoadPoint(m.S.x, m.S.z), P = q.r.pts; let psi = Math.atan2(-q.p.tz, q.p.tx), w = 1; if (Math.cos(psi - m.S.psi) < 0) { psi += Math.PI; w = -1; }
        let i = q.i, d = 0; while (d < 7 && i - w > 2 && i - w < P.length - 3) { d += Math.hypot(P[i].x - P[i - w].x, P[i].z - P[i - w].z); i -= w; }      // ein paar Meter dahinter auf die Strasse
        goFull(); go(P[i].x, P[i].z, psi, m.name);
      }
      else if (a === 'cam') nextCam();
      else if (a === 'assist') setAssist((S.assist + 2) % 3);
      else if (a === 'sound') setSound(!st.sound);
      else if (a === 'keys') openKeymap(true);
      else if (a === 'menu') { st.leave = true; if (friends) friends.leave(); $('#fade').className = 'in'; audio.suspend(); setTimeout(() => { location.href = 'index.html'; }, 600); }
    }
    function togglePause(force) {
      const on = typeof force === 'boolean' ? force : !st.paused; st.paused = on; $('#pause').classList.toggle('hidden', !on);
      if (on) {
        if (friends) { const m = shared() && friends.nearest(); $('#pMate').textContent = m ? m.name + ' · ' + friends.word(m) : 'noch niemand da'; }
        setPF(0); keys.clear(); if (document.pointerLockElement) { st.noPauseOnUnlock = true; document.exitPointerLock(); }
        const W = S.wheelie; $('#pClip').textContent = clips.list.length ? tricks.num(clips.list[0].score) + ' Punkte' : 'noch keiner';
        $('#stats').innerHTML = `<div><span>Punkte</span>${tricks.num(tricks.score)}</div><div><span>Beste Combo</span>${tricks.best ? tricks.num(tricks.best) : '—'}</div><div><span>Längster Wheelie</span>${W.bestD ? W.bestD.toFixed(0) + ' m · ' + W.best.toFixed(1) + ' s' : '—'}</div><div><span>Strecke</span>${(S.odo / 1000).toFixed(1)} km</div>`;
      }
    }
    // ---------- Clips ----------
    function playClip(c) {
      if (!c) { flash('Noch kein Clip', 'Hol dir eine Combo ab 1’500 Punkten', false, 1.6); return; }
      if (document.pointerLockElement) { st.noPauseOnUnlock = true; document.exitPointerLock(); }
      $('#pause').classList.add('hidden'); $('#clipTip').classList.remove('show'); st.clipHint = 0; keys.clear(); clips.play(c); st.clip = c;
      document.body.classList.add('clip'); $('#clipT').textContent = c.label; $('#clipS').textContent = tricks.num(c.score) + ' Punkte'; $('#clipSave').textContent = 'Als Video speichern (S)';
    }
    function endClip() { clips.active = null; document.body.classList.remove('clip'); st.camInit = false; if (st.capture) { const r = st.capture; st.capture = null; r.stop().then(o => flash('Video gespeichert', o.n, true, 3)); } if (st.clipPause) { st.clipPause = false; togglePause(true); } else if (st.started) lockPointer(); }
    function saveVideo() { if (!st.clip || st.capture) return; const r = clips.capture(canvas, audio.stream()); if (!r) { $('#clipSave').textContent = 'Dieser Browser kann nicht aufnehmen'; return; } clips.play(st.clip); st.capture = r; $('#clipSave').textContent = 'Aufnahme läuft …'; }
    $('#clipSave').onclick = e => { e.stopPropagation(); saveVideo(); };
    $('#clipEnd').onclick = e => { e.stopPropagation(); endClip(); };
    $('#pAssist').textContent = assistNames[S.assist]; $('#mAssist').textContent = 'Fahrhilfe: ' + assistNames[S.assist]; $('#pSound').textContent = 'An'; setCam('fp'); renderKeymap();

    // ---------- Kameras ----------
    const cp = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3(), eul = new THREE.Euler(0, 0, 0, 'YXZ'), q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion();
    let shT = 0, limT = 0; const vib = { p: 0, r: 0, w: 0, y: 0 }, sm = { p: 0, r: 0, acc: 0, yaw: 0, fov: 92, dark: 0, exp: EXP, up: 0 };
    const FP = Object.assign({ x: 0.03, y: 0.02, pitch: -0.36, fov: 99 }, BR.fp);
    const low = new THREE.Object3D(); low.position.set(...(BR.low || [-0.32, 0.62, 0.46])); rig.chassis.add(low);
    let fpShown = null; const showFP = on => { if (fpShown !== on) { rig.setFP(on); fpShown = on; } };
    // Blick in die Kurve: wohin läuft die Strasse in gut einer Sekunde?
    function lookAhead(s) {
      const q = world.nearRoad(s.x, s.z, 1); if (!q || (q.ri !== 0 && !world.trk.netz) || q.d > 9) return clamp(-s.yawRate * 0.3, -0.45, 0.45);
      const P = q.road.pts, dir = q.p.tx * Math.cos(s.psi) - q.p.tz * Math.sin(s.psi) >= 0 ? 1 : -1, t = P[clamp(q.pi + dir * Math.round(9 + Math.abs(s.v) * 0.85), 0, P.length - 1)];
      let d = Math.atan2(-(t.z - s.z), t.x - s.x) - (s.psi - s.beta * 0.4); d = Math.atan2(Math.sin(d), Math.cos(d)); return clamp(d * 0.72, -0.62, 0.62);
    }
    function springs(dt) { const k = 190, c = 15; [['y', 'vy'], ['p', 'vp'], ['r', 'vr']].forEach(([a, b]) => { kick[b] += (-kick[a] * k - kick[b] * c) * dt; kick[a] += kick[b] * dt; }); kick.y = clamp(kick.y, -0.16, 0.16); kick.z = Math.max(0, kick.z - dt * 1.4); }
    function updateCamera(dt) {
      const v = Math.abs(S.v), mode = S.crashed && S.crashT > 0.12 ? 'tp' : st.cam; showFP(mode === 'fp'); shT += dt; springs(dt); limT = S.limiter ? 0.2 : limT - dt;
      const rpm = ph.rpm, rough = (S.onRoad ? 0.25 : 1.15) * sstep(2, 26, v) * (S.airT > 0 ? 0 : 1), hum = 0.00045 + S.thrUse * 0.0008;
      const jy = Math.sin(shT * 41) * 0.5 + Math.sin(shT * 67.3 + 1) * 0.3 + Math.sin(shT * 23.1 + 2) * 0.5, jr = Math.sin(shT * 33.7) * 0.6 + Math.sin(shT * 55.1 + 3) * 0.4;
      if (st.mouseT > 0) st.mouseT -= dt; else { const f = Math.min(1, dt * 2.4); st.look.yaw *= 1 - f; st.look.pitch *= 1 - f; st.orbit *= 1 - Math.min(1, dt * 0.9); }
      const boost = tricks.full > 0 ? 7 : 0;
      if (mode === 'fp') {
        // Motor (fein und schnell, ab etwa 6000/min, im Begrenzer ruppig) und Fahrtwind am Helm (langsamer, ab etwa 100 km/h)
        const go = st.paused ? 0 : 1, en = go * sstep(5800, 9700, rpm) * (0.4 + 0.6 * S.thrUse) * (limT > 0 ? 1.45 : 1), wi = go * sstep(26, 48, v);
        const e1 = Math.sin(shT * 113) * 0.6 + Math.sin(shT * 151 + 1.3) * 0.5, e2 = Math.sin(shT * 127 + 2.1) * 0.6 + Math.sin(shT * 97 + 0.4) * 0.5, w1 = Math.sin(shT * 31) * 0.5 + Math.sin(shT * 47.3 + 2) * 0.35 + Math.sin(shT * 11.7 + 1) * 0.4, w2 = Math.sin(shT * 27.1 + 4) * 0.5 + Math.sin(shT * 53.9) * 0.3 + Math.sin(shT * 9.1) * 0.4;
        vib.p = e1 * en * 0.0026 + w1 * wi * 0.0034; vib.r = e2 * en * 0.0024 + w2 * wi * 0.0046; vib.w = e2 * en * 0.0012 + w2 * wi * 0.0022; vib.y = e1 * en * 0.0013 + w1 * wi * 0.0016;
        rig.headG.getWorldPosition(cp); const cy = Math.cos(S.psi - S.beta), sy = -Math.sin(S.psi - S.beta), ct = Math.cos(S.th), stt = Math.sin(S.th);
        const fwd = FP.x * ct - FP.y * stt, upp = FP.x * stt + FP.y * ct; cp.x += cy * fwd; cp.z += sy * fwd; cp.y += upp;
        const acc = clamp(S.ax / 9.81, -1.3, 1.3); sm.acc += (acc - sm.acc) * Math.min(1, dt * 5); sm.p += (S.th * 0.86 - sm.p) * Math.min(1, dt * 16); sm.r += (-S.phi * 0.82 - sm.r) * Math.min(1, dt * 11); sm.yaw += (lookAhead(S) - sm.yaw) * Math.min(1, dt * 4.2);
        cp.addScaledVector(tmp.set(cy, 0, sy), -sm.acc * 0.045); cp.y += vib.y + kick.y + jy * (rough * 0.006 + hum * rpm / 9000) - Math.max(0, sm.acc) * 0.01;
        const ln = Math.sin(Math.min(1.1, Math.abs(S.phi))), ln2 = ln * ln;   // in Schräglage bleibt der Lenker im Bild
        eul.set(FP.pitch - 0.07 * S.kn - S.su * (0.13 + 0.17 * sstep(0.25, 0.6, S.th) * (1 - sstep(0.9, 1.3, S.th))) + vib.p - ln2 * 0.26 + sm.p - sm.acc * 0.035 + kick.p + st.look.pitch + jy * rough * 0.006 + (S.th > 0.35 ? -(S.th - 0.35) * 0.35 : 0), S.psi - S.beta * 0.55 - Math.PI / 2 + sm.yaw * (1 - 0.5 * ln) + vib.w + st.look.yaw, sm.r + vib.r + kick.r + jr * rough * 0.008);
        camera.quaternion.setFromEuler(eul); camera.position.copy(cp); sm.fov += (FP.fov + Math.min(12, v * 0.26) + boost - sm.fov) * Math.min(1, dt * 3.5); camera.fov = sm.fov + kick.z * 9; camera.near = 0.03;
      } else if (mode === 'low') {
        low.updateWorldMatrix(true, false); low.getWorldPosition(cp); cp.y = Math.max(cp.y + kick.y * 0.5, world.ground(cp.x, cp.z).h + 0.16); camera.position.copy(cp);
        eul.set(-0.05 + S.th * 0.9 + kick.p + st.look.pitch + jy * rough * 0.006, S.psi - S.beta - Math.PI / 2 + 0.13 + sm.yaw * 0.3 + st.look.yaw, -S.phi + kick.r + jr * rough * 0.01); camera.quaternion.setFromEuler(eul);
        sm.yaw += (lookAhead(S) - sm.yaw) * Math.min(1, dt * 4); sm.fov += (88 + Math.min(12, v * 0.26) + boost - sm.fov) * Math.min(1, dt * 3.5); camera.fov = sm.fov + kick.z * 9; camera.near = 0.04;
      } else {
        // Verfolger: tief, dicht, neigt sich mit, schwenkt beim Drift nach aussen
        const yaw = S.psi - S.beta * 0.35 + Math.PI + st.orbit, dist = 3.1 + 0.45 * S.su + Math.min(1.0, v * 0.026), hgt = 0.62 + st.orbitP * 2.2 + Math.max(0, S.th) * 0.5, fwd = tmp.set(Math.cos(S.psi), 0, -Math.sin(S.psi));
        const target = tmp2.set(S.x, S.y + 0.42 + 0.12 * S.su, S.z).addScaledVector(fwd, 1.3), want = new THREE.Vector3(S.x + Math.cos(yaw) * dist, S.y + hgt, S.z - Math.sin(yaw) * dist); want.y = Math.max(want.y, world.ground(want.x, want.z).h + 0.45);
        if (world.cover(want.x, want.z).tunnel > 0.4) want.y = Math.min(want.y, S.gR + 3.3);
        if (!st.camInit) { camera.position.copy(want); camLook.copy(target); st.camInit = true; } else if (st.lastP) { const dx = S.x - st.lastP[0], dy = S.y - st.lastP[1], dz = S.z - st.lastP[2]; if (dx * dx + dz * dz < 25) { const f = 0.93; camera.position.x += dx * f; camera.position.z += dz * f; camera.position.y += dy * 0.75; camLook.x += dx * f; camLook.z += dz * f; camLook.y += dy * 0.75; } }
        st.lastP = [S.x, S.y, S.z];
        camera.position.x = lerp(camera.position.x, want.x, 1 - Math.exp(-dt * 9)); camera.position.z = lerp(camera.position.z, want.z, 1 - Math.exp(-dt * 9)); camera.position.y = lerp(camera.position.y, want.y, 1 - Math.exp(-dt * 7)); camLook.lerp(target, 1 - Math.exp(-dt * 14));
        const back = camera.position.distanceTo(target); if (back > 9) camera.position.lerp(want, 0.4);
        camera.up.set(0, 1, 0); camera.lookAt(camLook); camera.rotateX(kick.p * 0.6 + jy * rough * 0.003); camera.rotateZ(-S.phi * 0.2 + kick.r + jr * rough * 0.006);
        sm.fov += (66 + Math.min(20, v * 0.42) + boost - sm.fov) * Math.min(1, dt * 3); camera.fov = sm.fov + kick.z * 8; camera.near = 0.05;
      }
    }
    // Sonne folgt dem Motorrad, auf Schatten-Pixel gerundet (kein Flimmern); im Tunnel wird es dunkel
    const lx = new THREE.Vector3(0, 1, 0).cross(world.sunDir).normalize(), ly = world.sunDir.clone().cross(lx).normalize(), texel = SH * 2 / 2048;
    function updateLight(dt, s) {
      tmp.set(s.x + Math.cos(s.psi) * 13, s.y, s.z - Math.sin(s.psi) * 13); const a = Math.round(tmp.dot(lx) / texel) * texel - tmp.dot(lx), b = Math.round(tmp.dot(ly) / texel) * texel - tmp.dot(ly); tmp.addScaledVector(lx, a).addScaledVector(ly, b);
      sun.target.position.copy(tmp); sun.position.copy(tmp).addScaledVector(world.sunDir, 140);
      const c = world.cover(camera.position.x, camera.position.z), bc = world.cover(s.x, s.z), dk = Math.max(c.dark, 0); st.cover = bc; sm.dark += (bc.dark - sm.dark) * Math.min(1, dt * 14);
      scene.environmentIntensity = ENV * (1 - sm.dark * 0.93); hemi.intensity = 0.9 * (1 - sm.dark * 0.94); sun.intensity = 4.4 * (1 - sm.dark);
      sm.exp += (EXP * (1 + dk * 0.75) - sm.exp) * Math.min(1, dt * (dk > 0.5 ? 1.6 : 2.4)); renderer.toneMappingExposure = sm.exp;    // Kamera regelt träge nach: beim Rausfahren kurz überstrahlt
      if (sm.dark > 0.05) { let L = null, bd = 1e9; for (const l of world.lamps) { const d = (l.x - s.x) ** 2 + (l.z - s.z) ** 2; if (d < bd) { bd = d; L = l; } } lamp.position.set(L.x, L.y - 0.3, L.z); lamp.intensity = 60 * sm.dark; } else lamp.intensity = 0;
      fx.light(1 - sm.dark * 0.7, renderer.domElement.height);
    }

    // ---------- HUD ----------
    const el = { spd: $('#spd'), gear: $('#gear'), rpm: $('#rpm'), lean: $('#lean'), pitch: $('#pitch'), fill: $('#rpmFill'), wheelie: $('#wheelie'), wT: $('#wTime'), wD: $('#wDist'), wA: $('#wAng'), wM: $('#wMark'), bT: $('#barT'), bF: $('#barF'), bR: $('#barR'), bC: $('#barC'), combo: $('#combo'), cN: $('#cName'), cV: $('#cVal'), cM: $('#cMul'), cD: $('#cDet'), cL: $('#cLeft'), send: $('#sendF'), sc: $('#score'), tc: $('#tc') };
    let bpShown = -1; $('#wZone').style.width = 0.14 * 57.3 / 1.15 + '%';
    let hudT = 0, scShown = 0;
    const p2 = n => String(Math.floor(n)).padStart(2, '0');
    function updateHUD(dt) {
      hudT += dt; const rpm = ph.rpm, W = S.wheelie, c = tricks.combo, a = S.th - S.gp;
      el.spd.textContent = Math.round(ph.speedKmh); el.gear.textContent = S.gear === 0 ? 'N' : S.gear; el.gear.classList.toggle('shift', !S.auto && rpm > RED && S.gear < 6);
      el.fill.style.strokeDashoffset = 100 - clamp(rpm / 100, 0, 100); el.fill.setAttribute('class', 'fill' + (S.limiter ? ' lim' : rpm > RED ? ' hot' : ''));
      if (hudT > 0.08) { hudT = 0; el.rpm.textContent = Math.round(rpm / 50) * 50; el.lean.textContent = Math.round(Math.abs(S.phi) * 57.3) + '°'; el.pitch.textContent = Math.round(a * 57.3) + '°'; const t = st.now; el.tc.textContent = `${p2(t / 3600)}:${p2(t / 60 % 60)}:${p2(t % 60)}:${p2(t % 1 * 60)}`; drawMap(); }
      el.bT.style.setProperty('--v', S.thrUse.toFixed(3)); el.bF.style.setProperty('--v', S.bFUse.toFixed(3)); el.bR.style.setProperty('--v', S.bRUse.toFixed(3)); el.bC.style.setProperty('--v', S.clutch.toFixed(3));
      el.wheelie.classList.toggle('on', W.on);
      if (W.on) { el.wT.textContent = W.t.toFixed(1); el.wD.textContent = W.d.toFixed(0) + ' m'; el.wA.textContent = Math.round(a * 57.3) + '°'; el.wM.style.left = clamp(a * 57.3 / 1.15, 0, 100) + '%'; el.wheelie.classList.toggle('bal', Math.abs(a - S.bpN) < 0.07); el.wheelie.classList.toggle('over', a > S.bpN + 0.3); if (Math.abs(bpShown - S.bpN) > 0.004) { bpShown = S.bpN; $('#wZone').style.left = (bpShown - 0.07) * 57.3 / 1.15 + '%'; } }
      if (st.bankT > 0) st.bankT -= dt;
      if (c) { el.combo.classList.remove('bank'); st.bankT = 0; el.combo.classList.add('on'); el.cN.textContent = c.label; el.cV.textContent = tricks.num(c.base); el.cM.textContent = '×' + tricks.mult(); el.cD.textContent = c.detail || ''; el.cL.style.transform = `scaleX(${clamp(c.grace / 2.5, 0, 1)})`; }
      else if (st.bankT <= 0) el.combo.classList.remove('on', 'bank');
      el.send.style.transform = `scaleX(${tricks.send / 100})`;
      if (Math.abs(scShown - tricks.score) > 0.5) { scShown = lerp(scShown, tricks.score, Math.min(1, dt * 6)); if (Math.abs(scShown - tricks.score) < 4) scShown = tricks.score; el.sc.textContent = tricks.num(scShown); }
      if (st.msgT > 0) { st.msgT -= dt; if (st.msgT <= 0) $('#msg').classList.remove('show'); }
      if (st.clipHint > 0) { st.clipHint -= dt; if (st.clipHint <= 0) $('#clipTip').classList.remove('show'); }
    }

    // ---------- Glas im HUD: Lage der Flächen an den Abschluss-Durchgang geben ----------
    const panes = [...document.querySelectorAll('#hud [data-g]')].map(e => ({ e, fades: ['wheelie', 'combo', 'goal', 'msg', 'clipTip'].includes(e.id), css: getComputedStyle(e) }));
    st.panes = [];                                                                            // auch die Schilder der Mitfahrer weichen diesen Flächen aus
    function glass(on) {
      const show = on && !st.paused; if (st.ruht !== st.paused) { st.ruht = st.paused; document.body.classList.toggle('ruht', st.paused); }
      const U = post && post.uniforms; st.panes.length = 0; let n = 0;
      if (show) for (const p of panes) {
        const a = p.fades ? +p.css.opacity : 1; if (a < 0.02) continue; const b = p.e.getBoundingClientRect(); if (!b.width) continue;
        st.panes.push(b); if (U) { U.uGl.value[n].set(b.left + b.width / 2, b.top + b.height / 2, b.width / 2, b.height / 2); U.uGr.value[n].set(Math.min(parseFloat(p.css.borderTopLeftRadius) * (p.css.borderTopLeftRadius.endsWith('%') ? b.width / 100 : b.width / p.e.offsetWidth), b.height / 2), a); } n++;
      }
      if (U) { U.uGN.value = n; U.uView.value.set(innerWidth, innerHeight); post.glass = n > 0; }
    }

    // ---------- Nachbearbeitung: Fischauge, Tempo-Unschärfe, Gegenlicht, Farbstimmung ----------
    let post = null;
    try {
      post = window.RidePost(THREE, renderer, scene, camera, {
        uniforms: { uPrev: { value: new THREE.Matrix4() }, uRel: { value: new THREE.Matrix4() }, uBike: { value: new THREE.Vector4() }, uGnd: { value: new THREE.Vector4(0, 1, 0, 0) }, uExp: { value: 0 }, uTime: { value: 0 }, uAspect: { value: innerWidth / innerHeight }, uFish: { value: 0 }, uTan: { value: 1 }, uSun: { value: new THREE.Vector3() }, uFull: { value: 0 }, uView: { value: new THREE.Vector2(1, 1) }, uGN: { value: 0 }, uGl: { value: panes.map(() => new THREE.Vector4()) }, uGr: { value: panes.map(() => new THREE.Vector2()) }, ...(friends ? { uB2: { value: Array.from({ length: friends.max }, () => new THREE.Vector4()) }, uG2: { value: Array.from({ length: friends.max }, () => new THREE.Vector4(0, 1, 0, 0)) }, uK2: { value: new Array(friends.max).fill(0) } } : {}) },
        fragmentShader: '#define PANES ' + panes.length + '\n' + (friends ? '#define MATES ' + friends.max : '') + `
          uniform sampler2D tDiffuse, tB1, tB2; uniform float uBloom; uniform highp sampler2D tDepth; uniform mat4 uPrev, uRel; uniform vec4 uBike, uGnd; uniform float uExp, uTime, uAspect, uFish, uTan, uFull; uniform vec3 uSun; varying vec2 vUv;
          uniform sampler2D tG; uniform vec2 uView, uGr[PANES]; uniform vec4 uGl[PANES]; uniform int uGN;
          vec3 S(vec2 u) { return min(texture2D(tDiffuse, clamp(u, 0.001, 0.999)).rgb, vec3(40.0)); }
          float Z(vec2 u) { return texture2D(tDepth, clamp(u, 0.001, 0.999)).r; }
          // Gehört der Bildpunkt zu Motorrad oder Fahrer? Die bewegen sich mit der Kamera und bleiben scharf
          #ifdef MATES
          uniform vec4 uB2[MATES], uG2[MATES]; uniform float uK2[MATES];
          #endif
          float bike(vec2 u, float z) { vec4 q = uRel * vec4(vec3(u, z) * 2.0 - 1.0, 1.0); vec3 P = q.xyz / q.w; float m = (1.0 - smoothstep(uBike.w, uBike.w + 0.25, distance(P, uBike.xyz))) * smoothstep(0.03, 0.09, dot(P, uGnd.xyz) + uGnd.w);
            #ifdef MATES
            for (int i = 0; i < MATES; i++) if (uK2[i] > 0.0) m = max(m, uK2[i] * (1.0 - smoothstep(uB2[i].w, uB2[i].w + 0.25, distance(P, uB2[i].xyz))) * smoothstep(0.03, 0.09, dot(P, uG2[i].xyz) + uG2[i].w));      // Mitfahrer im gleichen Tempo
            #endif
            return m; }
          void main() {
            vec2 as = vec2(uAspect, 1.0), p = (vUv - 0.5) * 2.0 * as; float R = length(as), r = length(p) / R, half_ = atan(uTan * R);
            float rs = mix(r, tan(r * half_) / (uTan * R), uFish); vec2 uv = (p * (rs / max(r, 1e-4))) / (as * 2.0) + 0.5;      // Weitwinkel wie eine Action-Kamera
            // Bewegungsunschärfe wie bei einer echten Kamera: Wo war dieser Punkt einen Moment vorher?
            // Nahes zieht vorbei, Fernes bleibt scharf, egal wohin man schaut. Alle Farben laufen gleich.
            // Glasfläche unter diesem Punkt? ga = Deckkraft, gd = Abstand zum Rand, gn = Richtung nach aussen
            float ga = 0.0, gd = 0.0, gh = 0.0; vec2 gn = vec2(0.0), sp = vec2(vUv.x, 1.0 - vUv.y) * uView;
            for (int i = 0; i < PANES; i++) { if (i >= uGN) break; vec4 b = uGl[i]; vec2 d = sp - b.xy, e = abs(d) - b.zw; if (max(e.x, e.y) > 0.5) continue;
              float gr = uGr[i].x; e += gr; float sd = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - gr; if (sd > 0.5) continue;
              ga = uGr[i].y * clamp(0.5 - sd, 0.0, 1.0); gd = -sd; gh = d.y / b.w; gn = (e.x > 0.0 && e.y > 0.0 ? normalize(e) : e.x > e.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0)) * sign(d); }
            float dn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uTime * 7.13)), z = Z(uv);
            vec4 pr = uPrev * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); vec2 vel = pr.w > 0.0 ? (uv - (pr.xy / pr.w * 0.5 + 0.5)) * uExp : vec2(0.0);
            float len = length(vel * as); vel *= 1.0 / (1.0 + len / 0.075); len = length(vel * as);
            vec3 col = S(uv);
            if (len > 0.0012 && ga < 0.99) { float kp = 1.0 - bike(uv, z); vel *= kp;
              if (kp > 0.02) { float ws = 1.0; for (int i = 0; i < 10; i++) { vec2 u = uv + vel * ((float(i) + dn) / 10.0 - 0.5); float w = 1.0 - bike(u, Z(u)); col += S(u) * w; ws += w; } col /= ws; } }
            if (ga > 0.0) { // Dickes Glas: innen weich, am Rand wird das Bild nach innen gebogen und bleibt schärfer
              float ed = 1.0 - clamp(gd / 17.0, 0.0, 1.0); vec2 bend = -gn * ed * ed * 34.0 / uView; vec2 gu = clamp(uv + vec2(bend.x, -bend.y), 0.001, 0.999);
              col = mix(col, mix(texture2D(tG, gu).rgb, S(gu), 0.55 * ed * ed), ga); }
            col += (texture2D(tB1, uv).rgb * 0.45 + texture2D(tB2, uv).rgb * 0.55) * uBloom;
            // Gegenlicht: Schleier, Streifen und Linsenflecken, nur wenn die Sonne wirklich sichtbar ist
            if (uSun.z > 0.0) { vec3 q = S(uSun.xy) + S(uSun.xy + vec2(0.004, 0.0)) + S(uSun.xy - vec2(0.004, 0.0)); float vis = smoothstep(3.0, 9.0, dot(q, vec3(0.333))) * uSun.z; vec2 f = (uv - uSun.xy) * as; float l = length(f);
              col += vec3(1.0, 0.82, 0.58) * vis * (0.26 * exp(-l * 3.6) + 0.5 * exp(-abs(f.y) * 90.0) * exp(-abs(f.x) * 2.4));
              for (int i = 0; i < 4; i++) { float k = 0.5 + float(i) * 0.42; vec2 g = (uv - (uSun.xy + (vec2(0.5) - uSun.xy) * 2.0 * k * 0.72)) * as; float z = 0.035 + 0.03 * float(i); col += mix(vec3(0.5, 0.9, 0.6), vec3(1.0, 0.55, 0.3), float(i) / 3.0) * vis * 0.045 * smoothstep(z, z * 0.82, length(g)); } }
            // Farbe: satter, knackiger Action-Kamera-Look
            float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = max(vec3(0.0), mix(vec3(l), col, 1.32 + uFull * 0.16)); col = pow(col / 0.2, vec3(1.24)) * 0.2; col *= mix(vec3(0.94, 0.99, 1.06), vec3(1.05, 1.0, 0.94), smoothstep(0.04, 0.7, l));
            col = mix(col, col * vec3(0.84, 1.0, 1.16), uFull * smoothstep(0.35, 1.0, r));
            col *= 1.0 - 0.34 * smoothstep(0.5, 1.05, r); col += (dn - 0.5) * 0.014 * (0.3 + l);
            gl_FragColor = vec4(col, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
            if (ga > 0.0) { // Tönung hält die Schrift lesbar, auch vor weissen Wänden und Himmel; Licht kommt von oben links
              vec3 c = gl_FragColor.rgb; c = max(vec3(0.0), mix(vec3(dot(c, vec3(0.3, 0.6, 0.1))), c, 1.45)); float s = dot(gn, vec2(-0.6, -0.8)), k = exp(-gd / 2.6);
              vec3 g = c * 0.3 + vec3(0.026, 0.037, 0.052) + vec3(0.8, 0.93, 1.0) * (k * (0.07 + 0.42 * pow(abs(s), 3.0)) + 0.035 * max(0.0, -gh) + 0.05 * exp(-gd / 11.0) * max(0.0, -s));
              gl_FragColor.rgb = mix(gl_FragColor.rgb, g, ga); }
          }`
      }, { samples: weak ? 2 : 4 });
    } catch (e) { console.warn('Nachbearbeitung aus:', e); post = null; }
    document.body.classList.toggle('flach', !post);
    const pv = new THREE.Vector3();
    const mV = new THREE.Matrix4(), mVP = new THREE.Matrix4(), mInv = new THREE.Matrix4(), mot = { vp: new THREE.Matrix4(), pos: new THREE.Vector3(), q: new THREE.Quaternion(), ok: false };
    function updatePost(dt, s, fish, speed) {
      const U = post.uniforms; U.uFish.value = fish; U.uTan.value = Math.tan(camera.fov * Math.PI / 360); U.uTime.value = (U.uTime.value + dt) % 100; U.uFull.value += ((tricks.full > 0 ? 1 : 0) - U.uFull.value) * Math.min(1, dt * 5);
      camera.updateMatrixWorld();
      // Kamera jetzt gegen Kamera im letzten Bild, umgerechnet auf eine feste Belichtungszeit (unabhängig von der Bildrate)
      mV.copy(camera.matrixWorldInverse); mVP.multiplyMatrices(camera.projectionMatrix, mV); mInv.copy(mVP).invert();
      const moved = mot.pos.distanceTo(camera.position), turned = 1 - Math.abs(mot.q.dot(camera.quaternion)), cutCam = !mot.ok || dt <= 0 || moved > 3 + dt * 90 || turned > 0.03;
      U.uPrev.value.multiplyMatrices(cutCam ? mVP : mot.vp, mInv); U.uExp.value = cutCam ? 0 : speed / dt;
      mot.vp.copy(mVP); mot.pos.copy(camera.position); mot.q.copy(camera.quaternion); mot.ok = true;
      mV.setPosition(0, 0, 0); U.uRel.value.multiplyMatrices(camera.projectionMatrix, mV).invert();                  // Lage relativ zur Kamera, damit grosse Weltkoordinaten nicht runden
      const sl = (s.gF - s.gR) / 1.48, nl = Math.hypot(1, sl), cx = Math.cos(s.psi), cz = -Math.sin(s.psi), bx = s.x - camera.position.x, bz = s.z - camera.position.z, gy = (s.gF + s.gR) / 2 - camera.position.y;
      U.uBike.value.set(bx, s.y - camera.position.y, bz, 1.4 + 0.45 * (s.su || 0) + 0.2 * (s.kn || 0)); U.uGnd.value.set(-cx * sl / nl, 1 / nl, -cz * sl / nl, 0); U.uGnd.value.w = -(U.uGnd.value.x * bx + U.uGnd.value.y * gy + U.uGnd.value.z * bz);
      if (friends) { if (shared() && !clips.active) friends.blur(U); else U.uK2.value.fill(0); }
      pv.copy(camera.position).addScaledVector(world.sunDir, 4000).project(camera); const vis = pv.z < 1 && Math.abs(pv.x) < 1.05 && Math.abs(pv.y) < 1.05; U.uSun.value.set(pv.x * 0.5 + 0.5, pv.y * 0.5 + 0.5, vis ? 1 - sm.dark : 0);
    }

    // ---------- Auflösung passt sich der Grafikkarte an ----------
    const perf = { t: 0, n: 0, bad: 0, good: 0, ups: 0 };
    const applyRes = () => { const r = RES.max * RES.scale; renderer.setPixelRatio(r); renderer.setSize(innerWidth, innerHeight); if (post) post.setSize(); };
    function watchPerf(dt) {
      if (document.hidden || st.paused || !st.started || clips.active) { perf.t = perf.n = 0; return; }
      perf.t += dt; perf.n++; if (perf.t < 0.8) return; const fps = perf.n / perf.t; perf.fps = fps; perf.t = perf.n = 0; if (fps < 8) return;
      if (fps < 52) { perf.good = 0; if (++perf.bad >= 2 && RES.scale > 0.6) { RES.scale = clamp(RES.scale * clamp(Math.sqrt(fps / 58), 0.75, 0.94), 0.6, 1); perf.bad = 0; applyRes(); } }
      else { perf.bad = 0; if (fps > 58 && RES.scale < 1 && perf.ups < 3 && ++perf.good >= 10) { RES.scale = Math.min(1, RES.scale * 1.08); perf.good = 0; perf.ups++; applyRes(); } }
    }
    addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; applyRes(); if (post) post.uniforms.uAspect.value = camera.aspect; });

    // ---------- Ereignisse aus der Physik: Schläge, Töne, Staub ----------
    function events() {
      for (const e of S.ev) {
        if (e.t === 'land') { const k = clamp(e.vy / 9, 0.1, 1.2); hitKick(1.7 * k, -0.9 * k, (Math.random() - 0.5) * k); fx.land(S, k); audio.sfx('thud', { v: 0.12 + 0.4 * k }); audio.sfx('chirp', { v: 0.6 + k }); rumble(k, k * 0.6, 180); }
        else if (e.t === 'front') { const k = clamp(e.hit / 3, 0, 1); if (k > 0.15) { hitKick(0.8 * k, -0.6 * k); audio.sfx('chirp', { v: 0.5 * k + 0.2 }); audio.sfx('thud', { v: 0.16 * k }); rumble(0.4 * k, 0.3, 90); } }
        else if (e.t === 'up' || e.t === 'down') { kick.vp += e.t === 'up' ? -0.12 : 0.08; rumble(0.1, 0.25, 40); }
        else if (e.t === 'pose') { st.poseN = st.poseN || {}; if (!st.poseN[e.p]) { st.poseN[e.p] = 1; if (e.p === 2) flash('Stand-Up', keyName(bind.brakeR[0]) + ' bremst jetzt mit der linken Hand · ' + keyName(bind.stand[0]) + ' = hinsetzen', false, 2.4); else flash('Knee Knock', 'Rechter Fuss bleibt auf der Bremse · ' + keyName(bind.knee[0]) + ' = hinsetzen', false, 2.4); } }
        else if (e.t === 'poseNo') { audio.sfx('tick'); flash(e.slow ? 'Zu langsam' : 'Zu schräg', e.slow ? 'Erst losfahren, dann aufstehen' : 'Erst aufrichten, dann aufstehen', false, 0.9); }
        else if (e.t === 'deny') { audio.sfx('tick'); flash('Zu schnell', 'Erst bremsen, dann runterschalten', false, 0.9); }
        else if (e.t === 'wall') { hitKick(0.6, 0, (Math.random() < 0.5 ? 1 : -1) * 1.4); audio.sfx('thud', { v: 0.25 }); rumble(0.7, 0.7, 160); }
        else if (e.t === 'bonk') { hitKick(1.2, -0.6); audio.sfx('thud', { v: 0.35 }); rumble(0.8, 0.4, 160); }
      }
      S.ev.length = 0;
    }

    // ---------- Start ----------
    setLoad(1, 'Bereit'); $('#introH').innerHTML = 'Bereit für<br>Full Send';
    if (life.today.length) { const row = document.createElement('div'); row.innerHTML = `<span>Heute</span>${life.today.join(' · ')}`; $('#facts').prepend(row); }
    if (wantMP) {
      const row = document.createElement('div'), h = document.createElement('span'), txt = document.createElement('span'); h.textContent = 'Mitfahrer'; row.append(h, txt); $('#facts').prepend(row);
      const show = why => { if (st.started) return; txt.textContent = !room ? 'Die gemeinsame Fahrt ist nicht mehr da. Du fährst alleine, das Hauptmenü führt zurück zur Lobby' : why ? why + ' Du kannst alleine losfahren' : room.members.filter(m => m.id !== room.id).map(m => 'Fahrer ' + (m.id + 1) + ' · ' + window.Bikes.get(m.bike).name + (!m.on ? ' · noch nicht da' : m.stat === 'fahrt' ? ' · fährt' : ' · lädt')).join(' / ') || 'Noch niemand'; };
      if (friends) { friends.onChange = show; show(room.closed ? 'Verbindung zum Host verloren.' : ''); } else show();
    }
    if (friends) {
      // Einmal alles zeichnen, solange das Startbild steht: später ruckelt nichts, wenn jemand dazukommt
      camera.position.set(S.x - Math.cos(S.psi) * 9, S.y + 1.4, S.z + Math.sin(S.psi) * 9); camera.lookAt(S.x, S.y, S.z); camera.updateMatrixWorld(); friends.warm(true); rig.update(ph, 1 / 60); if (post) post.render(); else renderer.render(scene, camera); friends.warm(false);
      friends.background(dt => { for (let d = dt; d > 0.001; d -= 0.06) life.update(Math.min(d, 0.06), S, friends.world(false)); friends.step(dt, { frozen: true, muted: true }); });
    }
    ['#go', '#facts'].forEach(q => $(q).classList.remove('hidden')); $('#intro').classList.add('ready'); $('#loadTxt').classList.add('hidden');
    $('#go').onclick = begin;
    function begin() {
      if (st.started) return; st.started = true; if (room && !room.closed) room.setStat('fahrt'); audio.start(); setSound(true); $('#intro').classList.add('gone'); $('#hud').classList.remove('hidden'); st.camInit = false; lockPointer(); goFull();
      flash('Losfahren', keyName(bind.throttle[0]) + ' = Gas · ' + keyName(bind.up[0]) + ' / ' + keyName(bind.down[0]) + ' = Gang hoch / runter · ' + keyName(bind.back[0]) + ' + Gas = Wheelie · ' + keyName(bind.brakeR[0]) + ' = Drift · ' + keyName(bind.keys[0]) + ' = Tasten', false, 3.4);
      setTimeout(() => { if (!document.fullscreenElement && !st.paused && bind.back.includes('ControlLeft') && is('throttle', 'KeyW')) flash('Kein Vollbild', 'Strg + W kann hier den Tab schliessen. ' + (bind.back.includes('ArrowDown') ? 'Pfeil runter geht genauso.' : 'Mit H umbelegen.'), false, 4.5); }, 3800);
    }
    requestAnimationFrame(() => $('#fade').classList.add('out'));

    // ---------- Schleife ----------
    const clock = new THREE.Clock(); let crashShown = false, introT = 0;
    function frame(dtIn) {
      const real = dtIn === undefined ? clock.getDelta() : dtIn, raw = Math.min(real, 1 / 15); let s = S, src = ph, fish = 0, speed = 1 / 95, fpEnv = false, slow = 1;
      if (clips.active) {
        // ---- Clip-Wiedergabe ----
        const mp = shared(); if (mp) { life.update(raw, S, friends.world(false)); friends.step(raw, { frozen: true, show: false }); }
        const f = clips.step(raw, camera);
        if (!f) { endClip(); return; } if (friends) friends.play(f.mates, raw);
        glass(false); s = f.S; src = f; slow = clips.active.speed; showFP(false); rig.update(f, raw); fx.emit(raw * slow, s); fx.step(raw * slow); fish = 0.12; speed = 1 / 160;
        audio.update(src, raw, false, { fp: false, camD: camera.position.distanceTo(rig.root.position), slow, tunnel: (st.cover || {}).tunnel || 0, walls: (st.cover || {}).walls || 0, listener: { x: camera.position.x, z: camera.position.z, rx: Math.sin(s.psi), rz: Math.cos(s.psi) }, traffic: [] });
        $('#clipBar').style.transform = `scaleX(${(clips.active.t - clips.active.cuts[0].t0) / (clips.active.cuts[clips.active.cuts.length - 1].t1 - clips.active.cuts[0].t0)})`;
      } else {
        const live = st.started && !st.paused;
        if (st.slowT > 0) st.slowT -= raw; st.slow += ((st.slowT > 0 ? st.slowF : 1) - st.slow) * Math.min(1, raw * 14); slow = st.slow; const dt = raw * (live ? slow : 1);
        if (live) {
          st.now += dt; readInput(); ph.step(dt, input); events(); tricks.update(dt, S, st.now);
          if (S.crashed && !crashShown) { crashShown = true; const hn = life.hitName(); if (hn && S.crashMsg === 'Zusammenstoss') S.crashMsg = 'Zusammenstoss mit ' + hn; audio.sfx('thud', { v: 0.45 }); hitKick(2, -1, 1); rumble(1, 1, 300); flash('Gestürzt', S.crashMsg, false, 1.4); slowmo(0.5, 0.4); }
          if (S.crashed && S.crashT > 1.25) { respawn(false); crashShown = false; } if (!S.crashed) crashShown = false;
        }
        const mp = shared(), info = life.update(st.paused && !mp ? 0 : dt, S, mp ? friends.world(live) : undefined); rig.update(ph, dt);
        if (mp) { const cv = st.cover || {}, tp = st.cam === 'tp', e = friends.ear; e.x = tp ? camera.position.x : S.x; e.z = tp ? camera.position.z : S.z; e.rx = Math.sin(S.psi); e.rz = Math.cos(S.psi); friends.tunnel = cv.tunnel || 0; friends.step(dt, { frozen: !live, horn: live && !!input.horn, full: tricks.full > 0, muted: !st.started }); }
        if (live) { fx.emit(dt, S); clips.record(st.now, dt); }
        fx.step(st.paused && !mp ? 0 : dt);
        if (st.started) {
          updateCamera(raw); updateHUD(raw); glass(true); const cv = st.cover || {}, hx = Math.cos(S.psi), hz = -Math.sin(S.psi); fpEnv = st.cam !== 'tp';
          audio.update(ph, raw, st.paused, { bell: info.bell, town: life.inTown(S), gravel: world.ground(S.x, S.z).gravel, fp: fpEnv, camD: 4.5, slow, tunnel: cv.tunnel || 0, walls: cv.walls || 0, traffic: life.nearestVehicles(S, 2), listener: { x: S.x, z: S.z, rx: -hz, rz: hx } }); audio.setHorn(!st.paused && !!input.horn);
          fish = st.cam === 'tp' || S.crashed ? 0.18 : 0.72; speed = tricks.full > 0 ? 1 / 75 : 1 / 95;                // Belichtungszeit in Sekunden
        } else {
          // Startbild: Kamera kreist langsam ums Motorrad, das rechts neben der Tafel steht
          introT += raw; showFP(false); const k = innerWidth > 1000 ? 0.85 : 0, a = S.psi + 0.75 + Math.sin(introT * 0.12) * 0.5; camera.position.set(S.x + Math.cos(a) * 3.6, S.y - 0.15, S.z - Math.sin(a) * 3.6); tmp.set(S.x + Math.sin(a) * k, S.y - 0.05, S.z + Math.cos(a) * k); camera.up.set(0, 1, 0); camera.lookAt(tmp); camera.fov = 44; camera.near = 0.05;
        }
      }
      camera.updateProjectionMatrix(); updateLight(raw, s); world.update(camera.position.x, camera.position.z, performance.now() / 1000);
      if (skyMesh) skyMesh.position.set(camera.position.x, 0, camera.position.z);
      if (post) { updatePost(raw, s, fish, speed); post.render(); } else renderer.render(scene, camera);
      if (shared() && !clips.active) friends.plates(post ? fish : 0);
      if (dtIn === undefined) watchPerf(real);
    }
    window.__ride = { ph, S, rig, world, camera, scene, renderer, setCam, input, FP, life, audio, tricks, clips, fx, st, frame, perf, RES, begin, playClip, post, applyRes, friends };
    renderer.setAnimationLoop(() => frame());
  }
};

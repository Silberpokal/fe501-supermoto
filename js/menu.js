/* =====================================================================
   Startmenü: Studio-Bühne mit dem gewählten Motorrad auf einer
   Drehscheibe. Die Bikes kommen aus js/bikes.js.
   ===================================================================== */
window.Menu = {
  start(THREE, A) {
    const $ = s => document.querySelector(s);
    const H = window.makeHelpers(THREE, A);

    // ---------- Navigation (funktioniert auch ohne 3D) ----------
    const rows = () => [...document.querySelectorAll('.menu .row')].filter(r => r.offsetParent), Lobby = window.Lobby;      // nur die sichtbare Ansicht zählt
    let focus = -1;
    const setFocus = i => { focus = i; rows().forEach((r, k) => r.classList.toggle('focus', k === i)); };
    const go = href => { $('#fade').className = 'in'; setTimeout(() => { location.href = href; }, 650); };
    $('.menu').addEventListener('mouseover', e => { const r = e.target.closest('.row'); if (r) setFocus(rows().indexOf(r)); });
    document.addEventListener('ansicht', () => setFocus(-1));
    document.querySelectorAll('#nav a.row').forEach(r => r.addEventListener('click', e => { e.preventDefault(); if (r.id === 'rideRow' && Lobby) Lobby.open(); else go(r.getAttribute('href')); }));
    if (Lobby) Lobby.init(go);
    const sheet = $('#controls');
    $('#ctlBtn').onclick = () => sheet.classList.add('open');
    $('#ctlClose').onclick = () => sheet.classList.remove('open');
    sheet.onclick = e => { if (e.target === sheet) sheet.classList.remove('open'); };
    addEventListener('keydown', e => {
      if (e.key === 'Escape') { if (sheet.classList.contains('open')) sheet.classList.remove('open'); else if (Lobby) Lobby.back(); return; }
      if (sheet.classList.contains('open') || e.target.tagName === 'INPUT' || e.ctrlKey || e.altKey || e.metaKey) return;
      const R = rows(), nr = R.length;
      if (e.key === 'ArrowDown' && nr) setFocus((focus + 1) % nr);
      else if (e.key === 'ArrowUp' && nr) setFocus((focus - 1 + nr) % nr);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const L = Bikes.list, n = L.length; choose(L[(L.indexOf(BK) + (e.key === 'ArrowRight' ? 1 : n - 1)) % n]); }
      else if (e.key === 'Enter' && focus >= 0 && R[focus] && !document.activeElement.closest('.bikes, .row, .btn, .server')) { e.preventDefault(); R[focus].click(); }
      else if (/^[123]$/.test(e.key) && R[+e.key - 1]) { e.preventDefault(); R[+e.key - 1].click(); }      // sonst landet die Ziffer im Passwortfeld
    });
    const clock = $('#clock');
    const tick = () => { const d = new Date(); clock.textContent = d.toLocaleTimeString('de-CH', { hour: '2-digit', minute: '2-digit' }); };
    tick(); setInterval(tick, 10000);

    // ---------- Bike-Auswahl: gilt sofort für Lobby, Garage und Fahrt ----------
    const Bikes = window.Bikes; let BK = Bikes.current(), show = null;
    const picks = Bikes.list.map(b => {
      const el = document.createElement('button'); el.className = 'pick'; el.type = 'button'; el.setAttribute('role', 'radio');
      [['t', b.name], ['d', b.brand]].forEach(([c, t]) => { const s = document.createElement('span'); s.className = c; s.textContent = t; el.appendChild(s); });
      el.onclick = () => choose(b); $('#bikes').appendChild(el); return el;
    });
    const label = () => {
      Bikes.paint(BK); document.title = BK.name + ' · ' + BK.line;
      picks.forEach((el, i) => { const on = Bikes.list[i] === BK; el.classList.toggle('on', on); el.setAttribute('aria-checked', on); });
      const f = $('#facts'); f.textContent = ''; BK.facts.forEach(([k, v]) => { const d = document.createElement('div'), s = document.createElement('span'); s.className = 'mute'; s.textContent = k; d.append(s, v); f.appendChild(d); });
    };
    function choose(b) { if (!b || b === BK) return; BK = b; Bikes.select(b.id); label(); if (show) show(b); document.dispatchEvent(new CustomEvent('bike', { detail: b.id })); }
    label();

    // ---------- Bühne ----------
    const host = $('#stage');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene(), NIGHT = 0x080b10, still = matchMedia('(prefers-reduced-motion: reduce)');
    scene.background = new THREE.Color(NIGHT);
    scene.fog = new THREE.Fog(NIGHT, 7, 13);
    scene.environment = H.studioEnv(renderer);
    scene.environmentIntensity = 0.95;

    const camera = new THREE.PerspectiveCamera(24, innerWidth / innerHeight, 0.05, 40), target = new THREE.Vector3(0, 0.62, 0);
    camera.position.set(3.6, 1.05, 4.6); camera.lookAt(target); camera.updateMatrixWorld();

    // Boden: matt, damit kein Streiflicht hinter der Schrift ausbleicht
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 96), new THREE.MeshLambertMaterial({ color: 0x1a222c }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; floor.renderOrder = -4; scene.add(floor);

    // Leuchtwand: die Modellnummer steht gross hinter dem Bike und zeichnet seinen Umriss
    const away = camera.position.clone().sub(target).setY(0).normalize(), sign = new THREE.Group(); sign.position.copy(away).multiplyScalar(-3.6); sign.rotation.y = Math.atan2(away.x, away.z); scene.add(sign);
    const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; return { c, g: c.getContext('2d'), x }; };
    const front = paper(1536, 768), low = paper(384, 192), haze = paper(256, 256);
    const plate = (tex, w, h, y, o) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial(Object.assign({ map: tex, transparent: true, depthWrite: false, fog: false, toneMapped: false }, o))); m.position.y = y; sign.add(m); return m; };
    { const g = haze.g.createRadialGradient(128, 128, 0, 128, 128, 128); [[0, 'rgba(112,170,204,.62)'], [0.35, 'rgba(62,104,134,.34)'], [0.7, 'rgba(26,48,66,.12)'], [1, 'rgba(8,11,16,0)']].forEach(q => g.addColorStop(...q)); haze.g.fillStyle = g; haze.g.fillRect(0, 0, 256, 256); }
    const glow = plate(haze.x, 9.5, 5.2, 1.25, {}); glow.position.z = -0.4; glow.renderOrder = -3;
    const digits = plate(front.x, 4.6, 2.3, 1.12, {}); digits.renderOrder = -2;
    const mirror = plate(low.x, 4.6, 2.3, -1.12, { depthTest: false, opacity: 0.3 }); mirror.scale.y = -1; mirror.renderOrder = -1; mirror.material.side = THREE.DoubleSide;
    const number = b => {
      const { c, g, x } = front, W = c.width, Hh = c.height; g.clearRect(0, 0, W, Hh); g.font = 'italic 900 700px Saira, "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      const s = b.hero[1], m = g.measureText(s), k = Math.min(1, (W - 60) / m.width), up = m.actualBoundingBoxAscent * k, l = g.createLinearGradient(0, -up / k, 0, 0); l.addColorStop(0, '#eaf8ff'); l.addColorStop(0.45, '#9ccfe6'); l.addColorStop(1, '#2f5e78');      // unten dunkler, damit Räder und Motor davor stehen
      g.save(); g.translate(W / 2, Hh - 14); g.scale(k, k); g.fillStyle = l; g.shadowColor = 'rgba(125,220,255,.55)'; g.shadowBlur = 34; g.fillText(s, 0, 0); g.restore(); x.needsUpdate = true;
      const q = low.g; q.clearRect(0, 0, 384, 192); q.filter = 'blur(5px)'; q.drawImage(c, 0, 0, 384, 192); q.filter = 'none'; q.globalCompositeOperation = 'destination-in'; const a = q.createLinearGradient(0, 192, 0, 60); a.addColorStop(0, '#000'); a.addColorStop(1, 'rgba(0,0,0,0)'); q.fillStyle = a; q.fillRect(0, 0, 384, 192); q.globalCompositeOperation = 'source-over'; low.x.needsUpdate = true;
    };
    number(BK); if (document.fonts && document.fonts.load) document.fonts.load('italic 900 100px Saira', '0123456789').then(() => number(next || BK)).catch(() => {});

    // Licht: weiches Oberlicht mit Schatten, zwei kühle Kanten
    const spot = new THREE.SpotLight(0xffffff, 74, 12, 0.36, 0.95, 1.2);
    spot.position.set(0.6, 5.4, 1.4); spot.target.position.set(0, 0.4, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0003; spot.shadow.normalBias = 0.02;
    scene.add(spot, spot.target);
    const rim = new THREE.DirectionalLight(0xbfe4ff, 2.2); rim.position.set(-4, 2.2, -3); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xe6f4ff, 1.1); rim2.position.set(4, 1.6, 2.5); scene.add(rim2);
    scene.add(new THREE.HemisphereLight(0x9fb4c6, 0x0c1016, 0.4));
    // Motorrad
    const turn = new THREE.Group(); scene.add(turn);
    const yaw = () => -0.2 + (still.matches ? 0 : 0.38 * Math.sin(t * 0.18)); let t = 0, spin = 0; turn.rotation.y = yaw();
    const made = new Map();   // jedes Bike wird erst gebaut, wenn man es ansieht
    const model = b => {
      if (made.has(b.id)) return made.get(b.id);
      const built = b.build(THREE, H), { root } = window.assembleBike(THREE, built), pose = new THREE.Group();
      if (built.pose) { root.rotation.z = -built.pose.pitch; root.position.y = built.pose.y; }
      root.position.x = b.menuX;
      pose.add(root); turn.add(pose); made.set(b.id, pose); return pose;
    };
    let shown = model(BK), swap = 0, next = null;
    // Wechsel: Licht aus, tauschen, Licht an
    show = b => { next = b; if (swap <= 0) swap = 1; };
    // Bikes der Mitspieler stehen schräg dahinter
    const mates = new THREE.Group(); scene.add(mates); let mateIds = '';
    this.guests = ids => {
      if (ids.join() === mateIds) return; mateIds = ids.join(); mates.clear();
      ids.forEach((id, i) => { const src = made.get(id) || model(Bikes.get(id)), g = src.clone(true), t = new THREE.Group(); if (src !== shown) src.visible = false; g.visible = true; t.add(g); t.position.set(...[[-1.95, 0, -0.85], [0.5, 0, -2.25], [-1.2, 0, -2.75]][i % 3]); t.rotation.y = 0.25 - i * 0.5; mates.add(t); });
    };
    const LV = [spot, rim, rim2].map(l => l.intensity), ENV = scene.environmentIntensity;
    const dim = k => { [spot, rim, rim2].forEach((l, i) => { l.intensity = LV[i] * k; }); scene.environmentIntensity = ENV * k; [digits, glow, mirror].forEach((m, i) => { m.material.opacity = [1, 1, 0.3][i] * k; }); };

    const onResize = () => {
      renderer.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight;
      // Bike in die freie Fläche zwischen Menü (links) und Dock (unten); im Hochformat nach oben und weiter weg
      const wide = innerWidth > 680, a = innerWidth / innerHeight; camera.fov = wide ? Math.max(24, 36 / Math.max(a, 1)) : 34;
      camera.setViewOffset(innerWidth, innerHeight, wide ? -innerWidth * 0.14 : 0, innerHeight * (wide ? 0.06 : 0.2), innerWidth, innerHeight);
      camera.updateProjectionMatrix();
    };
    addEventListener('resize', onResize); onResize();

    const clk = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clk.getDelta(), 0.05); t += dt;
      if (swap > 0) {
        if (next) { swap = Math.max(0.5, swap - dt / 0.6); dim((swap - 0.5) * 2); spin -= dt * 1.4 * (1 - (swap - 0.5) * 2); if (swap <= 0.5) { shown.visible = false; shown = model(next); shown.visible = true; number(next); next = null; spin = 0.5; } }
        else { swap = Math.max(0, swap - dt / 0.9); const k = 1 - swap * 2; dim(k * k * (3 - 2 * k)); spin *= 1 - Math.min(1, dt * 5); if (swap <= 0) spin = 0; }
      }
      turn.rotation.y = yaw() + (still.matches ? 0 : spin);
      renderer.render(scene, camera);
    });
    requestAnimationFrame(() => $('#fade').classList.add('out'));
  }
};

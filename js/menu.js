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
    const picks = Bikes.list.map((b, i) => {
      const el = document.createElement('button'); el.className = 'pick'; el.type = 'button'; el.setAttribute('role', 'radio');
      [['no mono', String(i + 1).padStart(2, '0')], ['t', b.name], ['d mono', b.brand]].forEach(([c, t]) => { const s = document.createElement('span'); s.className = c; s.textContent = t; el.appendChild(s); });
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

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0a0a0b);
    scene.fog = new THREE.Fog(0x0a0a0b, 5, 11);
    scene.environment = H.studioEnv(renderer);
    scene.environmentIntensity = 0.8;

    const camera = new THREE.PerspectiveCamera(24, innerWidth / innerHeight, 0.05, 40);

    // Boden: dunkler, leicht glänzender Studioboden
    const floor = new THREE.Mesh(new THREE.CircleGeometry(12, 96), new THREE.MeshStandardMaterial({ color: 0x0c0c0e, roughness: 0.42, envMapIntensity: 0.12 }));
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
    // feiner Ring als Drehscheibe
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.18, 1.184, 160), new THREE.MeshBasicMaterial({ color: 0x2a2b2e }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.001; scene.add(ring);

    // Licht: harter Spot von oben, kühles Gegenlicht, warmes Fülllicht von unten vorne
    const spot = new THREE.SpotLight(0xffffff, 60, 12, 0.34, 0.9, 1.2);
    spot.position.set(0.3, 5.4, 0.9); spot.target.position.set(0, 0.4, 0);
    spot.castShadow = true; spot.shadow.mapSize.set(2048, 2048); spot.shadow.bias = -0.0003; spot.shadow.normalBias = 0.02;
    scene.add(spot, spot.target);
    const rim = new THREE.DirectionalLight(0xc9d6ff, 1.6); rim.position.set(-4, 2.2, -3); scene.add(rim);
    const rim2 = new THREE.DirectionalLight(0xfff1dc, 0.7); rim2.position.set(4, 1.0, -2.5); scene.add(rim2);
    scene.add(new THREE.HemisphereLight(0x8a8f99, 0x0a0a0a, 0.25));

    // Motorrad
    const turn = new THREE.Group(); scene.add(turn);
    turn.rotation.y = -0.55;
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
      ids.forEach((id, i) => { const src = made.get(id) || model(Bikes.get(id)), g = src.clone(true), t = new THREE.Group(); if (src !== shown) src.visible = false; g.visible = true; t.add(g); t.position.set(...[[-2.15, 0, -0.75], [-0.55, 0, -2.65], [-3.7, 0, -1.3]][i % 3]); t.rotation.y = 0.25 - i * 0.5; mates.add(t); });
    };
    const LV = [spot, rim, rim2].map(l => l.intensity), ENV = scene.environmentIntensity;
    const dim = k => { [spot, rim, rim2].forEach((l, i) => { l.intensity = LV[i] * k; }); scene.environmentIntensity = ENV * k; };

    const target = new THREE.Vector3(0, 0.62, 0);
    const camBase = new THREE.Vector3(3.6, 1.05, 4.6);
    const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    addEventListener('pointermove', e => { mouse.x = e.clientX / innerWidth - 0.5; mouse.y = e.clientY / innerHeight - 0.5; });

    const onResize = () => {
      renderer.setSize(innerWidth, innerHeight);
      camera.aspect = innerWidth / innerHeight;
      // Motorrad in die rechte Bildhälfte schieben (links steht das Menü)
      const shift = innerWidth > 980 ? -innerWidth * 0.2 : 0;
      camera.setViewOffset(innerWidth, innerHeight, shift, innerHeight * 0.02, innerWidth, innerHeight);
      camera.updateProjectionMatrix();
    };
    addEventListener('resize', onResize); onResize();

    const clk = new THREE.Clock();
    let t = 0;
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clk.getDelta(), 0.05); t += dt;
      turn.rotation.y -= dt * 0.085;
      if (swap > 0) {
        if (next) { swap = Math.max(0.5, swap - dt / 0.6); dim((swap - 0.5) * 2); turn.rotation.y -= dt * 1.4 * (1 - (swap - 0.5) * 2); if (swap <= 0.5) { shown.visible = false; shown = model(next); shown.visible = true; next = null; } }
        else { swap = Math.max(0, swap - dt / 0.9); const k = 1 - swap * 2; dim(k * k * (3 - 2 * k)); turn.rotation.y -= dt * 1.4 * swap * 2; }
      }
      mouse.sx += (mouse.x - mouse.sx) * 0.04; mouse.sy += (mouse.y - mouse.sy) * 0.04;
      camera.position.set(camBase.x + mouse.sx * 0.6, camBase.y - mouse.sy * 0.35, camBase.z - mouse.sx * 0.4);
      camera.lookAt(target);
      renderer.render(scene, camera);
    });
    requestAnimationFrame(() => $('#fade').classList.add('out'));
  }
};

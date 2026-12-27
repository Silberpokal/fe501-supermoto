/* =====================================================================
   Viewer: Szene, Kamera, Auswahl, Teileliste, Explosionsansicht
   ===================================================================== */
window.App = {
  start(THREE, A) {
    const $ = s => document.querySelector(s);
    const H = window.makeHelpers(THREE, A);

    // ---------- Renderer / Szene ----------
    const host = $('#viewport');
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.environment = H.studioEnv(renderer);
    scene.environmentIntensity = 0.95;

    const camera = new THREE.PerspectiveCamera(38, innerWidth / innerHeight, 0.02, 60);
    const controls = new A.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.25;
    controls.maxDistance = 9;
    controls.autoRotateSpeed = 1.2;

    // Licht
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x30281f, 0.55));
    const key = new THREE.DirectionalLight(0xffffff, 2.0);
    key.position.set(2.2, 4.2, 2.8);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    Object.assign(key.shadow.camera, { left: -1.6, right: 1.6, top: 1.6, bottom: -1.6, near: 0.5, far: 12 });
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.02;
    key.target.position.set(0.7, 0.4, 0);
    scene.add(key, key.target);
    const rim = new THREE.DirectionalLight(0x9fc0ff, 1.0);
    rim.position.set(-3, 2, -2.5);
    scene.add(rim);

    // Fotostudio: nahtlose graue Hohlkehle mit Lichtverlauf, damit die Lackkanten lesbar bleiben
    const wall = H.canvasTex(1024, 1024, (c, w, h) => {
      const g = c.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
      [[0, '#84909b'], [0.1, '#717d89'], [0.24, '#4b5762'], [0.45, '#28323c'], [0.75, '#131a22'], [1, '#0b1017']].forEach(q => g.addColorStop(...q));
      c.fillStyle = g; c.fillRect(0, 0, w, h);
      const im = c.getImageData(0, 0, w, h); for (let i = 0; i < im.data.length; i += 4) { const n = (Math.random() - 0.5) * 5; im.data[i] += n; im.data[i + 1] += n; im.data[i + 2] += n; } c.putImageData(im, 0, 0);
    });
    scene.background = new THREE.Color(0x0b1017);
    scene.fog = new THREE.Fog(0x0b1017, 7, 17);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(16, 96), new THREE.MeshStandardMaterial({ map: wall, color: 0x8a8c90, roughness: 0.6, envMapIntensity: 0.2 }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0.7, 0, 0);
    ground.receiveShadow = true;
    scene.add(ground);
    // weicher Kontaktschatten unter dem Motorrad
    const ao = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 1.1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, map: H.canvasTex(512, 208, (c, w, h) => { c.clearRect(0, 0, w, h); [[0.21, 0.13], [0.79, 0.12], [0.5, 0.3]].forEach(([x, r], i) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(0,0,0,${i < 2 ? 0.75 : 0.42})`); g.addColorStop(1, 'rgba(0,0,0,0)'); c.save(); c.translate(x * w, h / 2); c.scale(r * w, h * (i < 2 ? 0.2 : 0.45)); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore(); }); }) }));
    ao.rotation.x = -Math.PI / 2; ao.position.set(0.74, 0.002, 0); scene.add(ao);
    // ---------- Motorrad aufbauen ----------
    const BK = window.Bikes.current(), ACC = 0x7ddcff; window.Bikes.paint(BK); document.title = 'Garage · ' + BK.name;
    const built = BK.build(THREE, H);
    const bike = new THREE.Group();
    // Fahrzeuglage (z. B. Supermoto-Räder: Bug leicht abgesenkt)
    if (built.pose) { bike.rotation.z = -built.pose.pitch; bike.position.y = built.pose.y; }
    const RAD = built.radii || { front: 0.348, rear: 0.34, sprocket: 0.1264, teeth: [14, 50] };
    scene.add(bike);
    const parts = [];
    const pickables = [];
    const spinners = [];
    const chainUpdaters = [];
    const allMats = new Set();
    const BC = new THREE.Vector3(0.72, 0.62, 0);

    built.parts.forEach((def, idx) => {
      const group = new THREE.Group();
      group.name = def.name;
      let holder = group;
      if (def.opts.spin) {
        const piv = new THREE.Group();
        piv.position.set(def.opts.spin.c[0], def.opts.spin.c[1], 0);
        group.add(piv);
        holder = piv;
        spinners.push({ obj: piv, key: def.opts.spin.key });
      }
      def.items.forEach(it => {
        const o = Array.isArray(it) ? new THREE.Mesh(it[0], it[1]) : it;
        holder.add(o);
      });
      group.traverse(m => {
        if (!m.isMesh) return;
        m.castShadow = true; m.receiveShadow = true;
        m.userData.partIndex = idx;
        m.userData.baseMat = m.material;
        [].concat(m.material).forEach(x => allMats.add(x));
        pickables.push(m);
      });
      if (def.opts.chain) chainUpdaters.push(def.opts.chain);
      bike.add(group);
      parts.push({ idx, name: def.name, cat: def.cat, desc: def.desc, group, opts: def.opts, meshes: [] });
    });
    pickables.forEach(m => parts[m.userData.partIndex].meshes.push(m));

    // Mittelpunkt / Größe jedes Teils und Explosionsrichtung
    bike.updateMatrixWorld(true);
    const tmpBox = new THREE.Box3();
    parts.forEach(p => {
      const box = new THREE.Box3();
      p.meshes.forEach(o => {
        if (o.isInstancedMesh) { o.computeBoundingBox(); tmpBox.copy(o.boundingBox).applyMatrix4(o.matrixWorld); }
        else { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); tmpBox.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); }
        box.union(tmpBox);
      });
      p.box = box;
      p.center = box.getCenter(new THREE.Vector3());
      p.size = box.getSize(new THREE.Vector3()).length();
      const d = p.center.clone().sub(BC);
      d.x *= 0.9; d.y *= 1.1; d.z *= 3.0;
      if (d.length() < 0.06) d.set(0, 0.15, 0);
      d.multiplyScalar(0.85);
      if (p.opts.ex) d.add(new THREE.Vector3(...p.opts.ex));
      p.explodeDir = d;
    });

    // ---------- Materialvarianten (Auswahl, Hover, Röntgen) ----------
    const state = { sel: -1, hov: -1, xray: false, wire: false, explode: 0, ride: false };
    const cache = new Map();
    const variant = (mat, kind) => {
      if (kind === 'base') return mat;
      const k = mat.uuid + kind;
      if (cache.has(k)) return cache.get(k);
      const m = mat.clone();
      if (kind === 'sel' || kind === 'hov') {
        m.emissive = new THREE.Color(kind === 'sel' ? ACC : 0xecebe6);
        m.emissiveIntensity = kind === 'sel' ? 0.55 : 0.16;
        if (m.emissiveMap) m.emissiveMap = null;
      }
      if (kind === 'x') { m.transparent = true; m.opacity = 0.09; m.depthWrite = false; }
      m.wireframe = state.wire;
      cache.set(k, m); allMats.add(m);
      return m;
    };
    const applyMats = () => {
      parts.forEach(p => {
        const kind = p.idx === state.sel ? 'sel' : (p.idx === state.hov || p.cat === state.hovCat) ? 'hov' : state.xray ? 'x' : 'base';
        p.meshes.forEach(m => {
          const b = m.userData.baseMat;
          m.material = Array.isArray(b) ? b.map(x => variant(x, kind)) : variant(b, kind);
          m.castShadow = kind !== 'x';
        });
      });
    };

    // ---------- Kamera ----------
    const views = {
      iso: [[2.55, 1.45, 2.75], [0.66, 0.6, 0]],
      left: [[0.72, 0.75, -3.6], [0.72, 0.6, 0]],
      right: [[0.72, 0.75, 3.6], [0.72, 0.6, 0]],
      front: [[4.0, 0.95, 0.0], [0.72, 0.65, 0]],
      back: [[-2.9, 1.0, 0.0], [0.72, 0.62, 0]],
      top: [[0.72, 4.3, 0.001], [0.72, 0.5, 0]],
      bottom: [[0.72, -2.8, 0.001], [0.72, 0.5, 0]]
    };
    let anim = null;
    const flyTo = (pos, tgt, dur = 750) => {
      anim = { t0: performance.now(), dur, p0: camera.position.clone(), t0v: controls.target.clone(), p1: new THREE.Vector3(...pos), t1: new THREE.Vector3(...tgt) };
    };
    camera.position.set(3.6, 2.0, 3.9);
    controls.target.set(0.66, 0.6, 0);
    flyTo(...views.iso, 1400);

    const focusPart = i => {
      const p = parts[i]; if (!p) return;
      const c = p.center.clone().add(p.group.position);
      const dist = THREE.MathUtils.clamp(p.size * 2.6, 0.35, 3);
      const dir = camera.position.clone().sub(controls.target).normalize();
      flyTo(c.clone().add(dir.multiplyScalar(dist)).toArray(), c.toArray(), 650);
    };

    // ---------- UI: Teileliste ----------
    // Reihenfolge der Baugruppen (von Fahrwerk bis Bedienung), durchnummeriert
    const catOrder = ['Rahmen & Fahrwerk', 'Gabel & Lenkung', 'Räder & Bremsen', 'Antrieb', 'Motor', 'Ansaugung & Kraftstoff',
      'Auspuffanlage', 'Kühlung', 'Verkleidung & Sitzbank', 'Elektrik & Licht', 'Fußrasten & Bedienung'];
    const cats = {};
    parts.forEach(p => (cats[p.cat] = cats[p.cat] || []).push(p));
    const list = $('#partList');
    const pad = (n, l) => String(n).padStart(l, '0');
    let running = 0;
    const orderedCats = catOrder.concat(Object.keys(cats).filter(c => !catOrder.includes(c))).filter(c => cats[c]);
    orderedCats.forEach((cat, ci) => {
      const wrap = document.createElement('div');
      wrap.className = 'cat collapsed';
      wrap.innerHTML = `<div class="catHead"><span class="cno">${pad(ci + 1, 2)}</span><span class="cname"></span><span class="count">${pad(cats[cat].length, 2)}</span><span class="arrow arr"></span></div><div class="items"></div>`;
      wrap.querySelector('.cname').textContent = cat;
      const head = wrap.querySelector('.catHead');
      head.onclick = () => wrap.classList.toggle('collapsed');
      // Überfahren einer Baugruppe hebt alle ihre Teile im 3D-Modell hervor
      head.onmouseenter = () => { state.hovCat = cat; applyMats(); };
      head.onmouseleave = () => { state.hovCat = null; applyMats(); };
      const items = wrap.querySelector('.items');
      cats[cat].sort((a, b) => a.name.localeCompare(b.name, 'de')).forEach(p => {
        p.no = ++running;
        const el = document.createElement('div');
        el.className = 'item';
        el.innerHTML = `<span class="ino">${pad(p.no, 3)}</span><span class="name"></span><button class="eye" title="Ein-/Ausblenden" aria-label="Ein- oder ausblenden"></button>`;
        el.querySelector('.name').textContent = p.name;
        el.title = p.name;
        el.onclick = e => { if (e.target.classList.contains('eye')) return; select(p.idx); focusPart(p.idx); };
        el.onmouseenter = () => setHover(p.idx);
        el.onmouseleave = () => setHover(-1);
        el.querySelector('.eye').onclick = () => setVisible(p.idx, !p.group.visible);
        p.el = el; p.wrap = wrap;
        items.appendChild(el);
      });
      list.appendChild(wrap);
    });
    $('#partCount').textContent = parts.length;
    $('#catCount').textContent = orderedCats.length;

    $('#search').addEventListener('input', e => {
      const q = e.target.value.trim().toLowerCase();
      Object.values(cats).forEach(arr => {
        let any = false;
        arr.forEach(p => { const hit = !q || p.name.toLowerCase().includes(q) || p.cat.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q); p.el.style.display = hit ? '' : 'none'; any = any || hit; });
        arr[0].wrap.style.display = any ? '' : 'none';
        if (q && any) arr[0].wrap.classList.remove('collapsed');
      });
    });

    // ---------- Auswahl ----------
    const info = $('#info');
    function select(i) {
      if (state.sel >= 0 && parts[state.sel]) parts[state.sel].el.classList.remove('sel');
      state.sel = i;
      if (i >= 0) {
        const p = parts[i];
        p.el.classList.add('sel');
        p.wrap.classList.remove('collapsed');
        p.el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        $('#infoCat').textContent = p.cat;
        $('#infoNo').textContent = pad(p.no, 3);
        $('#infoTotal').textContent = pad(parts.length, 3);
        $('#infoName').textContent = p.name;
        $('#infoDesc').textContent = p.desc;
        info.classList.remove('hidden');
      } else info.classList.add('hidden');
      applyMats();
    }
    function setHover(i) { if (state.hov === i) return; state.hov = i; applyMats(); }
    function setVisible(i, v) { parts[i].group.visible = v; parts[i].el.classList.toggle('hiddenPart', !v); }

    // ---------- Picking ----------
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const tooltip = $('#tooltip');
    const isShown = o => { while (o) { if (!o.visible) return false; o = o.parent; } return true; };
    const pick = (cx, cy) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hits = ray.intersectObjects(pickables, false);
      for (const h of hits) {
        if (!isShown(h.object)) continue;
        const pi = h.object.userData.partIndex;
        if (state.xray && pi !== state.sel) { /* im Röntgenmodus durch transparente Teile hindurch auswählen */ }
        return pi;
      }
      return -1;
    };
    let down = null, lastMove = null;
    const cvs = renderer.domElement;
    cvs.addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY }; controls.autoRotate = false; $('[data-toggle="rotate"]').classList.remove('on'); });
    cvs.addEventListener('pointerup', e => {
      if (!down) return;
      const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y);
      down = null;
      if (moved < 5 && e.button === 0) select(pick(e.clientX, e.clientY));
    });
    cvs.addEventListener('dblclick', e => { const i = pick(e.clientX, e.clientY); if (i >= 0) { select(i); focusPart(i); } });
    cvs.addEventListener('pointermove', e => { lastMove = e; });
    cvs.addEventListener('pointerleave', () => { lastMove = null; tooltip.style.display = 'none'; setHover(-1); });

    // ---------- Werkzeugleiste ----------
    document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => flyTo(...views[b.dataset.view]));
    const toggles = {
      rotate: on => { controls.autoRotate = on; },
      ride: on => { state.ride = on; },
      xray: on => { state.xray = on; applyMats(); },
      wire: on => { state.wire = on; allMats.forEach(m => m.wireframe = on); }
    };
    const setToggle = (name, on) => { $(`[data-toggle="${name}"]`).classList.toggle('on', on); toggles[name](on); };
    document.querySelectorAll('[data-toggle]').forEach(b => b.onclick = () => setToggle(b.dataset.toggle, !b.classList.contains('on')));

    const explodeEl = $('#explode');
    explodeEl.oninput = () => {
      state.explode = +explodeEl.value;
      $('#explodeVal').textContent = Math.round(state.explode * 100) + '%';
      parts.forEach(p => p.group.position.copy(p.explodeDir).multiplyScalar(state.explode));
    };

    // Spezifikationen
    $('#specTable').innerHTML = BK.specs().map(r => r.length === 1 ? `<tr class="sec"><td colspan="2">${r[0]}</td></tr>` : `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');

    const actions = {
      expandAll: () => document.querySelectorAll('.cat').forEach(c => c.classList.remove('collapsed')),
      collapseAll: () => document.querySelectorAll('.cat').forEach(c => c.classList.add('collapsed')),
      showAll: () => parts.forEach(p => setVisible(p.idx, true)),
      specs: () => $('#specs').classList.toggle('hidden'),
      deselect: () => select(-1),
      focus: () => focusPart(state.sel),
      isolate: () => { if (state.sel < 0) return; parts.forEach(p => setVisible(p.idx, p.idx === state.sel)); focusPart(state.sel); },
      hide: () => { if (state.sel < 0) return; const i = state.sel; setVisible(i, false); select(-1); },
      shot: () => {
        renderer.render(scene, camera);
        const a = document.createElement('a');
        a.download = BK.photo;
        a.href = renderer.domElement.toDataURL('image/png');
        a.click();
      }
    };
    document.querySelectorAll('[data-action]').forEach(b => b.addEventListener('click', () => actions[b.dataset.action]()));
    $('#specs').addEventListener('click', e => { if (e.target.id === 'specs') actions.specs(); });

    addEventListener('keydown', e => {
      if (e.target.tagName === 'INPUT') return;
      const k = e.key.toLowerCase();
      if (k === 'escape') { select(-1); $('#specs').classList.add('hidden'); }
      else if (k === 'f') actions.focus();
      else if (k === 'i') actions.isolate();
      else if (k === 'h') actions.hide();
      else if (k === 'a') actions.showAll();
      else if (k === 'x') setToggle('xray', !state.xray);
      else if (k === 'r') flyTo(...views.iso);
    });

    // Bildmitte nach rechts verschieben, damit die Seitenleiste das Motorrad nicht verdeckt
    const onResize = () => {
      camera.aspect = innerWidth / innerHeight;
      const side = innerWidth > 1100 ? 370 : innerWidth > 760 ? 320 : 0;
      camera.setViewOffset(innerWidth, innerHeight, -side / 2, 0, innerWidth, innerHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    };
    addEventListener('resize', onResize);
    onResize();

    // ---------- Render-Schleife ----------
    const clock = new THREE.Clock();
    let chainOff = 0;
    const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.05);
      if (anim) {
        const t = Math.min(1, (performance.now() - anim.t0) / anim.dur), e = ease(t);
        camera.position.lerpVectors(anim.p0, anim.p1, e);
        controls.target.lerpVectors(anim.t0v, anim.t1, e);
        if (t >= 1) anim = null;
      }
      if (state.ride) {
        const v = 3.2; // m/s Bahngeschwindigkeit
        const wr = v / RAD.rear;
        spinners.forEach(s => {
          const w = s.key === 'front' ? v / RAD.front : s.key === 'rear' ? wr : wr * RAD.teeth[1] / RAD.teeth[0];
          s.obj.rotation.z -= w * dt;
        });
        chainOff -= wr * RAD.sprocket * dt;
        chainUpdaters.forEach(u => u(chainOff));
      }
      if (lastMove && !down) {
        const i = pick(lastMove.clientX, lastMove.clientY);
        setHover(i);
        if (i >= 0) {
          tooltip.innerHTML = `${parts[i].name}<small>${parts[i].cat}</small>`;
          tooltip.style.display = 'block';
          tooltip.style.left = (lastMove.clientX + 16) + 'px';
          tooltip.style.top = (lastMove.clientY + 14) + 'px';
          cvs.style.cursor = 'pointer';
        } else { tooltip.style.display = 'none'; cvs.style.cursor = ''; }
        lastMove = null;
      }
      controls.update();
      renderer.render(scene, camera);
    });

    $('#loader').classList.add('done');
    const fd = $('#fade'); if (fd) fd.classList.add('out');
    window.__bike = { parts, scene, camera, controls, select, renderer };
  }
};

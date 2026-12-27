/* =====================================================================
   Schlanke Bildkette: Szene (mit Kantenglättung) -> kleiner Lichtschein
   -> ein einziger Abschluss-Durchgang direkt auf den Bildschirm.
   Ersetzt EffectComposer + UnrealBloom + OutputPass, die auf integrierter
   Grafik jeden Durchgang in voller Auflösung mehrfach speichern mussten.
   ===================================================================== */
window.RidePost = function (THREE, renderer, scene, camera, grade, opt = {}) {
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
  const tri = new THREE.Mesh(g); tri.frustumCulled = false; const sc = new THREE.Scene(); sc.add(tri);
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const mk = (fs, u) => new THREE.ShaderMaterial({ uniforms: u, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false });
  // 11/11/10-Bit-Gleitkomma: halb so viele Daten wie 16-Bit-RGBA, Lichter über 1 bleiben erhalten
  const slim = opt.slim !== false && THREE.RGBFormat !== undefined;
  const target = (o = {}) => { const t = new THREE.WebGLRenderTarget(4, 4, Object.assign({ type: THREE.HalfFloatType, format: slim ? THREE.RGBFormat : THREE.RGBAFormat, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false }, o)); if (slim) t.texture.internalFormat = 'R11F_G11F_B10F'; return t; };
  const depth = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); depth.minFilter = depth.magFilter = THREE.NearestFilter;   // Entfernung je Bildpunkt für die Bewegungsunschärfe
  const main = target({ depthBuffer: true, depthTexture: depth, samples: opt.samples === undefined ? 4 : opt.samples }), a1 = target(), b1 = target(), a2 = target(), b2 = target(), g1 = target(), g2 = target(), px = new THREE.Vector2();
  const bright = mk(`uniform sampler2D t; uniform vec2 p; varying vec2 vUv;
    vec4 s(vec2 o){ vec3 c = texture2D(t, vUv + o * p).rgb; if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0); c = min(c, vec3(24.0)); float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return vec4(c * smoothstep(1.1, 1.9, l), 1.0) / (1.0 + l); }
    void main(){ vec4 r = s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0)); gl_FragColor = vec4(r.rgb / r.w, 1.0); }`, { t: { value: null }, p: { value: new THREE.Vector2() } });
  const blur = mk(`uniform sampler2D t; uniform vec2 p; varying vec2 vUv; void main(){ vec3 c = texture2D(t, vUv).rgb * 0.227; c += (texture2D(t, vUv + p * 1.385).rgb + texture2D(t, vUv - p * 1.385).rgb) * 0.316; c += (texture2D(t, vUv + p * 3.231).rgb + texture2D(t, vUv - p * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, p: { value: new THREE.Vector2() } });
  // Kleine, weiche Kopie des ganzen Bildes: das ist der Blick durch die Glasflächen im HUD. Kostet fast nichts, weil sie nur 1/64 der Punkte hat
  const shrink = mk(`uniform sampler2D t; uniform vec2 p; varying vec2 vUv; void main(){ vec4 r = vec4(0.0); for (int y = 0; y < 4; y++) for (int x = 0; x < 4; x++) { vec3 c = texture2D(t, vUv + (vec2(float(x), float(y)) - 1.5) * 2.0 * p).rgb; if (!(c.r + c.g + c.b < 1e5)) c = vec3(0.0); c = min(c, vec3(12.0)); r += vec4(c, 1.0) / (1.0 + dot(c, vec3(0.333))); } gl_FragColor = vec4(r.rgb / r.w, 1.0); }`, { t: { value: null }, p: { value: new THREE.Vector2() } });
  const U = Object.assign({ tG: { value: null }, tDiffuse: { value: null }, tDepth: { value: depth }, tB1: { value: null }, tB2: { value: null }, uBloom: { value: 0.2 } }, grade.uniforms), last = mk(grade.fragmentShader, U);
  const quad = (m, to) => { tri.material = m; renderer.setRenderTarget(to); renderer.render(sc, cam); };
  const soft = (src, dst, x, y) => { blur.uniforms.t.value = src.texture; blur.uniforms.p.value.set(x, y); quad(blur, dst); };
  const P = {
    uniforms: U, target: main, glass: false,
    setSize(w, h) { renderer.getDrawingBufferSize(px); w = px.x; h = px.y; main.setSize(w, h); const w1 = Math.max(4, w >> 2), h1 = Math.max(4, h >> 2), w2 = Math.max(2, w1 >> 2), h2 = Math.max(2, h1 >> 2); a1.setSize(w1, h1); b1.setSize(w1, h1); a2.setSize(w2, h2); b2.setSize(w2, h2); const w3 = Math.max(4, w >> 3), h3 = Math.max(4, h >> 3); g1.setSize(w3, h3); g2.setSize(w3, h3); },
    setSamples(n) { main.samples = n; main.dispose(); },
    render() {
      const ac = renderer.autoClear; renderer.autoClear = true; renderer.setRenderTarget(main); renderer.render(scene, camera); renderer.autoClear = false;
      const shadow = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      bright.uniforms.t.value = main.texture; bright.uniforms.p.value.set(1 / main.width, 1 / main.height); quad(bright, a1);
      soft(a1, b1, 1 / a1.width, 0); soft(b1, a1, 0, 1 / a1.height); soft(a1, a2, 1 / a1.width, 1 / a1.height); soft(a2, b2, 1 / a2.width, 0); soft(b2, a2, 0, 1 / a2.height);
      if (P.glass) { shrink.uniforms.t.value = main.texture; shrink.uniforms.p.value.set(1 / main.width, 1 / main.height); quad(shrink, g1); soft(g1, g2, 1.15 / g1.width, 0); soft(g2, g1, 0, 1.15 / g1.height); }
      U.tG.value = g1.texture; U.tDiffuse.value = main.texture; U.tB1.value = a1.texture; U.tB2.value = a2.texture; quad(last, null);
      renderer.shadowMap.autoUpdate = shadow; renderer.autoClear = ac;
    }
  };
  P.setSize(); return P;
};

/* =====================================================================
   Baut aus den Teile-Definitionen (bike.js) eine Three.js-Gruppe.
   Wird vom Menü und vom Fahrmodus benutzt.
   ===================================================================== */
window.assembleBike = function (THREE, built, opts = {}) {
  const root = new THREE.Group();
  const parts = [];
  built.parts.forEach((def, idx) => {
    const group = new THREE.Group();
    group.name = def.name;
    let holder = group, pivot = null;
    if (def.opts.spin) {
      pivot = new THREE.Group();
      pivot.position.set(def.opts.spin.c[0], def.opts.spin.c[1], 0);
      group.add(pivot);
      holder = pivot;
    }
    def.items.forEach(it => holder.add(Array.isArray(it) ? new THREE.Mesh(it[0], it[1]) : it));
    group.traverse(m => { if (m.isMesh) { m.castShadow = opts.shadows !== false; m.receiveShadow = true; } });
    root.add(group);
    parts.push({ idx, name: def.name, cat: def.cat, desc: def.desc, group, pivot, opts: def.opts });
  });
  return { root, parts };
};

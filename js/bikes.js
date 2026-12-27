/* =====================================================================
   Bike-Registrierung: alles, was ein Motorrad ausmacht, an einem Ort
   ---------------------------------------------------------------------
   Neues Bike in drei Schritten:
     1. Modell in einer eigenen Datei bauen (Vorbild js/bike-ktm.js),
        Rückgabe { parts, materials, radii, pose, geo }.
     2. Die Datei in index.html, garage.html und ride.html laden.
     3. Hier mit Bikes.add({...}) eintragen. Es erscheint dann von selbst
        in der Lobby und gilt für Garage und Fahrt.
   Was unter ride steht, überschreibt die Grundwerte in physics.js,
   rig.js, audio.js und main.js. Die Grundwerte SIND die FE 501, darum
   braucht sie hier keine Einträge.
   ===================================================================== */
(function () {
  const KEY = 'fe501.bike', list = [];
  const Bikes = window.Bikes = {
    list,
    add(b) { list.push(b); return b; },
    get: id => list.find(b => b.id === id) || null,
    get id() { let v = null; try { v = localStorage.getItem(KEY); } catch (e) { /* privat */ } return Bikes.get(v) ? v : list[0].id; },
    current: () => Bikes.get(Bikes.id),
    select(id) { if (!Bikes.get(id)) return false; try { localStorage.setItem(KEY, id); } catch (e) { /* privat */ } return true; },
    /** Farbe je Fahrer: gleich in der Lobby, auf dem Schild und auf der Karte */
    riders: ['#6aa2ff', '#ff86bb', '#8cf07a', '#cdadff'],
    /** Namen eines Bikes in die Seite schreiben: <span data-bike="name">, bei Listen mit Nummer: "hero0" */
    paint(b) {
      document.querySelectorAll('[data-bike]').forEach(el => { const k = el.dataset.bike, m = /^(\D+)(\d)$/.exec(k), v = m ? b[m[1]] && b[m[1]][+m[2]] : b[k]; if (v !== undefined) el.textContent = v; });
    }
  };

  // ---------- Husqvarna FE 501 ----------
  Bikes.add({
    id: 'fe501', brand: 'Husqvarna', name: 'FE 501', line: 'Supermoto Black', year: 'MY 2020',
    hero: ['FE', '501'], eyebrow: 'Einzylinder · 510,9 cm³ · 6 Gänge', sub: ['Supermoto-Umbau', 'Black Edition'], style: ['Supermoto', 'Black'], parts: 143,
    facts: [['Leistung', '63 PS'], ['Drehmoment', '52 Nm'], ['Gewicht', '108,8 kg'], ['Räder', '17″ / 17″'], ['Bremse vorn', 'Ø 310 mm']],
    build: (THREE, H, o) => window.buildBike(THREE, H, o), specs: () => window.BIKE_SPECS,
    photo: 'Husqvarna-FE-501-2020.png', clip: 'FE501_FullSend_', menuX: -0.74, ride: {}
  });

  // ---------- KTM EXC 500 (2012), Supermoto-Umbau ----------
  Bikes.add({
    id: 'exc500', brand: 'KTM', name: 'EXC 500', line: 'Supermoto Weiss-Schwarz', year: 'MY 2012',
    hero: ['EXC', '500'], eyebrow: 'Einzylinder · 510,4 cm³ · 6 Gänge', sub: ['Supermoto-Umbau', 'Slick Design'], style: ['Supermoto', 'Weiss-Schwarz'], parts: 143,
    facts: [['Leistung', 'ca. 59 PS'], ['Drehmoment', 'ca. 58 Nm'], ['Gewicht', '111,5 kg'], ['Räder', '17″ / 17″'], ['Bremse vorn', 'Ø 320 mm']],
    build: (THREE, H, o) => window.buildBikeKTM(THREE, H, o), specs: () => window.KTM_SPECS,
    photo: 'KTM-EXC-500-2012.png', clip: 'EXC500_FullSend_', menuX: -0.76,
    ride: {
      physics: {
        // Volllast an der Kurbelwelle (Nm): früher Schub, dreht weniger weit als die FE. Abgeleitet aus einer Prüfstandsmessung (50 PS am Hinterrad bei 8800/min)
        TQ: [[0, 0], [1000, 32], [2000, 47], [3000, 54], [4000, 57], [5000, 58.5], [6000, 58.5], [7000, 57], [8000, 52.5], [8800, 47.5], [9500, 40], [10200, 30]],
        P: {
          m: 188, I: 47, Je: 0.027, primary: 76 / 32, final: 50 / 14, ratios: [36 / 14, 32 / 17, 28 / 19, 26 / 22, 23 / 24, 21 / 26],     // Getriebe nachgeschlagen
          idle: 1700, limiter: 9500, clutchCap: 180, CdA: 0.53,
          kR: 17800, F0R: 240, cR: 1450, rR: 2450, TR: 0.265, kF: 9300, F0F: 170, cF: 820, rF: 1450, TF: 0.255,                       // Federbein ohne Umlenkung, straffer
          brakeF: 1150, brakeR: 420, eb0: 5.2, eb1: 0.0027
        },
        cg: [0.63, 0.805], tail: [-0.235, 0.98]
      },
      rig: {
        lever: [1.0075, 1.197, 0.222], lhb: null, head: [0.585, 1.61, 0], hand: [0.838, 1.268],
        seat: [[0.045, 0.946], [0.08, 0.952], [0.14, 0.954], [0.25, 0.948], [0.4, 0.943], [0.53, 0.947], [0.64, 0.962], [0.74, 0.984], [0.82, 1.001]],
        lie: [[0.9, 1.225, 0.44], [0.44, 0.36, 0.27], [0, 0.03, 0.05], [1.48, 0.03, 0.04], [-0.17, 0.88, 0.08], [0, 0.65, 0.04]],
        rider: { num: '500', glove: null, accent: '#d8561a', lens: [0x2a1408, 0x7a3510, 0x1c0f08] }
      },
      audio: {
        // Eigene Stimme: tiefere Klangformung je Zündung, mehr Schlag im Bass, hohler Topf, rauer und mit mehr Knallen
        core: { form: 0.83, rough: 1.7, sub: 1.45, sf: 49, pops: 1.45, popRate: 0.8, idle: 1700, red: 8700 },
        eq: { lo: [92, 6.5], mud: [420, 1.5], bark: [820, 4.5], bite: [2300, 4], top: 10800 }, bark0: 1.5, bite0: 0.5, pipe: { t: 0.0034, g: 0.34, lp: 2400 }, out: 0.6
      },
      hud: { red: 8700 },
      low: [-0.3, 0.6, 0.47]
    }
  });
})();

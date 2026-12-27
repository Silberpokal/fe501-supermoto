/* =====================================================================
   Karten-Registrierung: alle wählbaren Strecken an einem Ort
   ---------------------------------------------------------------------
   Neue Karte in drei Schritten:
     1. Bauplan in einer eigenen Datei schreiben (Vorbild
        js/ride/karte-pass.js oder js/ride/karte-wolfertswil.js) und mit
        RideMaps.get('<id>').build = {...} anhängen.
     2. Die Datei in ride.html nach js/ride/world.js laden.
     3. Hier mit RideMaps.add({...}) eintragen. Dieser Eintrag ist leicht
        und genügt für Menü und Lobby; die Kartendaten lädt erst die Fahrt.

   Wahl: ride.html?map=<id> geht vor, sonst gilt die gespeicherte Wahl,
   sonst die erste Karte. Im Mehrspieler bestimmt der Gastgeber: RideMaps.use(id).

   Was der Bauplan (build) dem Weltmotor liefert; K ist die Werkbank aus world.js:
     area            Gebiet und Raster { x0, z0, cell, nx, nz, rand }
     laden()         eigene Daten holen (darf fehlen)
     strassen(K)     { trk, roads }: alle Strassen mit Punkten alle 1 m
     ferne(K)        Höhe ausserhalb des Gebiets (x, z) => y
     hoehen(K)       Geländeraster füllen: K.nF gewachsen, K.hF gebaut, K.dF Strassenabstand
     bauen(K) pflanzen(K) malen(K) alm(h, x, z) belag(K) moebel(K) fernwald(K)
     boden(K)        Untergrund für die Räder (x, z) => { h, mu, road, kerb, off }
     start(K)        Startplatz { x, z, heading }
     maske(x, z)     1 im Dorf, 0 draussen
     ring            Horizontnetz { r0, r1, netz }, schilder(c, SIGN), bilder [Namen]
   ===================================================================== */
(function () {
  const KEY = 'fe501.map', list = [];
  let fest = null;                                                  // vom Gastgeber vorgegeben, gilt nur für diese Seite
  const url = () => { try { return new URLSearchParams(location.search).get('map'); } catch (e) { return null; } };
  const RideMaps = window.RideMaps = {
    list,
    add(m) { list.push(m); return m; },
    get: id => list.find(m => m.id === id) || null,
    /** Gespeicherte Wahl (oder die erste Karte) */
    get saved() { let v = null; try { v = localStorage.getItem(KEY); } catch (e) { /* privat */ } return RideMaps.get(v) ? v : list[0].id; },
    /** Karte, die jetzt gilt: Gastgeber, dann Adresse, dann gespeicherte Wahl */
    get id() { const u = url(); return fest || (RideMaps.get(u) ? u : RideMaps.saved); },
    current: () => RideMaps.get(RideMaps.id),
    select(id) { if (!RideMaps.get(id)) return false; try { localStorage.setItem(KEY, id); } catch (e) { /* privat */ } return true; },
    use(id) { fest = RideMaps.get(id) ? id : null; return !!fest; }
  };

  // ---------- Bergpass: die erfundene Strecke ----------
  RideMaps.add({
    id: 'pass', name: 'Bergpass', ort: 'Erfundenes Tal in den Alpen', laenge: '4,0 km',
    text: 'Dorf, 3 weite Kehren, Galerie, Passhöhe, Tunnel, schnelle Abfahrt mit Sprungkuppen',
    marken: [['Dorf', 3, 96], ['Kehren', 29.5, 52], ['Passhöhe', 61.5, 1], ['Tunnel', 72, 11], ['Sprungkuppen', 88, 52]],
    profil: [200,200,199,199,198,197,197,197,196,196,195,195,195,194,192,193,192,191,190,187,185,182,179,175,171,167,162,157,152,146,141,136,131,127,123,119,114,109,104,100,96,92,88,83,78,73,68,63,57,52,47,42,37,32,27,25,25,27,29,32,37,42,47,51,54,60,65,70,74,80,85,91,97,102,106,113,118,124,129,135,140,146,152,158,164,170,178,186,192,197,200],
    quelle: ''
  });

  // ---------- Wolfertswil: echte Gegend im Kanton St. Gallen ----------
  RideMaps.add({
    id: 'wolfertswil', name: 'Wolfertswil', ort: 'Echte Strassen im Kanton St. Gallen', laenge: '3,4 km',
    text: 'Echte Gegend im Massstab 1:1. Runde von 3,4 km: Dorf, Raaschberg, Waldtobel, Degersheimerstrasse, Kreuzstrasse. Dazu der Anstieg von der Badi, der Waldweg und alle Nebenstrassen',
    marken: [['Wolfertswil',1.5,6],['Raaschberg',16.6,33],['Waldtobel',30.6,64],['Degersheimerstrasse',33.9,92],['Kreuzstrasse',71.2,3],['Wolfertswilerstrasse',83.5,27]],
    profil: [51,53,55,58,61,66,69,73,76,80,83,87,92,98,103,107,112,118,123,128,133,138,144,150,156,162,169,174,177,182,187,190,193,198,198,193,188,183,177,172,166,161,155,148,142,137,132,127,123,118,113,107,101,97,92,87,82,76,71,66,60,55,50,45,42,40,41,41,41,42,42,42,43,43,45,46,48,50,52,53,54,55,56,57,56,55,54,52,51,51,51],
    ziele: [['z1', 'Raaschberg', 'Weiler oben'], ['z2', 'Kreuzstrasse', 'Restaurant, Kreuzung'], ['z3', 'Badi Flawil', 'unten, vor dem Anstieg']],
    quelle: '© OpenStreetMap-Mitwirkende (ODbL) · © swisstopo',
    links: [['© OpenStreetMap-Mitwirkende', 'https://www.openstreetmap.org/copyright'], ['© swisstopo', 'https://www.swisstopo.admin.ch']]
  });

  /** Höhenprofil als Pfad für ein SVG mit viewBox 0 0 1000 220 */
  RideMaps.pfad = m => m.profil.map((y, i) => (i ? 'L' : 'M') + Math.round(i / (m.profil.length - 1) * 1000) + ' ' + y).join('');

  /** Startbild und Pausenmenü der Fahrt auf die gewählte Karte einstellen; das HTML zeigt von sich aus die erste */
  RideMaps.anzeigen = doc => {
    const m = RideMaps.current(), $ = q => doc.querySelector(q); if (m === list[0]) return;
    const d = RideMaps.pfad(m); doc.querySelectorAll('#profile path.road').forEach(p => p.setAttribute('d', d)); const h = $('#profile path.hill'); if (h) h.setAttribute('d', d + 'V270H0Z');
    const P = $('#profile'); if (P) { P.querySelectorAll(':scope > span').forEach(s => s.remove()); m.marken.forEach(([t, x, y]) => { const s = doc.createElement('span'); s.textContent = t; s.style.left = x + '%'; s.style.top = y + '%'; P.append(s); }); }
    const quellen = () => { const e = doc.createElement('div'), s = doc.createElement('span'); s.textContent = 'Kartendaten'; const w = doc.createElement('span'); w.style.cssText = 'all:unset'; e.append(s, w); m.links.forEach(([t, u], i) => { if (i) w.append(' · '); const a = doc.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener'; a.textContent = t; a.style.color = 'inherit'; w.append(a); }); return e; };
    const F = $('#facts'); if (F) { const e = F.firstElementChild; while (e.childNodes.length > 1) e.lastChild.remove(); e.append(m.text); if (m.links) F.append(quellen()); }
    const lot = $('.prow[data-a="lot"]'), top = $('.prow[data-a="top"]'); if (lot && top) { (m.ziele || []).forEach(([a, t, v]) => { const r = lot.cloneNode(true); r.dataset.a = a; r.querySelector('.t').textContent = t; r.querySelector('.v').textContent = v; lot.before(r); }); lot.remove(); top.remove(); }
    const st = $('#stats'); if (st && m.links) { const q = quellen(); q.className = 'quellen'; q.style.cssText = 'margin-top:10px;font-size:11px;opacity:.75'; q.firstChild.style.marginRight = '8px'; st.after(q); }
  };
})();

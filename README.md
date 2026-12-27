# FE 501 Supermoto

Ein Supermoto-Spiel für den Browser, gebaut mit three.js. Zwei Bikes und zwei Strecken: ein erfundener Bergpass und Wolfertswil, gebaut nach echten Geodaten.

## Spielen
Die Seite in einem aktuellen Browser am Computer öffnen, Bike wählen, **Fahren** anklicken. Installieren muss man nichts.

- **Lobby:** Husqvarna FE 501 (2020) oder KTM EXC 500 (2012) wählen, per Klick oder mit ← und →.
- **Garage:** das Bike rundum ansehen, jedes Teil einzeln anklicken.
- **Fahren:** Strecke wählen und los. **Bergpass** mit Dorf, Kehren, Galerie, Passhöhe, Tunnel und Sprungkuppen, oder **Wolfertswil** mit den echten Strassen, Höhen und Steigungen im Massstab 1:1. Verkehr und Ereignisse sind jedes Mal anders.

## Mit Freunden fahren
1. Alle öffnen dieselbe Seite.
2. Eine Person wählt **Fahren → Mit Freunden → Server hosten** und setzt ein kleines Passwort.
3. Die anderen wählen **Server beitreten**, klicken den Server in der Liste an und geben das Passwort ein.
4. Alle wählen ihr Bike, der Host wählt die Strecke und startet die Fahrt. Platz ist für 2 bis 4 Personen, Dazukommen geht auch später.

Gut zu wissen:
- Die Liste zeigt offene Server allen, die das Spiel geöffnet haben, aber nur mit Bike, Nummer und Anzahl. Namen werden nirgends abgefragt.
- Die Browser verbinden sich wenn möglich direkt miteinander (WebRTC, vermittelt von PeerJS). Dabei können Mitspieler technisch die Internetadresse der anderen sehen. Geht das nicht, läuft die Fahrt verschlüsselt über öffentliche MQTT-Verteiler.
- Strenge Firmen- oder Schulnetze können beide Wege sperren.

## Steuerung
| Taste | Funktion |
|---|---|
| **W** / **S** | Gas / Vorderradbremse |
| **Leertaste** | Hinterradbremse |
| **A** / **D** | Lenken |
| **Strg** / **Shift** | Körper nach hinten / vorne |
| **E** / **Q** | Gang hoch / runter (schaltet sonst automatisch, abschaltbar mit **H**) |
| **X** / **Y** | Knee Knock / Stand-Up |
| **B** / **G** | Left-Hand Brake / Kupplung |
| **C** / **V** | Kamera / letzten Clip ansehen |
| **R** / **T** | zurück auf die Strasse / Fahrhilfe |
| **H** | alle Tasten anzeigen und ändern |

Wheelie: **Strg + Gas** zieht das Vorderrad hoch. Danach hebt Gas, und Bremse senkt.

## Quellen
- Motorklang: Freesound, Aufnahmen 450028 und 450016 von *kyles*, CC0
- Kartendaten Wolfertswil: [© OpenStreetMap-Mitwirkende](https://www.openstreetmap.org/copyright), Lizenz ODbL. Höhen [© swisstopo](https://www.swisstopo.admin.ch)
- Texturen: polyhaven.com, CC0, Liste in `textures/QUELLEN.txt`

Privates Fan-Projekt ohne Verbindung zu Husqvarna oder KTM. Die Markennamen gehören ihren Inhabern.

# Word Rush

Laufspiel zum Übersetzen Englisch–Deutsch für bis zu 25 Personen. Wörter: Unit 6 «Intriguing devices» (61 Wörter), eigene lassen sich in den Einstellungen ergänzen.

## Starten

**Im Internet (Render.com, Gratis-Plan):** <https://render.com/deploy?repo=https://github.com/BraziBaum/Test> öffnen, mit GitHub anmelden und bestätigen. Der Link nimmt den Standard-Branch, `render.yaml` muss also dort liegen. Beim Gratis-Plan schläft der Server nach einer Pause ein: die Seite etwa eine Minute vor der Lektion öffnen.

**Auf dem eigenen Computer im Schul-WLAN:** Node.js ab Version 18, dann

    cd word-rush
    npm install
    npm start

`http://localhost:3000` öffnen. QR-Code und Adresse zeigen automatisch auf den Computer im WLAN. Klappt nur, wenn das Schulnetz Verbindungen zwischen Geräten erlaubt.

## Ablauf

1. «Ich bin Lehrperson» → Code und QR-Code erscheinen.
2. Alle treten mit Code und Spitzname bei.
3. Sujet, Wörter, Anzahl, Tempo und Gewicht wählen, Runde starten. Pause und Abbruch gehen jederzeit.
4. Am Schluss: Podest, Rangliste, Wortprofi, Laufprofi und die schwierigsten Wörter. Diese lassen sich als eigene Runde wiederholen.

## Punkte (Total 1000)

Im Lauf der Runde steigt das Tempo um 45 %, Hindernisse folgen dichter und ab der zweiten Frage kommen immer mehr entgegen. Die Lesezeit vor den Toren bleibt gleich.

Alle bekommen dieselben Fragen und dieselbe Strecke. Stolpern kostet Zeit und Laufpunkte, aber nie eine Frage.

| Teil | Standard | So wird gemessen |
|---|---|---|
| Wörter | 600 | Tor richtig +1, falsch −0,5 (blosses Raten ergibt im Schnitt 0). Schreib-Stopp richtig 2, ein Buchstabe daneben 1 |
| Laufen | 400 | 60 % Münzen, 40 % Hindernisse ohne Stolpern |

Das Verhältnis ist einstellbar (50:50 bis 80:20). Bei Gleichstand zählen zuerst die Wörter, dann die Zeit. Die Reihenfolge der Tore ist bei jeder Person anders.

## Datenschutz

Keine Anmeldung, keine Datenbank, keine fremden Dienste im Spiel. Spitznamen und Punkte liegen nur im Arbeitsspeicher und verschwinden mit dem Raum.

## Aufbau

- `public/core.js` Wörter, Fragen, Strecke, Punkte
- `public/room.js` ein Spielraum · `server.js` Webserver und Verbindungen
- `public/world.js` 3D-Welt und Sujets · `public/app.js` Steuerung und Ansichten
- Tests: `npm test`

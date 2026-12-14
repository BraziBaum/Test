# ==============================================================================
# DEKLARATION DER KI-NUTZUNG
# ==============================================================================
#
# +----------------------------------+--------------+-------------------------------------------------------+
# | Arbeitsschritt                   | KI-System    | Beschreibung der Nutzung                              |
# +----------------------------------+--------------+-------------------------------------------------------+
# | Ideenfindung und Konzeption      | -            | -                                                     |
# | Erstellung von Programmcode      | Co-Pilot     | Programmcode erstellen lassen                         |
# | Korrekturen von Code-Bausteinen  | Claude       | Code überprüfen und korrigieren lassen                |
# | Interpretation von Code          | Claude       | Einzelne Codeschnipsel aufdröseln und erklären lassen |
# | Erstellung von Visualisierungen  | -            | -                                                     |
# | Text- / Code-Formulierung        | Claude       | Code-Abschnitte mit Text erklären lassen              |
# | Überarbeitung und Korrektur      | Claude       | Kontrolle, ob nichts Überflüssiges mehr steht         |
# +----------------------------------+--------------+-------------------------------------------------------+
#  ==============================================================================
# BAUMDIAGRAMM-GENERATOR
# ==============================================================================
#
# WAS DAS PROGRAMM MACHT
#   Es zeichnet das Baumdiagramm eines mehrstufigen Zufallsexperiments,
#   z.B. "3-mal eine Münze werfen" (3 Stufen, 2 Optionen pro Stufe).
#   - Oben gibt man die Anzahl Stufen und Optionen ein (Enter = übernehmen).
#   - Fährt man mit der Maus über einen Endpunkt (ein "Blatt"), wird der
#     ganze Pfad orange markiert und die Wahrscheinlichkeit wird berechnet
#     (1. Pfadregel: Wahrscheinlichkeiten entlang des Pfades multiplizieren).
#   - Mausrad = zoomen, rechte Maustaste gedrückt halten = verschieben,
#     Button "Fit to Window" = ganzen Baum wieder einpassen, ESC = beenden.
#
# WIE PY5 FUNKTIONIERT (wichtig zum Verständnis des Aufbaus)
#   py5 ist eine Zeichen-Bibliothek. Wir schreiben nur Funktionen mit
#   festen Namen, und py5 ruft sie zur richtigen Zeit selbst auf:
#     settings()      -> einmal, bevor das Fenster aufgeht (Vollbild usw.)
#     setup()         -> einmal, sobald das Fenster offen ist
#     draw()          -> immer wieder, ca. 60-mal pro Sekunde (zeichnet neu)
#     mouse_pressed(), key_pressed(), mouse_wheel() ...
#                     -> bei Maus- oder Tastatur-Ereignissen
#   Gestartet wird alles mit py5.run_sketch() ganz unten in der Datei.
#
# DIE DREI WICHTIGSTEN IDEEN
#   1) Alle Punkte des Baumes liegen in EINER Liste, Ebene für Ebene.
#      Beispiel mit 2 Optionen und 2 Stufen (7 Punkte):
#
#                    [0]              Ebene 0: 1 Punkt   (Start)
#                 /       \
#              [1]         [2]        Ebene 1: 2 Punkte
#             /   \       /   \
#           [3]   [4]   [5]   [6]     Ebene 2: 4 Punkte  (die Blätter)
#
#      Auf Ebene e gibt es optionen^e Punkte. Der Elternpunkt von Punkt Nr. i
#      einer Ebene ist Punkt Nr. i // optionen der Ebene darüber.
#
#   2) "Welt" und "Bildschirm" sind zwei verschiedene Koordinatensysteme.
#      Der Baum wird einmal in festen Welt-Koordinaten aufgebaut. Beim
#      Zeichnen wird jeder Punkt mit "zoom" und "verschiebung" auf den
#      Bildschirm umgerechnet. So muss man fürs Zoomen und Verschieben
#      nur zwei Zahlen ändern, nicht den ganzen Baum.
#
#   3) Aus der Nummer eines Blattes kann man den Pfad zurückrechnen,
#      indem man die Nummer im Zahlensystem zur Basis "optionen" schreibt.
#      Beispiel mit 2 Optionen und 3 Stufen: Blatt Nr. 5 = 101 im
#      Zweiersystem -> Pfad: Option 2, Option 1, Option 2.
# ==============================================================================

# Die Bibliothek py5 öffnet das Fenster und stellt die Zeichenbefehle bereit
# (z.B. py5.circle für Kreise, py5.line für Linien, py5.text für Text).
import py5

# ------------------------------------------------------------------------------
# 1. EINSTELLUNGEN (Konstanten)
#    Namen in GROSSBUCHSTABEN sind feste Werte, die sich nie ändern.
# ------------------------------------------------------------------------------

# Grenzen für die Eingabefelder.
MAX_STUFEN = 10
MAX_OPTIONEN = 5
# Schutz vor zu grossen Bäumen: Ab mehr als 25'000 Pfaden wird nicht mehr
# gezeichnet, weil das Programm sonst sehr langsam würde.
# Damit sind höchstens möglich: 3 Optionen x 9 Stufen = 19'683 Pfade,
# 4 Optionen x 7 Stufen = 16'384 Pfade, 5 Optionen x 6 Stufen = 15'625 Pfade.
# (Zum Vergleich: 5 Optionen und 10 Stufen wären 5^10 = 9'765'625 Pfade.)
MAX_PFADE = 25000

# Farben werden als (Rot, Grün, Blau) angegeben, jeder Wert von 0 bis 255.
FARBE_HINTERGRUND = (222, 233, 221)   # helles Salbeigrün
FARBE_PANEL = (204, 219, 204)         # etwas dunkler, für die Leiste oben
FARBE_TEXT = (46, 64, 54)             # fast schwarz
FARBE_LINIE = (120, 150, 130)         # Linien zwischen den Punkten
FARBE_HIGHLIGHT = (255, 140, 60)      # Orange für den markierten Pfad

# Jede Option bekommt eine eigene Farbe: Option 1 grün, Option 2 rot usw.
FARBEN_OPTIONEN = [
    (63, 114, 91),   # Option 1: dunkles Grün
    (198, 93, 82),   # Option 2: Terrakotta-Rot
    (214, 168, 74),  # Option 3: Senfgelb
    (74, 124, 168),  # Option 4: Blau
    (150, 108, 158)  # Option 5: Lila
]

# ------------------------------------------------------------------------------
# 2. ZUSTAND DES PROGRAMMS (globale Variablen)
#    Diese Werte ändern sich während das Programm läuft. Sie stehen ausserhalb
#    der Funktionen, damit alle Funktionen sie lesen können.
#    Wer sie ÄNDERN will, muss in der Funktion "global name" schreiben.
# ------------------------------------------------------------------------------

# Alle Punkte des Baumes, Ebene für Ebene hintereinander (siehe Idee 1 oben).
# Jeder Punkt ist ein Dictionary, z.B. {"ebene": 1, "index": 0, "x": 55.0, "y": 150.0}
#   "ebene" = auf welcher Stufe der Punkt liegt (0 = Start)
#   "index" = die wievielte Position auf dieser Ebene (von links gezählt, ab 0)
#   "x", "y" = Position in Welt-Koordinaten
knoten_liste = []
# An welcher Stelle der knoten_liste jede Ebene beginnt.
# Im Beispiel oben: [0, 1, 3] -> Ebene 0 ab Platz 0, Ebene 1 ab Platz 1, Ebene 2 ab Platz 3.
ebenen_start = []
# Die aktuell eingestellten Werte aus den Eingabefeldern.
aktuelle_stufen = 3
aktuelle_optionen = 2

# "Kamera": So wird von Welt- auf Bildschirm-Koordinaten umgerechnet (Idee 2).
#   bildschirm = welt * zoom + verschiebung
zoom = 1.0              # 1.0 = Originalgrösse, 0.5 = halb so gross, 2.0 = doppelt
verschiebung_x = 0.0    # um wie viele Pixel der Baum nach rechts verschoben ist
verschiebung_y = 0.0    # um wie viele Pixel der Baum nach unten verschoben ist

# Grössen des Baumes in Welt-Koordinaten. Sie werden in baue_baum() je nach
# Baumgrösse neu gesetzt (grosser Baum -> kleinere Punkte, engere Abstände).
knoten_radius = 18.0    # Radius eines Punktes
ebenen_hoehe = 150.0    # senkrechter Abstand von einer Ebene zur nächsten
blatt_abstand = 110.0   # waagrechter Abstand zwischen zwei Blättern (unterste Ebene)

# Masse auf dem Bildschirm (in Pixeln).
PANEL_HOEHE = 90        # Höhe der Leiste oben mit den Eingabefeldern
RAND = 20               # freier Rand rund um den Baum beim Einpassen
# Grenzen für den Zoom. MIN_ZOOM muss sehr klein sein, damit auch riesige Bäume
# (z.B. 3 Optionen x 9 Stufen = 19'683 Pfade) ganz auf den Bildschirm passen.
MIN_ZOOM = 0.0001
MAX_ZOOM = 8.0

# Merker für die Maus und für zu grosse Bäume.
ziehe_gerade = False    # True, solange die rechte Maustaste gedrückt ist
ist_zu_gross = False    # True, wenn der Baum mehr als MAX_PFADE Pfade hätte
letzte_maus_x = 0       # wo die Maus beim letzten Bild war (fürs Verschieben)
letzte_maus_y = 0

# Die zwei Eingabefelder oben links. "text" ist der eingetippte Wert,
# "aktiv" ist True, wenn das Feld angeklickt wurde und Tasten annimmt.
feld_stufen = {"x": 20, "y": 20, "text": "3", "label": "Stufen (1-10):", "aktiv": False}
feld_optionen = {"x": 20, "y": 55, "text": "2", "label": "Optionen (1-5):", "aktiv": False}

# ------------------------------------------------------------------------------
# 3. HILFSFUNKTIONEN
# ------------------------------------------------------------------------------

# Welt -> Bildschirm: Wo auf dem Bildschirm muss ein Punkt des Baumes
# gezeichnet werden? Erst vergrössern/verkleinern (mal zoom), dann verschieben.
def zu_bildschirm(welt_x, welt_y):
    bildschirm_x = welt_x * zoom + verschiebung_x
    bildschirm_y = welt_y * zoom + verschiebung_y
    return bildschirm_x, bildschirm_y

# Bildschirm -> Welt: Genau die umgekehrte Rechnung.
# Brauchen wir für die Maus: "Auf welche Stelle im Baum zeigt die Maus gerade?"
def zu_welt(bildschirm_x, bildschirm_y):
    welt_x = (bildschirm_x - verschiebung_x) / zoom
    welt_y = (bildschirm_y - verschiebung_y) / zoom
    return welt_x, welt_y

# Welche Farbe hat ein Punkt?
# Der Startpunkt ist dunkel. Alle anderen bekommen die Farbe ihrer Option.
# Der Rest der Division (%) sagt, welche Option es ist: Bei 2 Optionen sind
# die Positionen 0, 2, 4, ... immer Option 1 und 1, 3, 5, ... immer Option 2.
def knoten_farbe(knoten):
    if knoten["ebene"] == 0:
        return FARBE_TEXT
    return FARBEN_OPTIONEN[knoten["index"] % aktuelle_optionen]

# Zeichnet einen Punkt als gefüllten Kreis.
# Gehört der Punkt zum markierten Pfad, kommt ein oranger Ring darum herum.
def zeichne_kreis(x, y, radius, farbe, ist_highlight):
    # Gefüllter Kreis ohne Rand. py5.circle braucht den Durchmesser (= 2 x Radius).
    py5.no_stroke()
    py5.fill(*farbe)
    py5.circle(x, y, radius * 2)
    if ist_highlight:
        # Nur ein Ring: keine Füllung, dafür ein dicker oranger Rand,
        # etwas grösser als der Punkt selbst.
        py5.no_fill()
        py5.stroke(*FARBE_HIGHLIGHT)
        py5.stroke_weight(max(2, 4 * zoom))
        py5.circle(x, y, radius * 2 + max(4, 8 * zoom))

# ------------------------------------------------------------------------------
# 4. BAUM AUFBAUEN UND INS FENSTER EINPASSEN
# ------------------------------------------------------------------------------

# Berechnet für alle Punkte des Baumes ihre Position (in Welt-Koordinaten)
# und speichert sie in der knoten_liste.
#
# Vorgehen:
#   - Die Blätter (unterste Ebene) stehen in gleichmässigen Abständen
#     nebeneinander. Daraus ergibt sich die Gesamtbreite des Baumes.
#   - Jede Ebene darüber wird über dieselbe Breite verteilt, nur mit
#     weniger Punkten und darum grösseren Abständen.
#   - Die y-Position ist einfach Ebene x Ebenenhöhe (Ebene 0 ganz oben).
def baue_baum(stufen, optionen):
    # Diese globalen Variablen werden hier neu gesetzt.
    global knoten_liste, ebenen_start, aktuelle_stufen, aktuelle_optionen, ist_zu_gross
    global knoten_radius, ebenen_hoehe, blatt_abstand

    # Eingaben ausserhalb der Grenzen werden auf den nächsten erlaubten Wert
    # gesetzt. Beispiel: 15 Stufen -> 10 Stufen, 0 Optionen -> 1 Option.
    stufen = max(1, min(MAX_STUFEN, stufen))
    optionen = max(1, min(MAX_OPTIONEN, optionen))
    aktuelle_stufen, aktuelle_optionen = stufen, optionen

    # Anzahl Pfade = optionen hoch stufen (z.B. 2 Optionen, 3 Stufen: 2^3 = 8).
    # Ist das zu viel, bauen wir den Baum gar nicht erst auf.
    if optionen ** stufen > MAX_PFADE:
        ist_zu_gross = True
        return
    ist_zu_gross = False

    # Je mehr Pfade, desto kleiner die Punkte und Abstände.
    # Sonst würde der Baum riesig und man müsste extrem weit herauszoomen.
    if optionen ** stufen > 10000:
        knoten_radius, ebenen_hoehe, blatt_abstand = 2.0, 50.0, 3.5      # sehr gross
    elif optionen ** stufen > 1000:
        knoten_radius, ebenen_hoehe, blatt_abstand = 4.0, 80.0, 10.0     # gross
    elif optionen ** stufen > 100:
        knoten_radius, ebenen_hoehe, blatt_abstand = 8.0, 120.0, 25.0    # mittel
    else:
        knoten_radius, ebenen_hoehe, blatt_abstand = 18.0, 150.0, 110.0  # klein

    # Den Baum an die Form des Bildschirms anpassen.
    # Problem: Ein Baum mit vielen Pfaden ist sehr breit, aber nur wenige Ebenen
    # hoch. Eingepasst wäre er nur ein flacher Streifen in der Mitte.
    # Lösung: Wir machen die Ebenen so hoch, dass das Verhältnis Breite zu Höhe
    # beim Baum gleich ist wie beim Bildschirm. Dann füllt er alles aus.
    baum_breite = (optionen ** stufen - 1) * blatt_abstand
    platz_breite = py5.width - 2 * RAND
    platz_hoehe = py5.height - PANEL_HOEHE - 2 * RAND
    # Hat der Baum nur einen Pfad, ist er 0 breit - dann gibt es nichts anzupassen.
    if baum_breite > 0 and platz_breite > 0:
        # Dreisatz: Wie hoch muss der Baum sein, damit er die Form des Bildschirms
        # hat? Das Ganze geteilt durch die Anzahl Stufen gibt die Höhe pro Ebene.
        #baum_hoehe     platz_hoehe
        #──────────  =  ───────────
        #baum_breite    platz_breite
        #nach Baum_hoehe auflösen:
        passende_hoehe = baum_breite * platz_hoehe / platz_breite / stufen
        # Nur vergrössern, nie verkleinern: Kleine Bäume behalten ihren Abstand.
        ebenen_hoehe = max(ebenen_hoehe, passende_hoehe)

    # Jetzt alle Punkte berechnen. Wir fangen mit leeren Listen an.
    knoten_liste, ebenen_start = [], []
    aktueller_start = 0
    # Die waagrechte Mitte des Baumes. Alle Ebenen werden um diese Mitte zentriert.
    start_x = (optionen ** stufen - 1) * blatt_abstand / 2

    # Ebene für Ebene von oben (0) nach unten (stufen).
    for ebene in range(stufen + 1):
        # Merken, an welcher Stelle der Liste diese Ebene beginnt.
        ebenen_start.append(aktueller_start)
        # Auf Ebene e gibt es optionen^e Punkte (1, dann 2, dann 4, dann 8 ...).
        anzahl = optionen ** ebene
        # Abstand zwischen zwei Punkten dieser Ebene: Gesamtbreite geteilt
        # durch die Anzahl Lücken. Ein einzelner Punkt hat keinen Abstand.
        abstand = (optionen**stufen - 1) * blatt_abstand / (anzahl - 1) if anzahl > 1 else 0

        for i in range(anzahl):
            # Von der Mitte aus nach links bis zum ersten Punkt gehen,
            # dann i-mal den Abstand nach rechts. Ein einzelner Punkt steht in der Mitte.
            x_pos = start_x - abstand * (anzahl - 1) / 2 + i * abstand if anzahl > 1 else start_x
            knoten_liste.append({"ebene": ebene, "index": i, "x": x_pos, "y": ebene * ebenen_hoehe})
        # Die nächste Ebene beginnt direkt nach den Punkten dieser Ebene.
        aktueller_start += anzahl

    # Zum Schluss den neuen Baum so zoomen, dass er genau ins Fenster passt.
    baum_einpassen()

# Wählt zoom und verschiebung so, dass der ganze Baum ins Fenster passt
# und in der Mitte steht. (Wird auch vom Button "Fit to Window" aufgerufen.)
def baum_einpassen():
    global zoom, verschiebung_x, verschiebung_y
    if not knoten_liste:
        return

    # Wie breit und wie hoch ist der Baum? Dazu suchen wir den kleinsten und
    # grössten x- und y-Wert aller Punkte. Plus etwas Platz für die Kreise.
    xs = [k["x"] for k in knoten_liste]
    ys = [k["y"] for k in knoten_liste]
    breite = max(xs) - min(xs) + knoten_radius * 4
    hoehe = max(ys) - min(ys) + knoten_radius * 4

    # Zoom = verfügbarer Platz / Grösse des Baumes, einmal für die Breite und
    # einmal für die Höhe. Der kleinere Wert gewinnt, sonst wäre der Baum in
    # einer Richtung zu gross. Kleine Bäume werden höchstens auf 1.2 vergrössert.
    zoom = max(MIN_ZOOM, min((py5.width - 2 * RAND) / breite, (py5.height - PANEL_HOEHE - 2 * RAND) / hoehe, 1.2))

    # Verschiebung so wählen, dass die Mitte des Baumes in der Mitte des
    # Bildschirms landet (senkrecht: Mitte des Bereichs unter der Leiste).
    verschiebung_x = py5.width / 2 - ((min(xs) + max(xs)) / 2) * zoom
    verschiebung_y = (PANEL_HOEHE + (py5.height - PANEL_HOEHE) / 2) - ((min(ys) + max(ys)) / 2) * zoom

# ------------------------------------------------------------------------------
# 5. WELCHER PFAD LIEGT UNTER DER MAUS?
# ------------------------------------------------------------------------------

# Prüft, ob die Maus auf einem Blatt (Endpunkt) steht.
# Wenn ja, gibt sie zwei Dinge zurück:
#   - die Plätze in der knoten_liste aller Punkte auf dem Pfad (Start bis Blatt)
#   - die Nummer des Blattes (für das Info-Kästchen)
# Wenn nein, gibt sie None zurück ("nichts gefunden").
def finde_pfad_unter_maus():
    # Kein Baum, Maus in der Leiste oben oder Baum zu gross: nichts zu suchen.
    if not knoten_liste or ist_zu_gross or py5.mouse_y < PANEL_HOEHE:
        return None

    # Wo im Baum (Welt-Koordinaten) steht die Maus?
    welt_x, welt_y = zu_welt(py5.mouse_x, py5.mouse_y)
    # Wie nah muss die Maus an einem Blatt sein? Etwas grösser als der Punkt,
    # damit man ihn leichter trifft. (Quadriert, siehe Pythagoras weiter unten.)
    radius_quadrat = max(knoten_radius * 1.6, 5) ** 2

    # Damit es schnell geht, prüfen wir nicht alle Blätter, sondern nur die
    # etwa 10 links und rechts der Maus. Weil die Blätter gleichmässig verteilt
    # sind, ergibt x / blatt_abstand ungefähr die Nummer des Blattes unter der Maus.
    such_start = max(0, int(welt_x / blatt_abstand) - 10)
    such_ende = min(aktuelle_optionen ** aktuelle_stufen, int(welt_x / blatt_abstand) + 10)

    for i in range(such_start, such_ende):
        # Die Blätter sind die letzte Ebene der knoten_liste.
        blatt = knoten_liste[ebenen_start[-1] + i]

        # Abstand Maus-Blatt mit Pythagoras: a² + b² <= r².
        # (Wir vergleichen die Quadrate, so braucht es keine Wurzel.)
        if (blatt["x"] - welt_x)**2 + (blatt["y"] - welt_y)**2 <= radius_quadrat:
            # Pfad zurückrechnen (Idee 3 oben): Die Blattnummer wird im
            # Zahlensystem zur Basis "optionen" geschrieben. Jede Ziffer ist
            # eine Entscheidung. Beispiel 2 Optionen, Blatt 5:
            #   5 % 2 = 1, 5 // 2 = 2
            #   2 % 2 = 0, 2 // 2 = 1
            #   1 % 2 = 1, 1 // 2 = 0
            #   -> Ziffern 1, 0, 1 (von hinten nach vorne gesammelt)
            schritte = []
            temp = blatt["index"]
            for _ in range(aktuelle_stufen):
                schritte.append(temp % aktuelle_optionen)
                temp //= aktuelle_optionen
            # Wir haben die letzte Entscheidung zuerst gesammelt, also umdrehen.
            schritte.reverse()

            # Mit den Entscheidungen von oben nach unten durch den Baum gehen
            # und die Plätze aller besuchten Punkte merken.
            # Kind-Position = Eltern-Position x optionen + Entscheidung
            # (das ist die Umkehrung von "Eltern = Kind // optionen").
            pfad_indizes = [0]   # Platz 0 = der Startpunkt
            position = 0
            for ebene, schritt in enumerate(schritte):
                position = position * aktuelle_optionen + schritt
                pfad_indizes.append(ebenen_start[ebene + 1] + position)
            return pfad_indizes, blatt["index"]
    return None

# ------------------------------------------------------------------------------
# 6. FENSTER UND ZEICHNEN
# ------------------------------------------------------------------------------

# Läuft einmal, bevor das Fenster aufgeht.
# py5 verlangt, dass Vollbild und Kantenglättung hier eingestellt werden.
def settings():
    py5.full_screen()   # ganzer Bildschirm; mit ESC wird das Programm beendet
    py5.smooth()        # Kantenglättung: Kreise und Linien sehen weicher aus

# Läuft einmal, sobald das Fenster offen ist: ersten Baum aufbauen.
# (Erst jetzt kennt py5 die Grösse des Bildschirms, die baue_baum() braucht.)
def setup():
    baue_baum(3, 2)

# Läuft ca. 60-mal pro Sekunde. Jedes Mal wird das ganze Bild neu gezeichnet:
# Hintergrund, Linien, Punkte, Leiste und - falls nötig - das Info-Kästchen.
# Die Reihenfolge ist wichtig: Was später gezeichnet wird, liegt oben drauf.
def draw():
    # Alles Alte übermalen.
    py5.background(*FARBE_HINTERGRUND)
    # Ist der Baum zu gross, zeigen wir nur eine rote Meldung und die Leiste.
    if ist_zu_gross:
        py5.fill(180, 60, 60)
        py5.text_size(18)
        py5.text_align(py5.CENTER, py5.CENTER)
        # Die Zahl kommt direkt aus MAX_PFADE, damit Meldung und Grenze immer
        # übereinstimmen. Das Komma als Tausendertrennung wird durch ' ersetzt
        # (Schweizer Schreibweise): 25000 -> "25,000" -> "25'000".
        max_text = f"{MAX_PFADE:,}".replace(",", "'")
        py5.text("Baum zu gross!\nMaximal " + max_text + " Pfade.", py5.width/2, py5.height/2)
        zeichne_panel()
        return

    # Steht die Maus auf einem Blatt?
    #   Nein -> hover_data = None
    #   Ja   -> hover_data = (Plätze der Pfad-Punkte in knoten_liste, Blatt-Nummer)
    # Beispiel (2 Optionen, 2 Stufen), Maus auf Punkt [5]:
    #
    #                [0]
    #             /       \
    #          [1]         [2]
    #         /   \       /   \
    #       [3]   [4]   [5]   [6]       -> hover_data = ([0, 2, 5], 2)
    #
    # Die Pfad-Punkte kommen in eine Menge (set): {0, 2, 5}. Damit geht die
    # Frage "gehört Punkt X zum Pfad?" sehr schnell. Ohne Hover: leere Menge.
    hover_data = finde_pfad_unter_maus()
    pfad_set = set(hover_data[0]) if hover_data else set()

    # Zuerst die Linien, dann die Punkte (damit die Punkte über den Linien liegen),
    # dann die Leiste oben (damit sie den Baum verdeckt, wenn man ihn hochschiebt).
    zeichne_linien(pfad_set, hover_data)
    zeichne_knoten(pfad_set)
    zeichne_panel()

    # Das Info-Kästchen kommt ganz zuletzt, damit es über allem liegt.
    # Beim Verschieben blenden wir es aus, weil es sonst stört.
    if hover_data and not ziehe_gerade:
        zeichne_tooltip(hover_data[1])

# Zeichnet alle Verbindungslinien. Jeder Punkt (ausser dem Start) hat genau
# eine Linie nach oben zu seinem Elternpunkt. Darum gehen wir alle Kinder durch.
def zeichne_linien(pfad_set, hover_data):
    py5.no_fill()
    for ebene in range(aktuelle_stufen):
        # Wo beginnen die Eltern-Ebene und die Kinder-Ebene in der knoten_liste?
        start_eltern = ebenen_start[ebene]
        start_kinder = ebenen_start[ebene + 1]

        for kind_index in range(aktuelle_optionen ** (ebene + 1)):
            kind = knoten_liste[start_kinder + kind_index]
            # Der Elternpunkt von Kind Nr. i ist Nr. i // optionen (Idee 1 oben).
            # Beispiel 2 Optionen: Kinder 0 und 1 -> Eltern 0, Kinder 2 und 3 -> Eltern 1.
            eltern = knoten_liste[start_eltern + kind_index // aktuelle_optionen]

            # Beide Enden der Linie auf den Bildschirm umrechnen.
            kx, ky = zu_bildschirm(kind["x"], kind["y"])
            ex, ey = zu_bildschirm(eltern["x"], eltern["y"])

            # Liegt die ganze Linie links oder rechts ausserhalb des Bildschirms,
            # lassen wir sie weg. Das spart bei grossen Bäumen viel Rechenzeit.
            if (kx < -50 and ex < -50) or (kx > py5.width + 50 and ex > py5.width + 50):
                continue

            # ist_highlight fragt jede Linie: "Gehörst du zum Pfad unter der Maus?"
            # Ja, wenn beide Enden (Eltern und Kind) in pfad_set sind.
            # Beispiel pfad_set = {0, 2, 5}: Linien [0]-[2] und [2]-[5] werden
            # orange, [2]-[6] bleibt grün, weil [6] nicht zum Pfad gehört.
            # (Ohne Hover ist pfad_set leer, dann ist keine Linie orange.)
            ist_highlight = hover_data is not None and (start_eltern + kind_index // aktuelle_optionen) in pfad_set and (start_kinder + kind_index) in pfad_set
            py5.stroke(*(FARBE_HIGHLIGHT if ist_highlight else FARBE_LINIE))
            # Die Dicke wächst mit dem Zoom, ist aber immer mindestens 0.5 Pixel.
            py5.stroke_weight(max(0.5, (3.5 if ist_highlight else 1.0) * zoom))
            py5.line(ex, ey, kx, ky)

# Zeichnet alle Punkte des Baumes.
def zeichne_knoten(pfad_set):
    # enumerate liefert zu jedem Punkt auch seinen Platz i in der Liste.
    for i, knoten in enumerate(knoten_liste):
        x, y = zu_bildschirm(knoten["x"], knoten["y"])
        # Nur zeichnen, was auf dem Bildschirm (oder knapp daneben) liegt.
        if -50 < x < py5.width + 50 and PANEL_HOEHE - 50 < y < py5.height + 50:
            # Mindestens 1.5 Pixel Radius, damit auch bei starkem Herauszoomen
            # jeder Punkt noch sichtbar bleibt.
            zeichne_kreis(x, y, max(knoten_radius * zoom, 1.5), knoten_farbe(knoten), i in pfad_set)

# ------------------------------------------------------------------------------
# 7. LEISTE OBEN UND INFO-KÄSTCHEN
# ------------------------------------------------------------------------------

# Zeichnet die Leiste oben: zwei Eingabefelder, den Button und die Anzahl Pfade.
def zeichne_panel():
    # Hintergrund der Leiste mit einer feinen Trennlinie darunter.
    py5.no_stroke()
    py5.fill(*FARBE_PANEL)
    py5.rect(0, 0, py5.width, PANEL_HOEHE)
    py5.stroke(*FARBE_LINIE)
    py5.stroke_weight(1)
    py5.line(0, PANEL_HOEHE, py5.width, PANEL_HOEHE)

    # Beide Eingabefelder werden gleich gezeichnet, darum eine Schleife.
    for feld in [feld_stufen, feld_optionen]:
        # Beschriftung links, z.B. "Stufen (1-10):"
        py5.no_stroke()
        py5.fill(*FARBE_TEXT)
        py5.text_size(13)
        py5.text_align(py5.LEFT, py5.CENTER)
        py5.text(feld["label"], feld["x"], feld["y"] + 14)
        # Weisses Kästchen rechts daneben. Ein angeklicktes (aktives) Feld
        # bekommt einen dunkleren, dickeren Rand, damit man es erkennt.
        box_x = feld["x"] + 130
        py5.stroke(*(FARBE_TEXT if feld["aktiv"] else FARBE_LINIE))
        py5.stroke_weight(2 if feld["aktiv"] else 1)
        py5.fill(245)
        py5.rect(box_x, feld["y"], 40, 28, 6)   # die 6 rundet die Ecken ab
        # Der eingetippte Wert im Kästchen.
        py5.no_stroke()
        py5.fill(*FARBE_TEXT)
        py5.text(feld["text"], box_x + 8, feld["y"] + 14)

    # Button "Fit to Window". Liegt die Maus darauf, wird er etwas dunkler.
    button_x, button_y, button_breite, button_hoehe = 420, 20, 130, 30
    maus_drauf = button_x < py5.mouse_x < button_x + button_breite and button_y < py5.mouse_y < button_y + button_hoehe
    py5.fill(*(130, 160, 140) if maus_drauf else (150, 180, 160))
    py5.rect(button_x, button_y, button_breite, button_hoehe, 6)
    py5.fill(255)
    py5.text_size(13)
    py5.text_align(py5.CENTER, py5.CENTER)
    py5.text("Fit to Window", button_x + button_breite/2, button_y + button_hoehe/2)

    # Anzahl Pfade unter dem Button anzeigen.
    py5.fill(*FARBE_TEXT)
    py5.text_align(py5.LEFT, py5.CENTER)
    anzahl = aktuelle_optionen ** aktuelle_stufen if not ist_zu_gross else "Zu gross"
    py5.text("Pfade: " + str(anzahl), 420, PANEL_HOEHE / 2 + 18)

# Zeichnet das Info-Kästchen neben der Maus, wenn sie auf einem Blatt steht.
# Es zeigt: den Pfad (z.B. O2 → O1 → O2), farbige Punkte dazu und den Rechenweg.
def zeichne_tooltip(blatt_index):
    # 1. Pfadregel: Wahrscheinlichkeiten entlang des Pfades multiplizieren.
    # Hier sind alle Optionen gleich wahrscheinlich (je 1/optionen), darum ist
    # das Produkt einfach (1/optionen) hoch stufen.
    # Beispiel 2 Optionen, 3 Stufen: 0.5 × 0.5 × 0.5 = 0.125 = 12.5 %
    wahrscheinlichkeit = (1.0 / aktuelle_optionen) ** aktuelle_stufen
    rechenweg = " × ".join([str(round(1.0 / aktuelle_optionen, 2))] * aktuelle_stufen) + f" = {wahrscheinlichkeit:.4f} = {wahrscheinlichkeit*100:.2f} %"

    # Die Entscheidungen des Pfades aus der Blattnummer zurückrechnen -
    # genau gleich wie in finde_pfad_unter_maus() (Zahlensystem zur Basis optionen).
    schritte = []
    temp = blatt_index
    for _ in range(aktuelle_stufen):
        schritte.append(temp % aktuelle_optionen)
        temp //= aktuelle_optionen
    schritte.reverse()

    # Daraus den Text machen. Die Optionen heissen O1, O2, ... (Zählung ab 1).
    namen = " → ".join(["O" + str(s + 1) for s in schritte])

    # Das Kästchen ist so breit wie die längste Zeile plus etwas Rand.
    breite = max(py5.text_width(namen), py5.text_width(rechenweg), aktuelle_stufen * 20) + 40
    # Rechts neben der Maus - aber nie über den rechten Bildschirmrand hinaus
    # und nie in die Leiste oben hinein.
    x = min(py5.mouse_x + 18, py5.width - breite - 10)
    y = max(py5.mouse_y - 100, PANEL_HOEHE + 10)

    # Weisses Rechteck mit abgerundeten Ecken und orangem Rand.
    py5.no_stroke()
    py5.fill(255, 255, 255, 245)   # die 4. Zahl (245) macht es leicht durchsichtig
    py5.rect(x, y, breite, 90, 8)
    py5.no_fill()
    py5.stroke(*FARBE_HIGHLIGHT)
    py5.stroke_weight(2)
    py5.rect(x, y, breite, 90, 8)

    # Zeile 1: der Pfad als Text.
    py5.no_stroke()
    py5.fill(*FARBE_TEXT)
    py5.text_align(py5.LEFT, py5.TOP)
    py5.text("Pfad: " + namen, x + 12, y + 10)

    # Zeile 2: für jede Stufe ein kleiner Punkt in der Farbe der gewählten Option.
    for i, options_index in enumerate(schritte):
        py5.fill(*FARBEN_OPTIONEN[options_index])
        py5.circle(x + 18 + i * 20, y + 41, 12)

    # Zeile 3: der Rechenweg.
    py5.fill(*FARBE_TEXT)
    py5.text(rechenweg, x + 12, y + 55)

# ------------------------------------------------------------------------------
# 8. MAUS UND TASTATUR
#    Diese Funktionen ruft py5 automatisch auf, wenn etwas passiert.
# ------------------------------------------------------------------------------

# Schreibt in ein Eingabefeld wieder die Zahl, mit der der Baum gerade
# gezeichnet ist: ins Feld "Stufen" aktuelle_stufen, sonst aktuelle_optionen.
def feld_zuruecksetzen(feld):
    if feld is feld_stufen:
        feld["text"] = str(aktuelle_stufen)
    else:
        feld["text"] = str(aktuelle_optionen)

# Eine Maustaste wurde gedrückt.
def mouse_pressed():
    global ziehe_gerade, letzte_maus_x, letzte_maus_y

    # Klick auf den Button "Fit to Window"? (gleiche Masse wie in zeichne_panel)
    if 420 < py5.mouse_x < 550 and 20 < py5.mouse_y < 50:
        baum_einpassen()
        return

    # Ein Eingabefeld wird aktiv, wenn man hineinklickt, und inaktiv,
    # wenn man irgendwo anders hinklickt.
    for feld in [feld_stufen, feld_optionen]:
        # Merken, ob das Feld schon vor diesem Klick aktiv war.
        war_aktiv = feld["aktiv"]
        feld["aktiv"] = feld["x"] + 130 < py5.mouse_x < feld["x"] + 170 and feld["y"] < py5.mouse_y < feld["y"] + 28
        # Neu angeklickt: Die alte Zahl wird sofort gelöscht, damit man
        # direkt eine neue eintippen kann (ohne zuerst Rücktaste zu drücken).
        if feld["aktiv"] and not war_aktiv:
            feld["text"] = ""
        # Weggeklickt, ohne etwas einzugeben: Das Feld soll nicht leer bleiben,
        # darum kommt wieder die Zahl hinein, mit der der Baum gerade gezeichnet ist.
        elif not feld["aktiv"] and war_aktiv and feld["text"] == "":
            feld_zuruecksetzen(feld)

    # Rechte Maustaste (py5 nennt sie 39): Verschieben beginnt.
    # Wir merken uns, wo die Maus gerade ist.
    if py5.mouse_button == 39:
        ziehe_gerade = True
        letzte_maus_x, letzte_maus_y = py5.mouse_x, py5.mouse_y

# Eine Maustaste wurde losgelassen: Verschieben ist fertig.
def mouse_released():
    global ziehe_gerade
    if py5.mouse_button == 39:
        ziehe_gerade = False

# Die Maus wird mit gedrückter Taste bewegt.
# Der Baum bewegt sich genau so weit, wie sich die Maus seit dem letzten Bild
# bewegt hat. Dafür muss nur die Verschiebung geändert werden (Idee 2 oben).
def mouse_dragged():
    global verschiebung_x, verschiebung_y, letzte_maus_x, letzte_maus_y
    if ziehe_gerade:
        verschiebung_x += py5.mouse_x - letzte_maus_x
        verschiebung_y += py5.mouse_y - letzte_maus_y
        letzte_maus_x, letzte_maus_y = py5.mouse_x, py5.mouse_y

# Eine Taste wurde gedrückt. Sie gilt nur für das gerade aktive Eingabefeld.
def key_pressed():
    for feld in [feld_stufen, feld_optionen]:
        if feld["aktiv"]:
            # Rücktaste: letztes Zeichen löschen.
            if py5.key == py5.BACKSPACE:
                feld["text"] = feld["text"][:-1]
            # Enter: Eingabe fertig. Stehen in beiden Feldern Zahlen,
            # wird der Baum mit den neuen Werten neu aufgebaut.
            elif py5.key in (py5.ENTER, py5.RETURN):
                feld["aktiv"] = False
                if feld_stufen["text"].isdigit() and feld_optionen["text"].isdigit():
                    baue_baum(int(feld_stufen["text"]), int(feld_optionen["text"]))
                # Danach zeigen beide Felder die Werte, mit denen der Baum
                # wirklich gezeichnet ist. Das hilft in zwei Fällen:
                #   - Enter ohne Eingabe: Die alte Zahl erscheint wieder.
                #   - Zu grosse Zahl, z.B. 15 Stufen: baue_baum() nimmt 10,
                #     und im Feld steht dann auch 10 statt 15.
                feld_zuruecksetzen(feld_stufen)
                feld_zuruecksetzen(feld_optionen)
            # Ziffern 0-9 werden angehängt, höchstens 3 Stellen.
            # Andere Tasten (Buchstaben usw.) werden ignoriert.
            elif 32 <= py5.key_code <= 126 and len(feld["text"]) < 3 and chr(py5.key_code).isdigit():
                feld["text"] += chr(py5.key_code)

# Das Mausrad wurde gedreht: zoomen, und zwar um die Stelle unter der Maus.
# Der Punkt im Baum, auf den die Maus zeigt, soll dabei stehen bleiben -
# so wie man es von Karten-Apps kennt.
def mouse_wheel(event):
    global zoom, verschiebung_x, verschiebung_y
    # get_count() sagt, in welche Richtung gedreht wurde:
    #   negativ = Mausrad nach oben / auf dem Touchpad gegen aussen -> grösser
    #   positiv = Mausrad nach unten / auf dem Touchpad gegen innen -> kleiner
    # Bei 0 ist nichts passiert. (":=" speichert den Wert und prüft ihn zugleich.)
    if (count := event.get_count()) == 0:
        return

    # Schritt 1: Merken, auf welche Stelle im Baum die Maus zeigt.
    # WICHTIG: Das muss VOR dem Ändern des Zooms passieren, weil die Umrechnung
    # vom Zoom abhängt. (Genau das war früher falsch.)
    welt_x, welt_y = zu_welt(py5.mouse_x, py5.mouse_y)
    # Schritt 2: Zoom pro Raste um 5 % ändern, aber innerhalb der Grenzen bleiben.
    # Hoch -1 heisst "geteilt durch": 1.05 ** -1 = 1 / 1.05, also kleiner.
    zoom = max(MIN_ZOOM, min(MAX_ZOOM, zoom * (1.05 ** (-1 if count > 0 else 1))))
    # Schritt 3: Verschiebung so setzen, dass dieselbe Stelle im Baum wieder
    # genau unter der Maus liegt. (Formel von zu_bildschirm() nach
    # verschiebung aufgelöst: verschiebung = bildschirm - welt * zoom)
    verschiebung_x, verschiebung_y = py5.mouse_x - welt_x * zoom, py5.mouse_y - welt_y * zoom

# Das Fenster hat eine neue Grösse bekommen: Baum neu einpassen.
def window_resized():
    baum_einpassen()

# Startet das Programm. Ab hier ruft py5 settings(), setup() und draw() auf.
py5.run_sketch()

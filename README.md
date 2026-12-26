# Ayvo auf einem Server (mit Server-Verwaltung)

Alles läuft in Docker auf einem Server: **Bot und Team-Panel**, die **Server-Verwaltung** (`server.<DOMAIN>`) und **Caddy** als Webserver mit
automatischem HTTPS. Caddy hat keine Größenbegrenzung für Uploads, der Fehler 413 beim Drive entfällt damit.

**Umzug auf einen neuen Server oder Betrieb hinter einem Cloudflare Tunnel:** siehe `umzug/README.md` im Repository des Bots.

## Einmal einrichten

1. Server mit Docker (Ubuntu/Debian: `curl -fsSL https://get.docker.com | sh`), Ports 80 und 443 offen.
2. DNS (ohne Cloudflare Tunnel): Diese Adressen zeigen mit einem A-Eintrag auf die IP des Servers: `DOMAIN`, `www`, `team`, `developers`, `drive`, `beta`, `email`, `server`.
   Die Mail-Einträge (MX, SPF, DKIM) beim Mail-Anbieter bleiben unverändert.
3. Projekt holen: `git clone <Repo> /opt/ayvo && cd /opt/ayvo` (der Pfad `/opt/ayvo` muss genau so heißen, die Verwaltung braucht ihn für Updates)
4. **`.env`** (Bot) vom alten Server hierher kopieren und zwei Dinge ergänzen: `DOMAIN=ayvo-home.eu` und `SESSION_SECRET=` (langer Zufallswert, sonst
   werden bei jedem Neustart alle abgemeldet). `PUBLIC_URL`, `DEV_URL`, `DRIVE_URL` usw. bleiben wie bisher.
5. **`data/`** vom alten Server nach `/opt/ayvo/data` kopieren (enthält Tickets, Drive-Dateien, Passwort-Tresor). Der Bot sollte vorher auf dem alten Server gestoppt sein.
6. `cp serverpanel/.env.example serverpanel/.env` und ausfüllen (`ADMIN_IDS` = Discord-IDs der Leitung). Im Discord Developer Portal unter OAuth2 > Redirects
   `https://server.<DOMAIN>/callback` ergänzen.
7. `cp serverpanel/services.example.json serverpanel/services.json` (die Liste der Container, die die Verwaltung steuern darf).
8. `docker compose up -d --build`

Danach ist `https://server.<DOMAIN>` die Verwaltung: Zustand, Speicher und CPU je Container, **Logs, Neustart, Start, Stopp und Update**
(`git pull` und neu bauen, so wie in `services.json` eingetragen).

## GitHub verbinden

In `serverpanel/services.json` steht beim Container `"github": { "repo": "CSchramme/ayvo-web-bot", "branch": "main" }`. Der Reiter **GitHub** zeigt dann den Stand
auf dem Server gegen den neuesten Commit auf GitHub, wie viele Änderungen fehlen, und mit **Jetzt aktualisieren** holt und baut die Verwaltung den neuesten Stand.
Private Repositories: in `serverpanel/.env` `GITHUB_TOKEN` setzen (ein Token nur mit Lesezugriff auf dieses Repository).

**Automatisch bei jedem Push:** In `serverpanel/.env` `GITHUB_WEBHOOK_SECRET` auf einen langen Zufallswert setzen und die Verwaltung neu starten. Bei GitHub unter
*Settings > Webhooks > Add webhook*: Adresse `https://server.<DOMAIN>/hook/github`, Typ `application/json`, dasselbe Geheimnis, nur das Ereignis *push*. Danach
aktualisiert sich der Server nach jedem Push auf den eingetragenen Zweig selbst. Ohne gültige Signatur lehnt die Verwaltung die Anfrage ab.

## Zugriff für andere Personen

Inhaber (`ADMIN_IDS`) finden links **Zugriff**. Dort trägst du eine Person mit Name und Discord-ID ein und wählst:

- **Einzelne Systeme:** Die Person sieht nur diese, auch einzelne Subdomains, und kann sie starten, stoppen, aktualisieren und die Logs lesen.
- **Alles:** alle Systeme und Domains, auch Repositories verbinden. Das ist fast so viel wie root auf dem Server.

Zugriff vergeben können nur Inhaber, auch „Alles“ reicht dafür nicht. Entzogen gilt sofort. Gespeichert wird in `serverpanel/data/access.json`. Inhaber selbst ändert man nur in `serverpanel/.env`.
Rechte aus `users` in `services.json` gelten weiter und stehen in der Liste als fest eingetragen.

## Sicherheit

- Anmeldung mit Discord, auf Wunsch auch mit E-Mail, Passwort und Code (dasselbe Konto wie im Team-Panel, der Bot prüft es unter `BOT_URL`, Standard `http://bot:3000`). Jede Person schaltet das nach einer Discord-Anmeldung selbst frei (`data/mail.json`), nach einem neuen Passwort noch einmal. Ist der Bot aus, geht nur Discord.
- Zugang nur für `ADMIN_IDS` (Inhaber) und Personen, die unter **Zugriff** eingetragen sind. Jede Aktion steht mit Person und Zeit im Log (`docker logs ayvo-serverpanel`).
- Steuerbar ist nur, was in `services.json` steht. Löschen, Terminal im Container und Images sind bewusst nicht dabei.
- Der Docker-Zugriff der Verwaltung ist so mächtig wie Root auf dem Server. `ADMIN_IDS` klein halten, Discord-Konten mit 2FA.
- **Alles auf einmal per SSH:** `bash /opt/ayvo/aktualisieren.sh` holt den neuesten Stand, baut Bot und Server-Verwaltung und danach jede Seite mit eigenem Repository. Nur einzelne: `bash /opt/ayvo/aktualisieren.sh team ai`. Shop und Payment nur mit Namen.

## Mail

Die Postfächer liegen beim Mail-Anbieter, nur die Webmail-Oberfläche läuft im Bot. Ein eigener Mail-Server (Docker) ist nicht Teil davon. Soll einer dazu,
wird er in `docker-compose.yml` und `services.json` eingetragen, dann steuert ihn die Verwaltung wie die anderen.

## Shop als eigener Container, mit Zugriff für eine Person

Der Shop (Repository `ayvohome/ayvo-shop`) läuft in einem eigenen Container `ayvo-shop` auf `shop.<domain>`, getrennt vom Bot. Einrichten auf dem Server:

```bash
git clone https://github.com/ayvohome/ayvo-shop /opt/ayvo-shop
cp /opt/ayvo-shop/.env.example /opt/ayvo-shop/.env   # Werte eintragen
cd /opt/ayvo && docker compose --profile shop up -d --build shop
```

In `serverpanel/services.json` steht dann der Eintrag `ayvo-shop` (Vorlage in `services.example.json`): Mit `"users": ["<Discord-ID>"]` dürfen genau diese Personen den Shop-Container in der Verwaltung sehen, starten, stoppen, Logs lesen und per GitHub aktualisieren, aber **keine anderen Container**. Die Leitung (`ADMIN_IDS`) sieht alles. Die Person meldet sich mit Discord an, auch ohne in `ADMIN_IDS` zu stehen. Für automatische Updates bei jedem Push im Shop-Repository dort denselben Webhook eintragen wie beim Bot (`/hook/github`, gleiches Geheimnis).

## Jede Domain einzeln, mit eigenem GitHub

Der Bereich **Domains** (nur für die Leitung) zeigt jede Adresse für sich: ob sie von außen antwortet, welcher Container sie ausliefert und aus welchem Repository. Ohne eigenes
Repository liefert der gemeinsame Bot die Adresse aus. Trägst du bei einer Domain ein Repository ein, passiert Folgendes:

1. Klonen nach `/opt/ayvo/sites/<name>`. Der gemeinsame Ordner `/opt/ayvo` bleibt unberührt.
2. Bauen: mit dem `Dockerfile` im Repository. Ohne Dockerfile gehen auch ein Node-Projekt mit `npm start` oder fertige Seiten mit `index.html`.
3. Starten als `ayvo-site-<name>`. Erst wenn die neue Version auf dem Port antwortet, leitet Caddy diese eine Adresse dorthin. Klappt etwas nicht, bleibt alles beim Alten.

Danach steht die Domain auch unter **Systeme** mit Konsole, Neustart, GitHub-Stand und Update. Ein Push aktualisiert nur sie (gleicher Webhook, im neuen Repository eintragen).
**Zurück zum Bot** macht die Umstellung rückgängig. Geheimnisse einer Domain gehören in `/opt/ayvo/sites/<name>.env` (danach dort neu bauen), nie ins Repository.

**Dauerhafter Speicher:** Node-Projekte ohne eigenes Dockerfile bekommen einen festen Ordner, dessen Pfad in `DATA_DIR` steht. Er übersteht jedes Update und ist in der nächtlichen Sicherung.
`shop`, `payment` und `server` haben schon ein eigenes System und werden dort verwaltet. Über **Subdomain** legst du neue Adressen samt Repository in einem Schritt an: Die Verwaltung holt das Repository, baut den Container und richtet Proxy und HTTPS ein. Vorgeschlagen wird `ayvohome/ayvo-<subdomain>`. Mit einem DNS-Eintrag `*` auf den Server ist beim DNS nichts mehr zu tun, sonst braucht jede neue Adresse einen eigenen A-Eintrag.

Die Repositories legst du bei GitHub selbst an. Für private Repositories braucht `GITHUB_TOKEN` Lesezugriff auf alle, die du verbindest. Wer in ein verbundenes Repository pushen darf,
bestimmt den Code in diesem Container, und der läuft im selben Docker-Netz wie die anderen Systeme. Also nur Repositories verbinden, deren Mitwirkenden du vertraust.

**Einmalig nach dem Update auf diese Version:** `cd /opt/ayvo && git pull && docker compose up -d --build serverpanel && docker compose up -d --force-recreate caddy`.

## Payment und Server-Verwaltung aus eigenen Repositories

Beide laufen über Docker Compose und haben eigene Repositories (`ayvohome/ayvo-payment`, `ayvohome/ayvo-server`). Einmal auf dem Server umstellen:

1. `git clone https://github.com/ayvohome/ayvo-payment /opt/ayvo/sites/_payment` und `git clone https://github.com/ayvohome/ayvo-server /opt/ayvo/sites/_server`
2. In `/opt/ayvo/.env`: `PAYMENT_DIR=./sites/_payment` und `SERVERPANEL_DIR=./sites/_server`
3. Eintrag `ayvo-payment` aus `services.example.json` in `serverpanel/services.json` übernehmen
4. In `/opt/ayvo`: `docker compose --profile payment up -d --build payment serverpanel`

Die Geheimnisse bleiben in `payment/.env` und `serverpanel/.env`. Ohne die beiden Variablen wird weiter aus `./payment` und `./serverpanel` gebaut.
Nicht im Browser das Repository von Payment ändern, solange `dir` noch `/opt/ayvo` ist: Das würde den Ordner des Bots überschreiben.

## Repository im Browser ändern

Im Reiter **GitHub** gibt es die Karte **Repository ändern** (nur für die Leitung, nicht für freigegebene Einzelpersonen). Dort trägst du Besitzer/Name (oder die GitHub-Adresse) und den Branch ein. Beim Speichern stellt die Verwaltung auch den Projektordner (`dir`) um: `git remote set-url`, `git fetch` und `git checkout -f -B <Branch> origin/<Branch>`. Änderungen an versionierten Dateien in diesem Ordner gehen dabei verloren, nicht versionierte Dateien wie `.env` bleiben. Klappt das nicht, wird nichts gespeichert. Die Einstellung steht in `serverpanel/data/github.json` und gilt vor `services.json`, auch nach einem Neustart. Private Repositories brauchen `GITHUB_TOKEN`.


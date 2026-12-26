// Server-Verwaltung: kleine Website zum Steuern der Docker-Container (Bot, Mail ...). Anmeldung mit Discord oder E-Mail (mail.js), nur ADMIN_IDS und wer dort unter Zugriff eingetragen ist.
// Läuft selbst im Container mit dem Docker-Socket. Ohne Abhängigkeiten, nur Node.
import { lookup } from 'node:dns/promises';
import { createServer, request } from 'node:http';
import { fileURLToPath } from 'node:url';
import { chmod, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { createSites, parseName, parsePort } from './sites.js';
import { createAccess } from './access.js';
import { SOCKET } from './konsole.js';
import { createMail } from './mail.js';
import { ACTIONS, demux, findService, hookTargets, parseBranch, parseRepo, sign, verify, verifyHook } from './lib.js';

const env = (k, d) => process.env[k]?.trim() || d;
const SECRET = env('SESSION_SECRET'), CLIENT_ID = env('DISCORD_CLIENT_ID'), CLIENT_SECRET = env('DISCORD_CLIENT_SECRET');
const PUBLIC_URL = env('PUBLIC_URL', '').replace(/\/$/, '');
const OWNERS = new Set(env('ADMIN_IDS', '').split(/[\s,]+/).filter(Boolean));
const PORT = Number(env('PORT', 3100));
const HOOK_SECRET = env('GITHUB_WEBHOOK_SECRET'), GH_TOKEN = env('GITHUB_TOKEN');
if (!SECRET || SECRET.length < 24 || !CLIENT_ID || !CLIENT_SECRET || !PUBLIC_URL || !OWNERS.size) {
  console.error('Fehlt: SESSION_SECRET (mind. 24 Zeichen), DISCORD_CLIENT_ID, DISCORD_CLIENT_SECRET, PUBLIC_URL, ADMIN_IDS. Siehe .env.example.');
  process.exit(1);
}
const fixed = JSON.parse(await readFile(new URL('./services.json', import.meta.url), 'utf8'));
// Im Browser geänderte GitHub-Repositories (Reiter GitHub) liegen in data/github.json und gelten vor services.json
const GH_FILE = new URL('./data/github.json', import.meta.url);
const ghSaved = await readFile(GH_FILE, 'utf8').then(JSON.parse).catch(() => ({}));
for (const s of fixed) if (ghSaved[s.container]) s.github = { ...s.github, ...ghSaved[s.container] };
// Programme immer ohne Shell starten. Der GitHub-Token (nur für private Repositories) geht über die Umgebung an git, nie in Befehl oder Ausgabe.
const GIT_ENV = GH_TOKEN ? { GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'http.https://github.com/.extraHeader', GIT_CONFIG_VALUE_0: `Authorization: Basic ${Buffer.from(`x-access-token:${GH_TOKEN}`).toString('base64')}` } : {};
const childEnv = { PATH: process.env.PATH, HOME: process.env.HOME, GIT_TERMINAL_PROMPT: '0', ...GIT_ENV }; // ohne die Geheimnisse der Verwaltung
const run = (cmd, args, { cwd } = {}) => new Promise((ok) => {
  let out = '';
  const p = spawn(cmd, args, { cwd, env: childEnv, timeout: 900_000 });
  p.stdout.on('data', (d) => { out = (out + d).slice(-20_000); }); p.stderr.on('data', (d) => { out = (out + d).slice(-20_000); });
  p.on('error', (e) => ok({ code: -1, out: e.message })); p.on('close', (code) => ok({ code, out }));
});
// Domains: jede Adresse einzeln, auf Wunsch mit eigenem Repository und Container (sites.js)
const DOMAIN = env('DOMAIN') ?? new URL(PUBLIC_URL).hostname.replace(/^server\./, '');
const sites = await createSites({ run, domain: DOMAIN, root: env('SITES_DIR', '/opt/ayvo/sites'), stateFile: fileURLToPath(new URL('./data/domains.json', import.meta.url)), buildDir: fileURLToPath(new URL('./build', import.meta.url)) });
const allServices = () => [...fixed, ...sites.services()];
const access = await createAccess({ file: fileURLToPath(new URL('./data/access.json', import.meta.url)), owners: OWNERS, services: allServices });
const SECURE = PUBLIC_URL.startsWith('https');
const SOCK = env('DOCKER_SOCKET', '/var/run/docker.sock');
const HEAD = { 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'" };

// ---------- Docker ----------
const docker = (method, path) => new Promise((ok, fail) => {
  const r = request({ socketPath: SOCK, path, method, timeout: 120_000 }, (res) => {
    const parts = [];
    res.on('data', (c) => parts.push(c));
    res.on('end', () => ok({ status: res.statusCode, body: Buffer.concat(parts) }));
  });
  r.on('error', fail).on('timeout', () => r.destroy(new Error('Docker antwortet nicht')));
  r.end();
});
const json = async (path) => JSON.parse((await docker('GET', path)).body.toString());
const enc = encodeURIComponent;
const readJson = async (req) => { let raw = ''; for await (const c of req) { raw += c; if (raw.length > 4000) break; } try { return JSON.parse(raw || '{}'); } catch { return {}; } };

async function overview(who) {
  const list = await json('/containers/json?all=1');
  return Promise.all(allServices().filter((s) => access.can(who, s)).map(async (s) => {
    const c = list.find((x) => x.Names.includes(`/${s.container}`));
    const out = { container: s.container, site: s.site ?? null, label: s.label ?? s.container, canUpdate: !!s.update, admin: access.isAdmin(who), state: c?.State ?? 'fehlt', status: c?.Status ?? 'Container nicht gefunden' };
    if (c?.State === 'running') {
      const st = await json(`/containers/${enc(s.container)}/stats?stream=false`).catch(() => null);
      if (st?.memory_stats?.usage) {
        out.mem = st.memory_stats.usage - (st.memory_stats.stats?.inactive_file ?? st.memory_stats.stats?.cache ?? 0);
        const dc = st.cpu_stats.cpu_usage.total_usage - st.precpu_stats.cpu_usage.total_usage;
        const ds = st.cpu_stats.system_cpu_usage - st.precpu_stats.system_cpu_usage;
        out.cpu = ds > 0 ? (dc / ds) * (st.cpu_stats.online_cpus ?? 1) * 100 : 0;
      }
    }
    return out;
  }));
}

const audit = (who, what) => console.log(`${new Date().toISOString()} ${who} ${what}`);
const running = new Set(); // ein Update je Container gleichzeitig
function update(s) {
  return new Promise((ok) => {
    let out = '';
    const p = spawn('sh', ['-c', s.update], { cwd: s.dir, env: childEnv, timeout: 900_000 });
    p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
    p.on('error', (e) => ok({ code: -1, out: e.message }));
    p.on('close', (code) => ok({ code, out: out.slice(-4000) }));
  });
}

async function runUpdate(s, who) {
  running.add(s.container);
  try {
    if (s.site) { // Domain mit eigenem Repository
      const own = sites.get(s.site)?.own;
      const r = await sites.deploy(s.site, own).then((out) => ({ code: 0, out }), (e) => ({ code: 1, out: (e.log ?? [e.message]).join('\n').slice(-4000) }));
      audit(who, `update ${s.container} Code ${r.code}`);
      return r;
    }
    const r = await update(s); audit(who, `update ${s.container} Code ${r.code}`); return r; } finally { running.delete(s.container); }
}
const sh = (cmd, cwd) => new Promise((ok) => { const p = spawn('sh', ['-c', cmd], { cwd, timeout: 15_000 }); let o = ''; p.stdout.on('data', (d) => { o += d; }); p.on('error', () => ok('')); p.on('close', () => ok(o.trim())); });

/** Stand des Codes: lokal (git im Projektordner) gegen den neuesten Commit auf GitHub. */
async function gitInfo(s) {
  if (!s.github?.repo) return { connected: false };
  const branch = s.github.branch ?? 'main';
  const [local, subject] = s.dir ? (await sh("git log -1 --format='%H%n%s'", s.dir)).split('\n') : [];
  const gh = (p) => fetch(`https://api.github.com/repos/${s.github.repo}${p}`, { headers: { 'User-Agent': 'ayvo-serverpanel', Accept: 'application/vnd.github+json', ...(GH_TOKEN && { Authorization: `Bearer ${GH_TOKEN}` }) } });
  const r = await gh(`/commits/${enc(branch)}`);
  if (!r.ok) return { connected: false, repo: s.github.repo, error: r.status === 404 ? 'Repository nicht gefunden (privat? dann GITHUB_TOKEN setzen)' : `GitHub: ${r.status}` };
  const c = await r.json();
  let behind = null;
  if (local && local !== c.sha) { const cmp = await gh(`/compare/${local}...${c.sha}`); behind = cmp.ok ? (await cmp.json()).ahead_by : null; } else if (local) behind = 0;
  return { connected: true, repo: s.github.repo, branch, webhook: !!HOOK_SECRET, local: local?.slice(0, 7) ?? null, localSubject: subject ?? null,
    remote: c.sha.slice(0, 7), remoteSubject: c.commit.message.split('\n')[0], remoteBy: c.commit.author?.name, remoteAt: c.commit.author?.date, behind, url: c.html_url };
}

/** Push auf GitHub: Update der passenden Container, im Hintergrund. Nur mit gültiger Signatur. */
async function githubHook(req, res) {
  if (!HOOK_SECRET) return send(res, 503, { error: 'GITHUB_WEBHOOK_SECRET fehlt.' });
  const parts = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > 1_000_000) return send(res, 413, { error: 'Zu groß.' }); parts.push(c); }
  const body = Buffer.concat(parts);
  if (!verifyHook(HOOK_SECRET, body, req.headers['x-hub-signature-256'])) return send(res, 401, { error: 'Signatur falsch.' });
  if (req.headers['x-github-event'] === 'ping') return send(res, 200, { ok: true });
  if (req.headers['x-github-event'] !== 'push') return send(res, 202, { ignored: true });
  const p = JSON.parse(body.toString());
  const targets = hookTargets(allServices(), p.repository?.full_name, p.ref).filter((s) => !running.has(s.container));
  (async () => { for (const s of targets) await runUpdate(s, `GitHub-Push (${p.pusher?.name ?? '?'})`).catch(console.error); })(); // nacheinander, Domains werden einzeln umgestellt
  return send(res, 202, { updating: targets.map((s) => s.container) });
}

// ---------- Domains ----------
const probes = new Map(); // Erreichbarkeit von außen, höchstens alle 30 Sekunden neu gemessen
async function probe(host) {
  const old = probes.get(host);
  if (old && Date.now() - old.at < 30_000) return old;
  const t = Date.now();
  const out = await fetch(`https://${host}/`, { redirect: 'manual', signal: AbortSignal.timeout(6000), headers: { 'User-Agent': 'ayvo-serverpanel' } })
    .then(async (r) => { await r.body?.cancel(); return { up: r.status < 500, code: r.status }; }, (e) => ({ up: false, error: e.name === 'TimeoutError' ? 'keine Antwort' : e.cause?.code === 'ENOTFOUND' ? 'kein DNS-Eintrag' : e.cause?.code ?? 'nicht erreichbar' }));
  probes.set(host, { ...out, ms: Date.now() - t, at: Date.now() });
  return probes.get(host);
}
async function domainView(d) {
  const list = allServices(), s = findService(list, d.container);
  return { ...d, github: d.own ? { repo: d.own.repo, branch: d.own.branch } : s?.github ?? null, system: s?.label ?? null, probe: await probe(d.hosts[0]) };
}
async function domainApi(req, res, path, who) {
  if (!access.isAdmin(who)) return send(res, 403, { error: 'Domains verwaltet nur die Leitung.' });
  if (path === '/api/domains' && req.method === 'GET') return send(res, 200, { domain: DOMAIN, domains: await Promise.all(sites.list().map(domainView)) });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST erwartet.' });
  const b = await readJson(req);
  if (path === '/api/domains') {
    const name = parseName(b.name), label = String(b.label ?? '').trim().slice(0, 40);
    if (!name || name === '@' || !label) return send(res, 400, { error: 'Bitte eine Subdomain (a-z, 0-9, Bindestrich) und einen Namen angeben.' });
    if (sites.get(name) || name === 'www') return send(res, 409, { error: 'Diese Adresse gibt es schon.' });
    if (!String(b.repo ?? '').trim()) { audit(who, `domain neu ${name}`); return send(res, 200, { ok: true, domain: await sites.add(name, label) }); }
    const o = { repo: parseRepo(b.repo), branch: parseBranch(b.branch || 'main'), port: parsePort(b.port) };
    if (!o.repo || !o.branch || !o.port) return send(res, 400, { error: 'Bitte „Besitzer/Name“ (oder die GitHub-Adresse), einen gültigen Branch und einen Port angeben.' });
    if (sites.busy()) return send(res, 409, { error: 'Es wird gerade eine Domain umgestellt. Bitte warte, bis das fertig ist.' });
    audit(who, `domain neu ${name} → ${o.repo}@${o.branch}`);
    return slow(res, async () => { try {
      const output = await sites.create(name, label, o), domain = sites.get(name);
      return [200, { ok: true, domain, dns: await lookup(domain.hosts[0]).then(() => true, () => false), output: output.slice(-4000) }];
    } catch (e) {
      audit(who, `domain ${name} Fehler: ${e.message}`);
      return [e.status ?? 200, { ok: false, domain: sites.get(name), error: e.message, output: (e.log ?? [e.message]).join('\n').slice(-4000) }];
    } });
  }
  const m = path.match(/^\/api\/domains\/([a-z0-9@-]+)\/(connect|release)$/), d = m && sites.get(m[1]);
  if (!d) return send(res, 404, { error: 'Diese Domain gibt es nicht.' });
  if (!d.switchable) return send(res, 400, { error: 'Diese Domain hat schon ein eigenes System. Das Repository änderst du dort.' });
  if (sites.busy()) return send(res, 409, { error: 'Es wird gerade eine Domain umgestellt. Bitte warte, bis das fertig ist.' });
  return slow(res, async () => { try {
    if (m[2] === 'release') { audit(who, `domain ${d.name} zurück`); const output = await sites.release(d.name); if (d.container) await access.forget(`ayvo-site-${d.name}`); return [200, { ok: true, output }]; }
    const repo = parseRepo(b.repo), branch = parseBranch(b.branch || 'main'), port = parsePort(b.port);
    if (!repo || !branch || !port) return [400, { error: 'Bitte „Besitzer/Name“ (oder die GitHub-Adresse), einen gültigen Branch und einen Port angeben.' }];
    audit(who, `domain ${d.name} → ${repo}@${branch}`);
    const output = await sites.deploy(d.name, { repo, branch, port });
    probes.delete(d.hosts[0]);
    return [200, { ok: true, output: output.slice(-4000) }];
  } catch (e) { audit(who, `domain ${d.name} Fehler: ${e.message}`); return [e.status ?? 200, { ok: false, error: e.message, output: (e.log ?? [e.message]).join('\n').slice(-4000) }]; } });
}

// ---------- Zugriff: nur Inhaber (ADMIN_IDS), damit niemand seine Rechte weitergeben kann ----------
async function accessApi(req, res, path, who) {
  if (!access.isOwner(who)) return send(res, 403, { error: 'Zugriff vergeben nur die Inhaber (ADMIN_IDS).' });
  if (path === '/api/access' && req.method === 'GET') return send(res, 200, { me: who, people: access.list(), systems: allServices().map((s) => ({ container: s.container, label: s.label ?? s.container })) });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST erwartet.' });
  const b = await readJson(req);
  try {
    if (path === '/api/access') { const p = await access.set(b); audit(who, `zugriff ${p.id} ${p.admin ? 'alles' : p.containers.join(',') || 'nur services.json'}`); return send(res, 200, { ok: true }); }
    if (path === '/api/access/remove') { await access.remove(String(b.id ?? '')); audit(who, `zugriff ${b.id} entzogen`); return send(res, 200, { ok: true }); }
  } catch (e) { if (e.status) return send(res, e.status, { error: e.message }); throw e; }
  return send(res, 404, { error: 'Nicht gefunden.' });
}

// ---------- Web ----------
const cookies = (req) => Object.fromEntries(String(req.headers.cookie ?? '').split(/;\s*/).map((c) => c.split(/=(.*)/s).slice(0, 2)));
const cookie = (n, v, age) => `${n}=${v}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${age}${SECURE ? '; Secure' : ''}`;
const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { ...HEAD, 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
/** Lange Vorgänge (Update, Umstellung): Ein Proxy davor bricht nach etwa 100 Sekunden Stille ab. Nach 20 Sekunden halten Leerzeichen die Antwort offen, JSON stört das nicht. */
async function slow(res, work) {
  let open = false;
  const timer = setInterval(() => { if (!open) { open = true; res.writeHead(200, { ...HEAD, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, no-transform', 'X-Accel-Buffering': 'no' }); } res.write(' '); }, 20_000);
  try { const [code, body] = await work(); if (open) res.end(JSON.stringify(body)); else send(res, code, body); } catch (e) {
    if (!open) throw e;
    console.error(e); res.end(JSON.stringify({ ok: false, error: 'Interner Fehler.' }));
  } finally { clearInterval(timer); }
}
const FILES = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/app.css': ['app.css', 'text/css'], '/theme.js': ['theme.js', 'text/javascript'],
  '/logo.svg': ['logo.svg', 'image/svg+xml'], '/logo-hell.svg': ['logo-hell.svg', 'image/svg+xml'], '/geist.svg': ['geist.svg', 'image/svg+xml'],
  '/mark.png': ['mark.png', 'image/png'], '/favicon.png': ['favicon.png', 'image/png'], '/ayvo.woff2': ['ayvo.woff2', 'font/woff2'], '/figtree.woff2': ['figtree.woff2', 'font/woff2'] };

// Konsole auf dem Server (konsole.js): nur über einen Socket im Container, nie über das Netz
await rm(SOCKET, { force: true }).catch(() => {});
createServer(async (req, res) => {
  try {
    const list = allServices().filter((s) => s.update);
    if (req.method === 'GET') return send(res, 200, { services: list.map((s) => ({ container: s.container, label: s.label ?? s.container, site: s.site ?? null })) });
    const s = findService(list, decodeURIComponent(req.url.slice(1)));
    if (req.method !== 'POST' || !s) return send(res, 404, { code: 1, out: 'Nicht gefunden.' });
    for (let i = 0; i < 600 && (running.has(s.container) || sites.busy()); i++) await new Promise((ok) => { setTimeout(ok, 1000); }); // Browser oder GitHub sind gerade dran
    if (running.has(s.container)) return send(res, 409, { code: 1, out: 'Es läuft schon ein Update.' });
    return send(res, 200, await runUpdate(s, 'Konsole'));
  } catch (e) { console.error(e); return send(res, 500, { code: 1, out: 'Interner Fehler.' }); }
}).on('error', (e) => console.error('[Konsole]', e.message)).listen(SOCKET, () => chmod(SOCKET, 0o600).catch(() => {}));

const mail = await createMail({ file: fileURLToPath(new URL('./data/mail.json', import.meta.url)), bot: env('BOT_URL', 'http://bot:3000').replace(/\/$/, '') });
const ipOf = (req) => String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress).split(',').pop().trim();
const session = (id) => cookie('sv', sign(SECRET, id, 12 * 3600e3), 12 * 3600);
const foreign = (req) => !req.headers['content-type']?.startsWith('application/json') || (req.headers.origin && req.headers.origin !== PUBLIC_URL); // CSRF: nur JSON, nur von der eigenen Adresse
/** Anmelden (who leer) oder, mit bestehender Sitzung, für sich freischalten. */
async function mailApi(req, res, step, who) {
  const b = await readJson(req), ip = ipOf(req);
  if (step === 'login') {
    const [code, out, token] = await mail.login(b, ip);
    if (token) res.setHeader('Set-Cookie', cookie('mail', token, 600));
    return send(res, code, out);
  }
  const { err, id, rev } = await mail.code(b, ip, cookies(req).mail);
  if (err) return send(res, ...err);
  if (who) {
    if (id !== who) return send(res, 403, { error: 'Diese E-Mail gehört zu einem anderen Discord-Konto als dem, mit dem du hier angemeldet bist.' });
    await mail.allow(id, rev); audit(id, 'E-Mail-Anmeldung freigeschaltet');
  } else {
    if (!access.known(id)) { audit(id, 'Anmeldung mit E-Mail abgelehnt'); return send(res, 403, { error: 'Kein Zugriff. Die Server-Verwaltung ist nur für die Leitung und freigegebene Personen.' }); }
    if (!mail.valid(id, rev)) { await mail.remove(id); audit(id, 'Anmeldung mit E-Mail abgelehnt: nicht freigeschaltet'); return send(res, 403, { error: 'Melde dich hier einmal mit Discord an und schalte die E-Mail-Anmeldung frei. Das ist auch nach einem neuen Passwort nötig.' }); }
    audit(id, 'angemeldet mit E-Mail');
  }
  res.setHeader('Set-Cookie', [cookie('mail', '', 0), ...(who ? [] : [session(id)])]);
  return send(res, 200, { ok: true });
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url, PUBLIC_URL);
    const path = url.pathname;
    if (req.method === 'GET' && path === '/login') {
      const state = randomBytes(16).toString('hex');
      res.setHeader('Set-Cookie', cookie('oauth', state, 600));
      res.writeHead(302, { ...HEAD, Location: `https://discord.com/oauth2/authorize?${new URLSearchParams({ client_id: CLIENT_ID, response_type: 'code', redirect_uri: `${PUBLIC_URL}/callback`, scope: 'identify', state })}` });
      return res.end();
    }
    if (req.method === 'GET' && path === '/callback') {
      const state = cookies(req).oauth;
      if (!state || url.searchParams.get('state') !== state || !url.searchParams.get('code')) return send(res, 400, 'Anmeldung fehlgeschlagen. Bitte /login noch einmal öffnen.', 'text/plain');
      const tok = await fetch('https://discord.com/api/oauth2/token', { method: 'POST', body: new URLSearchParams({ client_id: CLIENT_ID, client_secret: CLIENT_SECRET, grant_type: 'authorization_code', code: url.searchParams.get('code'), redirect_uri: `${PUBLIC_URL}/callback` }) }).then((r) => r.json());
      const me = tok.access_token && await fetch('https://discord.com/api/users/@me', { headers: { Authorization: `Bearer ${tok.access_token}` } }).then((r) => r.json());
      if (!me?.id || !access.known(me.id)) { audit(me?.id ?? '?', 'Anmeldung abgelehnt'); return send(res, 403, 'Kein Zugriff. Die Server-Verwaltung ist nur für die Leitung und freigegebene Personen.', 'text/plain'); }
      audit(me.id, 'angemeldet');
      await access.seen(me.id, me.username).catch((e) => console.error('[Zugriff]', e.message));
      res.writeHead(302, { ...HEAD, Location: mail.allowed(me.id) ? '/' : '/?mail=1', 'Set-Cookie': [session(me.id), cookie('oauth', '', 0)] }); // mail=1: fragt nach der E-Mail-Anmeldung
      return res.end();
    }
    if (req.method === 'GET' && FILES[path]) {
      const [f, type] = FILES[path];
      const data = await readFile(new URL(`./public/${f}`, import.meta.url));
      if (!type.startsWith('text')) { res.writeHead(200, { ...HEAD, 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' }); return res.end(data); }
      return send(res, 200, data.toString(), type);
    }
    if (req.method === 'POST' && path === '/hook/github') return githubHook(req, res);
    const pub = req.method === 'POST' && path.match(/^\/mail\/(login|code)$/);
    if (pub) return foreign(req) ? send(res, 403, { error: 'Nicht erlaubt.' }) : await mailApi(req, res, pub[1], null);
    if (!path.startsWith('/api/')) return send(res, 404, 'Nicht gefunden', 'text/plain');
    const who = verify(SECRET, cookies(req).sv);
    if (!who || !access.known(who)) return send(res, 401, { error: 'Nicht angemeldet.' });
    if (req.method === 'POST' && foreign(req)) return send(res, 403, { error: 'Nicht erlaubt.' });
    const own = req.method === 'POST' && path.match(/^\/api\/mail\/(login|code|remove)$/);
    if (own && own[1] === 'remove') { await mail.remove(who); audit(who, 'E-Mail-Anmeldung abgeschaltet'); return send(res, 200, { ok: true }); }
    if (own) return await mailApi(req, res, own[1], who);
    if (req.method === 'GET' && path === '/api/services') return send(res, 200, { services: await overview(who), owner: access.isOwner(who), mail: mail.allowed(who) });
    if (path === '/api/access' || path.startsWith('/api/access/')) return await accessApi(req, res, path, who);
    if (path === '/api/domains' || path.startsWith('/api/domains/')) return await domainApi(req, res, path, who);
    const m = path.match(/^\/api\/services\/([\w.-]+)\/(logs|git|github|start|stop|restart|update)$/);
    const s = m && findService(allServices(), m[1]);
    if (!s || !access.can(who, s)) return send(res, 404, { error: 'Container nicht in services.json.' });
    const [, , act] = m;
    if (act === 'logs' && req.method === 'GET') {
      const r = await docker('GET', `/containers/${enc(s.container)}/logs?stdout=1&stderr=1&tail=300&timestamps=1`);
      return send(res, 200, { log: demux(r.body) });
    }
    if (act === 'git' && req.method === 'GET') return send(res, 200, await gitInfo(s));
    if (act === 'github' && req.method === 'POST') { // Repository im Browser ändern: nur die Leitung, weil danach fremder Code gebaut werden könnte
      if (!access.isAdmin(who)) return send(res, 403, { error: 'Das Repository ändert nur die Leitung.' });
      const b = await readJson(req);
      const repo = parseRepo(b.repo), branch = parseBranch(b.branch || 'main');
      if (!repo || !branch) return send(res, 400, { error: 'Bitte „Besitzer/Name“ (oder die GitHub-Adresse) und einen gültigen Branch angeben.' });
      if (running.has(s.container)) return send(res, 409, { error: 'Es läuft gerade ein Update. Bitte warte, bis es fertig ist.' });
      audit(who, `github ${s.container} ${repo}@${branch}`);
      if (s.site) { // Domain mit eigenem Repository: gleich holen, bauen und umschalten
        return slow(res, async () => [200, await sites.deploy(s.site, { repo, branch, port: sites.get(s.site).own.port }).then((o) => ({ ok: true, output: o.slice(-4000), github: { repo, branch } }), (e) => ({ ok: false, error: e.message, output: (e.log ?? [e.message]).join('\n').slice(-4000) }))]);
      }
      let output = '';
      if (s.dir) { // im Projektordner auf das neue Repository und den Branch umstellen (ohne Shell, die Werte sind geprüft)
        const url = `https://github.com/${repo}.git`;
        for (const args of [['remote', 'set-url', 'origin', url], ['fetch', 'origin', branch], ['checkout', '-f', '-B', branch, `origin/${branch}`]]) {
          const r = await run('git', args, { cwd: s.dir }); output += `$ git ${args.join(' ')}\n${r.out}`;
          if (r.code !== 0) return send(res, 200, { ok: false, output: output.slice(-3000), error: 'Das Umstellen im Projektordner hat nicht geklappt. Die Einstellung wurde nicht gespeichert.' });
        }
      } else output = 'Kein Projektordner (dir) eingetragen: Es wird nur der GitHub-Vergleich umgestellt.';
      s.github = { repo, branch };
      ghSaved[s.container] = s.github;
      await mkdir(new URL('./data/', import.meta.url), { recursive: true });
      await writeFile(GH_FILE, JSON.stringify(ghSaved, null, 2));
      return send(res, 200, { ok: true, output: output.slice(-3000), github: s.github });
    }
    if (req.method !== 'POST') return send(res, 405, { error: 'POST erwartet.' });
    audit(who, `${act} ${s.container}`);
    if (ACTIONS.includes(act)) {
      const r = await docker('POST', `/containers/${enc(s.container)}/${act}${act === 'start' ? '' : '?t=20'}`);
      return send(res, r.status < 300 || r.status === 304 ? 200 : 502, r.status < 300 || r.status === 304 ? { ok: true } : { error: `Docker: ${r.body.toString().slice(0, 200)}` });
    }
    if (!s.update) return send(res, 400, { error: 'Für diesen Container ist kein Update eingerichtet.' });
    if (running.has(s.container)) return send(res, 409, { error: 'Update läuft schon.' });
    return await slow(res, async () => { const r = await runUpdate(s, who); return [200, { ok: r.code === 0, output: r.out }]; });
  } catch (err) {
    console.error(err);
    send(res, 500, { error: 'Interner Fehler.' });
  }
}).listen(PORT, () => {
  console.log(`Server-Verwaltung auf Port ${PORT}`);
  sites.sync().then((out) => out.forEach((l) => audit('Start', l)), (e) => console.error('[sync]', e.message));
});

// Jede Ayvo-Adresse einzeln: Standard ist der gemeinsame Bot-Container. Auf Wunsch bekommt eine Domain ihr eigenes GitHub-Repository,
// läuft dann in einem eigenen Container (ayvo-site-<name>) und Caddy leitet nur diese Adresse dorthin. Der gemeinsame Ordner /opt/ayvo bleibt unberührt.
import { access, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** Die Adressen aus dem Caddyfile. service = Container, der sie ohne eigenes Repository ausliefert. */
export const DOMAINS = [
  { name: '@', label: 'Startseite', service: 'ayvo-bot', color: 'yellow' },
  { name: 'team', label: 'Team-Panel', service: 'ayvo-bot', color: 'blue' },
  { name: 'developers', label: 'Entwicklung', service: 'ayvo-bot', color: 'violet' },
  { name: 'drive', label: 'Drive', service: 'ayvo-bot', color: 'green' },
  { name: 'beta', label: 'Beta-Portal', service: 'ayvo-bot', color: 'pink' },
  { name: 'email', label: 'Webmail', service: 'ayvo-bot', color: 'orange' },
  { name: 'verwaltung', label: 'Verwaltung', service: 'ayvo-bot', color: 'blue' },
  { name: 'partner', label: 'Partnerprogramm', service: 'ayvo-bot', color: 'yellow' },
  { name: 'demo', label: 'Demo der App', service: 'ayvo-bot', color: 'yellow' },
  { name: 'meet', label: 'Meet', service: 'ayvo-bot', color: 'green' },
  { name: 'ai', label: 'Ayvo AI', service: 'ayvo-bot', color: 'violet' },
  { name: 'api', label: 'KI-Hub', service: 'ayvo-bot', color: 'pink' },
  { name: 'shop', label: 'Shop', service: 'ayvo-shop', color: 'orange' },
  { name: 'payment', label: 'Payment', service: 'ayvo-payment', color: 'green' },
  { name: 'server', label: 'Server-Verwaltung', service: 'ayvo-serverpanel', color: 'blue' },
];
const SHARED = 'ayvo-bot';
export const parseName = (v) => { const n = String(v ?? '').trim().toLowerCase(); return n === '@' || /^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/.test(n) ? n : null; };
export const parsePort = (v) => { const n = Number(v || 3000); return Number.isInteger(n) && n > 0 && n < 65536 ? n : null; };
export const slug = (name) => (name === '@' ? 'root' : name);
export const containerOf = (name) => `ayvo-site-${slug(name)}`;
export const hostsOf = (name, domain) => (name === '@' ? [domain, `www.${domain}`] : [`${name}.${domain}`]);

/** Caddy-Regel einer Domain. Bekannte Adressen stehen schon im Hauptblock (route-*), neue bekommen einen eigenen Block (site-*). */
export function routeFile(entry, domain) {
  const list = hostsOf(entry.name, domain), hosts = list.join(' '), to = `${containerOf(entry.name)}:${entry.port}`, id = `site_${slug(entry.name).replaceAll('-', '_')}`;
  // Echte Besucher-Adresse und HTTPS weitergeben, wie (weiter) im Caddyfile. {$CADDY_SCHEME} ist leer oder http:// (Cloudflare Tunnel)
  const proxy = (tab) => `${tab}reverse_proxy ${to} {\n${tab}\theader_up X-Forwarded-For {client_ip}\n${tab}\theader_up X-Forwarded-Proto https\n${tab}}\n`;
  return entry.extra
    ? { file: `site-${slug(entry.name)}.caddy`, text: `${list.map((h) => `{$CADDY_SCHEME}${h}`).join(', ')} {\n\tencode zstd gzip\n\timport schutz\n${proxy('\t')}}\n` }
    : { file: `route-${slug(entry.name)}.caddy`, text: `@${id} host ${hosts}\nhandle @${id} {\n${proxy('\t')}}\n` };
}

/**
 * run(cmd, args, { cwd }) → { code, out } (ohne Shell). root = Ordner der Domain-Projekte, gleicher Pfad auf dem Server und im Container.
 * wait = Pause in Millisekunden (im Test 0).
 */
export async function createSites({ run, root, stateFile, domain, buildDir, wait = 2000, network = 'ayvo_default', caddy = 'ayvo-caddy' }) {
  const saved = await readFile(stateFile, 'utf8').then(JSON.parse).catch(() => ({}));
  const state = { own: saved.own ?? {}, extra: saved.extra ?? [] }; // own: name → { repo, branch, port }, extra: [{ name, label }]
  const routes = join(root, '_routes');
  let busy = null;
  const save = async () => { await mkdir(join(stateFile, '..'), { recursive: true }); await writeFile(`${stateFile}.neu`, JSON.stringify(state, null, 2)); await rename(`${stateFile}.neu`, stateFile); };
  const all = () => [...DOMAINS, ...state.extra.map((e) => ({ ...e, service: null, color: 'pink', extra: true }))];
  const find = (name) => all().find((d) => d.name === name) ?? null;
  const view = (d) => {
    const own = state.own[d.name];
    return { name: d.name, label: d.label, color: d.color, extra: !!d.extra, hosts: hostsOf(d.name, domain), own: own ? { ...own } : null,
      container: own ? containerOf(d.name) : d.service, shared: !own && d.service === SHARED, switchable: d.service === SHARED || !!d.extra, busy: busy === d.name };
  };
  /** Domains mit eigenem Repository als Systeme (Konsole, Start/Stopp, GitHub, Webhook funktionieren damit wie bei den anderen). */
  const services = () => all().filter((d) => state.own[d.name]).map((d) => ({ container: containerOf(d.name), label: hostsOf(d.name, domain)[0], dir: join(root, slug(d.name)), site: d.name, update: true, github: { repo: state.own[d.name].repo, branch: state.own[d.name].branch } }));

  const step = async (log, cmd, args, opts) => {
    const r = await run(cmd, args, opts);
    log.push(`$ ${cmd} ${args.join(' ')}`, r.out.trim());
    if (r.code !== 0) throw new Error(`${cmd} ${args[0]} ist fehlgeschlagen (Code ${r.code}).`);
    return r;
  };
  const exists = (p) => access(p).then(() => true, () => false);

  async function setRoute(entry, on, log) {
    const { file, text } = routeFile(entry, domain), path = join(routes, file);
    const before = await readFile(path, 'utf8').catch(() => null);
    await mkdir(routes, { recursive: true });
    if (on) await writeFile(path, text); else await rm(path, { force: true });
    try { await step(log, 'docker', ['exec', caddy, 'caddy', 'reload', '--config', '/etc/caddy/Caddyfile']); } catch (e) {
      if (before === null) await rm(path, { force: true }); else await writeFile(path, before); // Webserver behält die alte Regel, also auch die Datei
      throw e;
    }
  }

  async function deploy(name, { repo, branch, port }) {
    const d = find(name), log = [], box = containerOf(name), next = `${box}-neu`, dir = join(root, slug(name)), url = `https://github.com/${repo}.git`;
    const entry = { name, port, extra: d.extra };
    // Der Webserver muss die Regel-Ordner kennen, sonst würde der Umzug still nichts bewirken
    if ((await run('docker', ['exec', caddy, 'test', '-d', '/etc/caddy/routes'])).code !== 0) throw Object.assign(new Error('Der Webserver kennt eigene Domains noch nicht. Einmal per SSH ausführen: cd /opt/ayvo && docker compose up -d --force-recreate caddy'), { log });
    try {
      await mkdir(root, { recursive: true });
      if (!(await exists(join(dir, '.git')))) await step(log, 'git', ['clone', '--branch', branch, '--single-branch', url, dir]);
      else {
        await step(log, 'git', ['remote', 'set-url', 'origin', url], { cwd: dir });
        await step(log, 'git', ['fetch', 'origin', branch], { cwd: dir });
        await step(log, 'git', ['checkout', '-f', '-B', branch, 'FETCH_HEAD'], { cwd: dir });
      }
      const file = (await exists(join(dir, 'Dockerfile'))) ? join(dir, 'Dockerfile') : (await exists(join(dir, 'package.json'))) ? join(buildDir, 'node.Dockerfile') : join(buildDir, 'static.Dockerfile');
      await step(log, 'docker', ['build', '-t', box, '-f', file, dir]);
      // Node-Projekte ohne eigenes Dockerfile bekommen einen dauerhaften Ordner (DATA_DIR), der jedes Update übersteht und in der Sicherung ist
      const keep = file.endsWith('node.Dockerfile') ? ['-v', `${box}-daten:/daten`, '-e', 'DATA_DIR=/daten'] : [];
      const env = join(root, `${slug(name)}.env`); // Geheimnisse der Domain, liegt neben dem Projekt und nie im Repository
      if (!(await exists(env))) await writeFile(env, '', { mode: 0o600 });
      await run('docker', ['rm', '-f', next]);
      await step(log, 'docker', ['run', '-d', '--name', next, '--restart', 'unless-stopped', '--network', network, '--env-file', env, '-e', `PORT=${port}`, ...keep, box]);
      // Erst umschalten, wenn die neue Version wirklich antwortet
      let up = false;
      for (let i = 0; i < 20 && !up; i++) {
        await new Promise((ok) => setTimeout(ok, wait));
        up = (await run('docker', ['exec', caddy, 'nc', '-z', '-w', '2', next, String(port)])).code === 0;
      }
      if (!up) {
        log.push((await run('docker', ['logs', '--tail', '60', next])).out);
        throw new Error(`Die neue Version antwortet nicht auf Port ${port}. Die bisherige läuft weiter.`);
      }
      await run('docker', ['rm', '-f', box]);
      await step(log, 'docker', ['rename', next, box]);
      await setRoute(entry, true, log);
      state.own[name] = { repo, branch, port };
      await save();
      return log.join('\n');
    } catch (e) {
      await run('docker', ['rm', '-f', next]);
      if (!state.own[name]) await run('docker', ['rm', '-f', box]); // Umzug gescheitert: der gemeinsame Bot liefert die Adresse weiter aus
      throw Object.assign(e, { log: [...log, e.message] });
    }
  }
  async function once(name, fn) {
    if (busy) throw Object.assign(new Error('Es wird gerade eine Domain umgestellt. Bitte warte, bis das fertig ist.'), { status: 409 });
    busy = name;
    try { return await fn(); } finally { busy = null; }
  }
  /** Beim Start: Regeln auf den aktuellen Stand bringen und fehlende Container neu bauen (z.B. nach einem Umzug auf einen neuen Server). */
  async function sync() {
    const out = [], own = Object.entries(state.own).filter(([name]) => find(name));
    let changed = false;
    for (const [name, o] of own) {
      const { file, text } = routeFile({ name, port: o.port, extra: find(name).extra }, domain), path = join(routes, file);
      if (await readFile(path, 'utf8').catch(() => null) === text) continue;
      await mkdir(routes, { recursive: true }); await writeFile(path, text); changed = true;
    }
    if (changed) { const r = await run('docker', ['exec', caddy, 'caddy', 'reload', '--config', '/etc/caddy/Caddyfile']); out.push(`Webserver-Regeln aktualisiert${r.code ? `, Neuladen fehlgeschlagen: ${r.out.slice(-300)}` : ''}`); }
    for (const [name, o] of own) {
      if ((await run('docker', ['inspect', containerOf(name)])).code === 0) continue;
      out.push(await once(name, () => deploy(name, o)).then(() => `${containerOf(name)} neu gebaut`, (e) => `${containerOf(name)}: ${e.message}`));
    }
    return out;
  }
  return {
    sync,
    services, list: () => all().map(view), get: (name) => { const d = find(name); return d && view(d); },
    busy: () => busy,
    deploy: (name, o) => once(name, () => deploy(name, o)),
    /** Zurück zum gemeinsamen Bot: erst die Adresse umleiten, dann den Container entfernen. Der Projektordner bleibt liegen. */
    release: (name) => once(name, async () => {
      const d = find(name), own = state.own[name], log = [];
      if (own) {
        await setRoute({ name, port: own.port, extra: d.extra }, false, log);
        await run('docker', ['rm', '-f', containerOf(name)]);
        delete state.own[name];
      }
      if (d.extra) state.extra = state.extra.filter((e) => e.name !== name);
      await save();
      return log.join('\n');
    }),
    /** Neue Adresse samt Repository in einem Schritt: anlegen, bauen, starten, Webserver-Regel. Scheitert der Bau, bleibt die Adresse zum erneuten Versuch stehen. */
    create: (name, label, o) => once(name, async () => { state.extra.push({ name, label }); await save(); return deploy(name, o); }),
    /** Neue Adresse. Sie wird erst mit einem Repository ausgeliefert. */
    add: async (name, label) => { state.extra.push({ name, label }); await save(); return view(find(name)); },
  };
}

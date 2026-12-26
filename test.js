import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DOMAINS, createSites, parseName, parsePort, routeFile } from './sites.js';
import { createAccess, parseId } from './access.js';
import { parseBranch, parseRepo, demux, findService, hookTargets, sign, verify, verifyHook } from './lib.js';

const S = 'x'.repeat(32);
const t = sign(S, '123', 1000, 5000);
assert.equal(verify(S, t, 5500), '123', 'gültige Sitzung');
assert.equal(verify(S, t, 6001), null, 'abgelaufen');
assert.equal(verify('y'.repeat(32), t, 5500), null, 'falsches Geheimnis');
assert.equal(verify(S, t.replace('123', '124'), 5500), null, 'manipulierte Id');
assert.equal(verify(S, '', 0), null);

const frame = (n, s) => { const h = Buffer.alloc(8); h[0] = n; h.writeUInt32BE(Buffer.byteLength(s), 4); return Buffer.concat([h, Buffer.from(s)]); };
assert.equal(demux(Buffer.concat([frame(1, 'eins\n'), frame(2, 'zwei\n')])), 'eins\nzwei\n', 'Logs entpackt');
assert.equal(demux(Buffer.from('Klartext mit TTY')), 'Klartext mit TTY');

const svc = [{ container: 'ayvo-bot' }];
assert.ok(findService(svc, 'ayvo-bot'));
assert.equal(findService(svc, 'anderer'), null, 'nur Container aus services.json');
const body = Buffer.from('{"ref":"refs/heads/main"}');
const goodSig = `sha256=${createHmac('sha256', 'geheim').update(body).digest('hex')}`;
assert.ok(verifyHook('geheim', body, goodSig), 'Webhook-Signatur gültig');
assert.ok(!verifyHook('anders', body, goodSig), 'falsches Geheimnis');
assert.ok(!verifyHook('geheim', body, undefined), 'ohne Signatur');
assert.ok(!verifyHook('geheim', Buffer.from('{"ref":"x"}'), goodSig), 'veränderter Body');
const gs = [{ container: 'a', update: 'x', github: { repo: 'Org/Repo', branch: 'main' } }, { container: 'b', github: { repo: 'Org/Repo' } }, { container: 'c', update: 'x', github: { repo: 'Org/Repo', branch: 'dev' } }];
assert.deepEqual(hookTargets(gs, 'org/repo', 'refs/heads/main').map((s) => s.container), ['a'], 'nur passender Zweig mit Update');
assert.deepEqual(hookTargets(gs, 'andere/repo', 'refs/heads/main'), []);
const [A, B, C, D] = ['1', '2', '3', '4'].map((n) => n.repeat(18)), accDir = await mkdtemp(join(tmpdir(), 'ayvo-access-'));
try {
  let systems = [{ container: 'bot' }, { container: 'shop', users: [B] }, { container: 'ayvo-site-neu' }];
  const [bot, shop, neu] = systems, o = { file: join(accDir, 'data', 'access.json'), owners: new Set([A]), services: () => systems };
  let acc = await createAccess(o);
  assert.ok(acc.isOwner(A) && acc.can(A, bot) && acc.can(B, shop) && acc.known(B), 'Inhaber alles, services.json gilt weiter');
  assert.ok(!acc.can(B, bot) && !acc.known(C) && !acc.isAdmin(B), 'alle anderen nichts');
  await acc.set({ id: C, name: 'Cem', containers: ['ayvo-site-neu', 'gibtsnicht'] });
  assert.ok(acc.can(C, neu) && !acc.can(C, bot) && !acc.isAdmin(C), 'nur ausgewählte Systeme');
  assert.deepEqual(acc.list().find((p) => p.id === C).containers, ['ayvo-site-neu'], 'Unbekanntes fällt weg');
  await acc.set({ id: D, name: 'Dana', admin: true });
  assert.ok(acc.isAdmin(D) && acc.can(D, bot) && !acc.isOwner(D), 'voller Zugriff, aber kein Inhaber');
  await acc.seen(D, 'dana.x'); await acc.seen('9'.repeat(18), 'fremd');
  acc = await createAccess(o);
  assert.ok(acc.isAdmin(D) && acc.can(C, neu) && acc.list().find((p) => p.id === D).discord === 'dana.x', 'bleibt nach einem Neustart');
  assert.equal(acc.list().length, 4, 'Fremde werden nicht gespeichert');
  await assert.rejects(acc.set({ id: A, name: 'x', containers: ['bot'] }), /ADMIN_IDS/, 'Inhaber lassen sich nicht herabstufen');
  await assert.rejects(acc.remove(A)); await assert.rejects(acc.remove('__proto__'));
  await assert.rejects(acc.set({ id: C, name: 'x', admin: 'true' }), /mindestens ein System/, 'admin nur bei echtem true');
  await assert.rejects(acc.set({ id: C, name: 'x', admin: true, isNew: true }), /gibt es schon/, 'Hinzufügen überschreibt niemanden');
  await acc.forget('ayvo-site-neu'); assert.ok(!acc.known(C), 'entfernte Subdomain: Recht verfällt');
  await acc.remove(D); assert.ok(!acc.known(D), 'entzogen gilt sofort');
  await Promise.all([acc.set({ id: C, name: 'C', containers: ['bot'] }), acc.set({ id: D, name: 'D', containers: ['bot'] })]);
  acc = await createAccess(o); assert.ok(acc.can(C, bot) && acc.can(D, bot), 'gleichzeitiges Speichern verliert nichts');
  await writeFile(o.file, '{kaputt'); const log = console.error; console.error = () => {}; acc = await createAccess(o); console.error = log;
  assert.ok(acc.isOwner(A) && !acc.known(C) && existsSync(`${o.file}.kaputt`), 'beschädigte Datei: nur Inhaber');
  for (const v of ['', '123', 'abc', '1'.repeat(21), '__proto__']) assert.equal(parseId(v), null);
} finally { await rm(accDir, { recursive: true, force: true }); }
assert.equal(parseRepo('ayvohome/ayvo-shop'), 'ayvohome/ayvo-shop');
assert.equal(parseRepo('https://github.com/CSchramme/ayvo-web-bot.git'), 'CSchramme/ayvo-web-bot');
assert.equal(parseRepo('github.com/x/y/tree/main'), 'x/y');
for (const bad of ['../x', 'a/b;rm -rf /', 'nur-name', 'a/b c', '', 'a/..']) assert.equal(parseRepo(bad), null, `kein Repository: ${bad}`);
assert.equal(parseBranch('feature/x-1'), 'feature/x-1');
for (const bad of ['-x', 'a..b', 'a b', '', 'a;b']) assert.equal(parseBranch(bad), null, `kein Branch: ${bad}`);

// ---------- Domains mit eigenem Repository (git und docker sind hier nachgestellt) ----------
for (const [v, want] of [['Neu-1', 'neu-1'], ['@', '@'], ['-x', null], ['a.b', null], ['a b', null], ['a;b', null], ['', null]]) assert.equal(parseName(v), want, `Subdomain: ${v}`);
assert.equal(parsePort(''), 3000); assert.equal(parsePort('70000'), null); assert.equal(parsePort('80;x'), null);
assert.match(routeFile({ name: '@', port: 3000 }, 'x.eu').text, /@site_root host x\.eu www\.x\.eu\nhandle @site_root/);
assert.match(routeFile({ name: 'neu', port: 80, extra: true }, 'x.eu').text, /^\{\$CADDY_SCHEME\}neu\.x\.eu \{/);
assert.match(routeFile({ name: 'team', port: 80 }, 'x.eu').text, /header_up X-Forwarded-For \{client_ip\}/, 'echte Besucher-Adresse');
const caddyfile = await readFile(new URL('../Caddyfile', import.meta.url), 'utf8').catch(() => null);
if (caddyfile) for (const d of DOMAINS) assert.ok(caddyfile.includes(d.name === '@' ? '{$CADDY_SCHEME}{$DOMAIN},' : `{$CADDY_SCHEME}${d.name}.{$DOMAIN}`), `${d.name} steht im Caddyfile`);

const tmp = await mkdtemp(join(tmpdir(), 'ayvo-sites-'));
try {
  const calls = []; let fail = () => false;
  const run = async (cmd, args) => {
    calls.push([cmd, ...args].join(' '));
    if (fail(cmd, args)) return { code: 1, out: 'kaputt' };
    if (cmd === 'git' && args[0] === 'clone') { await mkdir(join(args.at(-1), '.git'), { recursive: true }); await writeFile(join(args.at(-1), 'index.html'), 'hallo'); }
    return { code: 0, out: '' };
  };
  const opts = { run, root: join(tmp, 'sites'), stateFile: join(tmp, 'data', 'domains.json'), domain: 'x.eu', buildDir: '/build', wait: 0 };
  const sites = await createSites(opts), route = join(tmp, 'sites', '_routes', 'route-beta.caddy'), beta = { repo: 'org/beta', branch: 'main', port: 3000 };
  assert.ok(sites.get('beta').shared && sites.get('beta').switchable, 'Standard: gemeinsamer Bot');
  assert.ok(!sites.get('server').switchable && !sites.get('shop').switchable, 'Verwaltung und eigene Systeme sind gesperrt');

  fail = (c, a) => c === 'docker' && a[0] === 'build';
  await assert.rejects(sites.deploy('beta', beta), /docker build/);
  assert.ok(sites.get('beta').shared && !existsSync(route), 'Bau gescheitert: nichts umgestellt');
  fail = (c, a) => c === 'docker' && a.includes('nc');
  await assert.rejects(sites.deploy('beta', beta), /antwortet nicht/);
  assert.ok(sites.get('beta').shared && !existsSync(route), 'antwortet nicht: nichts umgestellt');
  fail = (c, a) => c === 'docker' && a.includes('reload');
  await assert.rejects(sites.deploy('beta', beta));
  assert.ok(sites.get('beta').shared && !existsSync(route), 'Webserver lehnt ab: Regel zurückgenommen');
  fail = (c, a) => a.includes('/etc/caddy/routes');
  await assert.rejects(sites.deploy('beta', beta), /force-recreate caddy/);

  fail = () => false; calls.length = 0;
  const first = sites.deploy('beta', beta);
  await assert.rejects(sites.deploy('ai', beta), /gerade eine Domain/, 'immer nur eine Umstellung');
  await first;
  assert.ok(existsSync(route), 'Regel geschrieben');
  assert.deepEqual(sites.services().map((s) => [s.container, s.github.repo]), [['ayvo-site-beta', 'org/beta']], 'eigenes System in der Verwaltung');
  assert.ok(calls.some((c) => c.startsWith('docker build') && c.includes('static.Dockerfile')), 'Seite ohne Dockerfile');
  assert.ok(calls.findIndex((c) => c.includes(' nc ')) < calls.findIndex((c) => c.startsWith('docker rename')), 'erst prüfen, dann umschalten');
  assert.ok((await createSites(opts)).get('beta').own, 'bleibt nach einem Neustart');
  assert.deepEqual(hookTargets(sites.services(), 'org/beta', 'refs/heads/main').map((s) => s.container), ['ayvo-site-beta'], 'Push aktualisiert nur diese Domain');
  assert.deepEqual(hookTargets(sites.services(), 'CSchramme/ayvo-web-bot', 'refs/heads/main'), []);
  fail = (c, a) => c === 'docker' && a[0] === 'build';
  await assert.rejects(sites.deploy('beta', { ...beta, repo: 'org/neu' }));
  assert.equal(sites.get('beta').own.repo, 'org/beta', 'Update gescheitert: alte Version bleibt');
  assert.ok(existsSync(route));
  // Neuer Server: Container fehlen und die Regel ist alt, die Verwaltung stellt beides her. Ist alles da, passiert nichts
  await writeFile(route, 'alt'); calls.length = 0; fail = (c, a) => a[0] === 'inspect';
  assert.equal((await sites.sync()).length, 2);
  assert.ok((await readFile(route, 'utf8')).includes('handle @site_beta') && calls.some((c) => c.startsWith('docker run') && c.includes('ayvo-site-beta')), 'Container nach Umzug neu gebaut');
  fail = () => false; calls.length = 0;
  assert.deepEqual(await sites.sync(), []); assert.ok(calls.every((c) => c.startsWith('docker inspect')), 'nichts zu tun');
  await sites.release('beta');
  assert.ok(sites.get('beta').shared && !existsSync(route), 'zurück zum gemeinsamen Bot');
  await sites.add('neu', 'Neue Seite'); await sites.deploy('neu', beta);
  assert.ok(existsSync(join(tmp, 'sites', '_routes', 'site-neu.caddy')));
  await sites.release('neu'); assert.equal(sites.get('neu'), null, 'eigene Adresse entfernt');
  await sites.create('eins', 'In einem Schritt', beta);
  assert.ok(sites.get('eins').own && (await readFile(join(tmp, 'sites', '_routes', 'site-eins.caddy'), 'utf8')).startsWith('{$CADDY_SCHEME}eins.x.eu {\n\tencode zstd gzip\n\timport schutz\n'), 'Adresse, Container und Webserver-Regel in einem Schritt');
  await sites.release('eins');
  fail = (c, a) => c === 'docker' && a[0] === 'build'; await assert.rejects(sites.create('zwei', 'Bau scheitert', beta), /docker build/); fail = () => false;
  assert.ok(sites.get('zwei') && !sites.get('zwei').own && !existsSync(join(tmp, 'sites', '_routes', 'site-zwei.caddy')), 'Bau gescheitert: Adresse bleibt zum erneuten Versuch, nichts umgeleitet');
  await sites.release('zwei');
} finally { await rm(tmp, { recursive: true, force: true }); }
{ // Konsole: Namen zuordnen
  const { choose } = await import('./konsole.js'), all = [{ container: 'ayvo-bot', label: 'Ayvo Bot', site: null }, { container: 'ayvo-shop', label: 'Ayvo Shop', site: null }, { container: 'ayvo-site-root', label: 'x.eu', site: '@' }, { container: 'ayvo-site-team', label: 'team.x.eu', site: 'team' }];
  const names = (...n) => choose(all, n).list.map((s) => s.container);
  assert.deepEqual(names(), ['ayvo-site-root', 'ayvo-site-team'], 'ohne Namen nur eigene Seiten, nie der Shop'); assert.deepEqual(names('team', 'https://team.x.eu/', 'Start', 'shop'), ['ayvo-site-team', 'ayvo-site-root', 'ayvo-shop']); assert.deepEqual(choose(all, ['nix']).unknown, ['nix']);
}
// Anmeldung mit E-Mail: der Bot prüft Passwort und Code, freigeschaltet wird hier
{
  const { createMail } = await import('./mail.js'), dir = await mkdtemp(join(tmpdir(), 'sv-mail-')), file = join(dir, 'data', 'mail.json'), T = 'a'.repeat(48), ID = '123456789012345678', seen = [];
  let reply = () => Response.json({ ok: true }, { headers: { 'Set-Cookie': `__Host-ayvo_code=${T}; Path=/; HttpOnly` } });
  const get = async (url, o) => { seen.push([url, o]); return reply(); };
  let m = await createMail({ file, bot: 'http://bot:3000', get });
  assert.deepEqual(await m.login({ email: 'a@b.de', password: 'x' }, '1.2.3.4'), [200, { ok: true }, T]);
  assert.equal(seen[0][0], 'http://bot:3000/auth/email/login'); assert.equal(seen[0][1].headers['X-Forwarded-For'], '1.2.3.4', 'die Bremse beim Bot zählt je echter Adresse');
  assert.equal((await m.code({ code: '1' }, 'x', undefined)).err[0], 410); assert.equal(seen.length, 1);
  reply = () => Response.json({ ok: true, uid: ID, rev: 'eins' }); assert.deepEqual(await m.code({ code: '123456' }, 'x', T), { id: ID, rev: 'eins' });
  assert.equal(m.valid(ID, 'eins'), false, 'ohne Freischaltung kein Zugang'); await m.allow(ID, 'eins');
  m = await createMail({ file, bot: 'http://bot:3000', get }); assert.ok(m.valid(ID, 'eins')); assert.equal(m.valid(ID, 'zwei'), false, 'neues Passwort: Freischaltung verfällt'); assert.equal(m.valid('constructor', 'eins'), false);
  assert.ok(!(await readFile(file, 'utf8')).includes('eins')); await m.remove(ID); assert.equal(m.allowed(ID), false);
  reply = () => Response.json({ error: 'Der Code stimmt nicht.' }, { status: 400 }); assert.deepEqual((await m.code({ code: '1' }, 'x', T)).err, [400, { error: 'Der Code stimmt nicht.' }]);
  for (const r of [() => { throw new Error('weg'); }, () => new Response('nix', { status: 404 }), () => Response.json({ ok: true })]) { reply = r; assert.equal((await m.login({}, 'x'))[0], 503); assert.equal((await m.code({}, 'x', T)).err[0], 503); }
  await rm(dir, { recursive: true, force: true });
}
console.log('serverpanel ok');

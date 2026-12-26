// Seiten über die Konsole des Servers aktualisieren, ohne Browser: docker exec ayvo-serverpanel node konsole.js [name …]
// Ohne Namen alle Adressen mit eigenem Repository. Spricht über einen Socket im Container mit der laufenden Verwaltung (server.js),
// damit Browser, GitHub und Konsole nie gleichzeitig umstellen. Den Socket erreicht nur, wer auf dem Server schon Docker steuern darf.
import { request } from 'node:http';
import { pathToFileURL } from 'node:url';

export const SOCKET = process.env.KONSOLE_SOCKET || '/tmp/ayvo-konsole.sock';
const call = (method, path) => new Promise((ok, fail) => {
  const r = request({ socketPath: SOCKET, method, path }, (res) => { let raw = ''; res.on('data', (c) => { raw += c; }); res.on('end', () => { try { ok(JSON.parse(raw)); } catch (e) { fail(e); } }); });
  r.on('error', fail); r.end();
});
const short = (v) => v.toLowerCase().replace(/^https?:\/\//, '').replace(/\/$/, '');
/** Welche Systeme gemeint sind: „team“, „team.ayvo-home.eu“, „ayvo-shop“, „start“ für die Hauptdomain. Gibt { list, unknown } zurück. */
export function choose(services, names) {
  if (!names.length) return { list: services.filter((s) => s.site), unknown: [] };
  const hit = (n) => services.find((s) => [s.container, s.label, s.container.replace(/^ayvo-(site-)?/, ''), ...(s.site === '@' ? ['start', '@'] : [])].map(short).includes(short(n)));
  return { list: [...new Set(names.map(hit).filter(Boolean))], unknown: names.filter((n) => !hit(n)) };
}
async function main(names) {
  let services;
  for (let i = 0; !services; i++) try { ({ services } = await call('GET', '/')); } catch (e) { if (i > 30) throw new Error('Die Server-Verwaltung antwortet nicht. Protokoll: docker logs --tail 50 ayvo-serverpanel', { cause: e }); await new Promise((ok) => { setTimeout(ok, 1000); }); }
  const { list, unknown } = choose(services, names), bad = [];
  if (unknown.length) { console.error(`Nicht gefunden: ${unknown.join(', ')}\nMöglich: ${services.map((s) => (s.site === '@' ? 'start' : s.container.replace(/^ayvo-(site-)?/, ''))).join(', ')}`); return 1; }
  for (const [i, s] of list.entries()) {
    const t = Date.now(); process.stdout.write(`[${i + 1}/${list.length}] ${s.label} … `);
    const r = await call('POST', `/${encodeURIComponent(s.container)}`).catch((e) => ({ code: 1, out: e.message }));
    console.log(r.code === 0 ? `fertig (${Math.round((Date.now() - t) / 1000)} s)` : 'FEHLER');
    if (r.code !== 0) { bad.push(s.label); console.log(String(r.out).trim().split('\n').slice(-15).map((l) => `    ${l}`).join('\n')); }
  }
  console.log(bad.length ? `\nNicht geklappt: ${bad.join(', ')}. Dort läuft die bisherige Version weiter.` : `\nAlles aktuell: ${list.length} ${list.length === 1 ? 'Seite' : 'Seiten'}.`);
  return bad.length ? 1 : 0;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e.message); process.exitCode = 1; });

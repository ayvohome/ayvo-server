// Anmeldung mit E-Mail, Passwort und Code. Das Konto liegt beim Bot (dort src/konten.js), hier läuft nur die Freischaltung:
// Jede Person schaltet es nach einer Anmeldung mit Discord selbst frei. Wird das Passwort neu gesetzt oder das Konto geändert,
// verfällt die Freischaltung. Ein geknacktes Postfach allein öffnet die Server-Verwaltung also nicht.
import { createHash, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const sha = (v) => createHash('sha256').update(v).digest('hex');
const DOWN = [503, { error: 'Die Anmeldung mit E-Mail ist gerade nicht erreichbar. Nimm bitte Discord.' }];

export async function createMail({ file, bot, get = fetch }) {
  // Beschädigte Datei: niemand ist freigeschaltet, Discord geht weiter
  let ok = await readFile(file, 'utf8').then(JSON.parse).catch((e) => { if (e.code !== 'ENOENT') console.error('[Mail]', e.message); return {}; });
  let queue = Promise.resolve();
  const store = (next) => {
    const job = queue.then(async () => {
      const copy = { ...ok }; next(copy);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(`${file}.neu`, JSON.stringify(copy), { mode: 0o600 }); await rename(`${file}.neu`, file);
      ok = copy;
    });
    queue = job.catch(() => {});
    return job;
  };
  const ask = async (path, body, ip, token) => {
    const r = await get(`${bot}/auth/email/${path}`, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(40_000), body: JSON.stringify(body),
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip, ...(token ? { Cookie: `ayvo_code=${token}; __Host-ayvo_code=${token}` } : {}) } }).catch(() => null);
    const out = await r?.json().catch(() => null);
    return !r || !out || r.status === 404 ? null : { status: r.status, out, token: r.headers.getSetCookie().map((c) => /ayvo_code=([a-f0-9]{48})/.exec(c)?.[1]).find(Boolean) };
  };
  return {
    allowed: (id) => Object.hasOwn(ok, id),
    /** Schritt 1: E-Mail und Passwort. Gibt [Status, Antwort, Token] zurück. */
    async login(b, ip) {
      const r = await ask('login', { email: String(b.email ?? ''), password: String(b.password ?? '') }, ip);
      if (!r || (r.status === 200 && !r.token)) return DOWN;
      return r.status === 200 ? [200, { ok: true }, r.token] : [r.status, { error: r.out.error ?? DOWN[1].error }];
    },
    /** Schritt 2: Code. Gibt { id, rev } zurück oder { err }. */
    async code(b, ip, token) {
      if (!/^[a-f0-9]{48}$/.test(token ?? '')) return { err: [410, { error: 'Der Code ist abgelaufen. Fordere bitte einen neuen an.' }] };
      const r = await ask('code', { code: String(b.code ?? ''), ziel: 'server' }, ip, token);
      if (!r) return { err: DOWN };
      if (r.status !== 200) return { err: [r.status, { error: r.out.error ?? DOWN[1].error }] };
      return /^\d{17,20}$/.test(r.out.uid ?? '') && typeof r.out.rev === 'string' && r.out.rev ? { id: r.out.uid, rev: r.out.rev } : { err: DOWN };
    },
    /** Freigeschaltet, und seitdem hat sich am Konto nichts geändert? */
    valid: (id, rev) => Object.hasOwn(ok, id) && timingSafeEqual(Buffer.from(ok[id]), Buffer.from(sha(rev))),
    allow: (id, rev) => store((o) => { o[id] = sha(rev); }),
    remove: (id) => store((o) => { delete o[id]; }),
  };
}

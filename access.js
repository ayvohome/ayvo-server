// Zugriff: Wer außer den Inhabern (ADMIN_IDS) in die Verwaltung darf. Vergeben im Browser, gespeichert in data/access.json.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export const parseId = (v) => (/^\d{17,20}$/.test(String(v ?? '').trim()) ? String(v).trim() : null);
const bad = (status, message) => Object.assign(new Error(message), { status });

/** owners: feste Discord-IDs aus der .env. Nur sie vergeben Rechte und sie lassen sich im Browser nicht aussperren. services(): alle Systeme. */
export async function createAccess({ file, owners, services }) {
  const raw = await readFile(file, 'utf8').catch((e) => { if (e.code === 'ENOENT') return null; throw e; });
  let people = {};
  if (raw !== null) try { people = JSON.parse(raw); } catch { // lieber niemand außer den Inhabern als falsche Rechte. Die Datei bleibt zum Nachsehen liegen
    console.error('[Zugriff] access.json ist beschädigt und liegt jetzt als access.json.kaputt daneben. Zugriff haben nur ADMIN_IDS und services.json.');
    await rename(file, `${file}.kaputt`);
  }
  let queue = Promise.resolve();
  const store = (next) => { // nacheinander schreiben, gültig wird es erst nach dem Speichern
    const job = queue.then(async () => {
      const copy = structuredClone(people); next(copy);
      await mkdir(dirname(file), { recursive: true });
      await writeFile(`${file}.neu`, JSON.stringify(copy, null, 2), { mode: 0o600 }); await rename(`${file}.neu`, file);
      people = copy;
    });
    queue = job.catch(() => {});
    return job;
  };
  const fixedIn = (id) => services().filter((s) => Array.isArray(s.users) && s.users.includes(id)).map((s) => s.container);
  const isOwner = (id) => owners.has(id);
  const isAdmin = (id) => isOwner(id) || people[id]?.admin === true;
  const can = (id, s) => isAdmin(id) || (Array.isArray(s.users) && s.users.includes(id)) || !!people[id]?.containers.includes(s.container);
  return {
    isOwner, isAdmin, can,
    known: (id) => isAdmin(id) || services().some((s) => can(id, s)),
    list() {
      const names = new Set(services().map((s) => s.container)), ids = new Set([...owners, ...Object.keys(people), ...services().flatMap((s) => s.users ?? [])]);
      return [...ids].map((id) => { const p = people[id]; return { id, name: p?.name ?? null, discord: p?.discord ?? null, seen: p?.seen ?? null, owner: isOwner(id), admin: isAdmin(id), containers: (p?.containers ?? []).filter((c) => names.has(c)), fixed: fixedIn(id), saved: !!p?.name }; });
    },
    async set(b) {
      const id = parseId(b.id), name = String(b.name ?? '').trim().slice(0, 40), admin = b.admin === true;
      if (!id) throw bad(400, 'Das ist keine Discord-ID. Sie besteht aus 17 bis 20 Ziffern.');
      if (!name) throw bad(400, 'Bitte einen Namen eintragen.');
      if (isOwner(id)) throw bad(400, 'Diese Person steht in ADMIN_IDS und hat schon vollen Zugriff.');
      if (b.isNew && people[id]?.name) throw bad(409, `Diese Person gibt es schon: ${people[id].name}.`);
      const wanted = Array.isArray(b.containers) ? b.containers : [], containers = admin ? [] : services().map((s) => s.container).filter((c) => wanted.includes(c));
      if (!admin && !containers.length && !fixedIn(id).length) throw bad(400, 'Bitte mindestens ein System auswählen.');
      await store((p) => { p[id] = { ...p[id], name, admin, containers }; });
      return { id, name, admin, containers };
    },
    async remove(id) {
      if (!parseId(id) || !people[id]) throw bad(404, 'Diese Person hat hier keinen Zugriff eingetragen.');
      await store((p) => { delete p[id]; });
    },
    /** Subdomain entfernt: Rechte daran verfallen, damit sie nicht für eine spätere Subdomain mit gleichem Namen gelten. */
    async forget(container) {
      if (Object.values(people).some((p) => p.containers.includes(container))) await store((all) => { for (const p of Object.values(all)) p.containers = p.containers.filter((c) => c !== container); });
    },
    /** Beim Anmelden: echter Discord-Name und Zeitpunkt, damit die Inhaber sehen, ob es die richtige Person ist. */
    async seen(id, discord) { if (people[id]) await store((p) => { if (p[id]) Object.assign(p[id], { discord: String(discord ?? '').slice(0, 40) || null, seen: new Date().toISOString() }); }); },
  };
}

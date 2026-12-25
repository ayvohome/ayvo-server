// Reine Hilfen der Server-Verwaltung (ohne Netzwerk), damit test.js sie prüfen kann.
import { createHmac, timingSafeEqual } from 'node:crypto';

/** Sitzung als "<id>.<ablauf>.<signatur>" (HMAC-SHA256 mit SESSION_SECRET). */
export const sign = (secret, id, ttlMs, now = Date.now()) => {
  const body = `${id}.${now + ttlMs}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
};
export const verify = (secret, token, now = Date.now()) => {
  const [id, exp, sig] = String(token ?? '').split('.');
  if (!id || !exp || !sig) return null;
  const want = createHmac('sha256', secret).update(`${id}.${exp}`).digest('base64url');
  const a = Buffer.from(sig), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b) && Number(exp) > now ? id : null;
};

/** Docker-Logs ohne TTY sind gemultiplext: je Block 8 Byte Kopf (Strom, 3 x 0, Länge) und dann der Text. */
export const demux = (buf) => {
  let out = '', i = 0;
  while (i + 8 <= buf.length && buf[i] <= 2 && buf[i + 1] === 0 && buf[i + 2] === 0 && buf[i + 3] === 0) {
    const len = buf.readUInt32BE(i + 4);
    out += buf.subarray(i + 8, i + 8 + len).toString('utf8');
    i += 8 + len;
  }
  return i === 0 ? buf.toString('utf8') : out; // mit TTY: Klartext
};

/** GitHub-Webhook: Signatur "sha256=<hmac>" über den rohen Body, Vergleich in konstanter Zeit. */
export const verifyHook = (secret, body, header) => {
  const want = `sha256=${createHmac('sha256', secret).update(body).digest('hex')}`;
  const a = Buffer.from(String(header ?? '')), b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
};
/** Welche Container ein Push auslöst: gleiches Repository und Zweig, und es ist ein Update eingetragen. */
export const hookTargets = (services, repo, ref) => services.filter((s) => s.update && s.github?.repo?.toLowerCase() === String(repo).toLowerCase() && `refs/heads/${s.github.branch ?? 'main'}` === ref);

/** Nur Container aus services.json sind steuerbar; alles andere auf dem Server bleibt unberührt. */
export const findService = (services, name) => services.find((s) => s.container === name) ?? null;
/** Wer einen Container sehen und steuern darf: die Leitung (ADMIN_IDS) alles, andere nur, was in services.json bei users für sie steht. */
export const canUse = (admins, id, s) => admins.has(id) || (Array.isArray(s.users) && s.users.includes(id));
/** „Besitzer/Name“ aus Eingabe oder GitHub-Adresse (auch .git oder /tree/...). Gibt null zurück, wenn es keins ist. */
export const parseRepo = (v) => {
  const m = /^(?:https?:\/\/)?(?:www\.)?(?:github\.com\/)?([A-Za-z0-9-]{1,39})\/([A-Za-z0-9_.-]{1,100}?)(?:\.git)?(?:\/.*)?$/.exec(String(v ?? '').trim());
  return m && m[2] !== '.' && m[2] !== '..' ? `${m[1]}/${m[2]}` : null;
};
export const parseBranch = (v) => (/^[A-Za-z0-9][A-Za-z0-9._/-]{0,59}$/.test(String(v ?? '').trim()) && !String(v).includes('..') ? String(v).trim() : null);
export const ACTIONS = ['start', 'stop', 'restart'];

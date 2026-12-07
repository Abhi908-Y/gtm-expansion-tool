// Gmail through Google's OAuth. The only scope asked for is gmail.compose: create drafts and send, nothing that reads mail.
import { deleteSecret, getSecret, putSecret } from './db';
import { Bad } from './errors';
import { seal, unseal } from './secrets';

// compose: create drafts and send. readonly: read replies to the emails this tool sent (it looks only at those threads).
const SCOPE = 'https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/gmail.readonly';
const SECRET = 'google';

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.APP_SECRET);
export const redirectUri = (origin: string) => `${origin}/api/google/callback`;

export function authUrl(origin: string, state: string) {
  const q = new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(origin), response_type: 'code', scope: `${SCOPE} email`, access_type: 'offline', prompt: 'consent', state });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function token(params: Record<string, string>) {
  const res = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...params }), signal: AbortSignal.timeout(20000) });
  const d = (await res.json().catch(() => ({}))) as { access_token?: string; refresh_token?: string; error_description?: string; error?: string };
  if (!res.ok || !d.access_token) throw new Bad(`Google sign-in failed: ${d.error_description ?? d.error ?? res.status}`, 502);
  return d;
}

export async function connect(ws: string, origin: string, code: string) {
  const d = await token({ code, grant_type: 'authorization_code', redirect_uri: redirectUri(origin) });
  if (!d.refresh_token) throw new Bad('Google did not return a long-lived sign-in. Remove this app at myaccount.google.com/permissions and connect again.', 502);
  const email = await profileEmail(d.access_token!).catch(() => '');
  await putSecret(ws, SECRET, seal(JSON.stringify({ refresh: d.refresh_token, email })));
}

type Link = { refresh: string; email: string };
const linked = async (ws: string): Promise<Link | null> => {
  const s = await getSecret(ws, SECRET);
  if (!s) return null;
  try {
    return JSON.parse(unseal(s)) as Link;
  } catch {
    return null; // APP_SECRET changed: treat as not connected
  }
};

export async function gmailStatus(ws: string) {
  if (!googleConfigured()) return { configured: false, connected: false, email: '' };
  const l = await linked(ws);
  return { configured: true, connected: !!l, email: l?.email ?? '' };
}
export const disconnect = (ws: string) => deleteSecret(ws, SECRET);

export async function accessFor(ws: string): Promise<string> {
  if (!googleConfigured()) throw new Bad('Gmail is not set up on this site yet.', 503);
  const l = await linked(ws);
  if (!l) throw new Bad('Connect your Gmail first.', 400);
  try {
    return (await token({ refresh_token: l.refresh, grant_type: 'refresh_token' })).access_token!;
  } catch {
    await disconnect(ws);
    throw new Bad('Google no longer accepts this connection. Connect your Gmail again.', 401);
  }
}

const EMAIL = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;
export const validEmail = (s: unknown): s is string => typeof s === 'string' && EMAIL.test(s);

/** A plain-text RFC 2822 message, base64url as the Gmail API wants it. The subject is encoded, so it cannot inject headers. */
export function buildRaw({ to, cc, from, fromName, subject, body }: { to?: string | null; cc?: string | null; from?: string | null; fromName?: string; subject: string; body: string }): string {
  if (to && !validEmail(to)) throw new Bad('That is not a valid email address');
  if (cc && !validEmail(cc)) throw new Bad('That is not a valid CC address');
  if (from && !validEmail(from)) throw new Bad('That is not a valid send-from address');
  const name = (fromName ?? '').replace(/[^A-Za-z0-9 .'-]/g, '').trim(); // plain letters only, so the name cannot add headers
  // Gmail only keeps this address if it is set up under Settings > Accounts > "Send mail as"; otherwise it sends from the connected address
  // Long single lines get re-wrapped mid-sentence by some mail gateways, so send two parts: HTML paragraphs (what people see) and a plain part wrapped the reversible way (format=flowed)
  const b = `=_vobiz_${Math.random().toString(36).slice(2)}`;
  const head = [from ? `From: ${name ? `"${name}" <${from}>` : from}` : '', to ? `To: ${to}` : '', cc ? `Cc: ${cc}` : '', `Subject: =?UTF-8?B?${Buffer.from(subject.replace(/[\r\n]+/g, ' '), 'utf8').toString('base64')}?=`, 'MIME-Version: 1.0', `Content-Type: multipart/alternative; boundary="${b}"`].filter(Boolean).join('\r\n');
  const part = (type: string, text: string) => `--${b}\r\nContent-Type: ${type}; charset="UTF-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(text, 'utf8').toString('base64').replace(/(.{76})/g, '$1\r\n')}\r\n`;
  return Buffer.from(`${head}\r\n\r\n${part('text/plain; format=flowed; delsp=no', flowed(body))}${part('text/html', toHtml(body))}--${b}--\r\n`, 'utf8').toString('base64url');
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Paragraphs split on blank lines, single newlines kept (the sign-off). */
export const toHtml = (body: string) => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.5;color:#222">${body.trim().split(/\r?\n\s*\r?\n/).map((p) => `<p style="margin:0 0 14px">${esc(p).replace(/\r?\n/g, '<br>')}</p>`).join('')}</div>`;
/** RFC 3676: lines over 72 characters break at a space that is kept as the line's last character, so a reader joins them back into one paragraph. */
export function flowed(body: string): string {
  return body.replace(/\r?\n/g, '\n').split('\n').map((line) => {
    const out: string[] = [];
    let rest = line;
    while (rest.length > 72) {
      const k = rest.lastIndexOf(' ', 71);
      if (k < 1) break;
      out.push(rest.slice(0, k + 1));
      rest = rest.slice(k + 1);
    }
    return [...out, rest].map((x) => (/^( |>|From )/.test(x) ? ' ' + x : x)).join('\r\n');
  }).join('\r\n');
}

async function gmail(at: string, path: string, body?: object) {
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/${path}`, { method: body ? 'POST' : 'GET', headers: { authorization: `Bearer ${at}`, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000) });
  const d = (await res.json().catch(() => ({}))) as any;
  if (!res.ok) throw new Error(d?.error?.message ?? `Gmail returned HTTP ${res.status}`);
  return d;
}
export const profileEmail = async (at: string) => (await gmail(at, 'profile')).emailAddress as string;
export const createDraft = async (at: string, raw: string) => (await gmail(at, 'drafts', { message: { raw } })).id as string;
export const sendMessage = async (at: string, raw: string) => (await gmail(at, 'messages/send', { raw })).id as string;
/** Send, and keep the thread id so the message can be opened in Gmail later. */
export const sendRaw = async (at: string, raw: string) => {
  const d = await gmail(at, 'messages/send', { raw });
  return { id: d.id as string, thread: d.threadId as string };
};

/** Threads that got any mail not sent by you since `afterSec` (Unix seconds): one search instead of opening every thread, so a check stays far under Gmail's per-minute limit. */
export async function threadsWithMailSince(at: string, afterSec: number): Promise<Set<string>> {
  const out = new Set<string>();
  const q = encodeURIComponent(`-from:me after:${afterSec}`);
  let page = '';
  for (let i = 0; i < 10; i++) {
    const d = await gmail(at, `messages?maxResults=500&q=${q}${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`);
    for (const m of d.messages ?? []) out.add(m.threadId);
    if (!(page = d.nextPageToken)) break;
  }
  return out;
}

export type ThreadMessage ={ id: string; internalDate?: string; snippet?: string; payload?: { headers?: { name: string; value: string }[] } };
/** One thread's messages with their sender, time and a short snippet. A 403 means the connection predates the read permission. */
export async function getThread(at: string, id: string): Promise<ThreadMessage[]> {
  try {
    return ((await gmail(at, `threads/${encodeURIComponent(id)}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`)).messages ?? []) as ThreadMessage[];
  } catch (e) {
    if (/insufficient|scope|permission/i.test(String((e as Error).message))) throw new Bad('Gmail needs permission to read replies. Disconnect Gmail in Templates and Gmail, then connect it again.', 403);
    throw e;
  }
}

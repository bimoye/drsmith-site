// Feedback from all of Bimbola's sites. Each note becomes a private issue in the orders repo, and the phone alert says only
// which site it came from, never what was written. Uses the same GITHUB_TOKEN, ORDERS_REPO and NTFY_TOPIC as orders.
import { notify } from './order.js';

const SITES = { 'Dry Run': 'https://dryrun-trading.vercel.app', Handhold: 'https://handholdapp.vercel.app', Follicle: 'https://follicle-hair.vercel.app', 'Dr. Smith': 'https://drsmith.vercel.app' };
const KINDS = { love: 'Likes it', confusing: 'Confused', broken: 'Broken', idea: 'Idea' };
const env = (k) => (process.env[k] || '').trim();
const seen = new Map();   // best-effort limit for one server: 5 an hour per address, 60 a day in all
let day = '', total = 0;

const clean = (v, n) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
// shown as plain text inside a quote: no links, mentions or HTML can come alive in the issue
const plain = (v) => v.replace(/[<>&]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c])).replace(/@/g, '@\u200b').replace(/([\\`*_{}[\]()#!|~])/g, '\\$1').split('\n').map((l) => `> ${l}`).join('\n');
const cors = (req) => { const o = req.headers.get('origin') || ''; return Object.values(SITES).includes(o) ? { 'access-control-allow-origin': o, vary: 'origin', 'access-control-allow-headers': 'content-type', 'access-control-allow-methods': 'POST, OPTIONS' } : null; };
const json = (body, status, headers) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

export function OPTIONS(req) { const h = cors(req); return new Response(null, { status: h ? 204 : 403, headers: h || {} }); }

export async function POST(req) {
  const h = cors(req);
  if (!h) return json({ error: 'Not allowed' }, 403);
  const raw = await req.text();
  if (raw.length > 6000) return json({ error: 'That is too long.' }, 413, h);
  let x; try { x = JSON.parse(raw); } catch { return json({ error: 'That did not look right.' }, 400, h); }
  if (clean(x.website, 50)) return json({ ok: true }, 200, h);   // a bot filled the hidden box
  const text = clean(x.text, 1500), site = Object.keys(SITES).find((s) => s === x.site && SITES[s] === req.headers.get('origin'));
  if (!site || !KINDS[x.kind] || text.length < 3) return json({ error: 'Write a few words first.' }, 400, h);
  const ip = req.headers.get('x-real-ip') || 'unknown', now = Date.now(), mine = (seen.get(ip) || []).filter((t) => now - t < 36e5), today = new Date().toISOString().slice(0, 10);
  if (today !== day) { day = today; total = 0; }
  if (mine.length >= 5 || total >= 60) return json({ error: 'That is a lot of feedback. Please try again later.' }, 429, h);
  seen.set(ip, [...mine, now]); total++; if (seen.size > 2000) seen.clear();
  if (!env('GITHUB_TOKEN') || !env('ORDERS_REPO')) return json({ error: 'Feedback is not set up yet.' }, 503, h);
  const r = await fetch(`https://api.github.com/repos/${env('ORDERS_REPO')}/issues`, {
    method: 'POST', headers: { authorization: `Bearer ${env('GITHUB_TOKEN')}`, accept: 'application/vnd.github+json', 'user-agent': 'dr-smith-orders', 'content-type': 'application/json' },
    body: JSON.stringify({ title: `Feedback, ${site}: ${KINDS[x.kind]}`, labels: ['feedback'], body: `**${site}**, ${KINDS[x.kind]}, page ${plain(clean(x.page, 80)).slice(2)}\n\n${plain(text)}\n\nReply to: ${clean(x.reply, 120) ? plain(clean(x.reply, 120)).slice(2) : 'no contact left'}` }),
  });
  if (!r.ok) { console.error('feedback not saved', r.status); return json({ error: 'It did not save. Please try again.' }, 502, h); }
  await notify('New feedback', `Someone left feedback on ${site}.`, 'speech_balloon');
  return json({ ok: true }, 200, h);
}

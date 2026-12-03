// Stripe calls this when a deposit is paid. It checks Stripe's signature, then marks the order's
// issue as paid and alerts the owner's phone. Environment: STRIPE_WEBHOOK_SECRET, plus the ones in order.js.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { notify } from './order.js';

const env = (k) => (process.env[k] || '').trim();

function verify(raw, header, secret) {
  const parts = Object.fromEntries(String(header || '').split(',').map((p) => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(parts.t)) > 300) return false;   // five minutes, as Stripe recommends
  const want = createHmac('sha256', secret).update(`${parts.t}.${raw}`).digest('hex');
  const a = Buffer.from(want), b = Buffer.from(parts.v1);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request) {
  const raw = await request.text();
  if (!env('STRIPE_WEBHOOK_SECRET') || !verify(raw, request.headers.get('stripe-signature'), env('STRIPE_WEBHOOK_SECRET'))) {
    return new Response('bad signature', { status: 400 });
  }
  const event = JSON.parse(raw);
  if (event.type !== 'checkout.session.completed') return new Response('ignored');
  const s = event.data.object, id = s.metadata?.order, issue = s.metadata?.issue;
  const paid = (s.amount_total || 0) / 100;
  if (issue && env('GITHUB_TOKEN') && env('ORDERS_REPO')) {
    const h = { authorization: `Bearer ${env('GITHUB_TOKEN')}`, accept: 'application/vnd.github+json', 'user-agent': 'dr-smith-orders' };
    const base = `https://api.github.com/repos/${env('ORDERS_REPO')}/issues/${issue}`;
    await fetch(`${base}/labels`, { method: 'POST', headers: h, body: JSON.stringify({ labels: ['paid'] }) });
    await fetch(`${base}/labels/new`, { method: 'DELETE', headers: h });
    await fetch(`${base}/comments`, { method: 'POST', headers: h, body: JSON.stringify({ body: `Deposit of $${paid} paid through Stripe. Ready to build.` }) });
  }
  await notify(`Deposit paid: ${id}`, `$${paid} received. The order is ready to build.`, 'moneybag');
  return new Response('ok');
}

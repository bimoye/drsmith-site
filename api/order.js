// Dr. Smith orders. GET says whether online ordering is set up; POST takes an order:
// it saves the photos and an order file to the private orders repo, opens an issue there as the
// order's record, alerts the owner's phone through ntfy, and returns a Stripe Checkout link for
// the deposit (half the one-time total). Prices are set here, never trusted from the browser.
//
// Environment (Vercel project settings): GITHUB_TOKEN (fine-grained, Contents and Issues read and
// write on the orders repo only), ORDERS_REPO (owner/name), STRIPE_SECRET_KEY, NTFY_TOPIC, SITE_URL.

const PRICES = { design: 150, publish: 350 };
const ADDONS = { motion: ['Animated or 3D background', 100], page: ['Extra location or page', 75], rush: ['Rush, live in 3 days', 50] };
const PLAN_NAMES = { design: 'Design only', publish: 'Built and published' };
const MAX_PHOTOS = 8, MAX_PHOTO_BYTES = 900 * 1024;

const env = (k) => (process.env[k] || '').trim();
const ready = () => Boolean(env('GITHUB_TOKEN') && env('ORDERS_REPO') && env('STRIPE_SECRET_KEY'));
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const clip = (v, n) => String(v || '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const md = (v) => clip(v, 2000).replace(/[<>]/g, (c) => (c === '<' ? '&lt;' : '&gt;'));

async function gh(path, init = {}) {
  const r = await fetch(`https://api.github.com/repos/${env('ORDERS_REPO')}${path}`, {
    ...init,
    headers: { authorization: `Bearer ${env('GITHUB_TOKEN')}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'dr-smith-orders', ...(init.headers || {}) },
  });
  if (!r.ok) throw new Error(`GitHub ${r.status}`);
  return r.json();
}
const putFile = (path, b64, message) => gh(`/contents/${path}`, { method: 'PUT', body: JSON.stringify({ message, content: b64 }) });

export async function notify(title, message, tags = 'package') {
  const topic = env('NTFY_TOPIC');
  if (!topic) return;
  try { await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, { method: 'POST', body: message, headers: { title, tags } }); } catch {}
}

export function GET() {
  return json({ ready: ready() });
}

export async function POST(request) {
  if (!ready()) return json({ error: 'Online ordering is not set up yet' }, 503);
  let fd;
  try { fd = await request.formData(); } catch { return json({ error: 'The order could not be read' }, 400); }

  const o = {
    shop: clip(fd.get('shop'), 120), name: clip(fd.get('name'), 120), phone: clip(fd.get('phone'), 30), email: clip(fd.get('email'), 160),
    about: clip(fd.get('about'), 2000), site: clip(fd.get('site'), 2000),
    plan: PRICES[fd.get('plan')] ? fd.get('plan') : null, maint: fd.get('maint') === '1',
    addons: [...new Set(fd.getAll('addon').filter((a) => ADDONS[a]))], agree: fd.get('agree') === 'on',
  };
  if (!o.shop || !o.name || !o.phone || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(o.email) || !o.about || !o.site || !o.plan || !o.agree) {
    return json({ error: 'Please fill in every field and agree to the terms' }, 400);
  }
  const photos = fd.getAll('photo').filter((f) => f && typeof f.arrayBuffer === 'function').slice(0, MAX_PHOTOS);
  for (const p of photos) if (p.size > MAX_PHOTO_BYTES || !String(p.type).startsWith('image/')) return json({ error: 'One of the photos is too large or is not an image' }, 400);

  const total = PRICES[o.plan] + o.addons.reduce((s, a) => s + ADDONS[a][1], 0);
  const deposit = Math.round(total * 50);   // half, in cents
  const day = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const id = `DS-${day}-${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const dir = `orders/${id}`;

  try {
    const paths = [];
    for (const [i, p] of photos.entries()) {
      const path = `${dir}/photos/photo-${i + 1}.jpg`;
      await putFile(path, Buffer.from(await p.arrayBuffer()).toString('base64'), `${id}: photo ${i + 1}`);
      paths.push(path);
    }
    const record = { id, created: new Date().toISOString(), ...o, total, depositDue: deposit / 100, photos: paths, status: 'new' };
    await putFile(`${dir}/order.json`, Buffer.from(JSON.stringify(record, null, 2)).toString('base64'), `${id}: order`);

    const body = [
      `**Order ${id}**, deposit not paid yet`, '',
      '| | |', '|---|---|',
      `| Shop | ${md(o.shop)} |`, `| Contact | ${md(o.name)}, ${md(o.phone)}, ${md(o.email)} |`,
      `| Plan | ${PLAN_NAMES[o.plan]}, $${PRICES[o.plan]} |`,
      `| Add-ons | ${o.addons.map((a) => `${ADDONS[a][0]} ($${ADDONS[a][1]})`).join(', ') || 'none'} |`,
      `| Maintenance | ${o.maint ? '$25 a month from launch' : 'no'} |`,
      `| Total | $${total}, deposit $${deposit / 100} |`, '',
      '### About the shop', md(o.about), '', '### What the website should do', md(o.site), '',
      '### Photos', paths.length ? paths.map((p) => `- [${p.split('/').pop()}](../blob/main/${p})`).join('\n') : 'None sent.',
    ].join('\n');
    const issue = await gh('/issues', { method: 'POST', body: JSON.stringify({ title: `${id}: ${o.shop}`, body, labels: ['new'] }) });

    const site = env('SITE_URL') || new URL(request.url).origin;
    const form = new URLSearchParams({
      mode: 'payment', 'customer_email': o.email,
      success_url: `${site}/order-thanks.html?o=${id}`, cancel_url: `${site}/order.html?cancelled=1`,
      'line_items[0][quantity]': '1', 'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': String(deposit),
      'line_items[0][price_data][product_data][name]': `Dr. Smith website deposit: ${PLAN_NAMES[o.plan]}`,
      'line_items[0][price_data][product_data][description]': `Order ${id} for ${o.shop}. Half of $${total}; the rest is due at launch.`,
      'metadata[order]': id, 'metadata[issue]': String(issue.number), 'payment_intent_data[metadata][order]': id,
    });
    const s = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', body: form, headers: { authorization: `Bearer ${env('STRIPE_SECRET_KEY')}` } });
    const session = await s.json();
    if (!s.ok) { console.error('Stripe checkout failed', s.status, session?.error?.type, session?.error?.code, session?.error?.message); throw new Error(`Stripe: ${session?.error?.message || s.status}`); }

    await notify(`New order: ${o.shop}`, `${id}. ${PLAN_NAMES[o.plan]}, total $${total}. Waiting on the $${deposit / 100} deposit.`, 'package');
    return json({ orderId: id, checkoutUrl: session.url });
  } catch (err) {
    console.error('Order failed', err.message);
    await notify('Order failed', `An order from ${o.shop} could not be saved (${err.message}). Check Vercel logs.`, 'warning');
    return json({ error: 'The order could not be saved' }, 502);
  }
}

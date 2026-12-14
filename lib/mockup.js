// lib/mockup.js – Instant Niche-Tailored Website Redesign Preview (/mockup/:id)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const MOCKUPS_FILE = path.join(DATA_DIR, 'mockups.json');

const mockupStore = new Map();

try {
  if (fs.existsSync(MOCKUPS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(MOCKUPS_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      for (const rec of raw) {
        if (rec?.id) mockupStore.set(rec.id, rec);
      }
    }
  }
} catch {}

async function persistMockups() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const list = Array.from(mockupStore.values()).slice(-500);
    await fs.promises.writeFile(MOCKUPS_FILE, JSON.stringify(list, null, 2));
  } catch {}
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

function getNicheTheme(category = '') {
  const c = String(category).toLowerCase();
  if (/restaurant|cafe|bakery|food|hotel|catering/.test(c)) {
    return {
      accent: '#ea580c',
      heroBg: '#1c1917',
      eyebrow: 'Artisan Dining & Reservations',
      headline: 'Signature Flavors & Effortless Table Booking',
      cta: 'Reserve a Table / Order Now',
      services: [
        ['Interactive Digital Menu', 'Instant mobile QR menu with bestsellers, chef specials & dietary tags.'],
        ['Zero-Commission Direct Orders', 'Accept WhatsApp & direct pickup orders without third-party aggregator cuts.'],
        ['Google Maps Top-3 Visibility', 'Optimized local schema so hungry nearby customers find you first.']
      ]
    };
  }
  if (/hospital|clinic|dental|doctor|health|medical|pharma/.test(c)) {
    return {
      accent: '#0284c7',
      heroBg: '#0c192c',
      eyebrow: 'Trusted Patient Care',
      headline: 'Compassionate Healthcare With 1-Click Appointment Booking',
      cta: 'Book Doctor Consultation',
      services: [
        ['Online Slot & WhatsApp Booking', 'Let patients schedule appointments in 20 seconds on mobile.'],
        ['Specialist Profiles & Treatments', 'Build instant patient trust with clear treatment guides and credentials.'],
        ['Verified Reviews & Maps Pack', 'Showcase patient testimonials and directions from anywhere in town.']
      ]
    };
  }
  if (/salon|spa|beauty|skin|hair/.test(c)) {
    return {
      accent: '#db2777',
      heroBg: '#1f1224',
      eyebrow: 'Luxury Self-Care & Styling',
      headline: 'Effortless Beauty, Glowing Confidence, Easy Booking',
      cta: 'Book Your Session',
      services: [
        ['Service Menu & Bridal Packages', 'Clear transparent pricing tiers that convert casual browsers into bookings.'],
        ['Instagram Gallery & Lookbook', 'Fast-loading showcase of transformations synced with your social feed.'],
        ['WhatsApp Appointment Confirmations', 'Automated booking alerts that cut no-shows dramatically.']
      ]
    };
  }
  if (/real|property|estate|builder|architect|interior/.test(c)) {
    return {
      accent: '#059669',
      heroBg: '#0d1b16',
      eyebrow: 'Premier Real Estate & Spaces',
      headline: 'Discover High-Value Properties With Virtual Showcase',
      cta: 'Schedule Site Visit',
      services: [
        ['Interactive Property Listings', 'Filterable floor plans, pricing sheets, and instant brochure downloads.'],
        ['Verified Buyer Lead Capture', 'Route serious property enquiries straight to your sales WhatsApp.'],
        ['Local Authority SEO', 'Rank first when buyers search top projects in your neighborhood.']
      ]
    };
  }
  if (/gym|fitness|yoga|crossfit|sports/.test(c)) {
    return {
      accent: '#dc2626',
      heroBg: '#111827',
      eyebrow: 'Strength · Transformation · Community',
      headline: 'Transform Your Fitness With Guided Coaching & Flexible Passes',
      cta: 'Claim Free Trial Pass',
      services: [
        ['Membership Plans & Trial Pass', 'Convert website visitors into walk-in trial bookings every single day.'],
        ['Trainer & Class Schedules', 'Mobile-friendly timetables for morning, evening, and personal training.'],
        ['Member Transformation Stories', 'Authentic before/after proof that drives local signups.']
      ]
    };
  }
  return {
    accent: '#2563eb',
    heroBg: '#0d1017',
    eyebrow: 'Modern Customer Experience',
    headline: 'Trusted Local Excellence, Now Built for Instant Mobile Conversions',
    cta: 'Request Free Quote on WhatsApp',
    services: [
      ['Mobile-First Speed (<1.5s)', 'Ultra-clean responsive design engineered for 90+ Google PageSpeed scores.'],
      ['Direct WhatsApp & Call Funnel', 'Turn visitors into phone calls and WhatsApp enquiries on every section.'],
      ['Local SEO & Google Trust', 'Structured business schema, SSL padlock, and high-converting service cards.']
    ]
  };
}

export function createMockupRecord(lead, profile = {}) {
  const id = crypto.randomBytes(4).toString('hex');
  const record = { id, lead: lead || {}, profile: profile || {}, createdAt: new Date().toISOString() };
  mockupStore.set(id, record);
  persistMockups();

  const compact = {
    id,
    lead: {
      name: lead?.name || '',
      category: lead?.category || '',
      address: lead?.address || '',
      website: lead?.website || '',
      phones: (lead?.phones || []).slice(0, 2),
      emails: (lead?.emails || []).slice(0, 2)
    },
    profile: {
      name: profile?.name || '',
      phone: profile?.phone || '',
      email: profile?.email || '',
      agencyName: profile?.agencyName || ''
    }
  };
  const encoded = Buffer.from(JSON.stringify(compact)).toString('base64url');
  return { id, url: `/mockup/${id}?data=${encoded}`, shortUrl: `/mockup/${id}`, record };
}

export function getMockupRecord(id) {
  return mockupStore.get(id) || null;
}

export function renderMockupHTML(lead = {}, profile = {}) {
  const biz = lead.name || 'Modern Local Business';
  const addr = lead.address || 'Your City';
  const bizPhone = (lead.phones || [])[0] || '+91 98000 00000';
  const bizEmail = (lead.emails || [])[0] || 'hello@business.com';
  const agency = profile.agencyName || profile.name || 'Your Web Partner';
  const agencyWaDigits = String(profile.phone || '').replace(/\D/g, '');
  const agencyWa = agencyWaDigits
    ? `https://wa.me/${agencyWaDigits.length === 10 ? '91' + agencyWaDigits : agencyWaDigits}?text=${encodeURIComponent(`Hi ${profile.name || agency}, I saw the sample website mockup for ${biz} and want to launch it!`)}`
    : '';
  const theme = getNicheTheme(lead.category);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${esc(biz)} — Modern Website Redesign Preview</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root { --acc: ${theme.accent}; --hero: ${theme.heroBg}; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Inter', system-ui, sans-serif; color: #0f172a; background: #fff; line-height: 1.6; }
    .ribbon {
      position: sticky; top: 0; z-index: 99;
      background: #0f172a; color: #f8fafc; padding: 10px 18px;
      display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px;
      border-bottom: 2px solid var(--acc); font-size: 13px;
    }
    .ribbon-btn {
      background: #10b981; color: #fff; text-decoration: none; font-weight: 700;
      padding: 7px 14px; border-radius: 8px; font-size: 12.5px; display: inline-block;
    }
    .container { max-width: 1100px; margin: 0 auto; padding: 0 20px; }
    .site-nav { display: flex; justify-content: space-between; align-items: center; padding: 18px 0; border-bottom: 1px solid #e2e8f0; }
    .site-hero { background: var(--hero); color: #fff; padding: 72px 20px; text-align: center; }
    .eyebrow { display: inline-block; font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: .08em; color: #93c5fd; background: rgba(255,255,255,0.08); padding: 5px 14px; border-radius: 99px; margin-bottom: 16px; }
    .site-hero h1 { font-size: clamp(28px, 5vw, 48px); font-weight: 900; max-width: 780px; margin: 0 auto 14px; line-height: 1.12; }
    .site-hero p { max-width: 620px; margin: 0 auto 26px; color: #cbd5e1; font-size: 16px; }
    .cta-btn { display: inline-block; background: var(--acc); color: #fff; padding: 13px 26px; border-radius: 10px; font-weight: 800; text-decoration: none; font-size: 14.5px; }
    .grid3 { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px; padding: 56px 0; }
    .card { border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; background: #f8fafc; }
    .card h3 { margin: 0 0 8px; font-size: 16.5px; font-weight: 800; }
    .card p { margin: 0; font-size: 13.5px; color: #475569; }
    .trust-bar { background: #f1f5f9; padding: 36px 20px; text-align: center; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0; }
    .contact-band { padding: 52px 20px; text-align: center; }
  </style>
</head>
<body>
  <div class="ribbon" id="previewRibbon">
    <div>✨ <b>Custom Website Mockup Preview</b> for <u>${esc(biz)}</u> &bull; Prepared by <b>${esc(agency)}</b></div>
    <div style="display:flex;gap:8px;align-items:center">
      ${agencyWa ? `<a href="${esc(agencyWa)}" target="_blank" class="ribbon-btn">Love This Preview? Launch in 5 Days →</a>` : ''}
      <button type="button" onclick="document.getElementById('previewRibbon').style.display='none'" style="background:transparent;color:#94a3b8;border:1px solid #475569;border-radius:6px;padding:5px 10px;cursor:pointer;font-size:12px">Hide Bar</button>
    </div>
  </div>

  <div class="container site-nav">
    <b style="font-size:18px;letter-spacing:-0.02em">${esc(biz)}</b>
    <div style="display:flex;gap:20px;font-size:13.5px;font-weight:600;color:#475569">
      <span>Services</span>
      <span>Reviews</span>
      <span>Contact: ${esc(bizPhone)}</span>
    </div>
  </div>

  <section class="site-hero">
    <div class="container">
      <div class="eyebrow">${esc(theme.eyebrow)}${addr ? ' · ' + esc(addr.split(',')[0]) : ''}</div>
      <h1>${esc(biz)}: ${esc(theme.headline)}</h1>
      <p>Serving ${esc(addr)} with fast responses, transparent pricing, and 5-star customer care. Reach us directly or book online in under 30 seconds.</p>
      <a href="#contact" class="cta-btn">${esc(theme.cta)}</a>
    </div>
  </section>

  <section class="container">
    <div class="grid3">
      ${theme.services.map(([title, desc]) => `
        <div class="card">
          <div style="width:32px;height:4px;background:var(--acc);border-radius:4px;margin-bottom:14px"></div>
          <h3>${esc(title)}</h3>
          <p>${esc(desc)}</p>
        </div>`).join('')}
    </div>
  </section>

  <section class="trust-bar">
    <div class="container" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:16px">
      <div><b style="font-size:26px;color:var(--acc)">4.9 ★</b><div style="font-size:12.5px;color:#64748b">Customer Satisfaction</div></div>
      <div><b style="font-size:26px;color:var(--acc)">&lt; 1.2s</b><div style="font-size:12.5px;color:#64748b">Mobile Load Time</div></div>
      <div><b style="font-size:26px;color:var(--acc)">24/7</b><div style="font-size:12.5px;color:#64748b">WhatsApp Lead Capture</div></div>
    </div>
  </section>

  <section class="contact-band" id="contact">
    <div class="container">
      <h2 style="margin:0 0 8px;font-size:24px;font-weight:900">Ready to Connect With ${esc(biz)}?</h2>
      <p style="margin:0 0 20px;color:#475569;font-size:14px">${esc(addr)} &bull; ${esc(bizPhone)} &bull; ${esc(bizEmail)}</p>
      <a href="tel:${esc(bizPhone.replace(/\s+/g, ''))}" class="cta-btn">📞 Call ${esc(bizPhone)}</a>
    </div>
  </section>
</body>
</html>`;
}

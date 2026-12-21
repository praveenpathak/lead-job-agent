// lib/portal.js – Branded Client Onboarding & Milestone Payment Portal (/client/:id)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const PORTALS_FILE = path.join(DATA_DIR, 'portals.json');

const portalStore = new Map();

try {
  if (fs.existsSync(PORTALS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(PORTALS_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      for (const p of raw) {
        if (p?.id) portalStore.set(p.id, p);
      }
    }
  }
} catch {}

async function persistPortals() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(PORTALS_FILE, JSON.stringify(Array.from(portalStore.values()).slice(-400), null, 2));
  } catch {}
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export function createPortalRecord({ lead = {}, profile = {}, ownerUserId = null, proposalId = '', packageName = 'Growth Website Suite', priceInr = 24999 }) {
  const id = 'cli_' + crypto.randomBytes(4).toString('hex');
  const record = {
    id,
    ownerUserId: ownerUserId || null,
    proposalId: proposalId || '',
    packageName,
    priceInr: Number(priceInr) || 24999,
    lead: { name: lead?.name || 'Client', website: lead?.website || '', category: lead?.category || '', address: lead?.address || '' },
    profile: {
      name: profile?.name || '',
      agencyName: profile?.agencyName || '',
      agencyLogo: profile?.agencyLogo || '',
      brandColor: profile?.brandColor || '#2563eb',
      phone: profile?.phone || '',
      email: profile?.email || '',
      upiId: profile?.upiId || ''
    },
    onboarding: null,
    status: 'awaiting_assets',
    createdAt: new Date().toISOString()
  };
  portalStore.set(id, record);
  persistPortals();
  const encoded = Buffer.from(JSON.stringify(record)).toString('base64url');
  return { id, url: `/client/${id}?data=${encoded}`, shortUrl: `/client/${id}`, record };
}

export function getPortalRecord(id) {
  return portalStore.get(id) || null;
}

export function submitPortalOnboarding(id, payload = {}, fallbackRecord = null) {
  let rec = portalStore.get(id) || fallbackRecord;
  if (!rec) return null;
  rec = {
    ...rec,
    id,
    status: 'submitted',
    onboarding: {
      clientName: String(payload.clientName || '').trim(),
      domainStatus: String(payload.domainStatus || '').trim(),
      brandColors: String(payload.brandColors || '').trim(),
      logoUrl: String(payload.logoUrl || '').trim(),
      assetsLink: String(payload.assetsLink || '').trim(),
      goalsNote: String(payload.goalsNote || '').trim(),
      submittedAt: new Date().toISOString()
    }
  };
  portalStore.set(id, rec);
  persistPortals();
  return rec;
}

export function renderPortalHTML(record, host = 'localhost:3777') {
  const biz = record?.lead?.name || 'Client Project';
  const agency = record?.profile?.agencyName || record?.profile?.name || 'Digital Agency';
  const brand = /^#[0-9a-fA-F]{3,8}$/.test(record?.profile?.brandColor || '') ? record.profile.brandColor : '#2563eb';
  const price = Number(record?.priceInr) || 24999;
  const adv = Math.round(price * 0.5);
  const mid = Math.round(price * 0.3);
  const fin = price - adv - mid;
  const upiId = String(record?.profile?.upiId || '').trim();
  const ob = record?.onboarding || {};
  const submitted = record?.status === 'submitted';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Client Onboarding Portal — ${esc(biz)}</title>
  <style>
    :root { --brand: ${brand}; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #f8fafc; color: #0f172a; line-height: 1.6; }
    .hero { background: #0d1017; color: #fff; padding: 34px 20px; border-bottom: 4px solid var(--brand); }
    .wrap { max-width: 920px; margin: 0 auto; }
    .card { background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 22px; margin-bottom: 18px; }
    .m-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px; }
    .m-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; }
    input, select, textarea { width: 100%; padding: 9px 12px; border: 1px solid #cbd5e1; border-radius: 8px; font-size: 13.5px; font-family: inherit; }
    label { display: block; font-size: 12.5px; font-weight: 700; color: #334155; margin-bottom: 4px; }
    .btn { background: var(--brand); color: #fff; border: none; padding: 11px 20px; border-radius: 10px; font-weight: 700; font-size: 13.5px; cursor: pointer; text-decoration: none; display: inline-block; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <header class="hero">
    <div class="wrap" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div>
        <div style="font-size:12px;font-weight:700;color:#93c5fd;text-transform:uppercase">${esc(agency)} · Client Portal</div>
        <h1 style="margin:4px 0 0;font-size:26px">Welcome Onboard, ${esc(biz)}! 🚀</h1>
        <div style="font-size:13px;color:#cbd5e1">Package: <b>${esc(record?.packageName || 'Website Suite')}</b> (₹${price.toLocaleString('en-IN')})</div>
      </div>
      <button type="button" onclick="window.print()" class="btn no-print" style="background:rgba(255,255,255,0.14)">🖨 Print GST Summary</button>
    </div>
  </header>

  <main class="wrap" style="padding:24px 20px 54px">
    <div class="card">
      <h2 style="margin:0 0 12px;font-size:16.5px">💳 Project Milestones &amp; Payments</h2>
      <div class="m-grid">
        <div class="m-box" style="border-color:#93c5fd;background:#eff6ff">
          <div style="font-size:11px;font-weight:800;color:#1d4ed8">MILESTONE 1 · 50%</div>
          <div style="font-size:22px;font-weight:900;margin:4px 0">₹${adv.toLocaleString('en-IN')}</div>
          <div style="font-size:12px;color:#475569;margin-bottom:8px">Kickoff Advance &amp; Wireframes</div>
          ${upiId ? `<a class="btn no-print" style="font-size:12px;padding:7px 12px;background:#059669" href="upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(agency)}&am=${adv}&cu=INR&tn=${encodeURIComponent('Milestone 1 - ' + biz)}">Pay via UPI</a>` : ''}
        </div>
        <div class="m-box">
          <div style="font-size:11px;font-weight:800;color:#64748b">MILESTONE 2 · 30%</div>
          <div style="font-size:22px;font-weight:900;margin:4px 0">₹${mid.toLocaleString('en-IN')}</div>
          <div style="font-size:12px;color:#475569">Design &amp; Staging Demo Review</div>
        </div>
        <div class="m-box">
          <div style="font-size:11px;font-weight:800;color:#64748b">MILESTONE 3 · 20%</div>
          <div style="font-size:22px;font-weight:900;margin:4px 0">₹${fin.toLocaleString('en-IN')}</div>
          <div style="font-size:12px;color:#475569">Final Live Launch &amp; Handover</div>
        </div>
      </div>
    </div>

    <div class="card">
      <div id="obDone" style="display:${submitted ? 'block' : 'none'};background:#ecfdf5;border:1px solid #6ee7b7;padding:12px 16px;border-radius:10px;color:#065f46;font-weight:700;margin-bottom:14px">
        ✔ Onboarding details submitted! Our team will start Milestone 1 shortly.
      </div>
      <h2 style="margin:0 0 12px;font-size:16.5px">📂 Share Your Brand Assets &amp; Project Requirements</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:12px">
        <div><label>Your Name *</label><input id="ob_name" value="${esc(ob.clientName || '')}" placeholder="e.g. Rajesh Sharma" /></div>
        <div><label>Domain &amp; Hosting Status</label>
          <select id="ob_domain">
            <option value="Have Domain & Hosting" ${ob.domainStatus === 'Have Domain & Hosting' ? 'selected' : ''}>Already have Domain &amp; Hosting</option>
            <option value="Have Domain Only" ${ob.domainStatus === 'Have Domain Only' ? 'selected' : ''}>Have Domain only (need Hosting)</option>
            <option value="Need Both" ${ob.domainStatus === 'Need Both' ? 'selected' : ''}>Need new Domain + Hosting</option>
          </select>
        </div>
        <div><label>Preferred Brand Colors</label><input id="ob_colors" value="${esc(ob.brandColors || '')}" placeholder="e.g. Royal Blue & White" /></div>
        <div><label>Logo URL (Drive / Dropbox / Site)</label><input id="ob_logo" value="${esc(ob.logoUrl || '')}" placeholder="https://drive.google.com/..." /></div>
      </div>
      <div style="margin-top:12px"><label>Content / Photos / Drive Folder Link</label><input id="ob_assets" value="${esc(ob.assetsLink || '')}" placeholder="https://drive.google.com/drive/folders/..." /></div>
      <div style="margin-top:12px"><label>Special Goals or Reference Websites</label><textarea id="ob_goals" rows="3" placeholder="Share 1-2 websites you like or key goals...">${esc(ob.goalsNote || '')}</textarea></div>
      <div style="margin-top:16px" class="no-print">
        <button type="button" id="obSubmitBtn" class="btn" onclick="submitOb()">✔ Submit Onboarding Details</button>
        <span id="obMsg" style="margin-left:10px;font-size:13px;font-weight:600;color:#059669"></span>
      </div>
    </div>
    <div style="text-align:center;font-size:12px;color:#64748b">${esc(agency)} · Powered by ${esc(host)}</div>
  </main>

  <script>
    async function submitOb() {
      const clientName = document.getElementById('ob_name').value.trim();
      if (!clientName) return alert('Please enter your name.');
      const btn = document.getElementById('obSubmitBtn');
      btn.disabled = true; btn.textContent = 'Saving...';
      try {
        const res = await fetch('/api/client/' + encodeURIComponent(${JSON.stringify(record?.id || '')}) + '/submit' + location.search, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            clientName,
            domainStatus: document.getElementById('ob_domain').value,
            brandColors: document.getElementById('ob_colors').value.trim(),
            logoUrl: document.getElementById('ob_logo').value.trim(),
            assetsLink: document.getElementById('ob_assets').value.trim(),
            goalsNote: document.getElementById('ob_goals').value.trim()
          })
        });
        const d = await res.json();
        if (!res.ok || !d.ok) throw new Error(d.error || 'Submit failed');
        document.getElementById('obDone').style.display = 'block';
        document.getElementById('obMsg').textContent = 'Saved!';
      } catch (e) {
        alert(e.message);
      } finally {
        btn.disabled = false; btn.textContent = '✔ Submit Onboarding Details';
      }
    }
  </script>
</body>
</html>`;
}

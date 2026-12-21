// lib/proposal.js – Interactive Client Proposals with UPI Links & Acceptance Tracking
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const PROPOSALS_FILE = path.join(DATA_DIR, 'proposals.json');

const proposalStore = new Map();

try {
  if (fs.existsSync(PROPOSALS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(PROPOSALS_FILE, 'utf8'));
    if (Array.isArray(raw)) {
      for (const rec of raw) {
        if (rec?.id) proposalStore.set(rec.id, rec);
      }
    }
  }
} catch {}

async function persistProposals() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    const list = Array.from(proposalStore.values()).slice(-500);
    await fs.promises.writeFile(PROPOSALS_FILE, JSON.stringify(list, null, 2));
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

function buildPackages(lead = {}) {
  const biz = lead.name || 'Your Business';
  const cat = (lead.category || 'business').toLowerCase();
  const hasWeb = Boolean(lead.website);
  return [
    {
      id: 'starter',
      name: hasWeb ? 'Speed & Conversion Revamp' : 'Modern Business Launch Website',
      priceInr: 12999,
      delivery: '5–7 Days',
      badge: 'Essential',
      features: [
        `Custom mobile-first website tailored for ${biz}`,
        'WhatsApp Click-to-Chat & Lead Capture Form',
        'SSL Security + Fast Core Web Vitals Setup',
        'On-page Local SEO & Google Maps Embed'
      ]
    },
    {
      id: 'growth',
      name: `Complete ${cat.slice(0, 18)} Growth Suite`,
      priceInr: 24999,
      delivery: '7–10 Days',
      badge: 'Recommended',
      features: [
        'Everything in Starter Package + Multi-page CMS',
        'Google Business Profile (Maps) Optimization & Citations',
        'High-Converting Booking / Enquiry Funnel',
        '30 Days Priority Support & Analytics Dashboard'
      ]
    },
    {
      id: 'scale',
      name: 'Brand Domination & Monthly Marketing',
      priceInr: 44999,
      delivery: '14 Days + 1 Mo Retainer',
      badge: 'Full Scale',
      features: [
        'Everything in Growth Suite + Custom UI/UX & Copywriting',
        '12 Branded Social Media Creatives + Meta Ad Ready Kit',
        'Technical SEO Schema, Blog Setup & Competitor Tracking',
        'Dedicated Account Manager & Bi-weekly Growth Calls'
      ]
    }
  ];
}

export function createProposalRecord(lead, profile = {}, ownerUserId = null) {
  const id = crypto.randomBytes(4).toString('hex');
  const packages = buildPackages(lead);
  const record = {
    id,
    lead: lead || {},
    profile: profile || {},
    ownerUserId: ownerUserId || null,
    packages,
    status: 'sent',
    acceptedAt: null,
    acceptedPackage: null,
    clientName: '',
    clientNote: '',
    createdAt: new Date().toISOString()
  };
  proposalStore.set(id, record);
  persistProposals();

  const compact = {
    id,
    lead: {
      name: lead?.name || '',
      category: lead?.category || '',
      address: lead?.address || '',
      website: lead?.website || '',
      phones: (lead?.phones || []).slice(0, 2),
      emails: (lead?.emails || []).slice(0, 2),
      opportunities: (lead?.opportunities || []).slice(0, 6)
    },
    profile: {
      name: profile?.name || '',
      title: profile?.title || '',
      email: profile?.email || '',
      phone: profile?.phone || '',
      agencyName: profile?.agencyName || '',
      agencyLogo: profile?.agencyLogo || '',
      brandColor: profile?.brandColor || '#2563eb',
      agencyFooter: profile?.agencyFooter || '',
      upiId: profile?.upiId || ''
    }
  };
  const encoded = Buffer.from(JSON.stringify(compact)).toString('base64url');
  return {
    id,
    url: `/proposal/${id}?data=${encoded}`,
    shortUrl: `/proposal/${id}`,
    record
  };
}

export function getProposalRecord(id) {
  return proposalStore.get(id) || null;
}

export function acceptProposalRecord(id, { packageId = 'growth', clientName = '', clientNote = '' } = {}, fallbackRecord = null) {
  let rec = proposalStore.get(id) || fallbackRecord;
  if (!rec) return null;
  if (!rec.packages || !rec.packages.length) {
    rec.packages = buildPackages(rec.lead);
  }
  const pkg = rec.packages.find((p) => p.id === packageId) || rec.packages[1] || rec.packages[0];
  rec = {
    ...rec,
    id,
    status: 'accepted',
    acceptedAt: new Date().toISOString(),
    acceptedPackage: pkg,
    clientName: String(clientName || '').trim(),
    clientNote: String(clientNote || '').trim()
  };
  proposalStore.set(id, rec);
  persistProposals();
  return rec;
}

export function renderProposalHTML(record, host = 'localhost:3777') {
  const lead = record?.lead || {};
  const profile = record?.profile || {};
  const packages = record?.packages?.length ? record.packages : buildPackages(lead);
  const brand = /^#[0-9a-fA-F]{3,8}$/.test(profile.brandColor || '') ? profile.brandColor : '#2563eb';
  const agency = profile.agencyName || profile.name || 'Digital Growth Studio';
  const waDigits = String(profile.phone || '').replace(/\D/g, '');
  const waLink = waDigits
    ? `https://wa.me/${waDigits.length === 10 ? '91' + waDigits : waDigits}?text=${encodeURIComponent(`Hi ${profile.name || agency}, I reviewed the proposal for ${lead.name || 'our business'} and would like to proceed!`)}`
    : '';
  const upiId = String(profile.upiId || '').trim();
  const opps = Array.isArray(lead.opportunities) && lead.opportunities.length
    ? lead.opportunities
    : ['Modern Mobile-First UI Upgrade', 'Faster Page Load & Conversion Optimization', 'Stronger Local Search Visibility'];
  const isAccepted = record?.status === 'accepted';
  const defaultPkg = record?.acceptedPackage || packages[1] || packages[0];

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Proposal for ${esc(lead.name || 'Client')} — ${esc(agency)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root { --brand: ${brand}; --txt: #0f172a; --muted: #64748b; --bd: #e2e8f0; --bg: #f8fafc; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: 'Inter', system-ui, sans-serif; background: var(--bg); color: var(--txt); line-height: 1.6; }
    .hero { background: linear-gradient(135deg, #0d1017 0%, #1e293b 100%); color: #fff; padding: 42px 20px; border-bottom: 4px solid var(--brand); }
    .wrap { max-width: 980px; margin: 0 auto; }
    .card { background: #fff; border: 1px solid var(--bd); border-radius: 16px; padding: 24px; margin-bottom: 20px; box-shadow: 0 4px 16px rgba(15,23,42,0.04); }
    .pkg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
    .pkg { border: 2px solid var(--bd); border-radius: 14px; padding: 20px; cursor: pointer; transition: all .15s; position: relative; background: #fff; }
    .pkg:hover { border-color: #93c5fd; }
    .pkg.selected { border-color: var(--brand); background: #f8faff; box-shadow: 0 10px 26px rgba(37,99,235,0.12); }
    .pkg-badge { position: absolute; top: -11px; right: 14px; background: var(--brand); color: #fff; font-size: 10.5px; font-weight: 800; padding: 3px 10px; border-radius: 99px; text-transform: uppercase; }
    .price { font-size: 28px; font-weight: 900; color: var(--txt); margin: 8px 0; }
    .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 11px 20px; border-radius: 10px; font-weight: 700; font-size: 14px; border: none; cursor: pointer; text-decoration: none; }
    .btn-brand { background: var(--brand); color: #fff; }
    .btn-wa { background: #059669; color: #fff; }
    .btn-sec { background: #f1f5f9; color: var(--txt); border: 1px solid var(--bd); }
    input, textarea { width: 100%; padding: 10px 12px; border: 1px solid #cbd5e1; border-radius: 9px; font-family: inherit; font-size: 13.5px; }
    @media print { .no-print { display: none !important; } }
  </style>
</head>
<body>
  <header class="hero">
    <div class="wrap" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px">
      <div>
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px">
          ${profile.agencyLogo ? `<img src="${esc(profile.agencyLogo)}" alt="${esc(agency)}" style="height:34px;border-radius:6px;background:#fff;padding:2px" />` : ''}
          <span style="font-size:13px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:#93c5fd">${esc(agency)}</span>
        </div>
        <h1 style="margin:0;font-size:clamp(24px,4vw,34px);font-weight:900">Growth Proposal for ${esc(lead.name || 'Your Business')}</h1>
        <div style="font-size:13.5px;color:#cbd5e1;margin-top:6px">
          ${lead.category ? esc(lead.category) + ' &bull; ' : ''}${lead.address ? esc(lead.address) : ''}${lead.website ? ` &bull; ${esc(lead.website)}` : ''}
        </div>
      </div>
      <button type="button" class="btn btn-sec no-print" onclick="window.print()">🖨 Save / Print PDF</button>
    </div>
  </header>

  <main class="wrap" style="padding:26px 20px 56px">
    <div id="acceptedBanner" class="card" style="display:${isAccepted ? 'block' : 'none'};background:#ecfdf5;border-color:#6ee7b7">
      <div style="font-size:16px;font-weight:800;color:#065f46">🎉 Proposal Accepted!</div>
      <div style="font-size:13.5px;color:#047857;margin-top:4px" id="acceptedDetails">
        Package: <b>${esc(defaultPkg.name)} (₹${Number(defaultPkg.priceInr).toLocaleString('en-IN')})</b>
        ${record?.clientName ? ` &bull; Approved by <b>${esc(record.clientName)}</b>` : ''}
      </div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 10px;font-size:17px">🔍 Key Growth Opportunities Identified</h2>
      <ul style="margin:0;padding-left:20px;color:#334155;font-size:14px;line-height:1.8">
        ${opps.map((o) => `<li>${esc(o)}</li>`).join('')}
      </ul>
    </div>

    <div class="card">
      <h2 style="margin:0 0 4px;font-size:18px">📦 Select Your Recommended Package</h2>
      <p style="margin:0 0 18px;font-size:13px;color:var(--muted)">Click any package below to update your approval &amp; instant UPI checkout amount.</p>
      <div class="pkg-grid" id="pkgGrid">
        ${packages.map((p) => `
          <div class="pkg ${p.id === defaultPkg.id ? 'selected' : ''}" data-pkg-id="${esc(p.id)}" data-pkg-price="${p.priceInr}" data-pkg-name="${esc(p.name)}" onclick="selectPkg(this)">
            <span class="pkg-badge">${esc(p.badge)}</span>
            <div style="font-weight:800;font-size:15.5px;margin-top:4px">${esc(p.name)}</div>
            <div class="price">₹${Number(p.priceInr).toLocaleString('en-IN')}</div>
            <div style="font-size:12px;color:#059669;font-weight:700;margin-bottom:10px">⏱ Delivery: ${esc(p.delivery)}</div>
            <ul style="margin:0;padding-left:18px;font-size:12.5px;color:#475569;line-height:1.7">
              ${p.features.map((f) => `<li>${esc(f)}</li>`).join('')}
            </ul>
          </div>`).join('')}
      </div>
    </div>

    <div class="card" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:22px">
      <div>
        <h3 style="margin:0 0 10px;font-size:16px">✅ Approve &amp; Kick Off Project</h3>
        <div style="display:flex;flex-direction:column;gap:10px">
          <input id="c_name" placeholder="Your Full Name (e.g. Rajesh Sharma)" value="${esc(record?.clientName || '')}" />
          <textarea id="c_note" rows="2" placeholder="Optional note or preferred kickoff date...">${esc(record?.clientNote || '')}</textarea>
          <div style="display:flex;gap:10px;flex-wrap:wrap" class="no-print">
            <button type="button" id="acceptBtn" class="btn btn-brand" onclick="acceptProposal()">✔ Accept Selected Proposal</button>
            ${waLink ? `<a href="${esc(waLink)}" target="_blank" class="btn btn-wa">💬 Discuss on WhatsApp</a>` : ''}
          </div>
          <div id="acceptMsg" style="font-size:12.5px;font-weight:600;color:#059669"></div>
        </div>
      </div>

      <div style="background:#f8fafc;border:1px solid var(--bd);border-radius:12px;padding:18px">
        <h3 style="margin:0 0 8px;font-size:15.5px">💳 Quick Advance / UPI Booking</h3>
        <div style="font-size:13px;color:#475569;margin-bottom:12px">
          Selected Package: <b id="selPkgName">${esc(defaultPkg.name)}</b> (<b id="selPkgPrice">₹${Number(defaultPkg.priceInr).toLocaleString('en-IN')}</b>)<br>
          50% booking advance: <b id="selAdvance">₹${Math.round(defaultPkg.priceInr * 0.5).toLocaleString('en-IN')}</b>
        </div>
        ${upiId ? `
          <div style="background:#fff;border:1px dashed #94a3b8;padding:10px 12px;border-radius:8px;font-size:13px;margin-bottom:10px">
            <b>UPI ID:</b> <code id="upiCode">${esc(upiId)}</code>
            <button type="button" onclick="navigator.clipboard?.writeText('${esc(upiId)}');this.textContent='Copied ✔'" style="float:right;font-size:11px;padding:2px 8px;cursor:pointer">Copy</button>
          </div>
          <a id="upiPayBtn" class="btn btn-wa no-print" style="width:100%" href="upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(agency)}&am=${Math.round(defaultPkg.priceInr * 0.5)}&cu=INR&tn=${encodeURIComponent('Booking Advance - ' + (lead.name || 'Project'))}">
            ⚡ Pay Booking Advance via UPI App
          </a>` : `
          <div style="font-size:12.5px;color:var(--muted)">
            Prepared by <b>${esc(profile.name || agency)}</b>${profile.phone ? ` &bull; ${esc(profile.phone)}` : ''}${profile.email ? ` &bull; ${esc(profile.email)}` : ''}
          </div>`}
      </div>
    </div>

    <div style="text-align:center;font-size:12px;color:var(--muted);margin-top:16px">
      ${esc(profile.agencyFooter || `${agency} • Hosted on ${host}`)}
    </div>
  </main>

  <script>
    let chosenPkgId = ${JSON.stringify(defaultPkg.id)};
    const upiId = ${JSON.stringify(upiId)};
    const agencyName = ${JSON.stringify(agency)};
    const bizName = ${JSON.stringify(lead.name || 'Project')};
    const proposalId = ${JSON.stringify(record?.id || '')};

    function selectPkg(el) {
      document.querySelectorAll('.pkg').forEach((c) => c.classList.remove('selected'));
      el.classList.add('selected');
      chosenPkgId = el.dataset.pkgId;
      const price = Number(el.dataset.pkgPrice) || 12999;
      const adv = Math.round(price * 0.5);
      document.getElementById('selPkgName').textContent = el.dataset.pkgName;
      document.getElementById('selPkgPrice').textContent = '₹' + price.toLocaleString('en-IN');
      document.getElementById('selAdvance').textContent = '₹' + adv.toLocaleString('en-IN');
      const upiBtn = document.getElementById('upiPayBtn');
      if (upiBtn && upiId) {
        upiBtn.href = 'upi://pay?pa=' + encodeURIComponent(upiId) + '&pn=' + encodeURIComponent(agencyName) + '&am=' + adv + '&cu=INR&tn=' + encodeURIComponent('Booking Advance - ' + bizName);
      }
    }

    async function acceptProposal() {
      const btn = document.getElementById('acceptBtn');
      const clientName = document.getElementById('c_name').value.trim();
      const clientNote = document.getElementById('c_note').value.trim();
      if (!clientName) {
        alert('Please enter your full name to approve the proposal.');
        return;
      }
      btn.disabled = true;
      btn.textContent = 'Confirming...';
      try {
        const res = await fetch('/api/proposal/' + encodeURIComponent(proposalId) + '/accept' + location.search, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ packageId: chosenPkgId, clientName, clientNote })
        });
        const d = await res.json();
        if (!res.ok || !d.ok) throw new Error(d.error || 'Failed to accept');
        const pkg = d.record?.acceptedPackage || {};
        document.getElementById('acceptedBanner').style.display = 'block';
        const portalHtml = d.portalUrl ? ' &nbsp;<a href="' + d.portalUrl + '" style="display:inline-block;margin-left:8px;padding:4px 10px;background:#059669;color:#fff;border-radius:7px;text-decoration:none;font-weight:700">🚀 Open Onboarding Portal →</a>' : '';
        document.getElementById('acceptedDetails').innerHTML = 'Package: <b>' + (pkg.name || chosenPkgId) + ' (₹' + Number(pkg.priceInr || 0).toLocaleString('en-IN') + ')</b> &bull; Approved by <b>' + clientName.replace(/</g, '&lt;') + '</b>' + portalHtml;
        document.getElementById('acceptMsg').textContent = '✔ Thank you! Your approval has been recorded.';
        btn.textContent = '✔ Proposal Accepted';
      } catch (e) {
        document.getElementById('acceptMsg').textContent = 'Error: ' + e.message;
        btn.disabled = false;
        btn.textContent = '✔ Accept Selected Proposal';
      }
    }
  </script>
</body>
</html>`;
}

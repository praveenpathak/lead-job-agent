// lib/audit.js – Generates high-converting, mobile-responsive Client Technical Audit Landing Pages
import crypto from 'node:crypto';
import tls from 'node:tls';
import { promises as dns } from 'node:dns';

const auditStore = new Map();

function esc(s) {
  return String(s || '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

function normalizeUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function checkSslCert(hostname) {
  if (!hostname) return Promise.resolve({ ok: false, error: 'Missing hostname' });
  return new Promise((resolve) => {
    let settled = false;
    const done = (res) => {
      if (settled) return;
      settled = true;
      resolve(res);
    };
    let sock = null;
    const timer = setTimeout(() => {
      try { sock?.destroy(); } catch {}
      done({ ok: false, error: 'SSL timeout' });
    }, 4500);
    if (timer.unref) timer.unref();

    try {
      sock = tls.connect({ host: hostname, port: 443, servername: hostname, rejectUnauthorized: false, timeout: 4000 }, () => {
        clearTimeout(timer);
        try {
          const cert = sock.getPeerCertificate();
          const authorized = sock.authorized;
          sock.destroy();
          if (!cert || !cert.valid_to) {
            return done({ ok: false, error: 'No certificate returned' });
          }
          const validToDate = new Date(cert.valid_to);
          const daysLeft = Math.round((validToDate.getTime() - Date.now()) / 86400000);
          const issuer = cert.issuer?.O || cert.issuer?.CN || 'SSL Authority';
          done({ ok: true, validTo: validToDate.toISOString().slice(0, 10), daysLeft, issuer, authorized });
        } catch (err) {
          try { sock?.destroy(); } catch {}
          done({ ok: false, error: err.message });
        }
      });
      sock.on('error', (err) => {
        clearTimeout(timer);
        try { sock?.destroy(); } catch {}
        done({ ok: false, error: err.message });
      });
      sock.on('timeout', () => {
        clearTimeout(timer);
        try { sock?.destroy(); } catch {}
        done({ ok: false, error: 'SSL socket timeout' });
      });
    } catch (err) {
      clearTimeout(timer);
      done({ ok: false, error: err.message });
    }
  });
}

async function checkDnsAndMail(hostname) {
  if (!hostname) return { ok: false, emailHost: 'Unknown', dnsHost: 'Unknown' };
  const cleanHost = hostname.replace(/^www\./i, '');
  const [mxRes, nsRes] = await Promise.allSettled([
    dns.resolveMx(cleanHost),
    dns.resolveNs(cleanHost)
  ]);

  let emailHost = 'None / Missing MX';
  if (mxRes.status === 'fulfilled' && mxRes.value.length) {
    const mxStr = mxRes.value.map((m) => String(m.exchange || '').toLowerCase()).join(' ');
    if (/google|gmail|googlemail|aspmx/.test(mxStr)) emailHost = 'Google Workspace';
    else if (/outlook|protection\.outlook|office365/.test(mxStr)) emailHost = 'Microsoft 365';
    else if (/zoho/.test(mxStr)) emailHost = 'Zoho Mail';
    else if (/secureserver/.test(mxStr)) emailHost = 'GoDaddy Mail';
    else emailHost = mxRes.value[0].exchange || 'Custom Mail Server';
  }

  let dnsHost = 'Standard DNS';
  if (nsRes.status === 'fulfilled' && nsRes.value.length) {
    const nsStr = nsRes.value.map((n) => String(n || '').toLowerCase()).join(' ');
    if (/cloudflare/.test(nsStr)) dnsHost = 'Cloudflare CDN';
    else if (/domaincontrol|godaddy/.test(nsStr)) dnsHost = 'GoDaddy DNS';
    else if (/hostinger|dns-parking/.test(nsStr)) dnsHost = 'Hostinger';
    else if (/awsdns/.test(nsStr)) dnsHost = 'AWS Route53';
    else if (/registrar-servers|namecheap/.test(nsStr)) dnsHost = 'Namecheap';
    else if (/bluehost/.test(nsStr)) dnsHost = 'Bluehost';
    else dnsHost = nsRes.value[0];
  }

  return { ok: true, emailHost, dnsHost };
}

async function checkTtfb(url) {
  const start = Date.now();
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'follow', signal: AbortSignal.timeout(5000) });
    const ms = Date.now() - start;
    return { ok: r.ok, status: r.status, ms, server: r.headers.get('server') || '' };
  } catch (err) {
    return { ok: false, status: 0, ms: Date.now() - start, error: err.message };
  }
}

export async function fetchPageSpeed(url, apiKey = '') {
  try {
    const key = (apiKey || process.env.PAGESPEED_API_KEY || '').trim();
    const qs = new URLSearchParams({ url, strategy: 'mobile' });
    ['performance', 'seo', 'accessibility', 'best-practices'].forEach((c) => qs.append('category', c));
    if (key) qs.set('key', key);

    const r = await fetch(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${qs.toString()}`, {
      signal: AbortSignal.timeout(15000)
    });
    if (!r.ok) {
      return { ok: false, error: `PageSpeed HTTP ${r.status}` };
    }
    const data = await r.json();
    const cats = data?.lighthouseResult?.categories || {};
    const audits = data?.lighthouseResult?.audits || {};
    const pct = (c) => (typeof c?.score === 'number' ? Math.round(c.score * 100) : null);
    return {
      ok: true,
      performance: pct(cats.performance),
      seo: pct(cats.seo),
      accessibility: pct(cats.accessibility),
      bestPractices: pct(cats['best-practices']),
      lcp: audits['largest-contentful-paint']?.displayValue || '',
      fcp: audits['first-contentful-paint']?.displayValue || '',
      cls: audits['cumulative-layout-shift']?.displayValue || '',
      speedIndex: audits['speed-index']?.displayValue || ''
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

export async function runLiveTechAudit(websiteUrl, { includePageSpeed = true, apiKey = '' } = {}) {
  const norm = normalizeUrl(websiteUrl);
  if (!norm) return null;
  let hostname = '';
  try {
    hostname = new URL(norm).hostname;
  } catch {
    return null;
  }

  const [ssl, dnsInfo, ttfb, pagespeed] = await Promise.all([
    checkSslCert(hostname),
    checkDnsAndMail(hostname),
    checkTtfb(norm),
    includePageSpeed ? fetchPageSpeed(norm, apiKey) : Promise.resolve(null)
  ]);

  return {
    url: norm,
    hostname,
    checkedAt: new Date().toISOString(),
    ssl,
    dns: dnsInfo,
    ttfb,
    pagespeed
  };
}

export function createAuditRecord(lead, profile = {}, techAudit = null) {
  const hash = crypto.createHash('md5').update(`${lead.name || ''}_${lead.address || ''}_${lead.website || ''}_${Date.now()}`).digest('hex').slice(0, 10);
  const record = {
    id: hash,
    lead,
    profile,
    techAudit,
    createdAt: new Date().toISOString()
  };
  auditStore.set(hash, record);
  return { id: hash, url: '/audit/' + hash };
}

export function updateAuditRecord(id, patch = {}) {
  const existing = auditStore.get(id);
  if (!existing) return null;
  const updated = { ...existing, ...patch };
  auditStore.set(id, updated);
  return updated;
}

export function getAuditRecord(id) {
  return auditStore.get(id);
}

export function calculateHealthScore(lead, techAudit = null) {
  let score = 100;
  const isNoWeb = lead.platform === 'No Website' || !lead.website;
  if (isNoWeb) return 32;

  const ops = lead.opportunities || [];
  const opsText = ops.join(' ').toLowerCase();

  if (lead.reachable === false) score -= 45;
  if (/no ssl|https/i.test(opsText)) score -= 20;
  if (/slow|heavy/i.test(opsText)) score -= 18;
  if (/missing seo|missing h1/i.test(opsText)) score -= 15;
  if (/no opengraph|smo/i.test(opsText)) score -= 12;
  if (/not mobile responsive/i.test(opsText)) score -= 25;
  if (/outdated/i.test(opsText)) score -= 15;
  if (!lead.socials?.instagram && !lead.socials?.facebook) score -= 10;

  let baseScore = Math.max(28, Math.min(88, score));
  if (techAudit?.pagespeed?.ok && typeof techAudit.pagespeed.performance === 'number') {
    baseScore = Math.round((baseScore + techAudit.pagespeed.performance) / 2);
  }
  if (techAudit?.ssl?.ok && techAudit.ssl.daysLeft <= 15) {
    baseScore = Math.max(20, baseScore - 10);
  }
  return Math.max(15, Math.min(98, baseScore));
}

export function renderAuditHTML(lead, profile = {}, host = 'localhost:3777', techAudit = null) {
  const score = calculateHealthScore(lead, techAudit);
  const isNoWeb = lead.platform === 'No Website' || !lead.website;
  const niche = lead.category ? lead.category.replace(/_/g, ' ') : 'Business';
  const consultantName = profile.name || 'Digital Growth Specialist';
  const consultantPhone = profile.phone || '';
  const consultantEmail = profile.email || '';
  const consultantExp = profile.years ? `${profile.years}+ Yrs Exp` : 'Professional';
  const consultantTitle = profile.title || `Senior Web & Growth Specialist (${consultantExp})`;
  const waDigits = consultantPhone ? consultantPhone.replace(/\D/g, '') : '';
  const brandName = String(profile.agencyName || '').trim() || consultantName;
  const brandLogo = /^https?:\/\//i.test(String(profile.agencyLogo || '').trim()) ? String(profile.agencyLogo).trim() : '';
  const brandColor = /^#[0-9a-f]{3,8}$/i.test(String(profile.brandColor || '').trim()) ? String(profile.brandColor).trim() : '#4f46e5';
  const brandFooter = String(profile.agencyFooter || '').trim();

  const waLeadMsg = encodeURIComponent(`Hi ${consultantName}, I just reviewed the digital audit report for "${lead.name}". I'd like to discuss fixing these issues and growing our customer inquiries.`);
  const waCtaUrl = `https://wa.me/${waDigits}?text=${waLeadMsg}`;

  const ops = lead.opportunities || [];
  const opsText = ops.join(' ').toLowerCase();

  const checks = [
    {
      title: 'Mobile Usability & Fast Loading',
      status: isNoWeb ? 'fail' : (/slow|heavy|not mobile/i.test(opsText) ? 'warn' : 'pass'),
      detail: isNoWeb
        ? 'No mobile website detected. Over 82% of local searchers use mobile phones to find services.'
        : (/slow/i.test(opsText) ? 'Page loads slowly on mobile devices, causing high visitor drop-off rates.' : 'Basic mobile layout accessible.')
    },
    {
      title: 'Google Search & Local SEO Visibility',
      status: isNoWeb || /missing seo|missing h1|meta/i.test(opsText) ? 'fail' : 'warn',
      detail: isNoWeb
        ? 'Business is missing On-Page SEO and Google rich local search schema.'
        : 'Missing critical H1 or meta description tags needed to rank on Page 1 of Google.'
    },
    {
      title: 'Google Maps & Local Customer Inquiries',
      status: (lead.phones || []).length ? 'pass' : 'warn',
      detail: (lead.phones || []).length
        ? `Reachable phone detected (${(lead.phones || [])[0]}), but needs 1-click WhatsApp booking button.`
        : 'No direct phone or instant inquiry channel configured for prospective clients.'
    },
    {
      title: 'Social Media & Social Sharing (SMO)',
      status: lead.socials?.instagram || lead.socials?.facebook ? 'pass' : 'fail',
      detail: lead.socials?.instagram || lead.socials?.facebook
        ? 'Active social media presence detected. High potential for daily post & festival creative campaigns.'
        : 'Missing linked social media profiles or OpenGraph sharing preview tags.'
    },
    {
      title: 'Marketing Collaterals & Promotional Creatives',
      status: 'warn',
      detail: 'Needs modern marketing flyers, pamphlets, table standees, and daily branded festival posts to retain regular customers.'
    },
    {
      title: 'SSL Security & Trust Badge',
      status: isNoWeb ? 'fail' : (/no ssl|http:/i.test(opsText) ? 'fail' : 'pass'),
      detail: isNoWeb
        ? 'No official secure online presence.'
        : (/no ssl/i.test(opsText) ? 'Insecure HTTP connection. Browsers mark the site as "Not Secure".' : 'Valid SSL encryption active.')
    }
  ];

  let scoreColor = '#dc2626';
  let scoreLabel = 'Critical Attention Needed';
  let scoreBg = '#fef2f2';
  if (score >= 70) {
    scoreColor = '#059669';
    scoreLabel = 'Good Foundation — Growth Tweaks Ready';
    scoreBg = '#ecfdf5';
  } else if (score >= 50) {
    scoreColor = '#d97706';
    scoreLabel = 'Average — Missing Key Growth Elements';
    scoreBg = '#fffbeb';
  }

  const ps = techAudit?.pagespeed;
  const ssl = techAudit?.ssl;
  const dnsInfo = techAudit?.dns;
  const ttfb = techAudit?.ttfb;
  const tileCol = (v) => (v >= 85 ? '#059669' : (v >= 50 ? '#d97706' : '#dc2626'));
  const livePsHtml = !isNoWeb ? (ps && ps.ok ? `
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:18px 20px;margin-top:20px;box-shadow:0 4px 14px rgba(15,23,42,0.04)">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:12px">
        <b style="font-size:15px">⚡ Live Google PageSpeed Insights (Mobile)</b>
        <span style="font-size:11.5px;color:#64748b">Verified Live Telemetry</span>
      </div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px">
        ${[
          ['Performance', ps.performance],
          ['SEO Score', ps.seo],
          ['Accessibility', ps.accessibility],
          ['Best Practices', ps.bestPractices]
        ].map(([lbl, val]) => `<div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:12px;text-align:center">
          <div style="font-size:26px;font-weight:800;color:${tileCol(val ?? 0)}">${val ?? '—'}<span style="font-size:12px;color:#64748b">/100</span></div>
          <div style="font-size:12px;font-weight:600;color:#334155;margin-top:2px">${lbl}</div>
        </div>`).join('')}
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px;margin-top:12px;font-size:11.5px">
        ${ps.lcp ? `<span style="background:#f1f5f9;padding:4px 10px;border-radius:99px"><b>LCP:</b> ${esc(ps.lcp)}</span>` : ''}
        ${ps.fcp ? `<span style="background:#f1f5f9;padding:4px 10px;border-radius:99px"><b>FCP:</b> ${esc(ps.fcp)}</span>` : ''}
        ${ps.cls ? `<span style="background:#f1f5f9;padding:4px 10px;border-radius:99px"><b>CLS:</b> ${esc(ps.cls)}</span>` : ''}
        ${ps.speedIndex ? `<span style="background:#f1f5f9;padding:4px 10px;border-radius:99px"><b>Speed Index:</b> ${esc(ps.speedIndex)}</span>` : ''}
      </div>
    </div>` : `
    <div id="livePsBox" style="background:#ffffff;border:1px dashed #c7d2fe;border-radius:16px;padding:16px 20px;margin-top:20px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div>
        <b style="font-size:14px;color:#1e293b">⚡ Live Google PageSpeed Insights (Mobile)</b>
        <div style="font-size:12px;color:#64748b;margin-top:2px">Fetch real-time Core Web Vitals, LCP &amp; mobile performance score directly from Google.</div>
      </div>
      <button type="button" id="btnFetchLivePs" onclick="fetchLivePsAudit()" style="background:#4f46e5;color:#fff;border:none;padding:9px 16px;border-radius:10px;font-weight:700;font-size:12.5px;cursor:pointer">⚡ Fetch Live Google PageSpeed Score</button>
    </div>`) : '';

  const liveDiagHtml = (ssl || dnsInfo || ttfb) ? `
    <div style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:18px 20px;margin-top:16px;box-shadow:0 4px 14px rgba(15,23,42,0.04)">
      <div style="font-size:15px;font-weight:700;margin-bottom:10px">🔒 Live SSL, DNS &amp; Server Diagnostics</div>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:10px;font-size:12.5px">
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
          <div style="font-size:11px;color:#64748b;font-weight:600">SSL Certificate</div>
          <div style="font-weight:700;margin-top:2px;color:${ssl?.ok && ssl.daysLeft > 15 ? '#059669' : '#dc2626'}">${ssl?.ok ? `Valid (${ssl.daysLeft} days left)` : (ssl?.error || 'Not Checked')}</div>
          ${ssl?.issuer ? `<div style="font-size:11px;color:#64748b">Issuer: ${esc(ssl.issuer)}</div>` : ''}
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
          <div style="font-size:11px;color:#64748b;font-weight:600">Email Infrastructure</div>
          <div style="font-weight:700;margin-top:2px;color:#0f172a">${esc(dnsInfo?.emailHost || 'Unknown')}</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
          <div style="font-size:11px;color:#64748b;font-weight:600">DNS / CDN Provider</div>
          <div style="font-weight:700;margin-top:2px;color:#0f172a">${esc(dnsInfo?.dnsHost || 'Standard DNS')}</div>
        </div>
        <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;padding:10px 12px">
          <div style="font-size:11px;color:#64748b;font-weight:600">Server TTFB Response</div>
          <div style="font-weight:700;margin-top:2px;color:${ttfb?.ms && ttfb.ms < 1200 ? '#059669' : '#d97706'}">${ttfb ? `${ttfb.ms} ms${ttfb.status ? ' (HTTP ' + ttfb.status + ')' : ''}` : '—'}</div>
          ${ttfb?.server ? `<div style="font-size:11px;color:#64748b">Server: ${esc(ttfb.server)}</div>` : ''}
        </div>
      </div>
    </div>` : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Digital Presence Audit: ${esc(lead.name)}</title>
  <meta name="description" content="Complimentary digital presence and website technical audit prepared for ${esc(lead.name)}">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    :root {
      --primary: ${brandColor};
      --primary-dark: ${brandColor};
      --bg: #f8fafc;
      --card: #ffffff;
      --text: #0f172a;
      --muted: #64748b;
      --border: #e2e8f0;
      --green: #059669;
      --red: #dc2626;
      --amber: #d97706;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.55;
      padding-bottom: 90px;
    }
    .top-bar {
      background: #0f172a;
      color: #94a3b8;
      font-size: 11.5px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: .08em;
      padding: 10px 20px;
      text-align: center;
    }
    .top-bar span { color: #38bdf8; }
    .container {
      max-width: 860px;
      margin: 0 auto;
      padding: 24px 18px;
    }
    .header-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 26px;
      box-shadow: 0 4px 20px rgba(0,0,0,0.04);
      margin-bottom: 22px;
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      justify-content: space-between;
      align-items: center;
    }
    .client-title {
      font-size: 24px;
      font-weight: 800;
      color: var(--text);
      letter-spacing: -0.02em;
    }
    .client-sub {
      color: var(--muted);
      font-size: 13.5px;
      margin-top: 4px;
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      align-items: center;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 10px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
    }
    .badge-niche { background: #e0e7ff; color: #4338ca; }
    .badge-loc { background: #f1f5f9; color: #475569; }
    
    .score-box {
      background: ${scoreBg};
      border: 2px solid ${scoreColor}33;
      border-radius: 14px;
      padding: 16px 22px;
      text-align: center;
      min-width: 170px;
    }
    .score-num {
      font-size: 42px;
      font-weight: 800;
      color: ${scoreColor};
      line-height: 1;
    }
    .score-denom { font-size: 18px; color: var(--muted); font-weight: 600; }
    .score-lbl {
      font-size: 11px;
      font-weight: 700;
      color: ${scoreColor};
      text-transform: uppercase;
      letter-spacing: .05em;
      margin-top: 5px;
    }

    .section-title {
      font-size: 17px;
      font-weight: 700;
      color: var(--text);
      margin: 28px 0 14px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .check-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 14px;
    }
    .check-card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 18px;
      transition: transform .15s, box-shadow .15s;
    }
    .check-card:hover {
      box-shadow: 0 8px 24px rgba(0,0,0,0.06);
    }
    .check-hdr {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 8px;
    }
    .icon-fail { color: var(--red); font-size: 18px; }
    .icon-warn { color: var(--amber); font-size: 18px; }
    .icon-pass { color: var(--green); font-size: 18px; }
    .check-title { font-weight: 700; font-size: 14px; color: var(--text); }
    .check-desc { font-size: 12.5px; color: var(--muted); line-height: 1.5; }

    .compare-card {
      background: linear-gradient(135deg, #ffffff, #f8fafc);
      border: 1px solid var(--border);
      border-radius: 16px;
      padding: 24px;
      margin-top: 24px;
    }
    .compare-grid {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 20px;
      margin-top: 16px;
    }
    @media (max-width: 640px) {
      .compare-grid { grid-template-columns: 1fr; }
    }
    .comp-col {
      padding: 16px;
      border-radius: 12px;
    }
    .comp-current {
      background: #fef2f2;
      border: 1px solid #fecaca;
    }
    .comp-growth {
      background: #ecfdf5;
      border: 1px solid #a7f3d0;
    }
    .comp-title {
      font-size: 13.5px;
      font-weight: 800;
      margin-bottom: 10px;
      text-transform: uppercase;
      letter-spacing: .04em;
    }
    .comp-list { list-style: none; font-size: 12.5px; }
    .comp-list li {
      margin-bottom: 8px;
      display: flex;
      gap: 8px;
      align-items: flex-start;
    }

    .consultant-card {
      background: #0f172a;
      color: #fff;
      border-radius: 16px;
      padding: 24px;
      margin-top: 26px;
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }
    .cons-info b { font-size: 17px; display: block; color: #fff; }
    .cons-info span { font-size: 12.5px; color: #94a3b8; }
    .cons-btn {
      background: #059669;
      color: #fff;
      text-decoration: none;
      padding: 12px 22px;
      border-radius: 10px;
      font-weight: 700;
      font-size: 14px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 4px 15px rgba(5,150,105,0.35);
      transition: all .2s;
    }
    .cons-btn:hover { background: #047857; transform: translateY(-1px); }

    .sticky-bar {
      position: fixed;
      bottom: 0;
      inset-inline: 0;
      background: #ffffff;
      border-top: 1px solid var(--border);
      padding: 12px 20px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      box-shadow: 0 -4px 20px rgba(0,0,0,0.08);
      z-index: 90;
    }
    .sticky-bar .txt { font-size: 12px; color: var(--muted); }
    .sticky-bar .txt b { color: var(--text); }
  </style>
</head>
<body>

  <div class="top-bar">
    ${brandLogo ? `<img src="${esc(brandLogo)}" alt="${esc(brandName)}" style="height:22px;vertical-align:middle;margin-right:8px;border-radius:4px" />` : '🔒 '}
    Confidential Technical Audit &bull; Prepared by <span>${esc(brandName)}</span>
  </div>

  <div class="container">
    <div class="header-card">
      <div>
        <div class="client-sub">
          <span class="badge badge-niche">📂 ${esc(niche)}</span>
          <span class="badge badge-loc">📍 ${esc(lead.address || 'Local Region')}</span>
        </div>
        <h1 class="client-title" style="margin-top:8px">${esc(lead.name)}</h1>
        <p style="font-size:13px;color:var(--muted);margin-top:4px">
          ${isNoWeb ? '⚠️ <b>No Official Mobile Website Detected</b>' : `🌐 Live URL: <a href="${esc(lead.website)}" target="_blank" style="color:#4f46e5;text-decoration:none">${esc(lead.website)}</a>`}
        </p>
      </div>
      <div class="score-box">
        <div class="score-num">${score}<span class="score-denom">/100</span></div>
        <div class="score-lbl">${esc(scoreLabel)}</div>
      </div>
    </div>

    ${livePsHtml}
    ${liveDiagHtml}

    <div class="section-title">
      🔍 6-Point Technical &amp; Growth Assessment
    </div>
    <div class="check-grid">
      ${checks.map((c) => `
        <div class="check-card">
          <div class="check-hdr">
            <span class="${c.status === 'pass' ? 'icon-pass' : (c.status === 'fail' ? 'icon-fail' : 'icon-warn')}">
              ${c.status === 'pass' ? '✔' : (c.status === 'fail' ? '✖' : '⚠')}
            </span>
            <span class="check-title">${esc(c.title)}</span>
          </div>
          <div class="check-desc">${esc(c.detail)}</div>
        </div>
      `).join('')}
    </div>

    <div class="compare-card" style="margin-bottom:18px">
      <h3 style="font-size:16px;font-weight:800;color:var(--text)">📊 Local Competitor Gap: ${esc(lead.name)} vs Top #1 Local Leader</h3>
      <p style="font-size:12.5px;color:var(--muted);margin-top:4px">Side-by-side comparison showing why local searchers may choose a competitor first:</p>
      <div style="overflow-x:auto;margin-top:12px">
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <thead>
            <tr style="background:#f8fafc;border-bottom:2px solid #e2e8f0;text-align:left">
              <th style="padding:10px 12px">Ranking / Conversion Factor</th>
              <th style="padding:10px 12px">${esc(lead.name)}</th>
              <th style="padding:10px 12px">Top #1 Local Leader</th>
            </tr>
          </thead>
          <tbody>
            <tr style="border-bottom:1px solid #e2e8f0">
              <td style="padding:10px 12px;font-weight:600">Mobile Load Speed</td>
              <td style="padding:10px 12px;color:${score >= 75 ? '#047857' : '#b91c1c'};font-weight:700">${!lead.website ? '✖ No Website' : (techAudit?.ttfbMs ? `${techAudit.ttfbMs}ms TTFB` : (score >= 75 ? '✔ Fast' : '⚠ Needs Optimization'))}</td>
              <td style="padding:10px 12px;color:#047857;font-weight:700">✔ Sub-1.5s Mobile First</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0">
              <td style="padding:10px 12px;font-weight:600">SSL &amp; Browser Trust</td>
              <td style="padding:10px 12px;color:${String(lead.website || '').startsWith('https://') ? '#047857' : '#b91c1c'};font-weight:700">${String(lead.website || '').startsWith('https://') ? '✔ HTTPS Active' : '✖ Missing / Insecure'}</td>
              <td style="padding:10px 12px;color:#047857;font-weight:700">✔ Verified SSL Padlock</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0">
              <td style="padding:10px 12px;font-weight:600">WhatsApp Instant Funnel</td>
              <td style="padding:10px 12px;color:${lead.socials?.whatsapp ? '#047857' : '#d97706'};font-weight:700">${lead.socials?.whatsapp ? '✔ Connected' : '⚠ Missing 1-Click Chat'}</td>
              <td style="padding:10px 12px;color:#047857;font-weight:700">✔ 1-Click Booking / Chat</td>
            </tr>
            <tr style="border-bottom:1px solid #e2e8f0">
              <td style="padding:10px 12px;font-weight:600">Paid Ads / Tracking Pixels</td>
              <td style="padding:10px 12px;font-weight:700;color:${(lead.adSignals || []).length ? '#0369a1' : '#64748b'}">${(lead.adSignals || []).length ? esc(lead.adSignals.join(', ')) : 'No Ad Pixel Detected'}</td>
              <td style="padding:10px 12px;color:#047857;font-weight:700">✔ Meta + Google Retargeting</td>
            </tr>
            <tr>
              <td style="padding:10px 12px;font-weight:600">SEO Meta &amp; Local Tags</td>
              <td style="padding:10px 12px;font-weight:700;color:${(lead.opportunities || []).some((o) => /SEO|meta|H1/i.test(o)) ? '#b91c1c' : '#047857'}">${(lead.opportunities || []).some((o) => /SEO|meta|H1/i.test(o)) ? '✖ Missing Critical Tags' : '✔ Basic Tags Present'}</td>
              <td style="padding:10px 12px;color:#047857;font-weight:700">✔ Optimized Schema &amp; Title</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="compare-card">
      <h3 style="font-size:16px;font-weight:800;color:var(--text)">🚀 Revenue Growth Roadmap for ${esc(lead.name)}</h3>
      <p style="font-size:12.5px;color:var(--muted);margin-top:4px">How modernizing your digital presence converts local searchers into paying clients:</p>
      
      <div class="compare-grid">
        <div class="comp-col comp-current">
          <div class="comp-title" style="color:#b91c1c">❌ Current Situation</div>
          <ul class="comp-list" style="color:#991b1b">
            <li><span>✖</span> Prospective clients search on Google Maps &amp; find competitors first.</li>
            <li><span>✖</span> Missing 1-click WhatsApp booking channel for immediate inquiries.</li>
            <li><span>✖</span> No daily festival &amp; promotional post designs to retain customers.</li>
            <li><span>✖</span> Missing modern digital menu / brochure for easy mobile sharing.</li>
          </ul>
        </div>
        <div class="comp-col comp-growth">
          <div class="comp-title" style="color:#047857">✔ With Growth Setup (30 Days)</div>
          <ul class="comp-list" style="color:#065f46">
            <li><span>✔</span> Modern mobile website with instant WhatsApp order &amp; call buttons.</li>
            <li><span>✔</span> Google Maps &amp; Local SEO setup to rank in the Top 3 local results.</li>
            <li><span>✔</span> 15–30 High-resolution branded social media creatives &amp; festival banners.</li>
            <li><span>✔</span> Professional PDF &amp; print-ready marketing flyers &amp; standees.</li>
          </ul>
        </div>
      </div>
    </div>

    <div class="consultant-card">
      <div class="cons-info" style="display:flex;align-items:center;gap:14px;flex-wrap:wrap">
        ${brandLogo ? `<img src="${esc(brandLogo)}" alt="${esc(brandName)}" style="height:44px;width:auto;max-width:120px;border-radius:8px;background:#fff;padding:4px" />` : ''}
        <div>
          <b>${esc(brandName)}${brandName !== consultantName ? ` (${esc(consultantName)})` : ''}</b>
          <span>${esc(consultantTitle)}${consultantEmail ? ' &bull; ' + esc(consultantEmail) : ''}${consultantPhone ? ' &bull; ' + esc(consultantPhone) : ''}</span>
          <div style="margin-top:6px;font-size:12px;color:#cbd5e1">
            ${brandFooter ? esc(brandFooter) : 'Have questions about this audit? Let\'s connect for a quick 5-minute complimentary walkthrough.'}
          </div>
        </div>
      </div>
      <a href="${waCtaUrl}" target="_blank" class="cons-btn">
        💬 Chat on WhatsApp
      </a>
    </div>
  </div>

  <div class="sticky-bar">
    <div class="txt">
      Audit Prepared for: <b>${esc(lead.name)}</b>
    </div>
    <a href="${waCtaUrl}" target="_blank" class="cons-btn" style="padding:8px 16px;font-size:12.5px">
      💬 Fix These Issues
    </a>
  </div>

  <script>
    async function fetchLivePsAudit() {
      const btn = document.getElementById('btnFetchLivePs');
      const box = document.getElementById('livePsBox');
      if (!btn || !box) return;
      btn.disabled = true;
      btn.textContent = '⏳ Running Google PageSpeed...';
      try {
        const auditId = location.pathname.split('/').filter(Boolean)[1] || '';
        const res = await fetch('/api/audit/live-scan', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ auditId, url: ${JSON.stringify(lead.website || '')} })
        });
        const d = await res.json();
        const ps = d?.techAudit?.pagespeed;
        if (ps && ps.ok) {
          location.reload();
        } else {
          btn.disabled = false;
          btn.textContent = '⚡ Retry PageSpeed';
          alert(ps?.error || d?.error || 'Could not fetch Google PageSpeed right now.');
        }
      } catch (e) {
        btn.disabled = false;
        btn.textContent = '⚡ Retry PageSpeed';
      }
    }
  </script>

</body>
</html>`;
}

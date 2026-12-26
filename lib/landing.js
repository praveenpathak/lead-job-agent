// lib/landing.js – OrbitZeno High-Converting SaaS Landing Page (/)
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

export function renderLandingHTML(host = 'orbitzeno.com') {
  const safeHost = esc(host);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>OrbitZeno — Find High-Ticket Web, SEO &amp; Agency Clients in 60 Seconds</title>
  <meta name="description" content="OrbitZeno discovers local &amp; global businesses without websites, outdated WordPress/Shopify builds, broken SSL &amp; slow speed — then sends white-label audits, live mockups, proposals with UPI links, and tracked emails from one workspace." />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f6f8fc;
      --surface: #ffffff;
      --surface-soft: #f1f5f9;
      --ink: #0a0f1e;
      --ink-2: #334155;
      --muted: #64748b;
      --bd: rgba(15, 23, 42, 0.09);
      --bd-strong: rgba(15, 23, 42, 0.16);
      --dark: #060914;
      --dark-card: #0d1324;
      --dark-bd: rgba(255, 255, 255, 0.09);
      --acc: #2563eb;
      --acc-2: #4f46e5;
      --cyan: #06b6d4;
      --emerald: #10b981;
      --amber: #f59e0b;
      --radius: 16px;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: var(--bg);
      color: var(--ink);
      line-height: 1.6;
      -webkit-font-smoothing: antialiased;
      overflow-x: hidden;
    }
    h1, h2, h3, .brand { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; }
    a { color: inherit; text-decoration: none; }
    .container { max-width: 1160px; margin: 0 auto; padding: 0 22px; }
    .ico { width: 18px; height: 18px; stroke: currentColor; fill: none; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; flex-shrink: 0; }

    /* Navbar */
    .nav {
      position: sticky; top: 0; z-index: 60;
      background: rgba(6, 9, 20, 0.84);
      backdrop-filter: blur(16px);
      border-bottom: 1px solid var(--dark-bd);
      color: #f8fafc;
    }
    .nav-inner {
      display: flex; align-items: center; justify-content: space-between;
      height: 68px; gap: 16px;
    }
    .brand { display: inline-flex; align-items: center; gap: 10px; font-weight: 800; font-size: 17px; letter-spacing: -0.03em; color: #fff; }
    .brand-mark {
      width: 34px; height: 34px; border-radius: 10px;
      background: linear-gradient(135deg, #2563eb 0%, #06b6d4 100%);
      display: grid; place-items: center; color: #fff;
      box-shadow: 0 6px 18px rgba(37, 99, 235, 0.42);
    }
    .nav-links { display: flex; align-items: center; gap: 28px; font-size: 13.5px; color: #cbd5e1; font-weight: 500; }
    .nav-links a { transition: color .15s ease; }
    .nav-links a:hover { color: #fff; }
    .nav-actions { display: flex; align-items: center; gap: 10px; }

    /* Buttons */
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 10px 18px; border-radius: 10px; font-weight: 600; font-size: 13.5px;
      cursor: pointer; border: 1px solid transparent;
      transition: transform .15s ease, box-shadow .15s ease, background .15s ease, border-color .15s ease;
      font-family: inherit; white-space: nowrap;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-primary {
      background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%);
      color: #fff; box-shadow: 0 10px 24px rgba(37, 99, 235, 0.35);
    }
    .btn-primary:hover { box-shadow: 0 14px 30px rgba(37, 99, 235, 0.48); }
    .btn-glass {
      background: rgba(255, 255, 255, 0.06); color: #f8fafc;
      border-color: rgba(255, 255, 255, 0.14);
    }
    .btn-glass:hover { background: rgba(255, 255, 255, 0.12); border-color: rgba(255, 255, 255, 0.25); }
    .btn-outline { background: #fff; color: var(--ink); border-color: var(--bd-strong); }
    .btn-outline:hover { background: #f8fafc; border-color: #94a3b8; }
    .btn-emerald {
      background: linear-gradient(135deg, #059669 0%, #10b981 100%);
      color: #fff; box-shadow: 0 10px 24px rgba(16, 185, 129, 0.28);
    }
    .btn-lg { padding: 13px 24px; font-size: 14.5px; border-radius: 12px; }

    /* Hero */
    .hero {
      position: relative;
      background: var(--dark);
      color: #f8fafc;
      padding: 68px 0 84px;
      overflow: hidden;
      border-bottom: 1px solid var(--dark-bd);
    }
    .hero::before {
      content: ""; position: absolute; inset: 0; pointer-events: none;
      background:
        radial-gradient(ellipse 60% 50% at 75% 15%, rgba(37, 99, 235, 0.28), transparent 65%),
        radial-gradient(ellipse 50% 45% at 15% 80%, rgba(6, 182, 212, 0.18), transparent 60%),
        linear-gradient(rgba(255, 255, 255, 0.03) 1px, transparent 1px),
        linear-gradient(90deg, rgba(255, 255, 255, 0.03) 1px, transparent 1px);
      background-size: auto, auto, 48px 48px, 48px 48px;
    }
    .hero-grid {
      position: relative; z-index: 2;
      display: grid; grid-template-columns: minmax(0, 1.02fr) minmax(0, 1.08fr);
      gap: 44px; align-items: center;
    }
    .hero-pill {
      display: inline-flex; align-items: center; gap: 8px;
      padding: 6px 14px; border-radius: 999px;
      background: rgba(37, 99, 235, 0.14); border: 1px solid rgba(96, 165, 250, 0.32);
      color: #93c5fd; font-size: 12px; font-weight: 600; margin-bottom: 20px;
    }
    .hero-pill .dot { width: 7px; height: 7px; border-radius: 50%; background: #34d399; box-shadow: 0 0 10px #34d399; }
    .hero h1 {
      margin: 0 0 18px;
      font-size: clamp(34px, 4.4vw, 54px);
      line-height: 1.08; font-weight: 800; letter-spacing: -0.035em; color: #fff;
    }
    .hero h1 .grad {
      background: linear-gradient(135deg, #60a5fa 0%, #22d3ee 50%, #34d399 100%);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .hero-sub {
      font-size: 16px; color: #94a3b8; margin: 0 0 28px; max-width: 540px; line-height: 1.68;
    }
    .hero-ctas { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 24px; }
    .hero-trust {
      display: flex; flex-wrap: wrap; gap: 18px; font-size: 12.5px; color: #94a3b8;
    }
    .hero-trust span { display: inline-flex; align-items: center; gap: 6px; }
    .hero-trust svg { width: 15px; height: 15px; color: #34d399; }

    /* Interactive Hero Product Preview */
    .preview-shell {
      background: linear-gradient(180deg, rgba(17, 24, 39, 0.92) 0%, rgba(11, 16, 30, 0.96) 100%);
      border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 18px;
      box-shadow: 0 30px 80px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(59, 130, 246, 0.12);
      overflow: hidden;
    }
    .preview-chrome {
      display: flex; align-items: center; justify-content: space-between; gap: 10px;
      padding: 11px 16px; background: rgba(255, 255, 255, 0.03);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .chrome-dots { display: flex; gap: 6px; }
    .chrome-dots i { width: 10px; height: 10px; border-radius: 50%; display: block; background: rgba(255,255,255,0.18); }
    .chrome-dots i:nth-child(1) { background: #ef4444; }
    .chrome-dots i:nth-child(2) { background: #f59e0b; }
    .chrome-dots i:nth-child(3) { background: #10b981; }
    .chrome-url {
      font-size: 11.5px; color: #94a3b8; background: rgba(255, 255, 255, 0.05);
      padding: 4px 12px; border-radius: 999px; border: 1px solid rgba(255,255,255,0.07);
      font-family: ui-monospace, Consolas, monospace;
    }
    .preview-tabs {
      display: flex; gap: 4px; padding: 10px 14px 0;
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    }
    .ptab {
      background: transparent; color: #94a3b8; border: none; border-bottom: 2px solid transparent;
      padding: 8px 12px 10px; font-size: 12.5px; font-weight: 600; cursor: pointer;
      transition: color .15s, border-color .15s; font-family: inherit;
    }
    .ptab:hover { color: #e2e8f0; }
    .ptab.active { color: #60a5fa; border-bottom-color: #3b82f6; }
    .preview-body { padding: 16px; min-height: 318px; }
    .ppane { display: none; }
    .ppane.active { display: block; animation: fadeUp .2s ease; }
    @keyframes fadeUp { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

    .mock-search {
      display: flex; gap: 8px; margin-bottom: 14px; flex-wrap: wrap;
    }
    .mock-chip {
      font-size: 11.5px; padding: 5px 10px; border-radius: 8px;
      background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.09); color: #e2e8f0;
    }
    .mock-chip.acc { background: rgba(37,99,235,0.22); border-color: rgba(96,165,250,0.4); color: #93c5fd; font-weight: 600; }
    .lead-row {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 11px 12px; border-radius: 11px;
      background: rgba(255,255,255,0.035); border: 1px solid rgba(255,255,255,0.07);
      margin-bottom: 8px;
    }
    .lead-row:last-child { margin-bottom: 0; }
    .lead-name { font-size: 13px; font-weight: 600; color: #f8fafc; }
    .lead-meta { font-size: 11.5px; color: #94a3b8; margin-top: 2px; }
    .tag {
      display: inline-block; font-size: 10.5px; font-weight: 700; padding: 2px 7px; border-radius: 6px;
      white-space: nowrap;
    }
    .tag-hot { background: rgba(239,68,68,0.18); color: #fca5a5; border: 1px solid rgba(239,68,68,0.3); }
    .tag-wp { background: rgba(59,130,246,0.18); color: #93c5fd; border: 1px solid rgba(59,130,246,0.3); }
    .tag-ok { background: rgba(16,185,129,0.18); color: #6ee7b7; border: 1px solid rgba(16,185,129,0.3); }
    .tag-warn { background: rgba(245,158,11,0.18); color: #fcd34d; border: 1px solid rgba(245,158,11,0.3); }

    .audit-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .audit-box {
      padding: 12px; border-radius: 11px; background: rgba(255,255,255,0.04);
      border: 1px solid rgba(255,255,255,0.08);
    }
    .audit-box small { display: block; font-size: 11px; color: #94a3b8; }
    .audit-box b { font-size: 15px; color: #fff; margin-top: 3px; display: block; }

    /* Stats Strip */
    .stats-band {
      background: var(--surface); border-bottom: 1px solid var(--bd); padding: 26px 0;
    }
    .stats-grid {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 20px; text-align: center;
    }
    .stat-item b { display: block; font-size: 26px; font-weight: 800; letter-spacing: -0.03em; color: var(--ink); font-family: 'Plus Jakarta Sans', sans-serif; }
    .stat-item span { font-size: 12.5px; color: var(--muted); font-weight: 500; }

    /* Sections */
    .section { padding: 80px 0; }
    .section-head { text-align: center; max-width: 680px; margin: 0 auto 48px; }
    .eyebrow {
      display: inline-block; font-size: 11.5px; font-weight: 700; text-transform: uppercase;
      letter-spacing: .09em; color: var(--acc); background: rgba(37, 99, 235, 0.09);
      padding: 5px 12px; border-radius: 999px; margin-bottom: 12px;
    }
    .section-head h2 {
      margin: 0 0 12px; font-size: clamp(26px, 3.6vw, 38px); font-weight: 800;
      letter-spacing: -0.03em; line-height: 1.15; color: var(--ink);
    }
    .section-head p { margin: 0; color: var(--muted); font-size: 15.5px; }

    /* 3-Step Workflow */
    .steps-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px; }
    .step-card {
      background: var(--surface); border: 1px solid var(--bd); border-radius: var(--radius);
      padding: 26px; position: relative; box-shadow: 0 4px 20px rgba(15, 23, 42, 0.03);
    }
    .step-num {
      width: 36px; height: 36px; border-radius: 10px;
      background: linear-gradient(135deg, rgba(37,99,235,0.12), rgba(6,182,212,0.14));
      color: var(--acc); font-weight: 800; font-size: 13px; display: grid; place-items: center;
      margin-bottom: 16px; font-family: 'Plus Jakarta Sans', sans-serif;
    }
    .step-card h3 { margin: 0 0 8px; font-size: 17px; font-weight: 700; letter-spacing: -0.015em; }
    .step-card p { margin: 0; font-size: 13.5px; color: var(--muted); }

    /* Bento Feature Grid */
    .bento-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
    .bento-card {
      background: var(--surface); border: 1px solid var(--bd); border-radius: var(--radius);
      padding: 26px; transition: transform .18s ease, border-color .18s ease, box-shadow .18s ease;
      box-shadow: 0 4px 18px rgba(15, 23, 42, 0.03);
    }
    .bento-card:hover { transform: translateY(-3px); border-color: rgba(37, 99, 235, 0.35); box-shadow: 0 16px 36px rgba(15, 23, 42, 0.07); }
    .bento-icon {
      width: 44px; height: 44px; border-radius: 12px;
      background: rgba(37, 99, 235, 0.08); color: var(--acc);
      display: grid; place-items: center; margin-bottom: 16px;
    }
    .bento-card h3 { margin: 0 0 8px; font-size: 16.5px; font-weight: 700; letter-spacing: -0.015em; }
    .bento-card p { margin: 0; font-size: 13.5px; color: var(--muted); line-height: 1.62; }
    .bento-card code {
      background: var(--surface-soft); padding: 1px 6px; border-radius: 5px;
      font-size: 12px; color: var(--ink-2);
    }

    /* Comparison Strip */
    .compare-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; }
    .compare-box {
      border-radius: 18px; padding: 28px; border: 1px solid var(--bd); background: var(--surface);
    }
    .compare-box.good {
      background: linear-gradient(180deg, #0b1224 0%, #0f172a 100%);
      color: #f8fafc; border-color: rgba(59, 130, 246, 0.35);
      box-shadow: 0 20px 50px rgba(15, 23, 42, 0.16);
    }
    .compare-box h3 { margin: 0 0 16px; font-size: 18px; font-weight: 700; }
    .compare-list { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 12px; font-size: 14px; }
    .compare-list li { display: flex; align-items: flex-start; gap: 10px; }
    .compare-box:not(.good) .compare-list { color: var(--ink-2); }
    .compare-box.good .compare-list { color: #cbd5e1; }

    /* ROI Calculator */
    .roi-wrap {
      background: linear-gradient(135deg, #070b17 0%, #101933 100%);
      color: #f8fafc; border-radius: 24px; padding: 40px;
      display: grid; grid-template-columns: 1.1fr 0.9fr; gap: 36px; align-items: center;
      border: 1px solid rgba(255, 255, 255, 0.1);
      box-shadow: 0 24px 64px rgba(6, 9, 20, 0.25);
    }
    .slider-group { margin-bottom: 24px; }
    .slider-label { display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 600; margin-bottom: 10px; color: #e2e8f0; }
    .slider-label b { color: #60a5fa; font-size: 15px; }
    input[type="range"] { width: 100%; accent-color: #3b82f6; cursor: pointer; height: 6px; }
    .roi-result {
      background: rgba(255, 255, 255, 0.05); border: 1px solid rgba(255, 255, 255, 0.12);
      border-radius: 18px; padding: 26px; backdrop-filter: blur(8px);
    }
    .roi-big { font-size: 36px; font-weight: 800; color: #34d399; margin: 6px 0 4px; letter-spacing: -0.03em; font-family: 'Plus Jakarta Sans', sans-serif; }
    .roi-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid rgba(255, 255, 255, 0.08); font-size: 13.5px; color: #cbd5e1; }
    .roi-row:last-of-type { border-bottom: none; }

    /* Pricing */
    .billing-toggle {
      display: inline-flex; background: #e2e8f0; padding: 4px; border-radius: 12px; gap: 4px; margin-top: 18px;
    }
    .billing-btn {
      padding: 8px 18px; border: none; border-radius: 9px; font-size: 13px; font-weight: 600;
      cursor: pointer; background: transparent; color: #475569; font-family: inherit;
    }
    .billing-btn.active { background: #fff; color: var(--ink); box-shadow: 0 2px 8px rgba(0, 0, 0, 0.08); }
    .pricing-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; align-items: stretch; }
    .price-card {
      background: var(--surface); border: 1px solid var(--bd); border-radius: 18px; padding: 24px;
      display: flex; flex-direction: column; justify-content: space-between; position: relative;
      transition: transform .16s ease, box-shadow .16s ease;
    }
    .price-card:hover { transform: translateY(-2px); box-shadow: 0 14px 30px rgba(15, 23, 42, 0.06); }
    .price-card.pop { border: 2px solid var(--acc); box-shadow: 0 18px 40px rgba(37, 99, 235, 0.14); }
    .price-card.ltd { border: 2px solid #d97706; background: linear-gradient(180deg, #fffbeb 0%, #ffffff 34%); }
    .pop-tag {
      position: absolute; top: -12px; right: 16px;
      background: linear-gradient(135deg, #2563eb, #4f46e5); color: #fff;
      font-size: 10.5px; font-weight: 700; padding: 4px 10px; border-radius: 99px; text-transform: uppercase; letter-spacing: .04em;
    }
    .price-tier { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: .06em; color: var(--muted); }
    .price-num { font-size: 32px; font-weight: 800; margin: 10px 0 4px; color: var(--ink); letter-spacing: -0.03em; font-family: 'Plus Jakarta Sans', sans-serif; }
    .price-sub { font-size: 12px; color: #059669; font-weight: 600; min-height: 18px; }
    .price-list { list-style: none; padding: 0; margin: 18px 0 22px; display: flex; flex-direction: column; gap: 9px; font-size: 13px; color: var(--ink-2); }
    .price-list li { display: flex; gap: 8px; align-items: flex-start; }
    .price-list li::before { content: "✓"; color: var(--emerald); font-weight: 800; flex-shrink: 0; }

    /* FAQ */
    .faq-list { max-width: 780px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    details.faq-item {
      background: var(--surface); border: 1px solid var(--bd); border-radius: 14px; padding: 18px 22px;
      transition: border-color .15s;
    }
    details.faq-item[open] { border-color: rgba(37, 99, 235, 0.35); }
    details.faq-item summary {
      font-weight: 700; font-size: 14.5px; cursor: pointer; list-style: none;
      display: flex; justify-content: space-between; align-items: center; gap: 12px;
    }
    details.faq-item summary::-webkit-details-marker { display: none; }
    details.faq-item p { margin: 12px 0 0; font-size: 13.5px; color: var(--muted); line-height: 1.65; }

    /* Final CTA */
    .cta-band {
      background: linear-gradient(135deg, #1d4ed8 0%, #4338ca 55%, #0f172a 100%);
      border-radius: 24px; padding: 52px 36px; text-align: center; color: #fff;
      box-shadow: 0 24px 60px rgba(37, 99, 235, 0.24);
    }
    .cta-band h2 { margin: 0 0 12px; font-size: clamp(26px, 3.6vw, 38px); font-weight: 800; letter-spacing: -0.03em; }
    .cta-band p { margin: 0 auto 26px; max-width: 560px; color: #dbeafe; font-size: 15.5px; }

    footer {
      background: var(--dark); color: #94a3b8; padding: 40px 0; font-size: 13px;
      border-top: 1px solid var(--dark-bd); margin-top: 72px;
    }

    @media (max-width: 1024px) {
      .hero-grid { grid-template-columns: 1fr; gap: 36px; }
      .pricing-grid { grid-template-columns: repeat(2, 1fr); }
      .bento-grid, .steps-grid { grid-template-columns: repeat(2, 1fr); }
      .roi-wrap { grid-template-columns: 1fr; }
    }
    @media (max-width: 680px) {
      .nav-links { display: none; }
      .hero { padding: 44px 0 56px; }
      .stats-grid { grid-template-columns: repeat(2, 1fr); }
      .bento-grid, .steps-grid, .compare-grid, .pricing-grid { grid-template-columns: 1fr; }
      .audit-grid { grid-template-columns: 1fr; }
      .section { padding: 56px 0; }
      .roi-wrap, .cta-band { padding: 28px 20px; }
    }
  </style>
</head>
<body>
  <header class="nav">
    <div class="container nav-inner">
      <a href="/" class="brand">
        <span class="brand-mark">
          <svg class="ico" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M22 12h-3"/></svg>
        </span>
        <span>OrbitZeno</span>
      </a>
      <nav class="nav-links">
        <a href="#workflow">How It Works</a>
        <a href="#features">Features</a>
        <a href="#roi">ROI Calculator</a>
        <a href="#pricing">Pricing</a>
        <a href="#faq">FAQ</a>
      </nav>
      <div class="nav-actions" id="navAuthActions">
        <a href="/app" class="btn btn-glass">Sign In</a>
        <a href="/app?auth=register" class="btn btn-primary">Start Free →</a>
      </div>
    </div>
  </header>

  <section class="hero">
    <div class="container hero-grid">
      <div>
        <div class="hero-pill">
          <span class="dot"></span>
          <span>Live on ${safeHost} · Client Acquisition OS</span>
        </div>
        <h1>Find High-Ticket <span class="grad">Website &amp; Agency Clients</span> in 60 Seconds.</h1>
        <p class="hero-sub">
          Discover local &amp; global businesses with no website, broken SSL, or slow WordPress/Shopify stores — then send White-Label Live Audits, Redesign Mockups, UPI Proposals, and Tracked Emails from one clean workspace.
        </p>
        <div class="hero-ctas">
          <a href="/app?auth=register" class="btn btn-primary btn-lg">Start Free Workspace →</a>
          <a href="/app" class="btn btn-glass btn-lg">Open Live Demo</a>
        </div>
        <div class="hero-trust">
          <span><svg class="ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Free forever tier</span>
          <span><svg class="ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Zero API keys required</span>
          <span><svg class="ico" viewBox="0 0 24 24"><polyline points="20 6 9 17 4 12"/></svg> Built-in CRM + Job Finder</span>
        </div>
      </div>

      <!-- Interactive Product Preview -->
      <div class="preview-shell">
        <div class="preview-chrome">
          <div class="chrome-dots"><i></i><i></i><i></i></div>
          <div class="chrome-url">orbitzeno.com/app</div>
          <span class="tag tag-ok">Live Engine</span>
        </div>
        <div class="preview-tabs">
          <button type="button" class="ptab active" onclick="showPreviewTab('leads', this)">Lead Discovery</button>
          <button type="button" class="ptab" onclick="showPreviewTab('audit', this)">6-Point Tech Audit</button>
          <button type="button" class="ptab" onclick="showPreviewTab('proposal', this)">Proposal + UPI</button>
        </div>
        <div class="preview-body">
          <div class="ppane active" id="ppane_leads">
            <div class="mock-search">
              <span class="mock-chip acc">Indore · Dubai · USA</span>
              <span class="mock-chip">Clinics &amp; Restaurants</span>
              <span class="mock-chip">No Website / Slow WP</span>
            </div>
            <div class="lead-row">
              <div>
                <div class="lead-name">Apex Dental &amp; Implant Center</div>
                <div class="lead-meta">Indore, India · +91 98260-XXXXX · Missing Website</div>
              </div>
              <span class="tag tag-hot">HOT · 96</span>
            </div>
            <div class="lead-row">
              <div>
                <div class="lead-name">Saffron Spice Lounge &amp; Cafe</div>
                <div class="lead-meta">Dubai, UAE · WordPress · Slow Mobile + No Pixel</div>
              </div>
              <span class="tag tag-wp">WP Redesign</span>
            </div>
            <div class="lead-row">
              <div>
                <div class="lead-name">Luxe Aura Fine Jewelry</div>
                <div class="lead-meta">Austin, USA · Shopify · Missing Meta &amp; Speed Fix</div>
              </div>
              <span class="tag tag-ok">Shopify CRO</span>
            </div>
          </div>

          <div class="ppane" id="ppane_audit">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
              <div>
                <div class="lead-name">Live Tech Audit · /audit/a9f3c</div>
                <div class="lead-meta">White-label shareable report for prospects</div>
              </div>
              <span class="tag tag-warn">Score: 42 / 100</span>
            </div>
            <div class="audit-grid">
              <div class="audit-box"><small>SSL &amp; Security</small><b style="color:#fca5a5">Expired / Missing</b></div>
              <div class="audit-box"><small>Mobile PageSpeed</small><b style="color:#fcd34d">38 / 100 (Slow)</b></div>
              <div class="audit-box"><small>SEO &amp; Schema</small><b style="color:#fca5a5">No Meta / H1 Tags</b></div>
              <div class="audit-box"><small>Ad Pixel Tracking</small><b style="color:#93c5fd">Meta &amp; GA4 Missing</b></div>
            </div>
          </div>

          <div class="ppane" id="ppane_proposal">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px">
              <div>
                <div class="lead-name">Interactive Client Proposal · /proposal/p82k</div>
                <div class="lead-meta">3-tier packages + instant UPI checkout + CRM sync</div>
              </div>
              <span class="tag tag-ok">UPI Ready</span>
            </div>
            <div class="lead-row">
              <div><div class="lead-name">Starter Website &amp; GMB Fix</div><div class="lead-meta">5-page mobile site, WhatsApp CTA, SSL &amp; speed</div></div>
              <b style="color:#60a5fa;font-size:14px">₹14,999</b>
            </div>
            <div class="lead-row" style="border-color:rgba(16,185,129,0.4);background:rgba(16,185,129,0.08)">
              <div><div class="lead-name">Growth Redesign + SEO Funnel</div><div class="lead-meta">Custom UI, booking form, tracking pixels &amp; SEO</div></div>
              <b style="color:#34d399;font-size:14px">₹29,999</b>
            </div>
            <div style="margin-top:12px;font-size:12px;color:#94a3b8;text-align:center">Client clicks “Accept &amp; Pay Advance” → auto-updates your OrbitZeno CRM</div>
          </div>
        </div>
      </div>
    </div>
  </section>

  <section class="stats-band">
    <div class="container stats-grid">
      <div class="stat-item"><b>6+ Sources</b><span>OSM, JustDial, IndiaMART, Yelp &amp; Places</span></div>
      <div class="stat-item"><b>130+ Cities</b><span>India, USA, UAE, UK, Canada &amp; Europe</span></div>
      <div class="stat-item"><b>60-Sec Audits</b><span>Real SSL, SEO, MX &amp; Speed Reports</span></div>
      <div class="stat-item"><b>1 Workspace</b><span>Leads, Mockups, Proposals, Email &amp; CRM</span></div>
    </div>
  </section>

  <section class="section" id="workflow">
    <div class="container">
      <div class="section-head">
        <span class="eyebrow">Simple 3-Step Workflow</span>
        <h2>From Cold Prospect to Paid Client — Without 5 Different Tools</h2>
        <p>Replace manual Google Maps copy-pasting, messy spreadsheets, and expensive SaaS credits with one streamlined pipeline.</p>
      </div>
      <div class="steps-grid">
        <div class="step-card">
          <div class="step-num">01</div>
          <h3>Discover Targeted Leads</h3>
          <p>Pick any country, city, and business niche. OrbitZeno scans live directories, detects CMS &amp; ad pixels, and surfaces businesses that genuinely need help.</p>
        </div>
        <div class="step-card">
          <div class="step-num">02</div>
          <h3>Generate Audit &amp; Live Mockup</h3>
          <p>Create a shareable 6-point technical audit and a personalized website redesign preview in one click — showing prospects exactly what they are losing.</p>
        </div>
        <div class="step-card">
          <div class="step-num">03</div>
          <h3>Pitch, Track &amp; Close Faster</h3>
          <p>Send WhatsApp spin-tax messages or tracked emails with interactive UPI proposals, follow-up reminders, and Kanban deal tracking.</p>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="features" style="padding-top:0">
    <div class="container">
      <div class="section-head">
        <span class="eyebrow">All-In-One Growth Toolkit</span>
        <h2>Everything Freelancers &amp; Agencies Need to Win Clients</h2>
        <p>Built specifically for WordPress, Shopify, SEO, Design, and Digital Marketing professionals.</p>
      </div>
      <div class="bento-grid">
        <div class="bento-card">
          <div class="bento-icon"><svg class="ico" viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg></div>
          <h3>Multi-Source Lead Finder</h3>
          <p>Filter by city, 43+ niches, and platform (No Website, WordPress, Shopify, Wix, PHP) with phone, WhatsApp, email, and owner intelligence.</p>
        </div>
        <div class="bento-card">
          <div class="bento-icon"><svg class="ico" viewBox="0 0 24 24"><path d="M12 20V10"/><path d="M18 20V4"/><path d="M6 20v-4"/></svg></div>
          <h3>White-Label Live Audits</h3>
          <p>Share branded <code>/audit/:id</code> reports displaying real SSL checks, SEO gaps, mobile speed issues, and your own agency logo &amp; CTA.</p>
        </div>
        <div class="bento-card">
          <div class="bento-icon"><svg class="ico" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="9" y1="21" x2="9" y2="9"/></svg></div>
          <h3>1-Click Website Mockups</h3>
          <p>Generate niche-matched live redesign previews (<code>/mockup/:id</code>) personalized with the client's business name, city, and WhatsApp button.</p>
        </div>
        <div class="bento-card">
          <div class="bento-icon"><svg class="ico" viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg></div>
          <h3>Interactive Proposals + UPI</h3>
          <p>Send 3-tier pricing proposals (<code>/proposal/:id</code>) with instant UPI payment links and automatic CRM status updates when prospects accept.</p>
        </div>
        <div class="bento-card">
          <div class="bento-icon"><svg class="ico" viewBox="0 0 24 24"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg></div>
          <h3>Bulk Email, Drips &amp; Open Tracking</h3>
          <p>Send throttle-safe email campaigns via Resend or Brevo, track live email opens, and run automatic Day-3 &amp; Day-7 follow-ups.</p>
        </div>
        <div class="bento-card">
          <div class="bento-icon"><svg class="ico" viewBox="0 0 24 24"><rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2"/></svg></div>
          <h3>CRM Kanban, AI Coach &amp; Remote Jobs</h3>
          <p>Manage deals on a drag-and-drop Kanban board, handle objections with the AI Reply Coach, and scan 6 global remote job boards.</p>
        </div>
      </div>
    </div>
  </section>

  <section class="section" style="padding-top:0">
    <div class="container">
      <div class="compare-grid">
        <div class="compare-box">
          <h3>The Old Clumsy Way</h3>
          <ul class="compare-list">
            <li><span style="color:#ef4444;font-weight:800">✕</span> Paying ₹8,000–₹20,000/mo across Apollo, Hunter, Loom &amp; CRM tools</li>
            <li><span style="color:#ef4444;font-weight:800">✕</span> Manually copying phone numbers from Google Maps into spreadsheets</li>
            <li><span style="color:#ef4444;font-weight:800">✕</span> Sending generic text pitches that get ignored or marked spam</li>
            <li><span style="color:#ef4444;font-weight:800">✕</span> Forgetting Day-3 follow-ups and losing warm prospects</li>
          </ul>
        </div>
        <div class="compare-box good">
          <h3>With OrbitZeno</h3>
          <ul class="compare-list">
            <li><span style="color:#34d399;font-weight:800">✓</span> Built-in multi-source lead discovery + website tech scanner included</li>
            <li><span style="color:#34d399;font-weight:800">✓</span> 1-click Live Audits, Redesign Mockups &amp; Branded Proposals</li>
            <li><span style="color:#34d399;font-weight:800">✓</span> WhatsApp spin-tax + tracked direct emails with open notifications</li>
            <li><span style="color:#34d399;font-weight:800">✓</span> Unified CRM Kanban, AI Reply Coach &amp; Team Commission tracking</li>
          </ul>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="roi" style="padding-top:0">
    <div class="container">
      <div class="roi-wrap">
        <div>
          <span class="eyebrow" style="background:rgba(96,165,250,0.16);color:#93c5fd">Interactive ROI Calculator</span>
          <h2 style="margin:0 0 12px;font-size:30px;font-weight:800;letter-spacing:-0.025em">1 Closed Website Deal Pays for 4+ Years of Pro</h2>
          <p style="margin:0 0 28px;color:#94a3b8;font-size:14.5px">Move the sliders to estimate your monthly freelance or agency revenue at a conservative 2% cold outreach conversion rate.</p>

          <div class="slider-group">
            <div class="slider-label"><span>Monthly Pitches Sent</span><b id="roiPitchesVal">200 pitches/mo</b></div>
            <input type="range" id="roiPitches" min="50" max="1000" step="25" value="200" oninput="calcROI()" />
          </div>
          <div class="slider-group" style="margin-bottom:0">
            <div class="slider-label"><span>Avg. Client Project Value</span><b id="roiTicketVal">₹20,000</b></div>
            <input type="range" id="roiTicket" min="5000" max="100000" step="2500" value="20000" oninput="calcROI()" />
          </div>
        </div>

        <div class="roi-result">
          <div style="font-size:11.5px;color:#94a3b8;text-transform:uppercase;font-weight:700;letter-spacing:.06em">Estimated Monthly Revenue</div>
          <div class="roi-big" id="roiRev">₹80,000 / mo</div>
          <div style="font-size:13px;color:#cbd5e1;margin-bottom:16px">At conservative 2% close rate (<b id="roiDeals">4</b> closed clients/mo)</div>
          <div class="roi-row"><span>Freelancer Pro Plan</span><b>₹499 / mo</b></div>
          <div class="roi-row"><span>Net Estimated Profit</span><b id="roiProfit" style="color:#34d399">₹79,501 / mo</b></div>
          <div class="roi-row"><span>Return on Subscription</span><b id="roiMult" style="color:#60a5fa">160x ROI</b></div>
          <a href="/app?auth=register&plan=pro" class="btn btn-primary" style="width:100%;margin-top:18px">Start Closing Clients Today →</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="pricing" style="padding-top:0">
    <div class="container">
      <div class="section-head">
        <span class="eyebrow">Transparent Pricing</span>
        <h2>Start Free. Upgrade Only When You Scale.</h2>
        <p>Promo codes inside checkout: use <code>LAUNCH50</code> (50% off) or <code>PRO7FREE</code> (7-day free Pro trial).</p>
        <div class="billing-toggle">
          <button type="button" class="billing-btn active" id="billMonthly" onclick="setLandingCycle('monthly')">Monthly</button>
          <button type="button" class="billing-btn" id="billAnnual" onclick="setLandingCycle('annual')">Annual (Save 25%)</button>
        </div>
      </div>

      <div class="pricing-grid">
        <div class="price-card">
          <div>
            <div class="price-tier">Free Starter</div>
            <div class="price-num">₹0 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ forever</span></div>
            <div class="price-sub">No credit card required</div>
            <ul class="price-list">
              <li><b>10 Leads</b> per day</li>
              <li>1 Location · 1 Category · 1 Tech</li>
              <li>Website Pitch Generator</li>
              <li>Standard 6-Point Audit Link</li>
              <li>Top 10 CSV Export</li>
            </ul>
          </div>
          <a href="/app?auth=register&plan=free" class="btn btn-outline">Start Free</a>
        </div>

        <div class="price-card pop">
          <span class="pop-tag">Most Popular</span>
          <div>
            <div class="price-tier" style="color:var(--acc)">Freelancer Pro</div>
            <div class="price-num" id="proPriceTxt">₹499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span></div>
            <div class="price-sub" id="proSubTxt">Just ₹16/day · Code PRO7FREE</div>
            <ul class="price-list">
              <li><b>150 Leads</b> per day (4,500/mo)</li>
              <li>Up to 5 Locations · 5 Categories</li>
              <li>All 6 Service Pitches + AI Personalize</li>
              <li>Live Client Proposals + UPI Links</li>
              <li>1-Click Website Mockup Previews</li>
              <li>Unlimited CSV Export &amp; Spin-tax</li>
            </ul>
          </div>
          <a href="/app?auth=register&plan=pro" class="btn btn-primary">Get Freelancer Pro →</a>
        </div>

        <div class="price-card">
          <div>
            <div class="price-tier" style="color:#059669">Agency Unlimited</div>
            <div class="price-num" id="agencyPriceTxt">₹1,499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span></div>
            <div class="price-sub" id="agencySubTxt">Multi-city &amp; team scale</div>
            <ul class="price-list">
              <li><b>Unlimited Leads</b> &amp; Filters</li>
              <li>White-Label Audits &amp; Proposals</li>
              <li>Direct Email Sender + Open Pixel</li>
              <li>Bulk Drip Campaigns + AI Coach</li>
              <li>CRM Kanban &amp; Team Leaderboard</li>
            </ul>
          </div>
          <a href="/app?auth=register&plan=agency" class="btn btn-emerald">Get Agency Unlimited →</a>
        </div>

        <div class="price-card ltd">
          <span class="pop-tag" style="background:linear-gradient(135deg,#d97706,#ea580c)">Limited Offer</span>
          <div>
            <div class="price-tier" style="color:#b45309">Founder Lifetime</div>
            <div class="price-num">₹2,999 <span style="font-size:13px;font-weight:500;color:var(--muted)">one-time</span></div>
            <div class="price-sub" style="color:#b45309">Zero monthly fees forever</div>
            <ul class="price-list">
              <li><b>Full Agency Unlimited</b> forever</li>
              <li>Lifetime Updates &amp; New Scrapers</li>
              <li>White-Label Audits, Mockups &amp; Proposals</li>
              <li>Direct WhatsApp VIP Support</li>
            </ul>
          </div>
          <a href="https://wa.me/918109567672?text=Hi%20Praveen,%20I%20want%20the%20Founder%20Lifetime%20Deal%20(%E2%82%B92999)%20for%20OrbitZeno!" target="_blank" class="btn" style="background:#d97706;color:#fff">Claim Lifetime Deal →</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="faq" style="padding-top:0">
    <div class="container">
      <div class="section-head">
        <span class="eyebrow">FAQ</span>
        <h2>Common Questions Answered</h2>
      </div>
      <div class="faq-list">
        <details class="faq-item" open>
          <summary>Do I need paid external API keys to find leads? <span>+</span></summary>
          <p>No! OrbitZeno includes free built-in discovery engines (OpenStreetMap, JustDial, IndiaMART, YellowPages) right out of the box. You can optionally add Google Places, Serper, PageSpeed, Gemini/OpenAI, or Resend/Brevo keys in My Profile.</p>
        </details>
        <details class="faq-item">
          <summary>How do Live Audits, Mockups &amp; Proposals help close clients faster? <span>+</span></summary>
          <p>Instead of cold text messages, you send each business a personalized <code>/audit/:id</code> report showing real website errors, a live <code>/mockup/:id</code> redesign preview, and an interactive <code>/proposal/:id</code> with UPI payment links.</p>
        </details>
        <details class="faq-item">
          <summary>Can I pay via UPI (Google Pay / PhonePe / Paytm)? <span>+</span></summary>
          <p>Yes! Razorpay supports UPI, cards, and netbanking seamlessly, and instant WhatsApp UPI activation is also available in under 5 minutes.</p>
        </details>
        <details class="faq-item">
          <summary>Does OrbitZeno also work for finding Remote Freelance Jobs? <span>+</span></summary>
          <p>Yes — switch to the Remote Jobs tab inside the dashboard to scan 6 live global job boards with match scores, eligibility tags, and 1-click tailored cover letters.</p>
        </details>
      </div>
    </div>
  </section>

  <section class="section" style="padding:0">
    <div class="container">
      <div class="cta-band">
        <h2>Ready to Turn Cold Leads Into Paying Clients?</h2>
        <p>Launch OrbitZeno free in 15 seconds — no credit card, no complex setup, instant results.</p>
        <div style="display:flex;justify-content:center;gap:12px;flex-wrap:wrap">
          <a href="/app?auth=register" class="btn btn-lg" style="background:#fff;color:#0f172a">Create Free Account →</a>
          <a href="/app" class="btn btn-glass btn-lg">Explore Live Dashboard</a>
        </div>
      </div>
    </div>
  </section>

  <footer>
    <div class="container" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:14px">
      <div style="display:flex;align-items:center;gap:10px">
        <b style="color:#fff;font-family:'Plus Jakarta Sans',sans-serif">OrbitZeno</b>
        <span>· Client Acquisition &amp; Outreach OS</span>
      </div>
      <div style="display:flex;gap:20px;flex-wrap:wrap">
        <a href="/app">Workspace</a>
        <a href="/app?auth=register">Create Account</a>
        <a href="#pricing">Pricing</a>
        <a href="https://wa.me/918109567672" target="_blank">WhatsApp Support</a>
      </div>
    </div>
  </footer>

  <script>
    function showPreviewTab(key, btn) {
      document.querySelectorAll('.ptab').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.ppane').forEach((p) => p.classList.remove('active'));
      if (btn) btn.classList.add('active');
      const pane = document.getElementById('ppane_' + key);
      if (pane) pane.classList.add('active');
    }
    function calcROI() {
      const pitches = Number(document.getElementById('roiPitches').value) || 200;
      const ticket = Number(document.getElementById('roiTicket').value) || 20000;
      const deals = Math.max(1, Math.round(pitches * 0.02));
      const rev = deals * ticket;
      const profit = Math.max(0, rev - 499);
      const mult = Math.max(1, Math.round(rev / 499));
      document.getElementById('roiPitchesVal').textContent = pitches + ' pitches/mo';
      document.getElementById('roiTicketVal').textContent = '₹' + ticket.toLocaleString('en-IN');
      document.getElementById('roiDeals').textContent = deals;
      document.getElementById('roiRev').textContent = '₹' + rev.toLocaleString('en-IN') + ' / mo';
      document.getElementById('roiProfit').textContent = '₹' + profit.toLocaleString('en-IN') + ' / mo';
      document.getElementById('roiMult').textContent = mult + 'x ROI';
    }
    function setLandingCycle(cycle) {
      document.getElementById('billMonthly').classList.toggle('active', cycle === 'monthly');
      document.getElementById('billAnnual').classList.toggle('active', cycle === 'annual');
      if (cycle === 'annual') {
        document.getElementById('proPriceTxt').innerHTML = '₹4,499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ year</span>';
        document.getElementById('proSubTxt').textContent = '₹375/mo effective · Save ₹1,489/yr';
        document.getElementById('agencyPriceTxt').innerHTML = '₹12,999 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ year</span>';
        document.getElementById('agencySubTxt').textContent = '₹1,083/mo effective · Save 28%';
      } else {
        document.getElementById('proPriceTxt').innerHTML = '₹499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span>';
        document.getElementById('proSubTxt').textContent = 'Just ₹16/day · Code PRO7FREE';
        document.getElementById('agencyPriceTxt').innerHTML = '₹1,499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span>';
        document.getElementById('agencySubTxt').textContent = 'Multi-city & team scale';
      }
    }
    try {
      if (localStorage.getItem('lga_token')) {
        const nav = document.getElementById('navAuthActions');
        if (nav) nav.innerHTML = '<a href="/app" class="btn btn-primary">Open Dashboard →</a>';
      }
    } catch {}
    calcROI();
  </script>
</body>
</html>`;
}

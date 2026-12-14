// lib/landing.js – Branded Commercial SaaS Landing Page (/welcome)
function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

export function renderLandingHTML(host = 'localhost:3777') {
  const safeHost = esc(host);
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Lead &amp; Job Agent — Find High-Ticket Web, SEO &amp; Agency Clients in 60 Seconds</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #f8fafc;
      --surface: #ffffff;
      --obsidian: #0d1017;
      --cobalt: #2563eb;
      --indigo: #4f46e5;
      --emerald: #059669;
      --txt: #0f172a;
      --muted: #64748b;
      --bd: #e2e8f0;
    }
    * { box-sizing: border-box; }
    html { scroll-behavior: smooth; }
    body {
      margin: 0;
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: var(--bg);
      color: var(--txt);
      line-height: 1.6;
    }
    a { color: inherit; text-decoration: none; }
    .container { max-width: 1140px; margin: 0 auto; padding: 0 20px; }

    /* Sticky Navbar */
    .nav {
      position: sticky; top: 0; z-index: 50;
      background: rgba(13, 16, 23, 0.94);
      backdrop-filter: blur(10px);
      border-bottom: 1px solid rgba(255, 255, 255, 0.08);
      color: #f8fafc;
    }
    .nav-inner {
      display: flex; align-items: center; justify-content: space-between;
      height: 64px; gap: 16px;
    }
    .brand { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 16px; letter-spacing: -0.02em; }
    .brand-badge {
      width: 34px; height: 34px; border-radius: 10px;
      background: linear-gradient(135deg, var(--cobalt), var(--indigo));
      display: grid; place-items: center; font-weight: 900; color: #fff; font-size: 16px;
      box-shadow: 0 4px 12px rgba(37, 99, 235, 0.45);
    }
    .nav-links { display: flex; gap: 24px; font-size: 13.5px; color: #cbd5e1; font-weight: 500; }
    .nav-links a:hover { color: #fff; }
    .nav-actions { display: flex; align-items: center; gap: 10px; }
    .btn {
      display: inline-flex; align-items: center; justify-content: center; gap: 8px;
      padding: 10px 18px; border-radius: 10px; font-weight: 700; font-size: 13.5px;
      cursor: pointer; border: none; transition: transform .15s, box-shadow .15s, background .15s;
    }
    .btn:hover { transform: translateY(-1px); }
    .btn-primary {
      background: linear-gradient(135deg, var(--cobalt), var(--indigo));
      color: #fff; box-shadow: 0 8px 20px rgba(37, 99, 235, 0.35);
    }
    .btn-ghost { background: rgba(255,255,255,0.08); color: #f8fafc; border: 1px solid rgba(255,255,255,0.16); }
    .btn-outline { background: #fff; color: var(--txt); border: 1px solid var(--bd); }
    .btn-emerald { background: linear-gradient(135deg, #059669, #10b981); color: #fff; box-shadow: 0 8px 20px rgba(5, 150, 105, 0.3); }

    /* Hero */
    .hero {
      background: radial-gradient(circle at top right, rgba(37, 99, 235, 0.22), transparent 48%),
                  radial-gradient(circle at bottom left, rgba(79, 70, 229, 0.18), transparent 45%),
                  var(--obsidian);
      color: #f8fafc;
      padding: 72px 0 64px;
      border-bottom: 1px solid rgba(255,255,255,0.08);
    }
    .hero-pill {
      display: inline-flex; align-items: center; gap: 8px;
      background: rgba(37, 99, 235, 0.16); border: 1px solid rgba(96, 165, 250, 0.35);
      color: #93c5fd; font-size: 12px; font-weight: 700; padding: 5px 14px; border-radius: 99px;
      margin-bottom: 20px;
    }
    .hero h1 {
      margin: 0 0 18px;
      font-size: clamp(32px, 5vw, 52px);
      line-height: 1.1; font-weight: 900; letter-spacing: -0.03em; max-width: 820px;
    }
    .hero h1 span {
      background: linear-gradient(135deg, #60a5fa, #a78bfa);
      -webkit-background-clip: text; -webkit-text-fill-color: transparent;
    }
    .hero p { font-size: 17px; color: #cbd5e1; max-width: 660px; margin: 0 0 28px; }
    .hero-ctas { display: flex; flex-wrap: wrap; gap: 12px; margin-bottom: 42px; }
    .metrics-strip {
      display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 14px;
      padding-top: 28px; border-top: 1px solid rgba(255,255,255,0.1);
    }
    .metric-box { background: rgba(255,255,255,0.04); border: 1px solid rgba(255,255,255,0.08); border-radius: 12px; padding: 14px 16px; }
    .metric-box b { font-size: 22px; color: #fff; display: block; }
    .metric-box span { font-size: 12px; color: #94a3b8; }

    /* Sections */
    .section { padding: 68px 0; }
    .section-head { text-align: center; max-width: 680px; margin: 0 auto 42px; }
    .section-head .eyebrow {
      font-size: 11.5px; font-weight: 800; text-transform: uppercase; letter-spacing: .08em;
      color: var(--cobalt); margin-bottom: 8px;
    }
    .section-head h2 { margin: 0 0 10px; font-size: clamp(24px, 3.5vw, 34px); font-weight: 800; letter-spacing: -0.02em; }
    .section-head p { margin: 0; color: var(--muted); font-size: 15px; }

    /* Feature Grid */
    .feat-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: 18px; }
    .feat-card {
      background: var(--surface); border: 1px solid var(--bd); border-radius: 16px; padding: 24px;
      box-shadow: 0 4px 16px rgba(15, 23, 42, 0.04); transition: transform .15s, border-color .15s;
    }
    .feat-card:hover { transform: translateY(-2px); border-color: #93c5fd; }
    .feat-icon {
      width: 42px; height: 42px; border-radius: 11px;
      background: #eff6ff; color: var(--cobalt); display: grid; place-items: center;
      font-size: 20px; margin-bottom: 14px; font-weight: 700;
    }
    .feat-card h3 { margin: 0 0 8px; font-size: 16.5px; font-weight: 800; }
    .feat-card p { margin: 0; font-size: 13.5px; color: var(--muted); }

    /* ROI Calculator */
    .roi-wrap {
      background: var(--obsidian); color: #f8fafc; border-radius: 22px; padding: 36px;
      display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 32px; align-items: center;
      box-shadow: 0 20px 50px rgba(13, 16, 23, 0.25);
    }
    .slider-group { margin-bottom: 22px; }
    .slider-label { display: flex; justify-content: space-between; font-size: 13.5px; font-weight: 600; margin-bottom: 8px; color: #e2e8f0; }
    .slider-label b { color: #60a5fa; font-size: 15px; }
    input[type="range"] { width: 100%; accent-color: #3b82f6; cursor: pointer; }
    .roi-result {
      background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.12);
      border-radius: 16px; padding: 24px;
    }
    .roi-stat-row { display: flex; justify-content: space-between; padding: 10px 0; border-bottom: 1px solid rgba(255,255,255,0.08); font-size: 14px; }
    .roi-stat-row:last-of-type { border-bottom: none; }
    .roi-big { font-size: 36px; font-weight: 900; color: #34d399; margin: 8px 0 4px; letter-spacing: -0.02em; }

    /* Pricing Grid */
    .billing-toggle {
      display: inline-flex; background: #e2e8f0; padding: 4px; border-radius: 12px; gap: 4px; margin-top: 14px;
    }
    .billing-btn {
      padding: 8px 16px; border: none; border-radius: 9px; font-size: 13px; font-weight: 700;
      cursor: pointer; background: transparent; color: #475569;
    }
    .billing-btn.active { background: #fff; color: var(--txt); box-shadow: 0 2px 8px rgba(0,0,0,0.08); }
    .pricing-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(245px, 1fr)); gap: 16px; align-items: stretch; }
    .price-card {
      background: var(--surface); border: 1px solid var(--bd); border-radius: 18px; padding: 24px;
      display: flex; flex-direction: column; justify-content: space-between; position: relative;
    }
    .price-card.pop { border: 2px solid var(--indigo); box-shadow: 0 16px 36px rgba(79, 70, 229, 0.14); }
    .price-card.ltd { border: 2px solid #d97706; background: linear-gradient(180deg, #fffbeb 0%, #ffffff 35%); }
    .pop-tag {
      position: absolute; top: -12px; right: 16px;
      background: linear-gradient(135deg, var(--cobalt), var(--indigo)); color: #fff;
      font-size: 10.5px; font-weight: 800; padding: 4px 10px; border-radius: 99px; text-transform: uppercase;
    }
    .price-num { font-size: 34px; font-weight: 900; margin: 10px 0 4px; color: var(--txt); }
    .price-sub { font-size: 12px; color: var(--emerald); font-weight: 700; min-height: 18px; }
    .price-list { padding-left: 18px; margin: 16px 0 22px; font-size: 13px; color: #475569; line-height: 1.8; }

    /* FAQ */
    .faq-list { max-width: 780px; margin: 0 auto; display: flex; flex-direction: column; gap: 12px; }
    details.faq-item {
      background: var(--surface); border: 1px solid var(--bd); border-radius: 12px; padding: 16px 20px;
    }
    details.faq-item summary { font-weight: 700; font-size: 14.5px; cursor: pointer; list-style: none; display: flex; justify-content: space-between; align-items: center; }
    details.faq-item p { margin: 10px 0 0; font-size: 13.5px; color: var(--muted); }

    footer {
      background: var(--obsidian); color: #94a3b8; padding: 36px 0; font-size: 13px;
      border-top: 1px solid rgba(255,255,255,0.08);
    }
    @media (max-width: 720px) {
      .nav-links { display: none; }
      .hero { padding: 48px 0 44px; }
      .roi-wrap { padding: 22px; }
    }
  </style>
</head>
<body>
  <header class="nav">
    <div class="container nav-inner">
      <a href="/welcome" class="brand">
        <span class="brand-badge">L</span>
        <span>Lead &amp; Job Agent</span>
      </a>
      <nav class="nav-links">
        <a href="#features">Features</a>
        <a href="#roi">ROI Calculator</a>
        <a href="#pricing">Pricing</a>
        <a href="#faq">FAQ</a>
      </nav>
      <div class="nav-actions">
        <a href="/" class="btn btn-ghost">Sign In</a>
        <a href="/?auth=register" class="btn btn-primary">Start Free Trial →</a>
      </div>
    </div>
  </header>

  <section class="hero">
    <div class="container">
      <div class="hero-pill">⚡ Built for Web Agencies, SEO Freelancers &amp; Growth Consultants</div>
      <h1>Find High-Ticket <span>Website, SEO &amp; App Clients</span> in 60 Seconds.</h1>
      <p>
        Stop paying for expensive scraping credits. Discover businesses without websites, outdated WordPress/Shopify builds,
        broken SSL, and low PageSpeed — then send White-Label Live Audits, Website Mockups, Proposals with UPI links, and Tracked Emails from one workspace.
      </p>
      <div class="hero-ctas">
        <a href="/?auth=register" class="btn btn-primary" style="padding:13px 24px;font-size:15px">🚀 Create Free Account</a>
        <a href="/" class="btn btn-ghost" style="padding:13px 22px;font-size:15px">Open Live Dashboard</a>
        <a href="#roi" class="btn btn-emerald" style="padding:13px 22px;font-size:15px">📈 Calculate Your ROI</a>
      </div>
      <div class="metrics-strip">
        <div class="metric-box"><b>6+ Live Sources</b><span>OSM, JustDial, IndiaMART, Yelp, YellowPages &amp; Places</span></div>
        <div class="metric-box"><b>60-Sec Audits</b><span>Real SSL, MX email, DNS &amp; PageSpeed checks (<code>/audit/:id</code>)</span></div>
        <div class="metric-box"><b>1-Click Proposals</b><span>Interactive packages + instant UPI payment links (<code>/proposal/:id</code>)</span></div>
        <div class="metric-box"><b>Zero Lock-In</b><span>Use built-in free scrapers or plug in your own API keys</span></div>
      </div>
    </div>
  </section>

  <section class="section" id="features">
    <div class="container">
      <div class="section-head">
        <div class="eyebrow">All-In-One Client Acquisition Engine</div>
        <h2>Everything Needed From Discovery to Paid Invoice</h2>
        <p>Every workflow in <strong>${safeHost}</strong> is designed to turn cold local businesses into warm, high-converting deals.</p>
      </div>
      <div class="feat-grid">
        <div class="feat-card">
          <div class="feat-icon">🎯</div>
          <h3>Multi-Source Lead Finder</h3>
          <p>Filter by city, business niche, and CMS/platform (No Website, WordPress, Wix, Shopify, GoDaddy) with instant issue detection and phone/email extraction.</p>
        </div>
        <div class="feat-card">
          <div class="feat-icon">📊</div>
          <h3>Live 6-Point Tech Audit</h3>
          <p>Generate a shareable client link (<code>/audit/:id</code>) showing real SSL expiry, missing SEO tags, mobile speed, and white-label agency branding.</p>
        </div>
        <div class="feat-card">
          <div class="feat-icon">🧾</div>
          <h3>Client Proposals + UPI Pay</h3>
          <p>Create bespoke 3-tier proposals (<code>/proposal/:id</code>) with Starter/Growth/Scale pricing, direct UPI payment links, and 1-click CRM acceptance sync.</p>
        </div>
        <div class="feat-card">
          <div class="feat-icon">🎨</div>
          <h3>1-Click Website Mockups</h3>
          <p>Show — don't just tell. Generate a niche-tailored live redesign preview (<code>/mockup/:id</code>) personalized with the prospect's name, city, and WhatsApp button.</p>
        </div>
        <div class="feat-card">
          <div class="feat-icon">👁️</div>
          <h3>Direct Email + Open Pixel</h3>
          <p>Connect Resend or Brevo in My Profile to send outreach directly inside the app and log real-time <code>Opened (Nx)</code> alerts in your CRM.</p>
        </div>
        <div class="feat-card">
          <div class="feat-icon">💬</div>
          <h3>WhatsApp Spin-Tax &amp; CRM</h3>
          <p>Prevent WhatsApp bans with randomized variations, Day-3 follow-up reminders, Cold Calling objection scripts, and Kanban pipeline tracking.</p>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="roi" style="padding-top:10px">
    <div class="container">
      <div class="roi-wrap">
        <div>
          <div style="font-size:11.5px;font-weight:800;color:#60a5fa;text-transform:uppercase;letter-spacing:.08em;margin-bottom:8px">Interactive ROI Calculator</div>
          <h2 style="margin:0 0 12px;font-size:28px;font-weight:900">1 Website Deal Pays for 4+ Years of Pro</h2>
          <p style="margin:0 0 26px;color:#94a3b8;font-size:14px">Adjust the sliders to estimate your monthly agency revenue using conservative 2% cold outreach conversion.</p>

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
          <div style="font-size:12px;color:#94a3b8;text-transform:uppercase;font-weight:700">Estimated Monthly Revenue</div>
          <div class="roi-big" id="roiRev">₹80,000 / mo</div>
          <div style="font-size:12.5px;color:#cbd5e1;margin-bottom:16px">At conservative 2% close rate (<b id="roiDeals">4</b> closed clients/mo)</div>
          <div class="roi-stat-row"><span>Freelancer Pro Cost</span><b>₹499 / mo</b></div>
          <div class="roi-stat-row"><span>Net Estimated Profit</span><b id="roiProfit" style="color:#34d399">₹79,501 / mo</b></div>
          <div class="roi-stat-row"><span>Return on Subscription</span><b id="roiMult" style="color:#60a5fa">160x ROI</b></div>
          <a href="/?auth=register&plan=pro" class="btn btn-primary" style="width:100%;margin-top:16px">Start Closing Clients Today →</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="pricing">
    <div class="container">
      <div class="section-head">
        <div class="eyebrow">Simple, Transparent Pricing</div>
        <h2>Start Free. Upgrade Only When You Scale.</h2>
        <p>Promo codes available inside checkout: use <code>LAUNCH50</code> (50% off) or <code>PRO7FREE</code> (7-day Pro trial).</p>
        <div class="billing-toggle">
          <button type="button" class="billing-btn active" id="billMonthly" onclick="setLandingCycle('monthly')">Monthly</button>
          <button type="button" class="billing-btn" id="billAnnual" onclick="setLandingCycle('annual')">Annual (Save 25%)</button>
        </div>
      </div>

      <div class="pricing-grid">
        <div class="price-card">
          <div>
            <div style="font-size:12px;font-weight:800;color:var(--muted);text-transform:uppercase">🌱 Free Starter</div>
            <div class="price-num">₹0 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ forever</span></div>
            <div class="price-sub">No credit card required</div>
            <ul class="price-list">
              <li><b>10 Leads</b> per day</li>
              <li><b>1 Location · 1 Category · 1 Tech</b></li>
              <li>Website Pitch Generator</li>
              <li>Standard 6-Point Audit Link</li>
              <li>Top 10 CSV Export</li>
            </ul>
          </div>
          <a href="/?auth=register&plan=free" class="btn btn-outline">Start Free</a>
        </div>

        <div class="price-card pop">
          <span class="pop-tag">Most Popular</span>
          <div>
            <div style="font-size:12px;font-weight:800;color:var(--indigo);text-transform:uppercase">🚀 Freelancer Pro</div>
            <div class="price-num" id="proPriceTxt">₹499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span></div>
            <div class="price-sub" id="proSubTxt">Just ₹16/day · Code PRO7FREE for 7-day trial</div>
            <ul class="price-list">
              <li><b>150 Leads</b> per day (4,500/mo)</li>
              <li><b>Up to 5 Locations · 5 Categories · 5 Tech</b></li>
              <li>All 6 Service Pitches + AI Personalize</li>
              <li>Live Client Proposals + UPI Links</li>
              <li>1-Click Website Mockup Previews</li>
              <li>Unlimited CSV Export &amp; Spin-tax</li>
            </ul>
          </div>
          <a href="/?auth=register&plan=pro" class="btn btn-primary">Get Freelancer Pro →</a>
        </div>

        <div class="price-card">
          <div>
            <div style="font-size:12px;font-weight:800;color:var(--emerald);text-transform:uppercase">🏢 Agency Unlimited</div>
            <div class="price-num" id="agencyPriceTxt">₹1,499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span></div>
            <div class="price-sub" id="agencySubTxt">Multi-city &amp; team scale</div>
            <ul class="price-list">
              <li><b>Unlimited Leads</b> &amp; Filters</li>
              <li><b>White-Label Audits &amp; Proposals</b> (Logo + Brand Color)</li>
              <li>Direct Email Sender + Open Tracking</li>
              <li>Mini CRM Pipeline + Follow-ups</li>
              <li>Priority Scraping &amp; Team Visibility</li>
            </ul>
          </div>
          <a href="/?auth=register&plan=agency" class="btn btn-emerald">Get Agency Unlimited →</a>
        </div>

        <div class="price-card ltd">
          <span class="pop-tag" style="background:linear-gradient(135deg,#d97706,#ea580c)">Limited Offer</span>
          <div>
            <div style="font-size:12px;font-weight:800;color:#b45309;text-transform:uppercase">👑 Founder Lifetime Deal</div>
            <div class="price-num">₹2,999 <span style="font-size:13px;font-weight:500;color:var(--muted)">one-time</span></div>
            <div class="price-sub" style="color:#b45309">Zero monthly fees forever</div>
            <ul class="price-list">
              <li><b>Full Agency Unlimited</b> access forever</li>
              <li><b>Lifetime Updates</b> &amp; new scrapers</li>
              <li>White-Label Proposals, Mockups &amp; Audits</li>
              <li>Direct WhatsApp VIP Support</li>
            </ul>
          </div>
          <a href="https://wa.me/918109567672?text=Hi%20Praveen,%20I%20want%20the%20Founder%20Lifetime%20Deal%20(%E2%82%B92999)%20for%20Lead%20%26%20Job%20Agent!" target="_blank" class="btn" style="background:#d97706;color:#fff">Claim Lifetime Access 💬</a>
        </div>
      </div>
    </div>
  </section>

  <section class="section" id="faq" style="padding-top:10px">
    <div class="container">
      <div class="section-head">
        <div class="eyebrow">Frequently Asked Questions</div>
        <h2>Got Questions? We Have Answers.</h2>
      </div>
      <div class="faq-list">
        <details class="faq-item" open>
          <summary>Do I need paid external API keys to find leads? <span>+</span></summary>
          <p>No! Lead &amp; Job Agent includes free built-in scrapers (OpenStreetMap, JustDial, IndiaMART, YellowPages) out of the box. You can optionally add Google Places, Serper, PageSpeed, Gemini/OpenAI, or Resend keys in My Profile.</p>
        </details>
        <details class="faq-item">
          <summary>How do Client Proposals &amp; Website Mockups help close deals faster? <span>+</span></summary>
          <p>Instead of sending boring text emails, generate a personalized <code>/proposal/:id</code> (with your agency branding and UPI payment link) and a live <code>/mockup/:id</code> website preview tailored to that business in one click.</p>
        </details>
        <details class="faq-item">
          <summary>Can I pay via UPI (Google Pay / PhonePe / Paytm) instead of cards? <span>+</span></summary>
          <p>Yes! Razorpay supports UPI, cards, and netbanking automatically when configured, and you can also activate via instant WhatsApp UPI verification in under 5 minutes.</p>
        </details>
        <details class="faq-item">
          <summary>How does the Referral Program work? <span>+</span></summary>
          <p>Copy your unique referral link inside <b>My Profile → Basic Info → Refer &amp; Earn</b> and share it with fellow freelancers or agency owners to track signups and upgrades automatically.</p>
        </details>
      </div>
    </div>
  </section>

  <footer>
    <div class="container" style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px">
      <div><b style="color:#fff">Lead &amp; Job Agent</b> &bull; Built for Modern Agencies &amp; Freelancers</div>
      <div style="display:flex;gap:18px">
        <a href="/">Dashboard</a>
        <a href="/?auth=register">Create Account</a>
        <a href="https://wa.me/918109567672" target="_blank">WhatsApp Support</a>
      </div>
    </div>
  </footer>

  <script>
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
        document.getElementById('proSubTxt').textContent = 'Just ₹16/day · Code PRO7FREE for 7-day trial';
        document.getElementById('agencyPriceTxt').innerHTML = '₹1,499 <span style="font-size:13px;font-weight:500;color:var(--muted)">/ month</span>';
        document.getElementById('agencySubTxt').textContent = 'Multi-city & team scale';
      }
    }
    calcROI();
  </script>
</body>
</html>`;
}

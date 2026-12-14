// Lead & Job Agent – zero-dependency local web app.  Run:  node server.js
import http from 'node:http';
import crypto from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { findLeads, CATEGORIES } from './lib/leads.js';
import { findJobs, REGIONS } from './lib/jobs.js';
import { analyzeSite, pool } from './lib/detect.js';
import { execFile } from 'node:child_process';
import { getProfile, saveProfile, getApplications, upsertApplication, upsertApplications, deleteApplication, coverLetter, pitchEmail } from './lib/apply.js';
import {
  registerUser,
  loginUser,
  resetUserPassword,
  verifyToken,
  getUserById,
  getUserProfile,
  saveUserProfile,
  getUserApplications,
  upsertUserApplication,
  deleteUserApplication,
  upsertUserApplicationsBulk,
  isUserSuperAdmin,
  getAdminUsers,
  getAdminPitches,
  getAdminStats,
  getAdminActivity,
  getUserQuota,
  incrementLeadsUsed,
  updateUserPlan,
  updateAdminUserAccess
} from './lib/auth.js';
import {
  dbSaveLead,
  dbGetSavedLists,
  dbGetSavedListById,
  dbCreateSavedList,
  dbDeleteSavedList,
  dbGetReferralStats
} from './lib/db.js';
import { createAuditRecord, getAuditRecord, updateAuditRecord, renderAuditHTML, runLiveTechAudit } from './lib/audit.js';
import { renderLandingHTML } from './lib/landing.js';
import { createProposalRecord, getProposalRecord, acceptProposalRecord, renderProposalHTML } from './lib/proposal.js';
import { createMockupRecord, getMockupRecord, renderMockupHTML } from './lib/mockup.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3777;
const getIp = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();

const DATA_DIR = path.join(__dirname, 'data');
const EMAIL_OPENS_FILE = path.join(DATA_DIR, 'email_opens.json');
const TRANSPARENT_GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
let emailOpensCache = null;

async function loadEmailOpens() {
  if (emailOpensCache) return emailOpensCache;
  try {
    emailOpensCache = JSON.parse(await readFile(EMAIL_OPENS_FILE, 'utf8'));
  } catch {
    emailOpensCache = {};
  }
  return emailOpensCache;
}

async function saveEmailOpens(store) {
  emailOpensCache = store;
  try {
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(EMAIL_OPENS_FILE, JSON.stringify(store, null, 2));
  } catch {}
}

function getPlanPricing(plan = 'pro', billingCycle = 'monthly') {
  const targetPlan = plan === 'agency' ? 'agency' : 'pro';
  const cycle = ['monthly', 'annual', 'lifetime'].includes(billingCycle) ? billingCycle : 'monthly';
  if (cycle === 'lifetime') return { plan: targetPlan, cycle: 'lifetime', baseInr: 2999, durationDays: 0 };
  if (cycle === 'annual') {
    return { plan: targetPlan, cycle: 'annual', baseInr: targetPlan === 'agency' ? 12999 : 4499, durationDays: 365 };
  }
  return { plan: targetPlan, cycle: 'monthly', baseInr: targetPlan === 'agency' ? 1499 : 499, durationDays: 30 };
}

function getPromoCatalog() {
  const base = {
    LAUNCH50: { discountPct: 50, label: '50% Launch Offer' },
    SAVE20: { discountPct: 20, label: '20% Discount' },
    PRO7FREE: { freeTrialDays: 7, plan: 'pro', label: '7-Day Free Pro Trial' }
  };
  if (process.env.PROMO_CODES) {
    try {
      const extra = JSON.parse(process.env.PROMO_CODES);
      if (extra && typeof extra === 'object') {
        for (const [k, v] of Object.entries(extra)) {
          base[String(k).toUpperCase()] = v;
        }
      }
    } catch {}
  }
  return base;
}

function decodeCompactFallback(parsedUrl) {
  const raw = parsedUrl.searchParams.get('data');
  if (!raw) return null;
  try {
    return JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

async function body(req) {
  let s = '';
  for await (const c of req) s += c;
  return s ? JSON.parse(s) : {};
}

async function getAuthUserId(req) {
  const h = req.headers['authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : null;
  if (!token) return null;
  return await verifyToken(token);
}

function stream(res) {
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache' });
  return (obj) => res.write(JSON.stringify(obj) + '\n');
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedReqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedReqUrl.pathname;
    if (req.method === 'GET' && (pathname === '/' || pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(await readFile(path.join(__dirname, 'public', 'index.html')));
    }
    if (req.method === 'GET' && pathname === '/welcome') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderLandingHTML(req.headers.host || `localhost:${PORT}`));
    }
    if (req.method === 'GET' && req.url === '/api/meta') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end(JSON.stringify({ categories: Object.keys(CATEGORIES), regions: Object.keys(REGIONS) }));
    }
    if (req.method === 'POST' && req.url === '/api/leads') {
      const b = await body(req);
      const send = stream(res);
      const ctrl = new AbortController();
      req.on('close', () => ctrl.abort());

      // Daily Quota Verification
      const uid = await getAuthUserId(req);
      const quota = await getUserQuota(uid);
      if (!quota.canSearch) {
        send({
          stage: 'limit_reached',
          plan: quota.plan,
          used: quota.usedToday,
          limit: quota.limit,
          msg: `Daily lead limit of ${quota.limit} reached for ${quota.plan.toUpperCase()} plan. Upgrade to Pro for unlimited leads!`
        });
        return res.end();
      }

      let leadsStreamedThisRun = 0;
      const maxAllowedThisRun = quota.isUnlimited ? 500 : quota.remaining;

      // Enforce plan-based slot limits (Free: 1, Pro: 5, Agency: Unlimited)
      const slotLimit = quota.isUnlimited ? 100 : (quota.plan === 'pro' ? 5 : 1);
      const cleanAreas = Array.isArray(b.areas) ? b.areas.slice(0, slotLimit) : (b.areas ? [b.areas] : []);
      const cleanCats = Array.isArray(b.categories) ? b.categories.slice(0, slotLimit) : (b.categories ? [b.categories] : []);
      const rawPlats = b.platform || b.platforms || ['all'];
      const cleanPlats = Array.isArray(rawPlats) ? rawPlats.slice(0, slotLimit) : [rawPlats];

      const userProf = uid ? await getUserProfile(uid) : await getProfile();
      const apiKeys = {
        googlePlacesKey: userProf?.googlePlacesKey || process.env.GOOGLE_PLACES_API_KEY || '',
        serperKey: userProf?.serperKey || process.env.SERPER_API_KEY || '',
        foursquareKey: userProf?.foursquareKey || process.env.FOURSQUARE_API_KEY || '',
        yelpKey: userProf?.yelpKey || process.env.YELP_API_KEY || '',
        hunterKey: userProf?.hunterKey || process.env.HUNTER_API_KEY || ''
      };

      try {
        const r = await findLeads({
          ...b,
          areas: cleanAreas,
          categories: cleanCats,
          platform: cleanPlats,
          platforms: cleanPlats,
          apiKeys,
          maxScan: Math.min(Number(b.maxScan) || 200, 500),
          signal: ctrl.signal,
          onProgress: (m) => {
            if (m && m.stage === 'lead' && m.lead) {
              if (leadsStreamedThisRun >= maxAllowedThisRun) {
                if (!res.writableEnded) {
                  send({
                    stage: 'limit_reached',
                    plan: quota.plan,
                    used: quota.limit,
                    limit: quota.limit,
                    msg: `Daily lead limit of ${quota.limit} reached for ${quota.plan.toUpperCase()} plan. Upgrade to Pro for unlimited leads!`
                  });
                }
                ctrl.abort();
                return;
              }
              leadsStreamedThisRun++;
              dbSaveLead(m.lead);
            }
            if (!res.writableEnded) send(m);
          }
        });
        if (leadsStreamedThisRun > 0 && uid) {
          await incrementLeadsUsed(uid, leadsStreamedThisRun);
        }
        if (r && Array.isArray(r.leads)) {
          for (const ld of r.leads) dbSaveLead(ld);
        }
        if (!res.writableEnded) send({ stage: 'result', ...r });
      } catch (e) {
        if (!res.writableEnded && e.name !== 'AbortError') send({ stage: 'error', msg: e.message });
      }
      return !res.writableEnded && res.end();
    }
    if (req.method === 'POST' && req.url === '/api/check-urls') {
      const b = await body(req);
      const urls = String(b.urls || '').split(/[\s,]+/).filter(Boolean).slice(0, 300);
      const send = stream(res);
      let done = 0;
      await pool(urls, 8, async (u) => {
        const a = await analyzeSite(u);
        done++;
        const ld = { name: a.title || u, category: '', address: '', website: a.finalUrl || u, ...a };
        dbSaveLead(ld);
        send({ stage: 'lead', lead: ld });
        send({ stage: 'progress', done, total: urls.length });
      });
      send({ stage: 'done', msg: `Checked ${urls.length} websites.` });
      return res.end();
    }
    if (req.method === 'POST' && req.url === '/api/jobs') {
      const b = await body(req);
      const send = stream(res);
      try {
        const uid = await getAuthUserId(req);
        const prof = uid ? await getUserProfile(uid) : await getProfile();
        const r = await findJobs({ ...b, profile: prof, onProgress: send });
        send({ stage: 'result', ...r });
      } catch (e) { send({ stage: 'error', msg: e.message }); }
      return res.end();
    }
    // ----- Apply assistant & Auth -----
    const json = (obj) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(obj)); };

    // Auth endpoints
    if (req.method === 'POST' && req.url === '/api/auth/register') {
      const b = await body(req);
      try {
        const r = await registerUser(b, getIp(req));
        return json(r);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'POST' && req.url === '/api/auth/login') {
      const b = await body(req);
      try {
        const r = await loginUser(b, getIp(req));
        return json(r);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'POST' && req.url === '/api/auth/reset-password') {
      const b = await body(req);
      try {
        const r = await resetUserPassword(b, getIp(req));
        return json(r);
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'GET' && req.url === '/api/auth/me') {
      const uid = await getAuthUserId(req);
      if (!uid) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Unauthorized' }));
      }
      const user = await getUserById(uid);
      const profile = await getUserProfile(uid);
      const quota = await getUserQuota(uid);
      return json({ user, profile, quota });
    }

    if (req.method === 'POST' && req.url === '/api/user/upgrade') {
      const uid = await getAuthUserId(req);
      if (!uid) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Unauthorized' }));
      }
      const isSuper = await isUserSuperAdmin(uid);
      const allowDemo = process.env.ALLOW_DEMO_UPGRADE === 'true';
      if (!isSuper && !allowDemo) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Instant demo switch is disabled in production. Please use Razorpay checkout, a valid promo code, or UPI/WhatsApp activation.' }));
      }
      const b = await body(req);
      const plan = b.plan || 'pro';
      const durationDays = b.durationDays !== undefined ? Number(b.durationDays) : 30;
      await updateUserPlan(uid, plan, durationDays);
      const user = await getUserById(uid);
      const quota = await getUserQuota(uid);
      return json({ success: true, user, quota });
    }

    if (req.method === 'GET' && pathname === '/api/user/referrals') {
      const uid = await getAuthUserId(req);
      if (!uid) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Unauthorized' }));
      }
      const stats = await dbGetReferralStats(uid);
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      return json({
        ok: true,
        referralCode: uid,
        referralUrl: `${protocol}://${host}/?ref=${encodeURIComponent(uid)}&auth=register`,
        ...stats
      });
    }

    // ----- AI Pitch Personalizer (BYOK Gemini / OpenAI) -----
    if (req.method === 'POST' && req.url === '/api/ai/personalize-pitch') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { lead, channel = 'email', service = 'web', tone = 'friendly' } = await body(req);
      if (!lead) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Lead data is required.' }));
      }
      const provider = String(prof?.aiProvider || 'gemini').toLowerCase();
      const apiKey = String(prof?.aiApiKey || (provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY) || '').trim();
      if (!apiKey) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Add your Gemini or OpenAI API key in My Profile → AI & Data API Keys first.' }));
      }

      const senderName = prof?.name || 'Digital Growth Consultant';
      const senderTitle = prof?.title || 'Senior Web & Growth Specialist';
      const senderContact = [prof?.phone, prof?.email].filter(Boolean).join(' | ');
      const prompt = `Write a concise, high-converting ${channel} outreach pitch (${tone} tone) for service "${service}".
Prospect: Name="${lead.name}", Niche="${lead.category || 'business'}", Address="${lead.address || ''}", Website="${lead.website || 'None'}", Platform="${lead.platform || ''}", Issues="${(lead.opportunities || []).join('; ')}".
Sender: "${senderName}" (${senderTitle}), Contact: "${senderContact}".
Return strictly valid JSON: {"subject": "...", "body": "..."}. Keep body under 140 words, natural and human-like.`;

      try {
        let rawText = '';
        if (provider === 'openai') {
          const r = await fetch('https://api.openai.com/v1/chat/completions', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }], temperature: 0.7 }),
            signal: AbortSignal.timeout(20000)
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error?.message || `OpenAI HTTP ${r.status}`);
          rawText = j.choices?.[0]?.message?.content || '';
        } else {
          const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
            signal: AbortSignal.timeout(20000)
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.error?.message || `Gemini HTTP ${r.status}`);
          rawText = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
        }

        let subject = `Quick idea for ${lead.name}`;
        let pitchBody = rawText.trim();
        const jsonMatch = rawText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          try {
            const parsed = JSON.parse(jsonMatch[0]);
            if (parsed.subject) subject = parsed.subject;
            if (parsed.body) pitchBody = parsed.body;
          } catch {}
        }
        return json({ ok: true, provider, subject, body: pitchBody });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: `AI error: ${err.message}` }));
      }
    }

    // ----- Promo / Coupon Codes & Razorpay Payment Checkout -----
    if (req.method === 'POST' && pathname === '/api/payments/apply-coupon') {
      const b = await body(req);
      const code = String(b.code || '').trim().toUpperCase();
      const promoMap = getPromoCatalog();
      const promo = promoMap[code];
      if (!promo) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Invalid or expired promo code.' }));
      }

      if (promo.freeTrialDays) {
        const uid = await getAuthUserId(req);
        if (!uid) {
          res.writeHead(401, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Please sign in first to activate your free trial code.' }));
        }
        const prof = (await getUserProfile(uid)) || {};
        const used = Array.isArray(prof.usedCoupons) ? prof.usedCoupons : [];
        if (used.includes(code)) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: `Promo code ${code} has already been redeemed on your account.` }));
        }
        const targetPlan = promo.plan === 'agency' ? 'agency' : 'pro';
        await updateUserPlan(uid, targetPlan, Number(promo.freeTrialDays));
        await saveUserProfile(uid, { usedCoupons: [...used, code] });
        const user = await getUserById(uid);
        const quota = await getUserQuota(uid);
        return json({
          ok: true,
          activated: true,
          code,
          plan: targetPlan,
          durationDays: Number(promo.freeTrialDays),
          label: promo.label,
          user,
          quota,
          message: `${promo.freeTrialDays}-Day ${targetPlan.toUpperCase()} trial activated!`
        });
      }

      const pricing = getPlanPricing(b.plan || 'pro', b.billingCycle || 'monthly');
      const discountPct = Math.min(95, Math.max(0, Number(promo.discountPct) || 0));
      const finalInr = Math.max(1, Math.round(pricing.baseInr * (1 - discountPct / 100)));
      return json({
        ok: true,
        activated: false,
        code,
        discountPct,
        label: promo.label || `${discountPct}% Off`,
        plan: pricing.plan,
        billingCycle: pricing.cycle,
        durationDays: pricing.durationDays,
        baseInr: pricing.baseInr,
        finalInr
      });
    }

    if (req.method === 'POST' && pathname === '/api/payments/create-order') {
      const b = await body(req);
      const pricing = getPlanPricing(b.plan || 'pro', b.billingCycle || 'monthly');
      const couponCode = String(b.couponCode || '').trim().toUpperCase();
      const promo = couponCode ? getPromoCatalog()[couponCode] : null;
      const discountPct = promo && promo.discountPct ? Math.min(95, Math.max(0, Number(promo.discountPct))) : 0;
      const finalInr = Math.max(1, Math.round(pricing.baseInr * (1 - discountPct / 100)));
      const amount = Math.max(100, finalInr * 100);
      const keyId = String(process.env.RAZORPAY_KEY_ID || '').trim();
      const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();

      if (keyId && keySecret) {
        try {
          const auth = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
          const r = await fetch('https://api.razorpay.com/v1/orders', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Basic ${auth}` },
            body: JSON.stringify({ amount, currency: 'INR', receipt: `lga_${pricing.plan}_${pricing.cycle}_${Date.now()}` }),
            signal: AbortSignal.timeout(12000)
          });
          const order = await r.json();
          if (!r.ok) throw new Error(order.error?.description || `Razorpay HTTP ${r.status}`);
          return json({
            ok: true,
            mode: 'razorpay',
            keyId,
            orderId: order.id,
            amount: order.amount,
            currency: order.currency || 'INR',
            plan: pricing.plan,
            billingCycle: pricing.cycle,
            durationDays: pricing.durationDays,
            couponCode: discountPct ? couponCode : '',
            finalInr
          });
        } catch (err) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: err.message }));
        }
      }

      return json({
        ok: true,
        mode: 'whatsapp_fallback',
        amount,
        currency: 'INR',
        plan: pricing.plan,
        billingCycle: pricing.cycle,
        durationDays: pricing.durationDays,
        couponCode: discountPct ? couponCode : '',
        finalInr,
        message: 'Configure RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET in environment variables for instant Razorpay UPI/Card Checkout.'
      });
    }

    if (req.method === 'POST' && pathname === '/api/payments/verify') {
      const uid = await getAuthUserId(req);
      if (!uid) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Please sign in before completing payment verification.' }));
      }
      const { orderId = '', paymentId = '', signature = '', plan = 'pro', billingCycle = 'monthly', couponCode = '' } = await body(req);
      const keySecret = String(process.env.RAZORPAY_KEY_SECRET || '').trim();
      if (!keySecret) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Razorpay secret not configured on server.' }));
      }
      const expected = crypto.createHmac('sha256', keySecret).update(`${orderId}|${paymentId}`).digest('hex');
      if (expected !== signature) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Invalid payment signature.' }));
      }
      const pricing = getPlanPricing(plan, billingCycle);
      const promo = couponCode ? getPromoCatalog()[String(couponCode).trim().toUpperCase()] : null;
      const discountPct = promo && promo.discountPct ? Math.min(95, Math.max(0, Number(promo.discountPct))) : 0;
      const finalInr = Math.max(1, Math.round(pricing.baseInr * (1 - discountPct / 100)));
      await updateUserPlan(uid, pricing.plan, pricing.durationDays);
      const user = await getUserById(uid);
      const quota = await getUserQuota(uid);
      return json({
        ok: true,
        user,
        quota,
        invoice: {
          invoiceNo: `INV-${Date.now().toString().slice(-6)}`,
          date: new Date().toISOString().slice(0, 10),
          plan: pricing.plan,
          billingCycle: pricing.cycle,
          amountInr: finalInr,
          paymentId
        }
      });
    }

    // ----- Super Admin Endpoints -----
    if (req.method === 'GET' && req.url === '/api/admin/stats') {
      const uid = await getAuthUserId(req);
      if (!uid) { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Unauthorized' })); }
      try {
        const stats = await getAdminStats(uid);
        return json(stats);
      } catch (err) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'GET' && req.url === '/api/admin/users') {
      const uid = await getAuthUserId(req);
      if (!uid) { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Unauthorized' })); }
      try {
        const users = await getAdminUsers(uid);
        return json(users);
      } catch (err) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'POST' && req.url === '/api/admin/users/access') {
      const uid = await getAuthUserId(req);
      if (!uid) { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Unauthorized' })); }
      try {
        const b = await body(req);
        const durationDays = b.durationDays !== undefined ? Number(b.durationDays) : 30;
        const updated = await updateAdminUserAccess(uid, b.userId, { role: b.role, plan: b.plan, durationDays });
        return json({ ok: true, user: updated });
      } catch (err) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'GET' && req.url.startsWith('/api/admin/pitches')) {
      const uid = await getAuthUserId(req);
      if (!uid) { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Unauthorized' })); }
      try {
        const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const userId = parsedUrl.searchParams.get('userId') || '';
        const channel = parsedUrl.searchParams.get('channel') || '';
        const search = parsedUrl.searchParams.get('search') || '';
        const limit = Number(parsedUrl.searchParams.get('limit')) || 500;
        const pitches = await getAdminPitches(uid, { userId, channel, search, limit });
        return json(pitches);
      } catch (err) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (req.method === 'GET' && req.url.startsWith('/api/admin/activity')) {
      const uid = await getAuthUserId(req);
      if (!uid) { res.writeHead(401, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ error: 'Unauthorized' })); }
      try {
        const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
        const limit = Number(parsedUrl.searchParams.get('limit')) || 50;
        const activity = await getAdminActivity(uid, { limit });
        return json(activity);
      } catch (err) {
        res.writeHead(403, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }

    if (req.url === '/api/profile') {
      const uid = await getAuthUserId(req);
      if (req.method === 'POST') {
        const b = await body(req);
        if (uid) {
          await saveUserProfile(uid, b);
          return json(await getUserProfile(uid));
        } else {
          await saveProfile(b);
          return json(await getProfile());
        }
      }
      if (uid) return json(await getUserProfile(uid));
      return json(await getProfile());
    }
    if (req.method === 'POST' && req.url === '/api/cover-letter') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { job } = await body(req);
      return json(coverLetter(job, prof));
    }
    if (req.method === 'POST' && req.url === '/api/pitch') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { lead, tone } = await body(req);
      return json(pitchEmail(lead, prof, tone));
    }
    if (req.url === '/api/applications') {
      const uid = await getAuthUserId(req);
      if (req.method === 'POST') {
        const a = await body(req);
        if (uid) return json(await upsertUserApplication(uid, a));
        return json(await upsertApplication(a));
      }
      if (req.method === 'DELETE') {
        const a = await body(req);
        if (uid) await deleteUserApplication(uid, a.url);
        else await deleteApplication(a.url);
        return json({ ok: true });
      }
      if (uid) return json(await getUserApplications(uid));
      return json(await getApplications());
    }
    if (req.url === '/api/applications/bulk' && req.method === 'POST') {
      const uid = await getAuthUserId(req);
      const { list } = await body(req);
      if (uid) return json(await upsertUserApplicationsBulk(uid, list || []));
      return json(await upsertApplications(list || []));
    }
    if (req.method === 'POST' && req.url === '/api/open-resume') {
      const p = await getProfile();
      const file = path.resolve(__dirname, p.resumeFile || '');
      if (process.platform === 'win32') execFile('explorer.exe', [`/select,${file}`]);
      return json({ ok: true, file });
    }
    if (req.method === 'GET' && req.url === '/api/resume') {
      const p = await getProfile();
      const file = path.resolve(__dirname, p.resumeFile || '');
      res.writeHead(200, {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename="${path.basename(file)}"`,
      });
      return res.end(await readFile(file));
    }
    if (req.method === 'POST' && req.url === '/api/audit/create') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { lead } = await body(req);
      if (!lead) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Lead data required' }));
      }
      let techAudit = null;
      if (lead.website) {
        try {
          techAudit = await runLiveTechAudit(lead.website, { includePageSpeed: false });
        } catch {}
      }
      const audit = createAuditRecord(lead, prof, techAudit);
      if (lead.website) {
        runLiveTechAudit(lead.website, { includePageSpeed: true, apiKey: prof?.pagespeedApiKey || '' })
          .then((fullTech) => { if (fullTech) updateAuditRecord(audit.id, { techAudit: fullTech }); })
          .catch(() => {});
      }
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      return json({ ...audit, fullUrl: `${protocol}://${host}${audit.url}`, techAudit });
    }
    if (req.method === 'POST' && req.url === '/api/audit/live-scan') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { url, auditId } = await body(req);
      if (!url) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Website URL is required' }));
      }
      const techAudit = await runLiveTechAudit(url, { includePageSpeed: true, apiKey: prof?.pagespeedApiKey || '' });
      if (auditId && techAudit) {
        updateAuditRecord(auditId, { techAudit });
      }
      return json({ ok: Boolean(techAudit), techAudit });
    }
    if (req.method === 'GET' && req.url.startsWith('/audit')) {
      const parsedUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
      const segments = parsedUrl.pathname.split('/').filter(Boolean);
      const auditId = segments[1];
      let record = auditId ? getAuditRecord(auditId) : null;

      if (!record && parsedUrl.searchParams.get('data')) {
        try {
          const decoded = JSON.parse(Buffer.from(parsedUrl.searchParams.get('data'), 'base64url').toString('utf8'));
          record = { lead: decoded.lead, profile: decoded.profile || {} };
        } catch {}
      }

      if (!record) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Audit Not Found</title></head><body style="font-family:sans-serif;text-align:center;padding:50px"><h2>Audit Report Not Found or Expired</h2><p>Please regenerate the audit report from the <a href="/">Lead & Job Agent Dashboard</a>.</p></body></html>`);
      }

      const html = renderAuditHTML(record.lead, record.profile, req.headers.host, record.techAudit || null);
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(html);
    }

    // ----- Interactive Client Proposal & UPI Links -----
    if (req.method === 'POST' && pathname === '/api/proposal/create') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { lead } = await body(req);
      if (!lead) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Lead data required' }));
      }
      const created = createProposalRecord(lead, prof, uid);
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      return json({ ...created, fullUrl: `${protocol}://${host}${created.url}` });
    }

    const proposalAcceptMatch = pathname.match(/^\/api\/proposal\/([^/]+)\/accept$/);
    if (req.method === 'POST' && proposalAcceptMatch) {
      const id = decodeURIComponent(proposalAcceptMatch[1]);
      const b = await body(req);
      let existing = getProposalRecord(id);
      if (!existing) {
        const decoded = decodeCompactFallback(parsedReqUrl);
        if (decoded?.lead) {
          existing = { id, lead: decoded.lead, profile: decoded.profile || {} };
        }
      }
      const rec = acceptProposalRecord(id, b, existing);
      if (!rec) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Proposal not found or expired' }));
      }
      if (rec.ownerUserId) {
        try {
          const pkgLabel = rec.acceptedPackage?.name || b.packageId || 'Selected Package';
          await upsertUserApplication(rec.ownerUserId, {
            kind: 'Lead',
            title: rec.lead?.name || 'Client Proposal',
            company: rec.lead?.category || 'Proposal',
            location: rec.lead?.address || '',
            url: rec.lead?.website || `proposal:${id}`,
            status: 'Meeting',
            dealValue: rec.acceptedPackage?.priceInr || 0,
            notes: `🎉 Proposal Accepted (${pkgLabel}) by ${b.clientName || 'Client'}${b.clientNote ? ' — ' + b.clientNote : ''}`
          });
        } catch {}
      }
      return json({ ok: true, record: rec });
    }

    if (req.method === 'GET' && pathname.startsWith('/proposal/')) {
      const segments = pathname.split('/').filter(Boolean);
      const proposalId = segments[1];
      let record = proposalId ? getProposalRecord(proposalId) : null;
      if (!record) {
        const decoded = decodeCompactFallback(parsedReqUrl);
        if (decoded?.lead) {
          record = { id: proposalId, lead: decoded.lead, profile: decoded.profile || {} };
        }
      }
      if (!record) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Proposal Not Found</title></head><body style="font-family:sans-serif;text-align:center;padding:50px"><h2>Proposal Not Found or Expired</h2><p>Please ask your consultant for an updated link from <a href="/">Lead &amp; Job Agent</a>.</p></body></html>`);
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderProposalHTML(record, req.headers.host || `localhost:${PORT}`));
    }

    // ----- Instant Website Mockup Preview (/mockup/:id) -----
    if (req.method === 'POST' && pathname === '/api/mockup/create') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { lead } = await body(req);
      if (!lead) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Lead data required' }));
      }
      const created = createMockupRecord(lead, prof);
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      return json({ ...created, fullUrl: `${protocol}://${host}${created.url}` });
    }

    if (req.method === 'GET' && pathname.startsWith('/mockup/')) {
      const segments = pathname.split('/').filter(Boolean);
      const mockupId = segments[1];
      let record = mockupId ? getMockupRecord(mockupId) : null;
      if (!record) {
        const decoded = decodeCompactFallback(parsedReqUrl);
        if (decoded?.lead) {
          record = { id: mockupId, lead: decoded.lead, profile: decoded.profile || {} };
        }
      }
      if (!record) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>Mockup Not Found</title></head><body style="font-family:sans-serif;text-align:center;padding:50px"><h2>Mockup Preview Not Found</h2><p>Return to <a href="/">Lead &amp; Job Agent</a>.</p></body></html>`);
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderMockupHTML(record.lead, record.profile));
    }

    // ----- Email Open Tracking Pixel & Direct Email Sender (Resend / Brevo) -----
    const trackGifMatch = pathname.match(/^\/api\/track\/open\/([a-zA-Z0-9_-]+)\.gif$/);
    if (req.method === 'GET' && trackGifMatch) {
      const trackId = trackGifMatch[1];
      res.writeHead(200, {
        'Content-Type': 'image/gif',
        'Content-Length': TRANSPARENT_GIF.length,
        'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate',
        Pragma: 'no-cache',
        Expires: '0'
      });
      res.end(TRANSPARENT_GIF);

      (async () => {
        try {
          const store = await loadEmailOpens();
          const entry = store[trackId];
          if (!entry) return;
          const now = new Date().toISOString();
          entry.opens = (Number(entry.opens) || 0) + 1;
          if (!entry.firstOpenedAt) entry.firstOpenedAt = now;
          entry.lastOpenedAt = now;
          await saveEmailOpens(store);
          if (entry.ownerUserId && entry.leadUrl) {
            await upsertUserApplication(entry.ownerUserId, {
              kind: 'Lead',
              title: entry.leadName || entry.to || 'Lead',
              url: entry.leadUrl,
              channel: 'Email',
              notes: `👁 Opened (${entry.opens}x) — ${entry.subject || 'Outreach Email'}`
            });
          }
        } catch {}
      })();
      return;
    }

    if (req.method === 'POST' && pathname === '/api/email/send') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { to, subject, body: textBody, lead } = await body(req);
      const cleanTo = String(to || '').trim();
      const cleanSubject = String(subject || '').trim();
      const cleanBody = String(textBody || '').trim();

      if (!cleanTo || !cleanTo.includes('@') || !cleanSubject || !cleanBody) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Valid recipient email, subject, and message body are required.' }));
      }

      const provider = String(prof?.emailProvider || process.env.EMAIL_PROVIDER || 'resend').toLowerCase();
      const apiKey = String(
        prof?.emailApiKey || (provider === 'brevo' ? process.env.BREVO_API_KEY : process.env.RESEND_API_KEY) || ''
      ).trim();
      const fromEmail = String(prof?.emailFrom || process.env.EMAIL_FROM || prof?.email || '').trim();
      const senderName = prof?.agencyName || prof?.name || 'Lead & Job Agent';

      if (!apiKey) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({
          error: 'Add your Resend or Brevo API key in My Profile → AI & Data API Keys to send emails directly.'
        }));
      }

      const trackId = crypto.randomBytes(6).toString('hex');
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const trackUrl = `${protocol}://${host}/api/track/open/${trackId}.gif`;

      const escHtml = (v) => String(v || '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
      const htmlBody = cleanBody
        .split(/\n{2,}/)
        .map((p) => `<p style="margin:0 0 12px;line-height:1.6">${escHtml(p).replace(/\n/g, '<br>')}</p>`)
        .join('');
      const htmlContent = `<div style="font-family:Segoe UI,Arial,sans-serif;font-size:14.5px;color:#0f172a">${htmlBody}<img src="${escHtml(trackUrl)}" width="1" height="1" alt="" style="display:none" /></div>`;

      try {
        let messageId = '';
        if (provider === 'brevo') {
          if (!fromEmail || !fromEmail.includes('@')) {
            throw new Error('Sender "From Email" is required for Brevo. Set it in My Profile → AI & Data API Keys.');
          }
          const r = await fetch('https://api.brevo.com/v3/smtp/email', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'api-key': apiKey },
            body: JSON.stringify({
              sender: { name: senderName, email: fromEmail },
              to: [{ email: cleanTo }],
              subject: cleanSubject,
              htmlContent,
              textContent: cleanBody
            }),
            signal: AbortSignal.timeout(15000)
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.message || `Brevo HTTP ${r.status}`);
          messageId = j.messageId || '';
        } else {
          const senderAddr = fromEmail && fromEmail.includes('@') ? `${senderName} <${fromEmail}>` : `${senderName} <onboarding@resend.dev>`;
          const r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
            body: JSON.stringify({
              from: senderAddr,
              to: [cleanTo],
              reply_to: prof?.email || undefined,
              subject: cleanSubject,
              html: htmlContent,
              text: cleanBody
            }),
            signal: AbortSignal.timeout(15000)
          });
          const j = await r.json();
          if (!r.ok) throw new Error(j.message || `Resend HTTP ${r.status}`);
          messageId = j.id || '';
        }

        const store = await loadEmailOpens();
        store[trackId] = {
          ownerUserId: uid || null,
          leadUrl: lead?.website || cleanTo,
          leadName: lead?.name || cleanTo,
          to: cleanTo,
          subject: cleanSubject,
          opens: 0,
          createdAt: new Date().toISOString()
        };
        await saveEmailOpens(store);

        if (uid) {
          try {
            await upsertUserApplication(uid, {
              kind: 'Lead',
              title: lead?.name || cleanTo,
              company: lead?.category || 'Outreach',
              location: lead?.address || '',
              url: lead?.website || cleanTo,
              status: 'Pitched',
              channel: 'Email',
              email: cleanTo,
              notes: `Direct Email Sent via ${provider.toUpperCase()} (Open tracking active)`
            });
          } catch {}
        }

        return json({ ok: true, provider, trackId, messageId });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: `Email send error: ${err.message}` }));
      }
    }

    // ----- Saved Lead Lists / Search History -----
    if (req.url === '/api/lists' || req.url.startsWith('/api/lists/')) {
      const uid = await getAuthUserId(req);
      const ownerId = uid || 'guest';
      const listId = req.url.startsWith('/api/lists/') ? decodeURIComponent(req.url.slice('/api/lists/'.length).split('?')[0]) : '';

      if (!listId && req.method === 'GET') {
        return json(await dbGetSavedLists(ownerId));
      }
      if (!listId && req.method === 'POST') {
        const b = await body(req);
        if (!b.name || !Array.isArray(b.leads) || !b.leads.length) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'List name and non-empty leads array required' }));
        }
        return json(await dbCreateSavedList(ownerId, b));
      }
      if (listId && req.method === 'GET') {
        const item = await dbGetSavedListById(ownerId, listId);
        if (!item) {
          res.writeHead(404, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Saved list not found' }));
        }
        return json(item);
      }
      if (listId && req.method === 'DELETE') {
        await dbDeleteSavedList(ownerId, listId);
        return json({ ok: true });
      }
    }
    res.writeHead(404); res.end('Not found');
  } catch (e) {
    if (!res.headersSent) res.writeHead(500);
    res.end(String(e.message || e));
  }
});

server.listen(PORT, () => {
  console.log(`\n  Lead & Job Agent running →  http://localhost:${PORT}\n`);
});

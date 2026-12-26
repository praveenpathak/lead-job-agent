// Lead & Job Agent – zero-dependency local web app.  Run:  node server.js
import http from 'node:http';
import crypto from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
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
import { listCampaigns, createCampaign, updateCampaignStatus, runCampaignBatch, processDueDrips, getDigestConfig, saveDigestConfig } from './lib/campaigns.js';
import { saveVideoAudit, getVideoRecord, getVideoFilePath, incrementVideoViews, renderVideoPageHTML } from './lib/video.js';
import { createPortalRecord, getPortalRecord, submitPortalOnboarding, renderPortalHTML } from './lib/portal.js';
import { getTeamData, addTeamMember, deleteTeamMember, assignLeadToMember, logMemberDeal } from './lib/team.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3777;
const getIp = (req) => String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || '').split(',')[0].trim();

const DATA_DIR = path.join(__dirname, 'data');
const EMAIL_OPENS_FILE = path.join(DATA_DIR, 'email_opens.json');
const TRANSPARENT_GIF = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64');
let emailOpensCache = null;
const guestDailyLeads = new Map(); // ip -> { date, count }
const GUEST_DAILY_LIMIT = 5;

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

async function sendTrackedEmail({ uid, prof, to, subject, textBody, lead, host, protocol = 'http' }) {
  const cleanTo = String(to || '').trim();
  const cleanSubject = String(subject || '').trim();
  const cleanBody = String(textBody || '').trim();
  if (!cleanTo || !cleanTo.includes('@') || !cleanSubject || !cleanBody) {
    return { ok: false, error: 'Valid recipient email, subject, and message body are required.' };
  }
  const provider = String(prof?.emailProvider || process.env.EMAIL_PROVIDER || 'resend').toLowerCase();
  const apiKey = String(
    prof?.emailApiKey || (provider === 'brevo' ? process.env.BREVO_API_KEY : process.env.RESEND_API_KEY) || ''
  ).trim();
  const fromEmail = String(prof?.emailFrom || process.env.EMAIL_FROM || prof?.email || '').trim();
  const senderName = prof?.agencyName || prof?.name || 'Lead & Job Agent';

  if (!apiKey) {
    return { ok: false, error: 'Add your Resend or Brevo API key in My Profile → AI & Data API Keys to send emails directly.' };
  }

  const trackId = crypto.randomBytes(6).toString('hex');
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

    return { ok: true, provider, trackId, messageId };
  } catch (err) {
    return { ok: false, error: `Email send error: ${err.message}` };
  }
}

function buildBuiltinClosingReplies(replyText = '', bizName = 'Client', dealValue = 25000) {
  const t = String(replyText || '').toLowerCase();
  if (/budget|price|cost|expensive|mehenga|kam hai|discount|rate/.test(t)) {
    return [
      { style: 'Value Anchor (ROI)', text: `Totally understand ${bizName}! Think of it this way — even 2 extra customers/month from the new mobile site covers the full ₹${Number(dealValue || 25000).toLocaleString('en-IN')} investment quickly. We can also start with a lighter Starter scope at ₹12,999 and upgrade later!` },
      { style: 'Split Milestone', text: `No problem at all — we can make cash flow super easy with 3 milestones: 40% to start, 30% on demo approval, and 30% after launch. Want me to send the updated milestone link?` },
      { style: 'Hinglish Warm', text: `Bilkul samajh sakta hu ji! Aapke budget ke hisaab se hum Starter package se start kar sakte hain jisme mobile website + WhatsApp button + Google Maps setup aa jayega. 5 min call karein finalizing ke liye?` }
    ];
  }
  if (/already|have website|agency|developer|vendor|designer/.test(t)) {
    return [
      { style: 'Compliment + Backup', text: `That's awesome you already have a team handling ${bizName}! Most of my clients use me only as a quick-win backup for speed fixes, festival banners, or landing pages without disturbing their main agency. Happy to share a 2-min comparison anytime.` },
      { style: 'Performance Gap', text: `Great to hear! I only reached out because your live audit showed a couple of small conversion leaks (speed/SEO) that are quick to fix in 48 hours. Mind if I send a 1-page checklist to pass to your current team?` },
      { style: 'Hinglish Soft Close', text: `Badhiya ji! Main current agency ko replace karne ke liye nahi bol raha — bas ek free 2-min audit report bhej raha hu jo aap unke saath bhi share kar sakte hain. Second opinion lene me koi nuksaan nahi!` }
    ];
  }
  if (/next month|later|busy|time|baad|abhi nahi/.test(t)) {
    return [
      { style: 'Low-Friction Reserve', text: `Completely respect your busy schedule! I'll keep your custom mockup preview saved for ${bizName} and drop a polite ping on the 1st of next month. Meanwhile, feel free to check the link anytime.` },
      { style: 'Quick Lock-In', text: `No rush at all! Just to save you time next month, want me to lock in the current launch offer pricing with no deposit required right now?` },
      { style: 'Hinglish Friendly', text: `Bilkul no issue ji! Main agle mahine aapko ek polite reminder bhej dunga. Agar beech me kabhi 5 min mile to bata dijiyega, hum live demo dekh lenge.` }
    ];
  }
  return [
    { style: 'Direct Call CTA', text: `Glad to hear from you! I've prepared a personalized live preview & 3-package proposal for ${bizName}. Are you free for a quick 10-minute WhatsApp call today at 4 PM or tomorrow at 11 AM?` },
    { style: 'Send Preview + Proposal', text: `Awesome! Here is the quick link to your custom website mockup and interactive proposal so you can review options at your convenience. Reply with your preferred package and we can kick off this week!` },
    { style: 'Hinglish Closer', text: `Thank you ji reply ke liye! Maine ${bizName} ke liye live website preview aur pricing proposal ready kar diya hai. Aaj shaam ya kal subah 5 minute call par finalize karein?` }
  ];
}

const server = http.createServer(async (req, res) => {
  try {
    const parsedReqUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = parsedReqUrl.pathname;
    if (req.method === 'GET' && pathname === '/') {
      if (parsedReqUrl.searchParams.has('auth') || parsedReqUrl.searchParams.has('ref')) {
        res.writeHead(302, { Location: `/app${parsedReqUrl.search}` });
        return res.end();
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderLandingHTML(req.headers.host || `localhost:${PORT}`));
    }
    if (req.method === 'GET' && (pathname === '/app' || pathname === '/dashboard' || pathname === '/index.html')) {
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

      // Daily Quota Verification (Strict Guest + Free + Pro + Agency enforcement)
      const uid = await getAuthUserId(req);
      const ip = getIp(req) || 'local';
      const todayKey = new Date().toISOString().slice(0, 10);
      let quota;
      let maxAllowedThisRun;

      if (!uid) {
        const gRec = guestDailyLeads.get(ip);
        const usedGuest = (gRec && gRec.date === todayKey) ? gRec.count : 0;
        const remGuest = Math.max(0, GUEST_DAILY_LIMIT - usedGuest);
        quota = { plan: 'guest', limit: GUEST_DAILY_LIMIT, usedToday: usedGuest, remaining: remGuest, isUnlimited: false, canSearch: remGuest > 0 };
        maxAllowedThisRun = remGuest;
        if (!quota.canSearch) {
          send({
            stage: 'limit_reached',
            requiresAuth: true,
            plan: 'guest',
            used: GUEST_DAILY_LIMIT,
            limit: GUEST_DAILY_LIMIT,
            msg: 'Guest preview limit (5 leads) reached. Sign in or create a free account to unlock 10+ daily leads!'
          });
          return res.end();
        }
      } else {
        quota = await getUserQuota(uid);
        if (!quota.canSearch) {
          send({
            stage: 'limit_reached',
            plan: quota.plan,
            used: quota.usedToday,
            limit: quota.limit,
            msg: `Daily lead limit of ${quota.limit} reached for ${quota.plan.toUpperCase()} plan. Upgrade to Pro for 150/day or Agency for unlimited leads!`
          });
          return res.end();
        }
        maxAllowedThisRun = quota.isUnlimited ? 500 : quota.remaining;
      }

      let leadsStreamedThisRun = 0;

      // Enforce plan-based slot limits (Guest/Free: 1, Pro: 5, Agency: Unlimited)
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
        const effectiveMaxScan = quota.isUnlimited
          ? Math.min(Number(b.maxScan) || 200, 500)
          : Math.min(Number(b.maxScan) || 100, Math.max(maxAllowedThisRun * 3, 25));

        const r = await findLeads({
          ...b,
          areas: cleanAreas,
          categories: cleanCats,
          platform: cleanPlats,
          platforms: cleanPlats,
          apiKeys,
          maxScan: effectiveMaxScan,
          signal: ctrl.signal,
          onProgress: (m) => {
            if (m && m.stage === 'lead' && m.lead) {
              if (leadsStreamedThisRun >= maxAllowedThisRun) {
                return; // Stop streaming beyond plan/guest quota
              }
              leadsStreamedThisRun++;
              dbSaveLead(m.lead);
            }
            if (!res.writableEnded) send(m);
          }
        });

        const allFoundLeads = (r && Array.isArray(r.leads)) ? r.leads : [];
        const totalFound = allFoundLeads.length;
        const cappedLeads = quota.isUnlimited ? allFoundLeads : allFoundLeads.slice(0, maxAllowedThisRun);
        const lockedCount = Math.max(0, totalFound - cappedLeads.length);
        const deliveredCount = Math.max(leadsStreamedThisRun, cappedLeads.length);

        if (deliveredCount > 0) {
          if (uid) {
            await incrementLeadsUsed(uid, deliveredCount);
          } else {
            const prev = guestDailyLeads.get(ip);
            const nextCount = ((prev && prev.date === todayKey) ? prev.count : 0) + deliveredCount;
            guestDailyLeads.set(ip, { date: todayKey, count: nextCount });
          }
        }
        for (const ld of cappedLeads) dbSaveLead(ld);

        if (!res.writableEnded) {
          send({
            stage: 'result',
            ...r,
            leads: cappedLeads,
            totalFound,
            lockedCount,
            requiresAuth: !uid
          });
        }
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
        referralUrl: `${protocol}://${host}/app?ref=${encodeURIComponent(uid)}&auth=register`,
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
      const { lead, tone, lang = 'en' } = await body(req);
      return json(pitchEmail(lead, prof, tone, lang));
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
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const portal = createPortalRecord({
        lead: rec.lead,
        profile: rec.profile,
        ownerUserId: rec.ownerUserId,
        proposalId: id,
        packageName: rec.acceptedPackage?.name || 'Growth Website Suite',
        priceInr: rec.acceptedPackage?.priceInr || 24999
      });
      return json({ ok: true, record: rec, portalUrl: `${protocol}://${host}${portal.url}`, portalId: portal.id });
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
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const result = await sendTrackedEmail({ uid, prof, to, subject, textBody, lead, host, protocol });
      if (!result.ok) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: result.error }));
      }
      return json(result);
    }

    // ----- Chrome Extension 1-Click CRM Capture (with CORS) -----
    if (req.method === 'OPTIONS' && pathname === '/api/leads/import-single') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      });
      return res.end();
    }
    if (req.method === 'POST' && pathname === '/api/leads/import-single') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { lead } = await body(req);
      if (!lead || !lead.name) {
        res.writeHead(400, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
        return res.end(JSON.stringify({ error: 'Lead name is required' }));
      }
      const appItem = {
        kind: 'Lead',
        title: lead.name,
        company: lead.category || 'Extension Capture',
        location: lead.address || '',
        url: lead.website || lead.name,
        status: 'New',
        email: (lead.emails || [])[0] || '',
        phone: (lead.phones || [])[0] || '',
        notes: `Captured via Chrome Extension${(lead.emails || []).length ? ' | ' + lead.emails[0] : ''}`
      };
      if (uid) await upsertUserApplication(uid, appItem);
      else await upsertApplication(appItem);

      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const audit = createAuditRecord(lead, prof, null);
      const mockup = createMockupRecord(lead, prof);
      res.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
      return res.end(JSON.stringify({
        ok: true,
        lead,
        auditUrl: `${protocol}://${host}${audit.url}`,
        mockupUrl: `${protocol}://${host}${mockup.url}`
      }));
    }

    // ----- Bulk Email Campaigns & Day-3/7 Auto-Stop Drip Sequences -----
    if (req.method === 'GET' && pathname === '/api/campaigns') {
      const uid = await getAuthUserId(req);
      return json({ ok: true, campaigns: listCampaigns(uid || 'guest') });
    }
    if (req.method === 'POST' && pathname === '/api/campaigns/create') {
      const uid = await getAuthUserId(req);
      const b = await body(req);
      const campaign = createCampaign(uid || 'guest', b);
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      if (campaign.recipients.length && b.startNow !== false) {
        runCampaignBatch(
          campaign.id,
          sendTrackedEmail,
          (id) => (id ? getUserProfile(id) : getProfile()),
          host,
          protocol
        ).catch(() => {});
      }
      return json({ ok: true, campaign });
    }
    if (req.method === 'POST' && pathname === '/api/campaigns/status') {
      const uid = await getAuthUserId(req);
      const { id, status } = await body(req);
      const updated = updateCampaignStatus(uid || 'guest', id, status);
      if (!updated) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Campaign not found' }));
      }
      if (status === 'running') {
        const host = req.headers.host || `localhost:${PORT}`;
        const protocol = req.headers['x-forwarded-proto'] || 'http';
        runCampaignBatch(updated.id, sendTrackedEmail, (u) => (u ? getUserProfile(u) : getProfile()), host, protocol).catch(() => {});
      }
      return json({ ok: true, campaign: updated });
    }
    if (req.method === 'POST' && pathname === '/api/campaigns/run-drips') {
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      const stats = await processDueDrips(
        sendTrackedEmail,
        (u) => (u ? getUserApplications(u) : getApplications()),
        (u) => (u ? getUserProfile(u) : getProfile()),
        host,
        protocol
      );
      return json({ ok: true, ...stats });
    }

    // ----- Daily 9 AM Hot Leads Digest (Email / Telegram) -----
    if (req.method === 'GET' && pathname === '/api/digest/config') {
      const uid = await getAuthUserId(req);
      return json({ ok: true, config: getDigestConfig(uid || 'guest') });
    }
    if (req.method === 'POST' && pathname === '/api/digest/config') {
      const uid = await getAuthUserId(req);
      const b = await body(req);
      return json({ ok: true, config: saveDigestConfig(uid || 'guest', b) });
    }
    if (req.method === 'POST' && pathname === '/api/digest/send-now') {
      const uid = await getAuthUserId(req);
      const ownerId = uid || 'guest';
      const b = await body(req);
      const cfg = saveDigestConfig(ownerId, b.config || b || {});
      const apps = uid ? await getUserApplications(uid) : await getApplications();
      const summaryLines = (apps || []).slice(0, 10).map((a, i) => `${i + 1}. ${a.title || a.company} (${a.status || 'New'}) — ${a.url || ''}`);
      const digestText = `🌅 Daily Hot Leads Digest — ${cfg.city} (${cfg.niche})\n\n${summaryLines.length ? summaryLines.join('\n') : 'No saved leads yet — run a fresh search in Lead & Job Agent to populate your daily digest!'}\n\nOpen Dashboard: ${req.headers['x-forwarded-proto'] || 'http'}://${req.headers.host || 'localhost:' + PORT}/`;

      if (cfg.channel === 'telegram') {
        if (!cfg.telegramBotToken || !cfg.telegramChatId) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: 'Enter Telegram Bot Token & Chat ID first.' }));
        }
        const tgRes = await fetch(`https://api.telegram.org/bot${encodeURIComponent(cfg.telegramBotToken)}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: cfg.telegramChatId, text: digestText }),
          signal: AbortSignal.timeout(12000)
        });
        const tgJson = await tgRes.json();
        if (!tgRes.ok || !tgJson.ok) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          return res.end(JSON.stringify({ error: tgJson.description || 'Telegram send failed' }));
        }
        saveDigestConfig(ownerId, { lastSentAt: new Date().toISOString() });
        return json({ ok: true, channel: 'telegram', count: summaryLines.length, preview: digestText });
      }

      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const targetEmail = cfg.targetEmail || prof?.email || '';
      const emRes = await sendTrackedEmail({
        uid,
        prof,
        to: targetEmail,
        subject: `🌅 Daily Hot Leads Digest — ${cfg.city} (${cfg.niche})`,
        textBody: digestText,
        lead: { name: 'Daily Digest', website: '' },
        host: req.headers.host || `localhost:${PORT}`,
        protocol: req.headers['x-forwarded-proto'] || 'http'
      });
      if (!emRes.ok) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: emRes.error }));
      }
      saveDigestConfig(ownerId, { lastSentAt: new Date().toISOString() });
      return json({ ok: true, channel: 'email', count: summaryLines.length, preview: digestText });
    }

    // ----- AI Reply & Negotiation Coach -----
    if (req.method === 'POST' && pathname === '/api/ai/reply-coach') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const { clientReply = '', bizName = 'Client', dealValue = 25000, tone = 'friendly' } = await body(req);
      if (!String(clientReply).trim()) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Please paste the client reply first.' }));
      }
      const provider = String(prof?.aiProvider || 'gemini').toLowerCase();
      const apiKey = String(prof?.aiApiKey || (provider === 'openai' ? process.env.OPENAI_API_KEY : process.env.GEMINI_API_KEY) || '').trim();

      if (apiKey) {
        const prompt = `You are a top agency sales coach. A prospect (${bizName}, potential deal ₹${dealValue}) replied:\n"${clientReply}"\nTone: ${tone}.\nReturn strictly valid JSON: {"replies":[{"style":"...","text":"..."},{"style":"...","text":"..."},{"style":"Hinglish Warm","text":"..."}]} with 3 concise, high-converting closing replies under 65 words each.`;
        try {
          let raw = '';
          if (provider === 'openai') {
            const r = await fetch('https://api.openai.com/v1/chat/completions', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
              body: JSON.stringify({ model: 'gpt-4o-mini', messages: [{ role: 'user', content: prompt }], temperature: 0.7 }),
              signal: AbortSignal.timeout(18000)
            });
            const j = await r.json();
            if (r.ok) raw = j.choices?.[0]?.message?.content || '';
          } else {
            const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
              signal: AbortSignal.timeout(18000)
            });
            const j = await r.json();
            if (r.ok) raw = j.candidates?.[0]?.content?.parts?.[0]?.text || '';
          }
          const m = raw.match(/\{[\s\S]*\}/);
          if (m) {
            const parsed = JSON.parse(m[0]);
            if (Array.isArray(parsed.replies) && parsed.replies.length) {
              return json({ ok: true, source: 'ai', provider, replies: parsed.replies.slice(0, 3) });
            }
          }
        } catch {}
      }

      return json({
        ok: true,
        source: 'builtin',
        replies: buildBuiltinClosingReplies(clientReply, bizName, dealValue)
      });
    }

    // ----- 30-Sec Video Audit Hosting & Streaming (/video/:id) -----
    if (req.method === 'POST' && pathname === '/api/video/upload') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const b = await body(req);
      try {
        const saved = await saveVideoAudit({ ...b, profile: prof });
        const host = req.headers.host || `localhost:${PORT}`;
        const protocol = req.headers['x-forwarded-proto'] || 'http';
        return json({ ok: true, id: saved.id, fullUrl: `${protocol}://${host}${saved.url}`, streamUrl: `${protocol}://${host}${saved.streamUrl}` });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    const videoStreamMatch = pathname.match(/^\/api\/video\/([a-zA-Z0-9_-]+)\/stream$/);
    if (req.method === 'GET' && videoStreamMatch) {
      const vidId = videoStreamMatch[1];
      const rec = getVideoRecord(vidId);
      const fpath = getVideoFilePath(vidId);
      try {
        const st = await stat(fpath);
        res.writeHead(200, {
          'Content-Type': rec?.mimeType || 'video/webm',
          'Content-Length': st.size,
          'Accept-Ranges': 'bytes'
        });
        createReadStream(fpath).pipe(res);
        return;
      } catch {
        res.writeHead(404);
        return res.end('Video not found');
      }
    }
    if (req.method === 'GET' && pathname.startsWith('/video/')) {
      const vidId = pathname.split('/').filter(Boolean)[1];
      const rec = vidId ? incrementVideoViews(vidId) : null;
      if (!rec) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<h2>Video Audit Not Found</h2><p><a href="/">Return to Dashboard</a></p>');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderVideoPageHTML(rec, req.headers.host || `localhost:${PORT}`));
    }

    // ----- Branded Client Onboarding & Milestone Portal (/client/:id) -----
    if (req.method === 'POST' && pathname === '/api/client/create') {
      const uid = await getAuthUserId(req);
      const prof = uid ? await getUserProfile(uid) : await getProfile();
      const b = await body(req);
      const created = createPortalRecord({
        lead: b.lead || {},
        profile: prof,
        ownerUserId: uid,
        proposalId: b.proposalId || '',
        packageName: b.packageName || 'Growth Website Suite',
        priceInr: b.priceInr || 24999
      });
      const host = req.headers.host || `localhost:${PORT}`;
      const protocol = req.headers['x-forwarded-proto'] || 'http';
      return json({ ok: true, id: created.id, fullUrl: `${protocol}://${host}${created.url}` });
    }
    const clientSubmitMatch = pathname.match(/^\/api\/client\/([^/]+)\/submit$/);
    if (req.method === 'POST' && clientSubmitMatch) {
      const cid = decodeURIComponent(clientSubmitMatch[1]);
      const b = await body(req);
      let existing = getPortalRecord(cid);
      if (!existing) existing = decodeCompactFallback(parsedReqUrl);
      const updated = submitPortalOnboarding(cid, b, existing);
      if (!updated) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: 'Client portal not found' }));
      }
      if (updated.ownerUserId) {
        try {
          await upsertUserApplication(updated.ownerUserId, {
            kind: 'Lead',
            title: updated.lead?.name || b.clientName || 'Client',
            url: updated.lead?.website || `client:${cid}`,
            status: 'Won',
            dealValue: updated.priceInr || 0,
            notes: `🎉 Client Onboarding Submitted by ${b.clientName || 'Client'} | Domain: ${b.domainStatus || ''} | Assets: ${b.assetsLink || '—'}`
          });
        } catch {}
      }
      return json({ ok: true, record: updated });
    }
    if (req.method === 'GET' && pathname.startsWith('/client/')) {
      const cid = pathname.split('/').filter(Boolean)[1];
      let rec = cid ? getPortalRecord(cid) : null;
      if (!rec) rec = decodeCompactFallback(parsedReqUrl);
      if (!rec) {
        res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end('<h2>Client Portal Not Found</h2><p><a href="/">Return to Dashboard</a></p>');
      }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderPortalHTML(rec, req.headers.host || `localhost:${PORT}`));
    }

    // ----- Agency Team Lead Assignment & Commission Leaderboard -----
    if (pathname === '/api/team' && req.method === 'GET') {
      const uid = await getAuthUserId(req);
      return json({ ok: true, ...getTeamData(uid || 'guest') });
    }
    if (pathname === '/api/team/member' && req.method === 'POST') {
      const uid = await getAuthUserId(req);
      try {
        const b = await body(req);
        const member = addTeamMember(uid || 'guest', b);
        return json({ ok: true, member, team: getTeamData(uid || 'guest') });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (pathname === '/api/team/member' && req.method === 'DELETE') {
      const uid = await getAuthUserId(req);
      const { memberId } = await body(req);
      deleteTeamMember(uid || 'guest', memberId);
      return json({ ok: true, team: getTeamData(uid || 'guest') });
    }
    if (pathname === '/api/team/assign' && req.method === 'POST') {
      const uid = await getAuthUserId(req);
      try {
        const b = await body(req);
        const assignment = assignLeadToMember(uid || 'guest', b);
        return json({ ok: true, assignment, team: getTeamData(uid || 'guest') });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
      }
    }
    if (pathname === '/api/team/log-deal' && req.method === 'POST') {
      const uid = await getAuthUserId(req);
      try {
        const b = await body(req);
        const deal = logMemberDeal(uid || 'guest', b);
        return json({ ok: true, deal, team: getTeamData(uid || 'guest') });
      } catch (err) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        return res.end(JSON.stringify({ error: err.message }));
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
  const dripTimer = setInterval(() => {
    processDueDrips(
      sendTrackedEmail,
      (u) => (u ? getUserApplications(u) : getApplications()),
      (u) => (u ? getUserProfile(u) : getProfile()),
      `localhost:${PORT}`,
      'http'
    ).catch(() => {});
  }, 10 * 60 * 1000);
  if (dripTimer.unref) dripTimer.unref();
});

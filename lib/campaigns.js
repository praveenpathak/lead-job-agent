// lib/campaigns.js – Bulk Email Campaigns, Day-3/7 Auto-Stop Drip Sequences & Daily Hot Leads Digest
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const CAMPAIGNS_FILE = path.join(DATA_DIR, 'campaigns.json');
const DIGESTS_FILE = path.join(DATA_DIR, 'digests.json');

let campaigns = [];
let digests = {};

try {
  if (fs.existsSync(CAMPAIGNS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(CAMPAIGNS_FILE, 'utf8'));
    if (Array.isArray(raw)) campaigns = raw;
  }
} catch {}

try {
  if (fs.existsSync(DIGESTS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(DIGESTS_FILE, 'utf8'));
    if (raw && typeof raw === 'object') digests = raw;
  }
} catch {}

async function saveCampaigns() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(CAMPAIGNS_FILE, JSON.stringify(campaigns.slice(0, 200), null, 2));
  } catch {}
}

async function saveDigests() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(DIGESTS_FILE, JSON.stringify(digests, null, 2));
  } catch {}
}

function applyTpl(tpl, r = {}) {
  const city = String(r.address || '').split(',')[0].trim() || 'your city';
  return String(tpl || '')
    .replace(/\{name\}/gi, r.name || 'your business')
    .replace(/\{owner\}/gi, r.ownerName || r.name || 'there')
    .replace(/\{website\}/gi, r.website || 'your online profile')
    .replace(/\{category\}/gi, r.category || 'business')
    .replace(/\{city\}/gi, city)
    .replace(/\{issue\}/gi, r.issue || 'mobile speed & local SEO optimization');
}

export function listCampaigns(userId = 'guest') {
  return campaigns.filter((c) => c.userId === (userId || 'guest'));
}

export function createCampaign(userId = 'guest', payload = {}) {
  const id = 'cmp_' + crypto.randomBytes(4).toString('hex');
  const rawRecips = Array.isArray(payload.recipients) ? payload.recipients : [];
  const recipients = rawRecips
    .filter((r) => r && String(r.email || '').includes('@'))
    .slice(0, 100)
    .map((r) => ({
      email: String(r.email).trim().toLowerCase(),
      name: String(r.name || r.email).trim(),
      ownerName: String(r.ownerName || '').trim(),
      website: String(r.website || '').trim(),
      category: String(r.category || '').trim(),
      address: String(r.address || '').trim(),
      issue: String(r.issue || (Array.isArray(r.opportunities) ? r.opportunities[0] : '') || '').trim(),
      status: 'pending',
      sentAt: null,
      day3SentAt: null,
      day7SentAt: null,
      error: ''
    }));

  const campaign = {
    id,
    userId: userId || 'guest',
    name: String(payload.name || `Campaign ${new Date().toISOString().slice(0, 10)}`).trim().slice(0, 120),
    subjectTpl: String(payload.subjectTpl || 'Quick idea for {name}').trim(),
    bodyTpl: String(payload.bodyTpl || 'Hi {owner},\n\nI checked {website} and noticed {issue}. Happy to share a 2-minute fix preview!').trim(),
    followUpDay3: payload.followUpDay3 !== false,
    followUpDay7: Boolean(payload.followUpDay7),
    delaySec: Math.min(10, Math.max(1, Number(payload.delaySec) || 2)),
    status: recipients.length ? 'running' : 'completed',
    recipients,
    createdAt: new Date().toISOString()
  };
  campaigns.unshift(campaign);
  saveCampaigns();
  return campaign;
}

export function updateCampaignStatus(userId, id, status) {
  const c = campaigns.find((x) => x.id === id && x.userId === (userId || 'guest'));
  if (!c) return null;
  if (['running', 'paused', 'completed'].includes(status)) c.status = status;
  saveCampaigns();
  return c;
}

const activeBatches = new Set();

export async function runCampaignBatch(campaignId, sendFn, getUserProfFn, host = 'localhost:3777', protocol = 'http') {
  if (activeBatches.has(campaignId)) return;
  const c = campaigns.find((x) => x.id === campaignId);
  if (!c || c.status !== 'running') return;
  activeBatches.add(campaignId);

  try {
    const prof = await getUserProfFn(c.userId === 'guest' ? null : c.userId);
    for (const r of c.recipients) {
      if (c.status !== 'running') break;
      if (r.status !== 'pending') continue;
      const subject = applyTpl(c.subjectTpl, r);
      const bodyText = applyTpl(c.bodyTpl, r);
      const res = await sendFn({
        uid: c.userId === 'guest' ? null : c.userId,
        prof,
        to: r.email,
        subject,
        textBody: bodyText,
        lead: { name: r.name, website: r.website, category: r.category, address: r.address },
        host,
        protocol
      });
      if (res?.ok) {
        r.status = 'sent';
        r.sentAt = new Date().toISOString();
        r.error = '';
      } else {
        r.status = 'failed';
        r.error = res?.error || 'Send failed';
      }
      await saveCampaigns();
      if (c.delaySec > 0) {
        await new Promise((resolve) => setTimeout(resolve, c.delaySec * 1000));
      }
    }
    const stillPending = c.recipients.some((r) => r.status === 'pending');
    if (!stillPending && c.status === 'running') {
      c.status = 'completed';
      await saveCampaigns();
    }
  } finally {
    activeBatches.delete(campaignId);
  }
}

export async function processDueDrips(sendFn, getUserAppsFn, getUserProfFn, host = 'localhost:3777', protocol = 'http') {
  let processed = 0;
  let stoppedReplied = 0;
  const now = Date.now();
  const DAY = 86400000;

  for (const c of campaigns) {
    if (!c.followUpDay3 && !c.followUpDay7) continue;
    const apps = await getUserAppsFn(c.userId === 'guest' ? null : c.userId);
    const appMap = new Map((apps || []).map((a) => [String(a.url || '').toLowerCase(), a.status]));
    const prof = await getUserProfFn(c.userId === 'guest' ? null : c.userId);
    let dirty = false;

    for (const r of c.recipients) {
      if (r.status !== 'sent' || !r.sentAt) continue;
      const key = String(r.website || r.email).toLowerCase();
      const crmStatus = String(appMap.get(key) || '').toLowerCase();
      if (['replied', 'meeting', 'interview', 'won'].includes(crmStatus)) {
        r.status = 'replied';
        stoppedReplied++;
        dirty = true;
        continue;
      }

      const ageDays = (now - new Date(r.sentAt).getTime()) / DAY;
      if (c.followUpDay3 && !r.day3SentAt && ageDays >= 3) {
        const res = await sendFn({
          uid: c.userId === 'guest' ? null : c.userId,
          prof,
          to: r.email,
          subject: `Re: ${applyTpl(c.subjectTpl, r)}`,
          textBody: `Hi ${r.ownerName || r.name},\n\nJust following up on the quick idea I shared for ${r.website || r.name} a few days ago. Would you like me to send the 2-minute preview?\n\nRegards,\n${prof?.name || 'Team'}`,
          lead: { name: r.name, website: r.website, category: r.category, address: r.address },
          host,
          protocol
        });
        if (res?.ok) {
          r.day3SentAt = new Date().toISOString();
          processed++;
          dirty = true;
        }
      } else if (c.followUpDay7 && !r.day7SentAt && ageDays >= 7) {
        const res = await sendFn({
          uid: c.userId === 'guest' ? null : c.userId,
          prof,
          to: r.email,
          subject: `Last note for ${r.name}`,
          textBody: `Hi ${r.ownerName || r.name},\n\nI won't crowd your inbox — just closing the loop on the growth ideas for ${r.website || r.name}. Reply anytime if you'd like the preview later!\n\nBest,\n${prof?.name || 'Team'}`,
          lead: { name: r.name, website: r.website, category: r.category, address: r.address },
          host,
          protocol
        });
        if (res?.ok) {
          r.day7SentAt = new Date().toISOString();
          processed++;
          dirty = true;
        }
      }
    }
    if (dirty) await saveCampaigns();
  }
  return { processed, stoppedReplied };
}

export function getDigestConfig(userId = 'guest') {
  return digests[userId || 'guest'] || {
    enabled: false,
    channel: 'email',
    targetEmail: '',
    telegramBotToken: '',
    telegramChatId: '',
    city: 'Indore, India',
    niche: 'restaurant',
    lastSentAt: null
  };
}

export function saveDigestConfig(userId = 'guest', cfg = {}) {
  const prev = getDigestConfig(userId);
  digests[userId || 'guest'] = {
    ...prev,
    enabled: Boolean(cfg.enabled),
    channel: cfg.channel === 'telegram' ? 'telegram' : 'email',
    targetEmail: String(cfg.targetEmail ?? prev.targetEmail ?? '').trim(),
    telegramBotToken: String(cfg.telegramBotToken ?? prev.telegramBotToken ?? '').trim(),
    telegramChatId: String(cfg.telegramChatId ?? prev.telegramChatId ?? '').trim(),
    city: String(cfg.city ?? prev.city ?? 'Indore, India').trim(),
    niche: String(cfg.niche ?? prev.niche ?? 'restaurant').trim(),
    lastSentAt: cfg.lastSentAt !== undefined ? cfg.lastSentAt : prev.lastSentAt
  };
  saveDigests();
  return digests[userId || 'guest'];
}

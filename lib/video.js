// lib/video.js – Built-in 30-Sec Video Audit Hosting & Loom-style Player (/video/:id)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const VIDEOS_DIR = path.join(DATA_DIR, 'videos');
const VIDEOS_META = path.join(DATA_DIR, 'videos.json');

const videoStore = new Map();

try {
  if (fs.existsSync(VIDEOS_META)) {
    const raw = JSON.parse(fs.readFileSync(VIDEOS_META, 'utf8'));
    if (Array.isArray(raw)) {
      for (const v of raw) {
        if (v?.id) videoStore.set(v.id, v);
      }
    }
  }
} catch {}

async function persistMeta() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(VIDEOS_META, JSON.stringify(Array.from(videoStore.values()).slice(-200), null, 2));
  } catch {}
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

export async function saveVideoAudit({ dataBase64, mimeType = 'video/webm', lead = {}, profile = {}, durationSec = 30 }) {
  const cleanB64 = String(dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
  if (!cleanB64) throw new Error('Video payload is empty');
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length > 15 * 1024 * 1024) throw new Error('Video exceeds 15MB limit. Keep recordings under 30 seconds.');

  const id = 'vid_' + crypto.randomBytes(4).toString('hex');
  await fs.promises.mkdir(VIDEOS_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(VIDEOS_DIR, `${id}.webm`), buf);

  const record = {
    id,
    mimeType: mimeType.includes('mp4') ? 'video/mp4' : 'video/webm',
    sizeBytes: buf.length,
    durationSec: Math.min(60, Math.max(1, Number(durationSec) || 30)),
    lead: { name: lead?.name || 'Business', website: lead?.website || '', category: lead?.category || '' },
    profile: { name: profile?.name || '', agencyName: profile?.agencyName || '', phone: profile?.phone || '', email: profile?.email || '' },
    views: 0,
    createdAt: new Date().toISOString()
  };
  videoStore.set(id, record);
  await persistMeta();
  return { id, url: `/video/${id}`, streamUrl: `/api/video/${id}/stream`, record };
}

export function getVideoRecord(id) {
  return videoStore.get(id) || null;
}

export function getVideoFilePath(id) {
  const safe = String(id || '').replace(/[^a-zA-Z0-9_-]/g, '');
  return path.join(VIDEOS_DIR, `${safe}.webm`);
}

export function incrementVideoViews(id) {
  const rec = videoStore.get(id);
  if (!rec) return null;
  rec.views = (Number(rec.views) || 0) + 1;
  persistMeta();
  return rec;
}

export function renderVideoPageHTML(record, host = 'localhost:3777') {
  const biz = record?.lead?.name || 'Your Business';
  const agency = record?.profile?.agencyName || record?.profile?.name || 'Web Growth Consultant';
  const waDigits = String(record?.profile?.phone || '').replace(/\D/g, '');
  const waLink = waDigits
    ? `https://wa.me/${waDigits.length === 10 ? '91' + waDigits : waDigits}?text=${encodeURIComponent(`Hi ${record?.profile?.name || agency}, I just watched your video audit for ${biz} and would love to discuss!`)}`
    : '';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Video Audit for ${esc(biz)} — ${esc(agency)}</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Inter, system-ui, sans-serif; background: #0d1017; color: #f8fafc; min-height: 100vh; }
    .wrap { max-width: 920px; margin: 0 auto; padding: 28px 20px 60px; }
    .player-card { background: #161b26; border: 1px solid rgba(255,255,255,0.1); border-radius: 18px; overflow: hidden; box-shadow: 0 24px 60px rgba(0,0,0,0.5); }
    video { width: 100%; display: block; background: #000; max-height: 70vh; }
    .meta { padding: 20px 24px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 14px; }
    .btn { background: #10b981; color: #fff; text-decoration: none; font-weight: 700; padding: 11px 20px; border-radius: 10px; font-size: 14px; display: inline-block; }
  </style>
</head>
<body>
  <div class="wrap">
    <div style="margin-bottom:18px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">
      <div>
        <div style="font-size:12px;color:#60a5fa;font-weight:700;text-transform:uppercase;letter-spacing:.06em">${esc(agency)}</div>
        <h1 style="margin:4px 0 0;font-size:clamp(22px,3.5vw,30px)">🎥 Personal Video Audit for ${esc(biz)}</h1>
      </div>
      <div style="font-size:12.5px;color:#94a3b8;background:rgba(255,255,255,0.06);padding:6px 12px;border-radius:99px">
        👁 ${Number(record?.views || 0)} views &bull; ${esc(record?.lead?.website || 'Website Review')}
      </div>
    </div>
    <div class="player-card">
      <video controls playsinline preload="metadata" src="/api/video/${esc(record?.id)}/stream"></video>
      <div class="meta">
        <div>
          <b style="font-size:15px">${esc(record?.profile?.name || agency)}</b>
          <div style="font-size:12.5px;color:#94a3b8">${esc(record?.profile?.email || '')}${record?.profile?.phone ? ' · ' + esc(record.profile.phone) : ''}</div>
        </div>
        ${waLink ? `<a href="${esc(waLink)}" target="_blank" class="btn">💬 Reply on WhatsApp</a>` : ''}
      </div>
    </div>
    <div style="text-align:center;font-size:11.5px;color:#64748b;margin-top:18px">Hosted on ${esc(host)}</div>
  </div>
</body>
</html>`;
}

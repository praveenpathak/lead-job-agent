// lib/team.js – Agency Team Lead Assignment & Caller Commission Leaderboard
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');
const TEAMS_FILE = path.join(DATA_DIR, 'teams.json');

let teams = {};

try {
  if (fs.existsSync(TEAMS_FILE)) {
    const raw = JSON.parse(fs.readFileSync(TEAMS_FILE, 'utf8'));
    if (raw && typeof raw === 'object') teams = raw;
  }
} catch {}

async function saveTeams() {
  try {
    await fs.promises.mkdir(DATA_DIR, { recursive: true });
    await fs.promises.writeFile(TEAMS_FILE, JSON.stringify(teams, null, 2));
  } catch {}
}

function ensureTeam(ownerUserId) {
  const key = ownerUserId || 'guest';
  if (!teams[key]) teams[key] = { members: [], assignments: [], deals: [] };
  return teams[key];
}

export function getTeamData(ownerUserId) {
  const t = ensureTeam(ownerUserId);
  const leaderboard = t.members.map((m) => {
    const assignedCount = t.assignments.filter((a) => a.memberId === m.id).length;
    const memberDeals = t.deals.filter((d) => d.memberId === m.id);
    const totalRevenue = memberDeals.reduce((sum, d) => sum + (Number(d.dealValueInr) || 0), 0);
    const commissionEarned = Math.round(totalRevenue * ((Number(m.commissionPct) || 0) / 100));
    return {
      ...m,
      assignedCount,
      dealsWon: memberDeals.length,
      totalRevenue,
      commissionEarned
    };
  }).sort((a, b) => b.totalRevenue - a.totalRevenue);

  return {
    members: leaderboard,
    assignments: t.assignments.slice(0, 50),
    deals: t.deals.slice(0, 50),
    totals: {
      members: leaderboard.length,
      assigned: t.assignments.length,
      deals: t.deals.length,
      revenue: leaderboard.reduce((s, m) => s + m.totalRevenue, 0),
      commission: leaderboard.reduce((s, m) => s + m.commissionEarned, 0)
    }
  };
}

export function addTeamMember(ownerUserId, { name, email = '', phone = '', role = 'Caller', commissionPct = 10 } = {}) {
  const cleanName = String(name || '').trim();
  if (!cleanName) throw new Error('Member name is required');
  const t = ensureTeam(ownerUserId);
  const member = {
    id: 'tm_' + crypto.randomBytes(3).toString('hex'),
    name: cleanName,
    email: String(email || '').trim(),
    phone: String(phone || '').trim(),
    role: String(role || 'Caller').trim(),
    commissionPct: Math.min(80, Math.max(0, Number(commissionPct) || 0)),
    createdAt: new Date().toISOString()
  };
  t.members.push(member);
  saveTeams();
  return member;
}

export function deleteTeamMember(ownerUserId, memberId) {
  const t = ensureTeam(ownerUserId);
  t.members = t.members.filter((m) => m.id !== memberId);
  saveTeams();
  return true;
}

export function assignLeadToMember(ownerUserId, { memberId, leadName, leadUrl = '', phone = '' } = {}) {
  const t = ensureTeam(ownerUserId);
  const m = t.members.find((x) => x.id === memberId);
  if (!m) throw new Error('Team member not found');
  const assignment = {
    id: 'asg_' + crypto.randomBytes(3).toString('hex'),
    memberId,
    memberName: m.name,
    leadName: String(leadName || 'Lead').trim(),
    leadUrl: String(leadUrl || '').trim(),
    phone: String(phone || '').trim(),
    assignedAt: new Date().toISOString()
  };
  t.assignments.unshift(assignment);
  saveTeams();
  return assignment;
}

export function logMemberDeal(ownerUserId, { memberId, clientName, dealValueInr = 0 } = {}) {
  const t = ensureTeam(ownerUserId);
  const m = t.members.find((x) => x.id === memberId);
  if (!m) throw new Error('Team member not found');
  const deal = {
    id: 'dl_' + crypto.randomBytes(3).toString('hex'),
    memberId,
    memberName: m.name,
    clientName: String(clientName || 'Client').trim(),
    dealValueInr: Math.max(0, Number(dealValueInr) || 0),
    closedAt: new Date().toISOString()
  };
  t.deals.unshift(deal);
  saveTeams();
  return deal;
}

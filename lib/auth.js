// User authentication & persistent storage (MySQL + JSON fallback)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { scryptSync, randomBytes, createHmac } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_PROFILE } from './apply.js';
import {
  dbFindUserByEmail,
  dbFindUserById,
  dbCreateUser,
  dbSaveUserProfile,
  dbUpdateUserPassword,
  dbGetUserApplications,
  dbUpsertUserApplication,
  dbDeleteUserApplication,
  dbUpsertApplicationsBulk,
  dbLogActivity,
  dbGetAllUsersWithStats,
  dbGetAllPitches,
  dbGetAdminStats,
  dbGetActivityLogs,
  dbGetUserQuota,
  dbIncrementLeadsUsed,
  dbUpdateUserPlan,
  dbUpdateUserAccess
} from './db.js';

const DATA_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'data');
const SECRET_FILE = path.join(DATA_DIR, 'auth_secret.key');

let AUTH_SECRET = '';

async function getSecret() {
  if (AUTH_SECRET) return AUTH_SECRET;
  if (process.env.AUTH_SECRET) {
    AUTH_SECRET = process.env.AUTH_SECRET.trim();
    return AUTH_SECRET;
  }
  try {
    AUTH_SECRET = (await readFile(SECRET_FILE, 'utf8')).trim();
  } catch {
    AUTH_SECRET = randomBytes(32).toString('hex');
    await mkdir(DATA_DIR, { recursive: true });
    await writeFile(SECRET_FILE, AUTH_SECRET);
  }
  return AUTH_SECRET;
}

function hashPassword(password, salt) {
  return scryptSync(password, salt, 64).toString('hex');
}

export async function createToken(userId) {
  const secret = await getSecret();
  const exp = Date.now() + 30 * 24 * 60 * 60 * 1000; // 30 days
  const payload = Buffer.from(JSON.stringify({ userId, exp })).toString('base64url');
  const sig = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export async function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const secret = await getSecret();
  const expectedSig = createHmac('sha256', secret).update(payload).digest('base64url');
  if (sig !== expectedSig) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!data.userId || data.exp < Date.now()) return null;
    return data.userId;
  } catch {
    return null;
  }
}

const SUPER_ADMIN_EMAILS = new Set([
  'parvpathak12@gmail.com',
  'rohitnarwariya555@gmail.com'
]);

function isSuperAdminEmail(email) {
  return Boolean(email && SUPER_ADMIN_EMAILS.has(String(email).trim().toLowerCase()));
}

function safeUser(u) {
  if (!u) return null;
  const { passwordHash, salt, ...safe } = u;
  const isSuper = isSuperAdminEmail(safe.email) || safe.role === 'superadmin';
  return {
    ...safe,
    role: safe.role || (isSuper ? 'superadmin' : 'user'),
    plan: isSuper ? 'agency' : (safe.plan || 'free'),
    isSuperAdmin: isSuper
  };
}

export const getUserQuota = (userId) => dbGetUserQuota(userId);
export const incrementLeadsUsed = (userId, count) => dbIncrementLeadsUsed(userId, count);
export const updateUserPlan = (userId, plan, durationDays = 30) => dbUpdateUserPlan(userId, plan, durationDays);

export async function registerUser({ name, email, phone = '', password, primaryService = 'web', targetNiches = [], targetCity = '', referredBy = '' }, ip = '') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanName = String(name || '').trim();
  const cleanPass = String(password || '');

  if (!cleanName) throw new Error('Name is required');
  if (!cleanEmail || !cleanEmail.includes('@')) throw new Error('Valid email is required');
  if (cleanPass.length < 4) throw new Error('Password must be at least 4 characters');

  const existing = await dbFindUserByEmail(cleanEmail);
  if (existing) {
    throw new Error('An account with this email already exists. Please log in.');
  }

  const salt = randomBytes(16).toString('hex');
  const passwordHash = hashPassword(cleanPass, salt);
  const id = 'usr_' + Date.now() + '_' + randomBytes(4).toString('hex');

  const cleanNiches = Array.isArray(targetNiches)
    ? targetNiches.map((n) => String(n || '').trim()).filter(Boolean)
    : (targetNiches ? [String(targetNiches).trim()] : []);

  const serviceTitles = {
    seo: 'Senior SEO & Local Search Specialist',
    smo: 'Senior Social Media Marketing Specialist',
    post: 'Senior Creative Post & Banner Designer',
    graphic: 'Senior Graphic Designer',
    web: 'Senior Web Designer (WordPress & Shopify)',
    all: 'Senior Full-Stack & Growth Specialist'
  };
  const userTitle = serviceTitles[primaryService] || 'Senior Web & Digital Specialist';
  const cleanCity = String(targetCity || '').trim() || 'Indore, India';

  const newUser = {
    id,
    name: cleanName,
    email: cleanEmail,
    phone: String(phone || '').trim(),
    passwordHash,
    salt,
    createdAt: new Date().toISOString(),
    profile: {
      ...DEFAULT_PROFILE,
      name: cleanName,
      email: cleanEmail,
      phone: String(phone || '').trim(),
      title: userTitle,
      primaryService: String(primaryService || 'web').trim(),
      targetNiches: cleanNiches.length > 0 ? cleanNiches : ['restaurant'],
      targetCity: cleanCity,
      location: cleanCity,
      referredBy: String(referredBy || '').trim()
    },
    applications: []
  };

  await dbCreateUser(newUser);
  const refNote = referredBy ? ` (Referred by: ${String(referredBy).trim()})` : '';
  await dbLogActivity(id, referredBy ? 'REGISTER_REFERRAL' : 'REGISTER', `User ${cleanName} registered with email ${cleanEmail} (Service: ${primaryService || 'web'}, City: ${targetCity || 'Default'})${refNote}`, ip);

  const token = await createToken(id);
  return { user: safeUser(newUser), token };
}

export async function loginUser({ email, password }, ip = '') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(password || '');

  const user = await dbFindUserByEmail(cleanEmail);
  if (!user) {
    throw new Error('No user found with this email. Please register first.');
  }

  const testHash = hashPassword(cleanPass, user.salt);
  if (testHash !== user.passwordHash) {
    await dbLogActivity(user.id, 'LOGIN_FAILED', `Failed login attempt for ${cleanEmail}`, ip);
    throw new Error('Incorrect password. Please try again.');
  }

  await dbLogActivity(user.id, 'LOGIN_SUCCESS', `User ${user.name} logged in`, ip);
  const token = await createToken(user.id);
  return { user: safeUser(user), token };
}

export async function resetUserPassword({ email, phone = '', newPassword }, ip = '') {
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPass = String(newPassword || '');

  if (!cleanEmail || !cleanEmail.includes('@')) {
    throw new Error('Valid email is required.');
  }
  if (cleanPass.length < 4) {
    throw new Error('New password must be at least 4 characters.');
  }

  const user = await dbFindUserByEmail(cleanEmail);
  if (!user) {
    throw new Error('No account found with this email.');
  }

  const storedDigits = String(user.phone || user.profile?.phone || '').replace(/\D/g, '');
  const inputDigits = String(phone || '').replace(/\D/g, '');
  if (storedDigits.length >= 4) {
    const matched = inputDigits.length >= 4 && (
      storedDigits.endsWith(inputDigits) ||
      inputDigits.endsWith(storedDigits) ||
      storedDigits.slice(-4) === inputDigits.slice(-4)
    );
    if (!matched) {
      await dbLogActivity(user.id, 'PASSWORD_RESET_FAILED', `Phone verification failed for ${cleanEmail}`, ip);
      throw new Error('Registered phone number does not match this account.');
    }
  }

  const salt = randomBytes(16).toString('hex');
  const passwordHash = hashPassword(cleanPass, salt);
  await dbUpdateUserPassword(user.id, passwordHash, salt);
  await dbLogActivity(user.id, 'PASSWORD_RESET', `Password reset for ${cleanEmail}`, ip);

  const token = await createToken(user.id);
  return { ok: true, user: safeUser(user), token };
}

export async function getUserById(userId) {
  const user = await dbFindUserById(userId);
  return safeUser(user);
}

export async function getUserProfile(userId) {
  const user = await dbFindUserById(userId);
  if (!user) return DEFAULT_PROFILE;
  const prof = user.profile || {};
  return {
    ...DEFAULT_PROFILE,
    ...prof,
    name: prof.name || user.name || DEFAULT_PROFILE.name,
    email: prof.email || user.email || DEFAULT_PROFILE.email,
    phone: prof.phone !== undefined ? prof.phone : (user.phone || '')
  };
}

export async function saveUserProfile(userId, profile) {
  const current = await getUserProfile(userId);
  const merged = { ...current, ...profile };
  await dbSaveUserProfile(userId, merged);
  return merged;
}

export async function getUserApplications(userId) {
  return await dbGetUserApplications(userId);
}

export async function upsertUserApplication(userId, app) {
  return await dbUpsertUserApplication(userId, app);
}

export async function deleteUserApplication(userId, url) {
  return await dbDeleteUserApplication(userId, url);
}

export async function upsertUserApplicationsBulk(userId, list) {
  return await dbUpsertApplicationsBulk(userId, list);
}

// ----------------- SUPER ADMIN AUTHORIZATION & APIS -----------------

export async function isUserSuperAdmin(userId) {
  if (!userId) return false;
  const user = await dbFindUserById(userId);
  if (!user) return false;
  return Boolean(user.isSuperAdmin || user.role === 'superadmin' || isSuperAdminEmail(user.email));
}

export async function getAdminUsers(requesterId) {
  const isSuper = await isUserSuperAdmin(requesterId);
  if (!isSuper) throw new Error('Forbidden: Super Admin access required');
  return await dbGetAllUsersWithStats();
}

export async function getAdminPitches(requesterId, filters = {}) {
  const isSuper = await isUserSuperAdmin(requesterId);
  if (!isSuper) throw new Error('Forbidden: Super Admin access required');
  return await dbGetAllPitches(filters);
}

export async function getAdminStats(requesterId) {
  const isSuper = await isUserSuperAdmin(requesterId);
  if (!isSuper) throw new Error('Forbidden: Super Admin access required');
  return await dbGetAdminStats();
}

export async function getAdminActivity(requesterId, options = {}) {
  const isSuper = await isUserSuperAdmin(requesterId);
  if (!isSuper) throw new Error('Forbidden: Super Admin access required');
  return await dbGetActivityLogs(options);
}

export async function updateAdminUserAccess(requesterId, targetUserId, { role, plan, durationDays = 30 } = {}) {
  const isSuper = await isUserSuperAdmin(requesterId);
  if (!isSuper) throw new Error('Forbidden: Super Admin access required');
  const updated = await dbUpdateUserAccess(targetUserId, { role, plan, durationDays });
  if (!updated) throw new Error('User not found');
  await dbLogActivity(requesterId, 'ADMIN_UPDATE_USER_ACCESS', `Updated ${updated.email} -> role=${updated.role}, plan=${updated.plan} (days=${durationDays})`, '');
  return safeUser(updated);
}


const jwt = require('jsonwebtoken');
const users = require('../repositories/users.repository');
const { MANAGED, isGuest, verifyPassword, createAuthAccount, deleteAuthAccount } = require('../services/passwords');
const { serverError } = require('./_errors');
require('dotenv').config();

const JWT_EXPIRY = '7d'; // token valid for 7 days

// The NGO database only has two roles: donor and admin. Volunteers are donors
// who register for events, so signup always creates a donor. Admin accounts
// are created by the NGO (never through signup).
const SELF_SIGNUP_ROLES = ['donor'];

function signToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, { expiresIn: JWT_EXPIRY });
}

// ---------- SIGNUP ----------
// Body: { name, email, password, phone?, city? }  (role is ignored: always donor)
// Same as the website: a Supabase Auth account + users row ("managed_by_supabase_auth") + donors row.
async function signup(req, res) {
  try {
    const { name, email, password, phone, city } = req.body || {};

    if (!name || !email || !password) {
      return res.status(400).json({ error: 'name, email, and password are required' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ error: 'password must be at least 6 characters' });
    }

    const existing = await users.findByEmail(email);
    if (existing && isGuest(existing.password_hash)) {
      return res.status(409).json({
        error: 'This email was used for a donation or volunteering without an account. Please contact the NGO to activate it.',
      });
    }
    if (existing) {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }

    const cleanEmail = String(email).trim().toLowerCase();
    let authUserId;
    try {
      authUserId = await createAuthAccount(cleanEmail, password);
    } catch (err) {
      if (err.status === 409) return res.status(409).json({ error: err.message });
      throw err;
    }

    let newUser;
    try {
      newUser = await users.createDonor({ name, email: cleanEmail, password_hash: MANAGED, phone, city });
    } catch (err) {
      await deleteAuthAccount(authUserId); // don't leave a login without a profile
      throw err;
    }

    return res.status(201).json({ user: newUser, token: signToken(newUser) });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- LOGIN ----------
async function login(req, res) {
  try {
    const { email, password } = req.body || {};

    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }

    const user = await users.findByEmailWithPassword(email);

    // Same generic error whether email doesn't exist or password is wrong,
    // so we don't leak which emails are registered
    if (!user || !(await verifyPassword(user.email, password, user.password_hash))) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const { password_hash, ...safeUser } = user;
    return res.status(200).json({ user: safeUser, token: signToken(user) });
  } catch (err) {
    return serverError(res, err);
  }
}

// ---------- GET CURRENT USER ----------
async function getMe(req, res) {
  try {
    const user = await users.findById(req.user.id);
    if (!user) return res.status(404).json({ error: 'User not found' });
    return res.status(200).json({ user });
  } catch (err) {
    return serverError(res, err);
  }
}

module.exports = { signup, login, getMe, SELF_SIGNUP_ROLES };

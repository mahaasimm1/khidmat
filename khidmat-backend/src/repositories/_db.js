// Shared helpers for repositories.
//
// Repositories are the ONLY place that talks to the database. Each one maps
// the NGO database's tables/columns to the shapes our API returns, so
// controllers, the web admin and the mobile app never see NGO column names.

const { core, extras } = require('../config/supabaseClient');

class DbError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'DbError';
    this.cause = cause;
  }
}

// Turns a Supabase { data, error } result into data, or throws a DbError.
function unwrap({ data, error }, message) {
  if (error) throw new DbError(message, error);
  return data;
}

const num = (v) => (v === null || v === undefined ? 0 : Number(v));
const fullName = (p) => (p ? [p.first_name, p.last_name].filter(Boolean).join(' ').trim() : null);

// Our API takes one "name"; the NGO stores first_name + last_name (both required).
function splitName(name) {
  const parts = String(name || '').trim().split(/\s+/);
  const first = parts.shift() || '';
  return { first_name: first, last_name: parts.join(' ') || '-' };
}

module.exports = { db: core, core, extras, unwrap, DbError, num, fullName, splitName };

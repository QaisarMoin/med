'use strict';

const crypto = require('crypto');
const { executeQuery } = require('../config/db');

// In-memory revocation store: key -> expiry timestamp (ms)
const revokedMap = new Map();
let tableEnsured = false;
let hydratedFromDb = false;

const getTokenKey = (token, decoded) => {
  if (decoded?.jti) return `jti:${decoded.jti}`;
  return `sha:${crypto.createHash('sha256').update(String(token || '')).digest('hex')}`;
};

const pruneExpired = () => {
  const now = Date.now();
  for (const [k, expMs] of revokedMap.entries()) {
    if (expMs <= now) {
      revokedMap.delete(k);
    }
  }
};

const ensureRevokedTable = async () => {
  if (tableEnsured) return;
  try {
    await executeQuery(`
      CREATE TABLE IF NOT EXISTS revoked_tokens (
        token_key VARCHAR(128) PRIMARY KEY,
        expires_at DATETIME NOT NULL,
        revoked_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_revoked_exp (expires_at)
      )
    `);
    tableEnsured = true;
  } catch (_) {
    // Tolerate unit tests with mocked DB
  }
};

/**
 * Loads active revoked tokens into memory on server startup (skipped in NODE_ENV=test).
 */
const hydrateRevokedTokens = async () => {
  if (hydratedFromDb || process.env.NODE_ENV === 'test') return;
  hydratedFromDb = true;
  try {
    await ensureRevokedTable();
    await executeQuery('DELETE FROM revoked_tokens WHERE expires_at <= UTC_TIMESTAMP()');
    const rows = await executeQuery('SELECT token_key, UNIX_TIMESTAMP(expires_at) AS exp_sec FROM revoked_tokens');
    if (Array.isArray(rows)) {
      for (const r of rows) {
        if (r?.token_key && r?.exp_sec) {
          revokedMap.set(r.token_key, Number(r.exp_sec) * 1000);
        }
      }
    }
  } catch (_) {
    // Non-fatal if DB unavailable at boot
  }
};

/**
 * Revokes a JWT token until its natural expiration.
 * @param {string} token
 * @param {object|null} decoded
 */
const revokeToken = async (token, decoded = null) => {
  if (!token && !decoded?.jti) return false;
  pruneExpired();
  const key = getTokenKey(token, decoded);
  const expMs = decoded?.exp ? Number(decoded.exp) * 1000 : Date.now() + 24 * 60 * 60 * 1000;
  revokedMap.set(key, expMs);

  if (process.env.NODE_ENV !== 'test') {
    try {
      await ensureRevokedTable();
      const expiresDate = new Date(expMs);
      await executeQuery(
        `INSERT INTO revoked_tokens (token_key, expires_at) VALUES (?, ?)
         ON DUPLICATE KEY UPDATE expires_at = VALUES(expires_at)`,
        [key, expiresDate]
      );
    } catch (_) {
      // In-memory revocation still protects the running instance
    }
  }
  return true;
};

/**
 * Checks whether a token or jti has been revoked.
 * @param {string} token
 * @param {object|null} decoded
 * @returns {boolean}
 */
const isTokenRevoked = (token, decoded = null) => {
  if (!token && !decoded?.jti) return false;
  const key = getTokenKey(token, decoded);
  const expMs = revokedMap.get(key);
  if (!expMs) return false;
  if (expMs <= Date.now()) {
    revokedMap.delete(key);
    return false;
  }
  return true;
};

/**
 * Clears in-memory cache (for tests only).
 */
const _resetRevokedCache = () => {
  revokedMap.clear();
};

module.exports = {
  hydrateRevokedTokens,
  revokeToken,
  isTokenRevoked,
  _resetRevokedCache,
};

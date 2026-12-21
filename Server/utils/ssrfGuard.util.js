'use strict';

const dns = require('dns').promises;
const net = require('net');

const isPrivateOrReservedIPv4 = (ip) => {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
  const [a, b] = parts;
  if (a === 0) return true; // 0.0.0.0/8 ("this network")
  if (a === 10) return true; // 10.0.0.0/8 (RFC1918)
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
  if (a === 127) return true; // 127.0.0.0/8 (loopback)
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / cloud metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 (RFC1918)
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 (RFC1918)
  if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
  if (a >= 224) return true; // Multicast & reserved
  return false;
};

const isPrivateOrReservedIp = (ip) => {
  if (!ip) return true;
  let clean = String(ip).trim().toLowerCase();
  if (clean.startsWith('::ffff:')) {
    clean = clean.slice(7);
  }
  const version = net.isIP(clean);
  if (version === 4) return isPrivateOrReservedIPv4(clean);
  if (version === 6) {
    if (clean === '::1' || clean === '::') return true; // Loopback / unspecified
    if (/^f[cd][0-9a-f]{2}:/.test(clean)) return true; // Unique local fc00::/7
    if (/^fe[89ab][0-9a-f]:/.test(clean)) return true; // Link-local fe80::/10
    if (clean.startsWith('ff')) return true; // Multicast
    return false;
  }
  return true;
};

/**
 * Validates that an external URL uses https:// and does not resolve to localhost or private/link-local IP ranges.
 * @param {string} rawUrl
 * @param {{ allowedHosts?: string[] }} options
 * @returns {Promise<URL>}
 */
const validateSafeHttpsUrl = async (rawUrl, options = {}) => {
  let parsed;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    const err = new Error('Invalid URL provided');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.protocol !== 'https:') {
    const err = new Error('Only HTTPS URLs are permitted');
    err.statusCode = 400;
    throw err;
  }

  if (parsed.username || parsed.password) {
    const err = new Error('Embedded credentials in URL are not allowed');
    err.statusCode = 400;
    throw err;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    !hostname ||
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    const err = new Error('Private or internal hostnames are not permitted');
    err.statusCode = 400;
    throw err;
  }

  if (Array.isArray(options.allowedHosts) && options.allowedHosts.length > 0) {
    const allowed = options.allowedHosts.some(
      (h) => hostname === h.toLowerCase() || hostname.endsWith(`.${h.toLowerCase()}`)
    );
    if (!allowed) {
      const err = new Error('URL host is not in the permitted allowlist');
      err.statusCode = 400;
      throw err;
    }
  }

  if (net.isIP(hostname)) {
    if (isPrivateOrReservedIp(hostname)) {
      const err = new Error('Private or reserved IP addresses are not permitted');
      err.statusCode = 400;
      throw err;
    }
    return parsed;
  }

  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true });
  } catch {
    const err = new Error('Unable to resolve URL hostname');
    err.statusCode = 400;
    throw err;
  }

  if (!addresses || addresses.length === 0) {
    const err = new Error('URL hostname resolved to no addresses');
    err.statusCode = 400;
    throw err;
  }

  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      const err = new Error('URL resolves to a private or restricted network address');
      err.statusCode = 400;
      throw err;
    }
  }

  return parsed;
};

module.exports = {
  isPrivateOrReservedIp,
  validateSafeHttpsUrl,
};

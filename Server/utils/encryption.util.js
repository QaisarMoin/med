const crypto = require('crypto');
require('dotenv').config();

const ALGORITHM = 'aes-256-cbc';
const IV_LENGTH = 16;

/**
 * Gets a 32-byte key from the environment variable (fails fast if missing)
 */
const getKey = () => {
  const secret = process.env.ENCRYPTION_KEY;
  if (!secret) {
    throw new Error('FATAL: ENCRYPTION_KEY environment variable is required');
  }
  return crypto.createHash('sha256').update(String(secret)).digest();
};

/**
 * Encrypts plain text using AES-256-CBC
 * @param {string} text 
 * @returns {string} iv:encryptedText
 */
function encrypt(text) {
  if (text === null || text === undefined || text === '') return text;
  
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, getKey(), iv);
  
  let encrypted = cipher.update(String(text), 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  // Return IV and encrypted text separated by a colon
  return `${iv.toString('hex')}:${encrypted}`;
}

/**
 * Decrypts encrypted text using AES-256-CBC
 * @param {string} encryptedData iv:encryptedText
 * @returns {string} plain text
 */
function decrypt(encryptedData) {
  if (encryptedData === null || encryptedData === undefined || encryptedData === '') return encryptedData;
  
  try {
    // Check if it's actually encrypted (contains a colon and looks like hex)
    if (!encryptedData.includes(':')) return encryptedData;

    const [ivHex, encryptedText] = encryptedData.split(':');
    const iv = Buffer.from(ivHex, 'hex');
    
    // Safety check for IV length
    if (iv.length !== IV_LENGTH) return encryptedData;

    const decipher = crypto.createDecipheriv(ALGORITHM, getKey(), iv);
    
    let decrypted = decipher.update(encryptedText, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    
    return decrypted;
  } catch (err) {
    // If decryption fails, it's likely plain text or corrupted
    // We return original text to avoid breaking existing data
    return encryptedData;
  }
}

module.exports = {
  encrypt,
  decrypt
};

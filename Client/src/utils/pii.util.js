/**
* PII (Personally Identifiable Information) Redaction Utility
* Designed for HIPAA compliance to strip sensitive data before AI processing.
*/

const PII_PATTERNS = {
  // Phone numbers: supports various formats including country codes
  phone: /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g,
  
  // Email addresses
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  
  // Dates: DD/MM/YYYY, MM/DD/YYYY, YYYY-MM-DD
  // We avoid redacting relative durations like "2 days" or "1 week"
  date: /\b(\d{1,4}[/-]\d{1,2}[/-]\d{1,4})\b/g,
  
  // Generic IDs (like Aadhaar, PAN, SSN-like patterns)
  id: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}\b|\b[A-Z]{5}\d{4}[A-Z]{1}\b/g,

  // Months: full and abbreviated
  month: /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b/gi,
};

/**
 * Redacts PII from text based on patterns and specific context.
 * 
 * @param {string} text - The raw transcript text
 * @param {Object} context - Contextual names to redact
 * @param {string} [context.patientName]
 * @param {string} [context.doctorName]
 * @param {string} [context.clinicName]
 * @returns {string} - The redacted text
 */
export const redactPII = (text, context = {}) => {
  if (!text) return '';
  
  let redactedText = text;

  // 1. Redact specific names from context (Patient, Doctor, Clinic)
  const rawNames = [
    context.patientName,
    context.doctorName,
    context.clinicName,
  ].filter(name => name && name.length > 2);

  // Collect all significant parts of the names (e.g., first name, last name)
  const nameParts = new Set();
  rawNames.forEach(name => {
    nameParts.add(name.trim());
    // Split by common separators and filter out small words like "Mr", "Dr"
    name.split(/[\s,.-]+/).forEach(part => {
      if (part.length > 2 && !['mrs', 'miss', 'doctor', 'clinic', 'hospital'].includes(part.toLowerCase())) {
        nameParts.add(part.trim());
      }
    });
  });

  // Sort by length descending to ensure longer phrases are replaced first
  const sortedNames = Array.from(nameParts).sort((a, b) => b.length - a.length);

  sortedNames.forEach(name => {
    const escapedName = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Match the name case-insensitively with word boundaries
    const nameRegex = new RegExp(`\\b${escapedName}\\b`, 'gi');
    redactedText = redactedText.replace(nameRegex, '[NAME]');
  });

  // 2. Redact patterns
  // Improved phone: catches international formats, spaced formats, and raw 10-digit numbers
  const phonePattern = /(\+?\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}|\b\d{10}\b/g;
  
  redactedText = redactedText.replace(phonePattern, '[PHONE]');
  redactedText = redactedText.replace(PII_PATTERNS.email, '[EMAIL]');
  redactedText = redactedText.replace(PII_PATTERNS.date, '[DATE]');
  redactedText = redactedText.replace(PII_PATTERNS.month, '[DATE]');
  redactedText = redactedText.replace(PII_PATTERNS.id, '[ID]');

  return redactedText;
};

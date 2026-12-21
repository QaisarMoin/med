const ONES = [
  '',
  'ONE',
  'TWO',
  'THREE',
  'FOUR',
  'FIVE',
  'SIX',
  'SEVEN',
  'EIGHT',
  'NINE',
  'TEN',
  'ELEVEN',
  'TWELVE',
  'THIRTEEN',
  'FOURTEEN',
  'FIFTEEN',
  'SIXTEEN',
  'SEVENTEEN',
  'EIGHTEEN',
  'NINETEEN',
];

const TENS = [
  '',
  '',
  'TWENTY',
  'THIRTY',
  'FORTY',
  'FIFTY',
  'SIXTY',
  'SEVENTY',
  'EIGHTY',
  'NINETY',
];

/**
 * Converts a non-negative integer (< 100) into uppercase English words.
 * @param {number} num
 * @returns {string}
 */
const twoDigitsToWords = (num) => {
  if (num === 0) return '';
  if (num < 20) return ONES[num];
  const tenPart = TENS[Math.floor(num / 10)];
  const onePart = ONES[num % 10];
  return onePart ? `${tenPart} ${onePart}` : tenPart;
};

/**
 * Converts a non-negative integer (< 1000) into uppercase English words.
 * @param {number} num
 * @returns {string}
 */
const threeDigitsToWords = (num) => {
  if (num === 0) return '';
  const hundred = Math.floor(num / 100);
  const rem = num % 100;
  const parts = [];
  if (hundred > 0) parts.push(`${ONES[hundred]} HUNDRED`);
  if (rem > 0) parts.push(twoDigitsToWords(rem));
  return parts.join(' ');
};

/**
 * Converts a non-negative integer using the Indian numbering system
 * (Crore, Lakh, Thousand, Hundred).
 * @param {number} n
 * @returns {string}
 */
const integerToIndianWords = (n) => {
  if (n === 0) return 'ZERO';

  const parts = [];
  const crore = Math.floor(n / 10000000);
  let rem = n % 10000000;

  if (crore > 0) {
    parts.push(`${integerToIndianWords(crore)} CRORE`);
  }

  const lakh = Math.floor(rem / 100000);
  rem %= 100000;
  if (lakh > 0) {
    parts.push(`${twoDigitsToWords(lakh)} LAKH`);
  }

  const thousand = Math.floor(rem / 1000);
  rem %= 1000;
  if (thousand > 0) {
    parts.push(`${twoDigitsToWords(thousand)} THOUSAND`);
  }

  if (rem > 0) {
    parts.push(threeDigitsToWords(rem));
  }

  return parts.join(' ');
};

/**
 * Converts a monetary amount into Indian Rupees in words.
 * Example: 3800 -> "THREE THOUSAND EIGHT HUNDRED RUPEES ONLY"
 * Example: 3800.50 -> "THREE THOUSAND EIGHT HUNDRED RUPEES AND FIFTY PAISE ONLY"
 * @param {number|string} amount
 * @returns {string}
 */
const numberToWords = (amount) => {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric) || numeric < 0) {
    return 'ZERO RUPEES ONLY';
  }

  const rounded = Math.round((numeric + Number.EPSILON) * 100) / 100;
  const rupees = Math.floor(rounded);
  const paise = Math.round((rounded - rupees) * 100);

  if (rupees === 0 && paise === 0) {
    return 'ZERO RUPEES ONLY';
  }

  const rupeeWords = `${integerToIndianWords(rupees)} ${rupees === 1 ? 'RUPEE' : 'RUPEES'}`;
  if (paise > 0) {
    const paiseWords = `${twoDigitsToWords(paise)} ${paise === 1 ? 'PAISE' : 'PAISE'}`;
    return `${rupeeWords} AND ${paiseWords} ONLY`;
  }

  return `${rupeeWords} ONLY`;
};

module.exports = {
  numberToWords,
  integerToIndianWords,
};


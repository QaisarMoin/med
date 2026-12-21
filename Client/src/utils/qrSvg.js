import QRCodeGenerator from 'qr.js/lib/QRCode';
import ErrorCorrectLevel from 'qr.js/lib/ErrorCorrectLevel';

/**
 * Generate a standalone, lightweight vector SVG string for a QR code.
 * 100% offline, zero network requests, instant rendering.
 *
 * @param {string} value - The text or URL to encode
 * @param {number} size - Width and height in px
 * @param {string} fgColor - Foreground color (modules)
 * @param {string} bgColor - Background color
 * @returns {string} - Complete inline <svg> string
 */
export const generateQrSvgString = (value, size = 48, fgColor = '#1a202c', bgColor = '#ffffff') => {
  if (!value) return '';
  try {
    const qrcode = new QRCodeGenerator(-1, ErrorCorrectLevel.M);
    qrcode.addData(value);
    qrcode.make();
    const cells = qrcode.modules;
    const count = cells.length;
    const fgD = cells
      .map((row, r) =>
        row
          .map((cell, c) => (cell ? `M ${c} ${r} l 1 0 0 1 -1 0 Z` : ''))
          .join(' ')
      )
      .join(' ');

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${count} ${count}" width="${size}" height="${size}" style="width:${size}px;height:${size}px;display:block;"><rect width="${count}" height="${count}" fill="${bgColor}"/><path d="${fgD}" fill="${fgColor}"/></svg>`;
  } catch (err) {
    console.error('Failed to generate QR SVG:', err);
    return '';
  }
};

export default generateQrSvgString;

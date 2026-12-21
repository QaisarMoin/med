const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');
let sharp = null;
try {
  sharp = require('sharp');
} catch (e) {
  console.warn('⚠️ Sharp native library not loaded. Image recompression fallback mode active:', e.message);
}
const { PDFDocument, PDFName, PDFRawStream } = require('pdf-lib');

/**
 * Service to efficiently compress patient report PDFs and Images.
 * Guarantees medical legibility (sharp text, clear charts & lab values)
 * while drastically minimizing storage footprint and network payload.
 */
class CompressionService {
  /**
   * Compress an image (JPEG, PNG, WEBP)
   * - Max dimension: 1800px (retina-level sharpness for medical tables & decimal points)
   * - Strips EXIF metadata to save space & protect patient privacy
   * - High-efficiency MozJPEG / WebP encoding at ~82% quality
   */
  async compressImage(inputBufferOrPath) {
    try {
      const inputBuffer = Buffer.isBuffer(inputBufferOrPath)
        ? inputBufferOrPath
        : await fs.promises.readFile(inputBufferOrPath);

      const originalSize = inputBuffer.length;
      if (originalSize === 0) return { buffer: inputBuffer, size: 0, originalSize: 0, percentSaved: 0 };

      if (!sharp) {
        return { buffer: inputBuffer, size: originalSize, originalSize, percentSaved: 0 };
      }

      // Inspect metadata to preserve transparency if PNG
      const metadata = await sharp(inputBuffer).metadata();
      const hasAlpha = metadata.hasAlpha;

      let pipeline = sharp(inputBuffer).rotate(); // auto-orient based on EXIF before stripping

      // Resize down only if larger than 1800px on any side
      pipeline = pipeline.resize({
        width: 1800,
        height: 1800,
        fit: 'inside',
        withoutEnlargement: true
      });

      let outputBuffer;
      let outputMime = 'image/jpeg';

      if (hasAlpha) {
        // Preserve PNG transparency or use WebP
        outputBuffer = await pipeline
          .webp({ quality: 82, effort: 4 })
          .toBuffer();
        outputMime = 'image/webp';
      } else {
        outputBuffer = await pipeline
          .jpeg({ quality: 82, progressive: true, mozjpeg: true })
          .toBuffer();
        outputMime = 'image/jpeg';
      }

      // If compressed buffer is actually larger (rare), keep original
      if (outputBuffer.length >= originalSize) {
        return {
          buffer: inputBuffer,
          size: originalSize,
          originalSize,
          percentSaved: 0,
          mimeType: metadata.format ? `image/${metadata.format}` : 'image/jpeg'
        };
      }

      const percentSaved = Math.round((1 - outputBuffer.length / originalSize) * 100);

      return {
        buffer: outputBuffer,
        size: outputBuffer.length,
        originalSize,
        percentSaved,
        mimeType: outputMime
      };
    } catch (err) {
      console.warn('Image compression fallback (keeping original):', err.message);
      const buf = Buffer.isBuffer(inputBufferOrPath) ? inputBufferOrPath : await fs.promises.readFile(inputBufferOrPath);
      return { buffer: buf, size: buf.length, originalSize: buf.length, percentSaved: 0 };
    }
  }

  /**
   * Compress a PDF:
   * 1. Strips redundant document metadata
   * 2. Deduplicates identical embedded streams (e.g. repeated TrueType fonts on multi-page reports)
   * 3. Recompresses embedded DCT/JPEG images with mozjpeg
   * 4. Enables PDF 1.5+ compressed Object Streams
   */
  async compressPdf(inputBufferOrPath) {
    try {
      const inputBuffer = Buffer.isBuffer(inputBufferOrPath)
        ? inputBufferOrPath
        : await fs.promises.readFile(inputBufferOrPath);

      const originalSize = inputBuffer.length;
      if (originalSize === 0) return { buffer: inputBuffer, size: 0, originalSize: 0, percentSaved: 0 };

      // Load PDF safely (handle potential encryption or strange syntax gracefully)
      const doc = await PDFDocument.load(inputBuffer, {
        ignoreEncryption: true,
        updateMetadata: false
      });

      // Clear heavy unneeded authoring metadata
      doc.setTitle('');
      doc.setAuthor('');
      doc.setSubject('');
      doc.setKeywords([]);
      doc.setProducer('MedBrainix');
      doc.setCreator('MedBrainix');

      const context = doc.context;

      // --- Step A: Deduplicate identical raw streams (e.g. duplicated fonts) ---
      const streamHashes = new Map();
      const replacements = new Map();

      for (const [ref, obj] of context.enumerateIndirectObjects()) {
        if (obj instanceof PDFRawStream && obj.contents && obj.contents.length > 512) {
          const hash = crypto.createHash('sha256').update(obj.contents).digest('hex');
          if (streamHashes.has(hash)) {
            replacements.set(ref.toString(), streamHashes.get(hash));
          } else {
            streamHashes.set(hash, ref);
          }
        }
      }

      if (replacements.size > 0) {
        for (const [, obj] of context.enumerateIndirectObjects()) {
          if (obj && obj.dict && typeof obj.dict.entries === 'function') {
            for (const [k, v] of obj.dict.entries()) {
              const vStr = v?.toString?.();
              if (vStr && replacements.has(vStr)) {
                obj.dict.set(k, replacements.get(vStr));
              }
            }
          }
        }

        for (const oldRefStr of replacements.keys()) {
          for (const [ref] of context.enumerateIndirectObjects()) {
            if (ref.toString() === oldRefStr) {
              context.delete(ref);
              break;
            }
          }
        }
      }

      // --- Step B: Recompress embedded DCT / JPEG raster scans ---
      for (const [, obj] of context.enumerateIndirectObjects()) {
        if (obj instanceof PDFRawStream) {
          const dict = obj.dict;
          const subtype = dict.get(PDFName.of('Subtype'));
          if (subtype === PDFName.of('Image')) {
            const filter = dict.get(PDFName.of('Filter'));
            // If JPEG stream > 30KB
            if (sharp && filter === PDFName.of('DCTDecode') && obj.contents && obj.contents.length > 30720) {
              const origLen = obj.contents.length;
              try {
                const recompressed = await sharp(obj.contents)
                  .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true })
                  .jpeg({ quality: 78, progressive: true, mozjpeg: true })
                  .toBuffer();

                if (recompressed.length < origLen) {
                  obj.contents = recompressed;
                  dict.set(PDFName.of('Length'), context.obj(recompressed.length));
                }
              } catch (_) {
                // Ignore image-specific parse errors, leave original stream intact
              }
            }
          }
        }
      }

      const pageCount = doc.getPageCount();

      // Save with Object Streams enabled
      const compressedBytes = await doc.save({ useObjectStreams: true });
      const compressedBuffer = Buffer.from(compressedBytes);

      const percentSaved = Math.max(0, Math.round((1 - compressedBuffer.length / originalSize) * 100));

      return {
        buffer: compressedBuffer.length < originalSize ? compressedBuffer : inputBuffer,
        size: Math.min(compressedBuffer.length, originalSize),
        originalSize,
        percentSaved,
        pageCount
      };
    } catch (err) {
      console.warn('PDF compression fallback (keeping original):', err.message);
      const buf = Buffer.isBuffer(inputBufferOrPath) ? inputBufferOrPath : await fs.promises.readFile(inputBufferOrPath);
      return { buffer: buf, size: buf.length, originalSize: buf.length, percentSaved: 0, pageCount: 1 };
    }
  }

  /**
   * Compress file in-place on disk
   * @param {string} filePath - Absolute path to uploaded file on disk
   * @param {string} mimeType - MIME type of file
   */
  async compressFileInPlace(filePath, mimeType) {
    if (!fs.existsSync(filePath)) {
      throw new Error(`File does not exist: ${filePath}`);
    }

    const originalStats = await fs.promises.stat(filePath);
    const originalSize = originalStats.size;

    const isPdf = mimeType === 'application/pdf' || filePath.toLowerCase().endsWith('.pdf');
    const isImage = mimeType?.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(filePath);

    let processedBuffer;
    let pageCount = 1;

    if (isPdf) {
      const pdfRes = await this.compressPdf(filePath);
      processedBuffer = pdfRes.buffer;
      pageCount = pdfRes.pageCount || 1;
    } else if (isImage) {
      const imgRes = await this.compressImage(filePath);
      processedBuffer = imgRes.buffer;
    } else {
      processedBuffer = await fs.promises.readFile(filePath);
    }

    // Always Gzip compress with Level 9 for maximum disk savings on the server
    const gzippedBuffer = zlib.gzipSync(processedBuffer, { level: 9 });
    const gzFilePath = filePath + '.gz';

    // Save .gz on disk
    await fs.promises.writeFile(gzFilePath, gzippedBuffer);

    // Remove the heavy uncompressed original file from disk immediately!
    if (fs.existsSync(filePath)) {
      await fs.promises.unlink(filePath).catch(() => {});
    }

    const finalSize = gzippedBuffer.length;
    const percentSaved = Math.max(0, Math.round((1 - finalSize / originalSize) * 100));

    return {
      path: filePath,
      gzPath: gzFilePath,
      originalSize,
      compressedSize: finalSize,
      percentSaved,
      savedBytes: originalSize - finalSize,
      pageCount
    };
  }

  /**
   * Extract a single page on-demand from a (compressed or uncompressed) PDF.
   * Enables instant rendering of multi-page reports (20-30 pages) without browser slowdown.
   * @param {string} filePath - Absolute path to the PDF (or .pdf.gz)
   * @param {number} pageNum - 1-indexed page number
   */
  async extractSinglePage(filePath, pageNum = 1) {
    let resolvedPath = filePath;
    let isGz = false;

    if (!fs.existsSync(resolvedPath)) {
      if (fs.existsSync(resolvedPath + '.gz')) {
        resolvedPath = resolvedPath + '.gz';
        isGz = true;
      } else {
        throw new Error(`Report file not found: ${filePath}`);
      }
    } else if (resolvedPath.endsWith('.gz')) {
      isGz = true;
    }

    let fileBuffer = await fs.promises.readFile(resolvedPath);
    if (isGz) {
      fileBuffer = zlib.gunzipSync(fileBuffer);
    }

    const isPdf = filePath.toLowerCase().endsWith('.pdf') || resolvedPath.toLowerCase().includes('.pdf');
    if (!isPdf) {
      // Non-PDF file (image), return as is
      return { buffer: fileBuffer, pageNum: 1, totalPages: 1, isPdf: false };
    }

    const srcDoc = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
    const totalPages = srcDoc.getPageCount();
    const safePage = Math.max(1, Math.min(pageNum, totalPages));

    const pageDoc = await PDFDocument.create();
    const [copiedPage] = await pageDoc.copyPages(srcDoc, [safePage - 1]);
    pageDoc.addPage(copiedPage);

    const singlePageBytes = await pageDoc.save();
    return {
      buffer: Buffer.from(singlePageBytes),
      pageNum: safePage,
      totalPages,
      isPdf: true
    };
  }
}

module.exports = new CompressionService();


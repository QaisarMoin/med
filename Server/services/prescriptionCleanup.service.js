const fs = require('fs');
const path = require('path');
const cron = require('node-cron');

const PRESCRIPTIONS_DIR = path.join(__dirname, '../uploads/prescriptions');
const RETENTION_HOURS = 24;
const RETENTION_MS = RETENTION_HOURS * 60 * 60 * 1000;

/**
 * Clean up prescription PDF files older than the retention threshold (24 hours).
 * @param {number} maxAgeMs - Maximum file age in milliseconds (defaults to 24 hours).
 * @returns {Promise<{ deleted: number, total: number }>}
 */
async function cleanupOldPrescriptions(maxAgeMs = RETENTION_MS) {
  try {
    if (!fs.existsSync(PRESCRIPTIONS_DIR)) {
      return { deleted: 0, total: 0 };
    }

    const files = await fs.promises.readdir(PRESCRIPTIONS_DIR);
    const now = Date.now();
    let deletedCount = 0;

    for (const file of files) {
      const filePath = path.join(PRESCRIPTIONS_DIR, file);

      try {
        const stats = await fs.promises.stat(filePath);

        // Only process files (skip subdirectories if any)
        if (stats.isFile()) {
          const age = now - stats.mtimeMs;
          if (age > maxAgeMs) {
            await fs.promises.unlink(filePath);
            deletedCount++;
            console.log(`[CLEANUP] 🗑️ Deleted expired prescription PDF: ${file} (age: ${(age / (1000 * 60 * 60)).toFixed(1)}h)`);
          }
        }
      } catch (fileErr) {
        console.warn(`[CLEANUP] Could not inspect/delete file ${file}:`, fileErr.message);
      }
    }

    if (deletedCount > 0) {
      console.log(`[CLEANUP] ✅ Prescription cleanup completed: removed ${deletedCount} file(s) older than ${RETENTION_HOURS}h.`);
    }

    return { deleted: deletedCount, total: files.length };
  } catch (err) {
    console.error('[CLEANUP] ❌ Failed to run prescription cleanup:', err.message);
    return { deleted: 0, total: 0, error: err.message };
  }
}

/**
 * Initialize the scheduled daily cron job and run an initial check.
 */
function initPrescriptionCleanupCron() {
  console.log('[CLEANUP] Initializing 24-hour prescription retention cleanup service...');

  // Run once shortly after server startup (5 seconds delay to allow DB and routes to initialize)
  setTimeout(() => {
    cleanupOldPrescriptions().catch(err => {
      console.error('[CLEANUP] Initial startup cleanup error:', err.message);
    });
  }, 5000);

  // Schedule daily cron run at 02:00 AM IST
  cron.schedule('0 2 * * *', () => {
    console.log('[CLEANUP] ⏰ Running scheduled daily prescription cleanup...');
    cleanupOldPrescriptions().catch(err => {
      console.error('[CLEANUP] Scheduled cleanup error:', err.message);
    });
  }, { timezone: 'Asia/Kolkata' });
}

module.exports = {
  cleanupOldPrescriptions,
  initPrescriptionCleanupCron
};

// local code 

const { createResponse } = require('../utils/response.util');
const { executeQuery } = require('../config/db');
const aiExtractionService = require('../services/ai-extraction.service');
const clinicSettingService = require('../services/clinicSetting.service');
const auditService = require('../services/audit.service');

const AI_DAILY_CLINIC_QUOTA = Math.max(10, parseInt(process.env.AI_DAILY_LIMIT || '200', 10) || 200);

// Extract medical data from text using AI
const extractMedicalData = async (req, res) => {
  try {
    const { text, language = 'en' } = req.body;
    const doctorId = req.doctor.id;
    const clinicId = req.doctor?.clinic_id || req.user?.clinic_id;

    // Validate input
    if (!text || typeof text !== 'string' || text.trim().length === 0) {
      return res.status(400).json(
        createResponse(false, null, 'Text is required and must be non-empty', 400)
      );
    }

    if (text.length > 10000) {
      return res.status(400).json(
        createResponse(false, null, 'Text is too long (max 10000 characters)', 400)
      );
    }

    // H12: Enforce per-clinic daily AI usage quota before invoking paid LLM API
    if (clinicId) {
      try {
        const quotaRows = await executeQuery(
          `SELECT COUNT(*) AS cnt
           FROM ai_extraction_audit a
           INNER JOIN users u ON a.doctor_id = u.id
           WHERE u.clinic_id = ? AND a.created_at >= CURDATE()`,
          [clinicId]
        );
        const usedToday = Number(quotaRows?.[0]?.cnt || 0);
        if (usedToday >= AI_DAILY_CLINIC_QUOTA) {
          return res.status(429).json(
            createResponse(false, null, `Daily AI extraction limit (${AI_DAILY_CLINIC_QUOTA}) reached for this clinic.`, 429)
          );
        }
      } catch (quotaErr) {
        console.warn('AI quota check warning:', quotaErr.message);
      }
    }

    // Fetch clinic's registered medicines, tests & course packages to inject into AI prompt
    let clinicMedicines = [];
    let clinicTests = [];
    let clinicPackages = [];
    if (clinicId) {
      try {
        [clinicMedicines, clinicTests, clinicPackages] = await Promise.all([
          clinicSettingService.getMedicines(clinicId),
          clinicSettingService.getTests(clinicId),
          clinicSettingService.getPackages(clinicId)
        ]);
      } catch (fetchErr) {
        // Non-fatal — AI will fall back to generic examples
        console.warn('Could not fetch clinic catalog for AI prompt:', fetchErr.message);
      }
    }

    // Extract medical data using AI service (passes clinic catalog & packages for disease matching)
    const extractedData = await aiExtractionService.extractMedicalData(
      text,
      language,
      clinicMedicines,
      clinicTests,
      clinicPackages
    );

    // Create audit log for AI extraction
    await auditService.createAIExtractionAudit(text, extractedData, doctorId);

    // Validate the extracted data
    const validation = aiExtractionService.validateExtractedData(extractedData);

    // Return response with validation warnings if any
    const response = {
      data: extractedData,
      validation: {
        isValid: validation.isValid,
        warnings: validation.errors
      }
    };

    res.status(200).json(
      createResponse(true, response, 'Medical data extracted successfully')
    );

  } catch (error) {
    console.error('AI extraction error in controller:', error);

    // Create audit log for failed extraction
    const doctorId = req.doctor?.id || 'unknown';
    try {
      await auditService.createAIExtractionAudit(
        req.body?.text || '',
        null,
        doctorId
      );
    } catch (auditErr) {
      console.warn('Could not create AI failure audit log:', auditErr.message);
    }

    // Return safe empty structure on failure so frontend doesn't crash
    const emptyStructure = aiExtractionService.getEmptyStructure();

    res.status(500).json(
      createResponse(false, {
        data: emptyStructure,
        error: 'AI extraction service temporarily unavailable'
      }, 'Failed to extract medical data', 500)
    );
  }
};

module.exports = {
  extractMedicalData
};

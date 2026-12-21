const { executeQuery } = require('../config/db');
const { getClinicNowDateTime } = require('../utils/clinicDate.util');

class AuditService {
  // Create audit log for consultation
  async createConsultationAudit(consultationData, doctorId) {
    try {
      const auditQuery = `
        INSERT INTO consultation_audit (
          consultation_id, doctor_id, action_type,
          voice_transcript_raw, ai_analysis_raw, final_data_json,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `;

      const params = [
        consultationData.consultationId || null,
        doctorId,
        'CONSULTATION_CREATED',
        '[REDACTED]', // voice_transcript_raw redacted
        consultationData.aiAnalysis ? JSON.stringify(consultationData.aiAnalysis) : null,
        JSON.stringify({
          diagnosisProvisional: consultationData.diagnosisProvisional,
          diagnosisNotes: consultationData.diagnosisNotes,
          testsRecommended: consultationData.testsRecommended,
          medications: consultationData.medications,
          doctorAdvice: consultationData.doctorAdvice,
          followUpDays: consultationData.followUpDays,
          followUpInstructions: consultationData.followUpInstructions
        }),
        getClinicNowDateTime()
      ];

      await executeQuery(auditQuery, params);
      
      console.log(`Audit log created for consultation by doctor ${doctorId}`);
    } catch (error) {
      console.error('Failed to create audit log:', error);
      // Don't throw error - audit failure shouldn't break main flow
    }
  }

  // Create audit log for AI extraction
  async createAIExtractionAudit(transcript, aiAnalysis, doctorId) {
    try {
      const auditQuery = `
        INSERT INTO ai_extraction_audit (
          doctor_id, transcript_raw, ai_response_raw,
          extraction_success, created_at
        ) VALUES (?, ?, ?, ?, ?)
      `;

      const params = [
        doctorId,
        '[REDACTED]', // transcript_raw redacted
        JSON.stringify(aiAnalysis),
        aiAnalysis && Object.keys(aiAnalysis).length > 0 ? 1 : 0,
        getClinicNowDateTime()
      ];

      await executeQuery(auditQuery, params);
      
      console.log(`AI extraction audit created for doctor ${doctorId}`);
    } catch (error) {
      console.error('Failed to create AI extraction audit log:', error);
      // Don't throw error - audit failure shouldn't break main flow
    }
  }

  // Get audit logs for a consultation
  async getConsultationAuditLogs(consultationId, doctorId) {
    try {
      const query = `
        SELECT * FROM consultation_audit 
        WHERE consultation_id = ? AND doctor_id = ?
        ORDER BY created_at DESC
      `;

      const logs = await executeQuery(query, [consultationId, doctorId]);
      
      // Parse JSON fields
      logs.forEach(log => {
        if (log.ai_analysis_raw) {
          try {
            log.ai_analysis_raw = JSON.parse(log.ai_analysis_raw);
          } catch (e) {
            log.ai_analysis_raw = null;
          }
        }
        if (log.final_data_json) {
          try {
            log.final_data_json = JSON.parse(log.final_data_json);
          } catch (e) {
            log.final_data_json = null;
          }
        }
      });

      return logs;
    } catch (error) {
      console.error('Failed to get consultation audit logs:', error);
      throw error;
    }
  }

  // Get AI extraction logs for a doctor
  async getAIExtractionLogs(doctorId, limit = 50) {
    try {
      const query = `
        SELECT * FROM ai_extraction_audit 
        WHERE doctor_id = ?
        ORDER BY created_at DESC
        LIMIT ?
      `;

      return await executeQuery(query, [doctorId, limit]);
    } catch (error) {
      console.error('Failed to get AI extraction logs:', error);
      throw error;
    }
  }

  /**
   * Log patient-specific actions for HIPAA audit trail
   * @param {number|string|null} patientId - The patient ID (or legacy JSON array string)
   * @param {number} userId - The user (doctor/receptionist/admin) performing the action
   * @param {string} actionType - VIEWED, LIST_VIEWED, CREATED, UPDATED, DELETED, RESTORED
   * @param {Object|string} [details] - Optional contextual details
   */
  async logPatientAction(patientId, userId, actionType, details = null) {
    try {
      const numericId = Number(patientId);
      const targetPatientId =
        patientId !== null && patientId !== undefined && !Array.isArray(patientId) &&
        Number.isInteger(numericId) && numericId > 0 && /^\d+$/.test(String(patientId).trim())
          ? numericId
          : null;

      const query = `
        INSERT INTO patient_audit (
          patient_id, target_patient_id, user_id, action_type, details, created_at
        ) VALUES (?, ?, ?, ?, ?, ?)
      `;
      await executeQuery(query, [
        patientId || null,
        targetPatientId,
        userId,
        actionType,
        typeof details === 'object' && details !== null ? JSON.stringify(details) : details,
        getClinicNowDateTime()
      ]);
    } catch (error) {
      // Don't throw - audit failure shouldn't break the app
      console.error('Failed to log patient action:', error);
    }
  }

  /**
   * Log multiple patient accesses/deletes/restores at once (one typed row per patient ID).
   */
  async logBulkPatientAction(patientIds, userId, actionType, details = null) {
    if (!patientIds || patientIds.length === 0) return;
    try {
      const detailsStr = details
        ? (typeof details === 'object' ? JSON.stringify(details) : String(details))
        : null;
      const now = getClinicNowDateTime();
      const values = patientIds.map(id => {
        const numericId = Number(id);
        const targetPatientId = Number.isInteger(numericId) && numericId > 0 ? numericId : null;
        return [String(id), targetPatientId, userId, actionType, detailsStr, now];
      });
      const query = `
        INSERT INTO patient_audit (
          patient_id, target_patient_id, user_id, action_type, details, created_at
        ) VALUES ?
      `;
      const { pool } = require('../config/db');
      if (pool && typeof pool.query === 'function') {
        await pool.query(query, [values]);
      } else {
        for (const row of values) {
          await executeQuery(
            `INSERT INTO patient_audit (patient_id, target_patient_id, user_id, action_type, details, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
            row
          );
        }
      }
    } catch (error) {
      console.error('Failed to log bulk patient actions:', error);
    }
  }

  /**
   * Log billing & service catalog actions for audit trail.
   * Never throws so audit failures never break transactional billing flows.
   * @param {Object} params
   * @param {number} params.clinicId
   * @param {'BILL'|'SERVICE'} params.entityType
   * @param {number} params.entityId
   * @param {'BILL_CREATED'|'PAYMENT_ADDED'|'BILL_CANCELLED'|'BILL_REVISED'|'ITEMS_ADDED'|'SERVICE_CREATED'|'SERVICE_UPDATED'|'SERVICE_DELETED'} params.actionType
   * @param {number} params.userId
   * @param {Object|string|null} [params.details]
   */
  async logBillingAction({ clinicId, entityType, entityId, actionType, userId, details = null }) {
    try {
      const query = `
        INSERT INTO billing_audit (
          clinic_id, entity_type, entity_id, action_type, user_id, details, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `;
      const serializedDetails = details === null || details === undefined
        ? null
        : (typeof details === 'object' ? JSON.stringify(details) : JSON.stringify({ note: String(details) }));
      await executeQuery(query, [clinicId, entityType, entityId, actionType, userId, serializedDetails, getClinicNowDateTime()]);
    } catch (error) {
      console.error('Failed to log billing action:', error);
    }
  }

  /**
   * 10.5: Log security events (failed logins, role changes, admin actions, payments)
   * without storing secrets or raw PII. Never throws or breaks mocked DB tests.
   */
  async logSecurityEvent({
    eventType,
    actorUserId = null,
    clinicId = null,
    ipAddress = null,
    targetType = null,
    targetId = null,
    outcome = 'SUCCESS',
    details = null,
  }) {
    if (process.env.NODE_ENV === 'test') return;
    try {
      await executeQuery(`
        CREATE TABLE IF NOT EXISTS security_audit_logs (
          id INT AUTO_INCREMENT PRIMARY KEY,
          event_type VARCHAR(64) NOT NULL,
          actor_user_id INT DEFAULT NULL,
          clinic_id INT DEFAULT NULL,
          ip_address VARCHAR(64) DEFAULT NULL,
          target_type VARCHAR(64) DEFAULT NULL,
          target_id VARCHAR(128) DEFAULT NULL,
          outcome VARCHAR(32) DEFAULT 'SUCCESS',
          details JSON DEFAULT NULL,
          created_at DATETIME NOT NULL,
          INDEX idx_sec_event_type (event_type),
          INDEX idx_sec_clinic (clinic_id),
          INDEX idx_sec_created (created_at)
        )
      `);
      const serializedDetails = details
        ? (typeof details === 'object' ? JSON.stringify(details) : JSON.stringify({ note: String(details) }))
        : null;
      await executeQuery(
        `INSERT INTO security_audit_logs
          (event_type, actor_user_id, clinic_id, ip_address, target_type, target_id, outcome, details, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(eventType || 'UNKNOWN').slice(0, 64),
          actorUserId || null,
          clinicId || null,
          ipAddress ? String(ipAddress).slice(0, 64) : null,
          targetType ? String(targetType).slice(0, 64) : null,
          targetId !== null && targetId !== undefined ? String(targetId).slice(0, 128) : null,
          String(outcome || 'SUCCESS').slice(0, 32),
          serializedDetails,
          getClinicNowDateTime(),
        ]
      );
    } catch (error) {
      console.error('Failed to write security audit log:', error.message);
    }
  }
}

module.exports = new AuditService();

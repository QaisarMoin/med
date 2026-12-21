const { pool, executeQuery } = require('../config/db');

class ClinicTypeService {
  /**
   * Fetch all active clinic types from master table (flat list).
   * Grouping is performed by the consumer/frontend.
   */
  async getAllActiveTypes() {
    const rows = await executeQuery(
      `SELECT id, category_key, category_label, subtype_key, subtype_label, is_active, created_at
       FROM clinic_type_master
       WHERE is_active = 1
       ORDER BY (CASE WHEN category_key = 'general_clinic' THEN 0 ELSE 1 END) ASC, id ASC`
    );
    return rows;
  }

  /**
   * Helper: Get the master ID for General Clinic
   */
  async getGeneralClinicTypeId() {
    const rows = await executeQuery(
      `SELECT id FROM clinic_type_master WHERE subtype_key = 'general_clinic' AND is_active = 1 LIMIT 1`
    );
    return rows.length > 0 ? rows[0].id : null;
  }

  /**
   * Helper: Assign General Clinic default to a newly created clinic
   */
  async assignDefaultGeneralClinic(clinicId, connection = null) {
    if (!clinicId) return;
    const generalTypeId = await this.getGeneralClinicTypeId();
    if (!generalTypeId) return;

    const query = `INSERT IGNORE INTO clinic_selected_types (clinic_id, type_id) VALUES (?, ?)`;
    if (connection) {
      await connection.execute(query, [clinicId, generalTypeId]);
    } else {
      await executeQuery(query, [clinicId, generalTypeId]);
    }
  }

  /**
   * Fetch selected type IDs for a specific clinic.
   * JOINs clinic_type_master and filters for is_active = 1 so deactivated types
   * do not persist in the returned active selection.
   */
  async getSelectedTypeIds(clinicId) {
    if (!clinicId) return [];

    const rows = await executeQuery(
      `SELECT cst.type_id
       FROM clinic_selected_types cst
       JOIN clinic_type_master ctm ON cst.type_id = ctm.id
       WHERE cst.clinic_id = ? AND ctm.is_active = 1
       ORDER BY cst.type_id ASC`,
      [clinicId]
    );

    if (rows.length === 0) {
      // Fallback: If no active clinic type is selected, auto-assign and return General Clinic
      const generalTypeId = await this.getGeneralClinicTypeId();
      if (generalTypeId) {
        await this.assignDefaultGeneralClinic(clinicId);
        return [generalTypeId];
      }
    }

    return rows.map(r => r.type_id);
  }

  /**
   * Replace-all selected clinic types for a clinic inside ONE transaction.
   * Validates that all IDs exist and are active.
   * If all types are deselected (empty array), falls back to General Clinic by default.
   */
  async saveSelectedTypes(clinicId, rawTypeIds) {
    if (!clinicId) {
      throw new Error('Clinic ID is required');
    }

    // 1. Validation: must be array
    if (!Array.isArray(rawTypeIds)) {
      const error = new Error('typeIds must be an array of integers');
      error.statusCode = 400;
      throw error;
    }

    // 2. Validate elements are valid integers
    for (const item of rawTypeIds) {
      if (!Number.isInteger(item) || item <= 0) {
        const error = new Error('Every typeId in typeIds must be a positive integer');
        error.statusCode = 400;
        throw error;
      }
    }

    // Deduplicate
    let dedupedIds = Array.from(new Set(rawTypeIds));

    // Fallback: If all types were removed, default to General Clinic
    if (dedupedIds.length === 0) {
      const generalTypeId = await this.getGeneralClinicTypeId();
      if (generalTypeId) {
        dedupedIds = [generalTypeId];
      }
    }

    // 3. If array has items, verify every ID exists and is_active = 1
    if (dedupedIds.length > 0) {
      const placeholders = dedupedIds.map(() => '?').join(', ');
      const activeTypes = await executeQuery(
        `SELECT id FROM clinic_type_master WHERE id IN (${placeholders}) AND is_active = 1`,
        dedupedIds
      );

      if (activeTypes.length !== dedupedIds.length) {
        const foundIds = new Set(activeTypes.map(t => t.id));
        const invalidIds = dedupedIds.filter(id => !foundIds.has(id));
        const error = new Error(`Invalid or inactive clinic type ID(s): ${invalidIds.join(', ')}`);
        error.statusCode = 400;
        throw error;
      }
    }

    // 4. Transactional replace-all
    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Delete current selections for this clinic
      await connection.execute(
        'DELETE FROM clinic_selected_types WHERE clinic_id = ?',
        [clinicId]
      );

      // Insert new selections if any
      if (dedupedIds.length > 0) {
        const insertPlaceholders = dedupedIds.map(() => '(?, ?)').join(', ');
        const insertParams = [];
        for (const typeId of dedupedIds) {
          insertParams.push(clinicId, typeId);
        }

        await connection.execute(
          `INSERT INTO clinic_selected_types (clinic_id, type_id) VALUES ${insertPlaceholders}`,
          insertParams
        );
      }

      await connection.commit();
      return dedupedIds;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
}

module.exports = new ClinicTypeService();

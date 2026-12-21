const clinicTypeService = require('../services/clinicType.service');
const { createResponse } = require('../utils/response.util');

class ClinicTypeController {
  getTypes = async (req, res) => {
    try {
      const types = await clinicTypeService.getAllActiveTypes();
      return res.status(200).json(createResponse(true, types, 'Clinic types retrieved'));
    } catch (error) {
      console.error('getTypes error:', error);
      return res.status(500).json(createResponse(false, null, 'Error fetching clinic types'));
    }
  };

  getSelectedTypes = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) {
        return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      }

      const selectedIds = await clinicTypeService.getSelectedTypeIds(clinicId);
      return res.status(200).json(createResponse(true, selectedIds, 'Selected clinic types retrieved'));
    } catch (error) {
      console.error('getSelectedTypes error:', error);
      return res.status(500).json(createResponse(false, null, 'Error fetching selected clinic types'));
    }
  };

  saveSelectedTypes = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) {
        return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      }

      const { typeIds } = req.body;
      if (typeIds === undefined) {
        return res.status(400).json(createResponse(false, null, 'typeIds field is required in request body'));
      }

      const updatedIds = await clinicTypeService.saveSelectedTypes(clinicId, typeIds);
      return res.status(200).json(createResponse(true, updatedIds, 'Selected clinic types updated successfully'));
    } catch (error) {
      console.error('saveSelectedTypes error:', error);
      const status = error.statusCode || 500;
      return res.status(status).json(
        createResponse(false, null, error.message || 'Error updating selected clinic types')
      );
    }
  };
}

module.exports = new ClinicTypeController();

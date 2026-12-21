const clinicSettingService = require('../services/clinicSetting.service');
const medicineMemoryService = require('../services/medicineMemory.service');
const { createResponse } = require('../utils/response.util');

class ClinicSettingController {

  // ─── MEDICINES ───────────────────────────────────────────────────────────────

  getMedicines = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      const userId = req.user?.id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const medicines = await clinicSettingService.getMedicines(clinicId, userId);
      res.status(200).json(createResponse(true, medicines, 'Medicines retrieved'));
    } catch (error) {
      console.error('getMedicines error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching medicines'));
    }
  };

  /**
   * Resolve and authorize target doctorId for smart memory endpoints (medicine & tests).
   */
  resolveMemoryDoctorId = async (req, res, memoryLabel) => {
    const clinicId = req.user?.clinic_id;
    const userId = req.user?.id;
    const role = String(req.user?.role || '').toLowerCase();
    if (!clinicId) {
      res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      return { handled: true };
    }

    const rawDoctorId = req.query?.doctorId;
    if (role === 'doctor') {
      if (rawDoctorId !== undefined && rawDoctorId !== '' && Number(rawDoctorId) !== Number(userId)) {
        res.status(403).json(createResponse(false, null, `Doctors can only access their own ${memoryLabel} memory`));
        return { handled: true };
      }
      return { clinicId, targetDoctorId: userId };
    }
    if (rawDoctorId !== undefined && rawDoctorId !== '') {
      const parsedDocId = Number(rawDoctorId);
      if (!Number.isInteger(parsedDocId) || parsedDocId <= 0) {
        res.status(400).json(createResponse(false, null, 'Invalid doctorId'));
        return { handled: true };
      }
      const validDoc = await medicineMemoryService.validateClinicDoctor(parsedDocId, clinicId);
      if (!validDoc) {
        res.status(403).json(createResponse(false, null, 'Selected doctor not found or does not belong to your clinic'));
        return { handled: true };
      }
      return { clinicId, targetDoctorId: parsedDocId };
    }
    if (role === 'admin') {
      return { clinicId, targetDoctorId: userId };
    }
    res.status(200).json(createResponse(true, { doctor_id: null, items: [] }, `${memoryLabel} memory retrieved`));
    return { handled: true };
  };

  getMedicineMemory = async (req, res) => {
    try {
      const resolved = await this.resolveMemoryDoctorId(req, res, 'medicine');
      if (resolved.handled) return;
      const memory = await medicineMemoryService.getMedicineMemory(resolved);
      res.status(200).json(createResponse(true, memory, 'Medicine memory retrieved'));
    } catch (error) {
      console.error('getMedicineMemory error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching medicine memory'));
    }
  };

  getTestMemory = async (req, res) => {
    try {
      const resolved = await this.resolveMemoryDoctorId(req, res, 'test');
      if (resolved.handled) return;
      const memory = await medicineMemoryService.getTestMemory(resolved);
      res.status(200).json(createResponse(true, memory, 'Test memory retrieved'));
    } catch (error) {
      console.error('getTestMemory error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching test memory'));
    }
  };

  getClinicalMemory = async (req, res) => {
    try {
      const resolved = await this.resolveMemoryDoctorId(req, res, 'clinical');
      if (resolved.handled) return;
      const memory = await medicineMemoryService.getClinicalTextMemory(resolved);
      res.status(200).json(createResponse(true, memory, 'Clinical memory retrieved'));
    } catch (error) {
      console.error('getClinicalMemory error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching clinical memory'));
    }
  };

  addMedicine = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      const userId = req.user?.id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const medicine = await clinicSettingService.addMedicine(clinicId, userId, req.body);
      res.status(201).json(createResponse(true, medicine, 'Medicine added'));
    } catch (error) {
      if (error.statusCode === 400) {
        return res.status(400).json(createResponse(false, null, error.message));
      }
      console.error('addMedicine error:', error);
      res.status(500).json(createResponse(false, null, 'Error adding medicine'));
    }
  };

  updateMedicine = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const medicine = await clinicSettingService.updateMedicine(id, clinicId, req.body);
      if (!medicine) return res.status(404).json(createResponse(false, null, 'Medicine not found'));
      res.status(200).json(createResponse(true, medicine, 'Medicine updated'));
    } catch (error) {
      if (error.statusCode === 400) {
        return res.status(400).json(createResponse(false, null, error.message));
      }
      console.error('updateMedicine error:', error);
      res.status(500).json(createResponse(false, null, 'Error updating medicine'));
    }
  };

  getMedicineSubstitutes = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json(createResponse(false, null, 'Invalid medicine ID'));
      }
      const substitutes = await clinicSettingService.getMedicineSubstitutes(id, clinicId);
      if (substitutes === null) {
        return res.status(404).json(createResponse(false, null, 'Medicine not found'));
      }
      res.status(200).json(createResponse(true, substitutes, 'Substitutes retrieved'));
    } catch (error) {
      console.error('getMedicineSubstitutes error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching substitutes'));
    }
  };

  deleteMedicine = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const deleted = await clinicSettingService.deleteMedicine(id, clinicId);
      if (!deleted) return res.status(404).json(createResponse(false, null, 'Medicine not found'));
      res.status(200).json(createResponse(true, null, 'Medicine deleted'));
    } catch (error) {
      console.error('deleteMedicine error:', error);
      res.status(500).json(createResponse(false, null, 'Error deleting medicine'));
    }
  };

  // ─── TESTS ───────────────────────────────────────────────────────────────────

  getTests = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      const userId = req.user?.id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const tests = await clinicSettingService.getTests(clinicId, userId);
      res.status(200).json(createResponse(true, tests, 'Tests retrieved'));
    } catch (error) {
      console.error('getTests error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching tests'));
    }
  };

  addTest = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      const userId = req.user?.id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const test = await clinicSettingService.addTest(clinicId, userId, req.body);
      res.status(201).json(createResponse(true, test, 'Test added'));
    } catch (error) {
      console.error('addTest error:', error);
      res.status(500).json(createResponse(false, null, 'Error adding test'));
    }
  };

  updateTest = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const test = await clinicSettingService.updateTest(id, clinicId, req.body);
      if (!test) return res.status(404).json(createResponse(false, null, 'Test not found'));
      res.status(200).json(createResponse(true, test, 'Test updated'));
    } catch (error) {
      console.error('updateTest error:', error);
      res.status(500).json(createResponse(false, null, 'Error updating test'));
    }
  };

  deleteTest = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const deleted = await clinicSettingService.deleteTest(id, clinicId);
      if (!deleted) return res.status(404).json(createResponse(false, null, 'Test not found'));
      res.status(200).json(createResponse(true, null, 'Test deleted'));
    } catch (error) {
      console.error('deleteTest error:', error);
      res.status(500).json(createResponse(false, null, 'Error deleting test'));
    }
  };

  // ─── PACKAGES ─────────────────────────────────────────────────────────────────

  getPackages = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      const userId = req.user?.id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const packages = await clinicSettingService.getPackages(clinicId, userId);
      res.status(200).json(createResponse(true, packages, 'Packages retrieved'));
    } catch (error) {
      console.error('getPackages error:', error);
      res.status(500).json(createResponse(false, null, 'Error fetching packages'));
    }
  };

  addPackage = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      const userId = req.user?.id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      if (!req.body.package_name) {
        return res.status(400).json(createResponse(false, null, 'Package name is required'));
      }
      const pkg = await clinicSettingService.addPackage(clinicId, userId, req.body);
      res.status(201).json(createResponse(true, pkg, 'Package created successfully'));
    } catch (error) {
      console.error('addPackage error:', error);
      res.status(500).json(createResponse(false, null, 'Error creating package'));
    }
  };

  updatePackage = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const pkg = await clinicSettingService.updatePackage(id, clinicId, req.body);
      if (!pkg) return res.status(404).json(createResponse(false, null, 'Package not found'));
      res.status(200).json(createResponse(true, pkg, 'Package updated successfully'));
    } catch (error) {
      console.error('updatePackage error:', error);
      res.status(500).json(createResponse(false, null, 'Error updating package'));
    }
  };

  verifyPackage = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const pkg = await clinicSettingService.verifyPackageReview(id, clinicId);
      if (!pkg) return res.status(404).json(createResponse(false, null, 'Package not found'));
      res.status(200).json(createResponse(true, pkg, 'Package 30-day review verified'));
    } catch (error) {
      console.error('verifyPackage error:', error);
      res.status(500).json(createResponse(false, null, 'Error verifying package'));
    }
  };

  deletePackage = async (req, res) => {
    try {
      const clinicId = req.user?.clinic_id;
      if (!clinicId) return res.status(403).json(createResponse(false, null, 'No clinic assigned'));
      const { id } = req.params;
      const deleted = await clinicSettingService.deletePackage(id, clinicId);
      if (!deleted) return res.status(404).json(createResponse(false, null, 'Package not found'));
      res.status(200).json(createResponse(true, null, 'Package deleted successfully'));
    } catch (error) {
      console.error('deletePackage error:', error);
      res.status(500).json(createResponse(false, null, 'Error deleting package'));
    }
  };
}

module.exports = new ClinicSettingController();

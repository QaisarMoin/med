const multer = require('multer');
const path = require('path');
const fs = require('fs');

// Ensure upload directory exists
const uploadDir = path.join(__dirname, '..', 'uploads', 'signatures');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Prescription directory
const prescriptionDir = path.join(__dirname, '..', 'uploads', 'prescriptions');
if (!fs.existsSync(prescriptionDir)) {
  fs.mkdirSync(prescriptionDir, { recursive: true });
}

// Patient Reports directory
const patientReportsDir = path.join(__dirname, '..', 'uploads', 'patient_reports');
if (!fs.existsSync(patientReportsDir)) {
  fs.mkdirSync(patientReportsDir, { recursive: true });
}

// User Profile Photos directory
const profilePhotoDir = path.join(__dirname, '..', 'uploads', 'profiles');
if (!fs.existsSync(profilePhotoDir)) {
  fs.mkdirSync(profilePhotoDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (req, _file, cb) => {
    const userId = req.user?.id || 'unknown';
    const ext = path.extname(_file.originalname).toLowerCase();
    cb(null, `sig-${userId}-${Date.now()}${ext}`);
  }
});

const fileFilter = (_req, file, cb) => {
  const allowed = ['image/jpeg', 'image/png', 'image/webp'];
  if (allowed.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only JPEG, PNG and WEBP images are allowed for signatures'), false);
  }
};

const signatureUpload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 1024 * 1024 } // 1 MB (signatures are small)
});

// Combined uploader for profile_photo (max 2 MB) & signature
const doctorProfileStorage = multer.diskStorage({
  destination: (_req, file, cb) => {
    cb(null, file.fieldname === 'profile_photo' ? profilePhotoDir : uploadDir);
  },
  filename: (req, file, cb) => {
    const userId = req.user?.id || 'unknown';
    const ext = path.extname(file.originalname).toLowerCase() || '.png';
    const prefix = file.fieldname === 'profile_photo' ? 'avatar' : 'sig';
    cb(null, `${prefix}-${userId}-${Date.now()}${ext}`);
  }
});

const doctorProfileUpload = multer({
  storage: doctorProfileStorage,
  fileFilter,
  limits: { fileSize: 2 * 1024 * 1024 } // 2 MB max
});

// Prescription PDF Upload Storage
const prescriptionStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, prescriptionDir),
  filename: (req, _file, cb) => {
    const rawId = String(req.body?.patientId || 'unknown').replace(/[^a-zA-Z0-9_-]/g, '') || 'unknown';
    cb(null, `rx-${rawId}-${Date.now()}.pdf`);
  }
});

const prescriptionFilter = (_req, file, cb) => {
  if (file.mimetype === 'application/pdf') {
    cb(null, true);
  } else {
    const err = new Error('Only PDF files are allowed for prescriptions');
    err.statusCode = 400;
    cb(err, false);
  }
};

const prescriptionUpload = multer({
  storage: prescriptionStorage,
  fileFilter: prescriptionFilter,
  limits: { fileSize: 5 * 1024 * 1024 } // 5 MB max for PDFs
});

// Patient Reports Storage (PDF up to 10MB, Images up to 5MB)
const patientReportsStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, patientReportsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const cleanBase = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9_-]/g, '_');
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e6)}`;
    cb(null, `report-${cleanBase}-${uniqueSuffix}${ext}`);
  }
});

const patientReportsFilter = (_req, file, cb) => {
  const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only PDF, JPEG, PNG, and WEBP files are allowed for patient reports.'), false);
  }
};

const patientReportsUpload = multer({
  storage: patientReportsStorage,
  fileFilter: patientReportsFilter,
  limits: { fileSize: 10 * 1024 * 1024 } // 10MB maximum limit
});

module.exports = { 
  signatureUpload,
  doctorProfileUpload,
  prescriptionUpload, 
  patientReportsUpload,
  patientReportsDir 
};


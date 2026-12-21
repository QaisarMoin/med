export const FOOD_OPTIONS = ['Before Food', 'After Food', 'With Food', 'No Relation'];
export const MEDICINE_TYPES = ['Tablet', 'Syrup', 'Injection', 'Capsule', 'Cream', 'Ointment', 'Drops', 'Powder', 'Inhaler', 'Other'];
export const MEDICINE_CATEGORIES = ['Prescription Required', 'OTC'];

export const EMPTY_MEDICINE_FORM = {
  name: '',
  generic_name: '',
  medicine_type: 'Tablet',
  strength: '',
  category: 'Prescription Required',
  manufacturer: '',
  default_dosage: '',
  default_duration: '',
  default_food_relation: 'After Food',
  default_instructions: '',
};

export const normalizeMedicineField = (val) =>
  String(val ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

export const getMedicineIdentityKey = (med = {}) =>
  `${normalizeMedicineField(med.name || med.medicine_name)}|${normalizeMedicineField(med.strength)}|${normalizeMedicineField(med.medicine_type || med.medicineType)}`;

const FOOD_RELATION_TO_FORM = {
  'before food': 'beforeFood',
  beforefood: 'beforeFood',
  'after food': 'afterFood',
  afterfood: 'afterFood',
  'with food': 'withFood',
  withfood: 'withFood',
  'no relation': 'noRelation',
  norelation: 'noRelation',
};

const FOOD_RELATION_LABELS = {
  beforeFood: 'Before Food',
  afterFood: 'After Food',
  withFood: 'With Food',
  noRelation: 'No Relation',
};

export const mapFoodRelationToForm = (val, fallback = 'afterFood') => {
  const key = normalizeMedicineField(val);
  return FOOD_RELATION_TO_FORM[key] || fallback;
};

export const formatFoodRelationLabel = (val) => {
  if (!val) return '';
  const formVal = mapFoodRelationToForm(val, '');
  return FOOD_RELATION_LABELS[formVal] || String(val);
};

export const findDuplicateCatalogMedicine = (form = {}, existingMedicines = [], excludeId = null) => {
  const nameKey = normalizeMedicineField(form.name);
  if (!nameKey || !Array.isArray(existingMedicines)) return null;
  const strengthKey = normalizeMedicineField(form.strength);
  const typeKey = normalizeMedicineField(form.medicine_type || 'Tablet');

  return (
    existingMedicines.find((med) => {
      if (!med) return false;
      if (excludeId != null && Number(med.id) === Number(excludeId)) return false;
      return (
        normalizeMedicineField(med.name) === nameKey &&
        normalizeMedicineField(med.strength) === strengthKey &&
        normalizeMedicineField(med.medicine_type || 'Tablet') === typeKey
      );
    }) || null
  );
};

export const resolveMedicinePayload = (medForm = {}, onError = null) => {
  const cleanName = (medForm.name || '').trim();
  if (!cleanName) {
    if (typeof onError === 'function') onError('Brand / medicine name is required');
    return null;
  }
  const cleanGeneric = (medForm.generic_name || '').trim();
  if (!cleanGeneric) {
    if (typeof onError === 'function') onError('Generic / salt name is required');
    return null;
  }
  const medicineType = MEDICINE_TYPES.includes(medForm.medicine_type) ? medForm.medicine_type : 'Tablet';
  const category = MEDICINE_CATEGORIES.includes(medForm.category) ? medForm.category : 'Prescription Required';
  return {
    name: cleanName,
    generic_name: cleanGeneric,
    medicine_type: medicineType,
    strength: (medForm.strength || '').trim() || null,
    category,
    manufacturer: (medForm.manufacturer || '').trim() || null,
    default_dosage: (medForm.default_dosage || '').trim(),
    default_duration: medForm.default_duration ? `${String(medForm.default_duration).trim()} Days` : '',
    default_food_relation: medForm.default_food_relation || 'After Food',
    default_instructions: (medForm.default_instructions || '').trim() || null,
  };
};


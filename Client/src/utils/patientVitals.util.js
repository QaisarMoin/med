export function derivePatientVitals(patient, birthHistory) {
  const rawV = patient?.vitals || patient?.latest_vitals || {};
  const pV = typeof rawV === 'string' ? (() => { try { return JSON.parse(rawV); } catch(e) { return {}; } })() : (rawV || {});
  const bhV = birthHistory?.vitals || {};
  const weight = patient?.weight || pV?.weight || bhV?.weight || null;
  const height = patient?.height || pV?.height || bhV?.height || (patient?.height_cm !== null && patient?.height_cm !== undefined ? String(patient.height_cm) : null);
  const weightKg = Number.parseFloat(weight);
  const heightCm = Number.parseFloat(height);
  const calculatedBmi = Number.isFinite(weightKg) && weightKg > 0 && Number.isFinite(heightCm) && heightCm > 0
    ? Number((weightKg / ((heightCm / 100) ** 2)).toFixed(1))
    : null;
  return {
    weight,
    height,
    bmi: patient?.bmi || pV?.bmi || bhV?.bmi || calculatedBmi,
    bp: patient?.bp || pV?.bp || bhV?.bp || null,
    temperature: patient?.temperature || pV?.temperature || bhV?.temperature || null,
    pulse_rate: patient?.pulse_rate || pV?.pulse_rate || bhV?.pulse_rate || null,
    spo2: patient?.spo2 || pV?.spo2 || bhV?.spo2 || null,
    sugar: patient?.sugar || pV?.sugar || bhV?.sugar || null,
  };
}

import { escapeHtml } from './bulletText.util';

const ALLOWED_TAGS = new Set([
  'p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'del',
  'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'blockquote', 'pre', 'code', 'a', 'img', 'span', 'div',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'hr'
]);

const SAFE_URL_RE = /^(https?:\/\/|\/[^/])/i;

function sanitizeNode(node, doc) {
  const children = Array.from(node.childNodes || []);
  for (const child of children) {
    if (child.nodeType === 1) {
      const tag = child.tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        // Strip dangerous elements completely (script, style, iframe, svg, object, embed, form, etc.)
        node.removeChild(child);
        continue;
      }

      // Strip unsafe attributes (all on* handlers, style, srcdoc, etc.)
      for (const attr of Array.from(child.attributes)) {
        const name = attr.name.toLowerCase();
        const val = attr.value || '';
        if (name.startsWith('on')) {
          child.removeAttribute(attr.name);
          continue;
        }
        if (tag === 'a' && name === 'href') {
          if (!SAFE_URL_RE.test(val.trim())) {
            child.removeAttribute(attr.name);
          } else {
            child.setAttribute('rel', 'noopener noreferrer');
          }
          continue;
        }
        if (tag === 'img' && (name === 'src' || name === 'alt' || name === 'title')) {
          if (name === 'src' && !SAFE_URL_RE.test(val.trim())) {
            child.removeAttribute(attr.name);
          }
          continue;
        }
        if (name === 'class' || name === 'id' || name === 'target' || name === 'rel') {
          continue;
        }
        child.removeAttribute(attr.name);
      }

      sanitizeNode(child, doc);
    } else if (child.nodeType === 8) {
      // Remove HTML comments
      node.removeChild(child);
    }
  }
}

/**
 * Sanitizes rich HTML (e.g. blog articles) before rendering via dangerouslySetInnerHTML.
 */
export function sanitizeRichHtml(dirtyHtml) {
  if (!dirtyHtml || typeof dirtyHtml !== 'string') return '';
  if (typeof DOMParser !== 'undefined') {
    const parser = new DOMParser();
    const parsed = parser.parseFromString(dirtyHtml, 'text/html');
    sanitizeNode(parsed.body, parsed);
    return parsed.body.innerHTML;
  }
  // Fallback for non-DOM environments
  return dirtyHtml
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/<\/?(iframe|object|embed|svg|math|form|input)[^>]*>/gi, '')
    .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
    .replace(/javascript:/gi, '');
}

function escapeVal(v) {
  if (v === null || v === undefined) return v;
  return escapeHtml(String(v));
}

/**
 * HTML-escapes plain-text fields of patient, consultationData, and doctorProfile
 * that are interpolated directly into document.write() print HTML templates.
 * Note: clinicalNotes, notes, examination, developmentHistory, and doctorAdvice
 * are intentionally left untouched because bulletText.util.js escapes them at render time.
 */
export function sanitizePrintData(patient, consultationData, doctorProfile) {
  const safePatient = patient ? {
    ...patient,
    name: escapeVal(patient.name),
    gender: escapeVal(patient.gender),
    phone: escapeVal(patient.phone),
    email: escapeVal(patient.email),
    address: escapeVal(patient.address),
    age: escapeVal(patient.age),
    patient_code: escapeVal(patient.patient_code),
    id: escapeVal(patient.id),
  } : patient;

  const safeConsultation = consultationData ? {
    ...consultationData,
    id: escapeVal(consultationData.id),
    chiefComplaint: escapeVal(consultationData.chiefComplaint),
    chief_complaint: escapeVal(consultationData.chief_complaint),
    provisionalDiagnosis: escapeVal(consultationData.provisionalDiagnosis),
    diagnosis_provisional: escapeVal(consultationData.diagnosis_provisional),
    followUpInstructions: escapeVal(consultationData.followUpInstructions),
    follow_up_instructions: escapeVal(consultationData.follow_up_instructions),
    followUpUnit: escapeVal(consultationData.followUpUnit),
    followUpDate: escapeVal(consultationData.followUpDate),
    vitals: consultationData.vitals && typeof consultationData.vitals === 'object'
      ? Object.fromEntries(
          Object.entries(consultationData.vitals).map(([k, v]) => [k, typeof v === 'string' ? escapeVal(v) : v])
        )
      : consultationData.vitals,
    medications: Array.isArray(consultationData.medications)
      ? consultationData.medications.map((m) => ({
          ...m,
          name: escapeVal(m?.name),
          dosage: escapeVal(m?.dosage),
          duration: escapeVal(m?.duration),
          foodRelation: escapeVal(m?.foodRelation),
          instructions: escapeVal(m?.instructions),
          timing: Array.isArray(m?.timing) ? m.timing.map(escapeVal) : m?.timing,
        }))
      : consultationData.medications,
    testsRecommended: Array.isArray(consultationData.testsRecommended)
      ? consultationData.testsRecommended.map((t) =>
          typeof t === 'string'
            ? escapeVal(t)
            : {
                ...t,
                name: escapeVal(t?.name),
                category: escapeVal(t?.category),
                instructions: escapeVal(t?.instructions),
              }
        )
      : consultationData.testsRecommended,
  } : consultationData;

  const safeClinicInfo = doctorProfile?.clinic_info ? {
    ...doctorProfile.clinic_info,
    name: escapeVal(doctorProfile.clinic_info.name),
    address: escapeVal(doctorProfile.clinic_info.address),
    city: escapeVal(doctorProfile.clinic_info.city),
    state: escapeVal(doctorProfile.clinic_info.state),
    pincode: escapeVal(doctorProfile.clinic_info.pincode),
    country: escapeVal(doctorProfile.clinic_info.country),
    phone: escapeVal(doctorProfile.clinic_info.phone),
    email: escapeVal(doctorProfile.clinic_info.email),
    website: escapeVal(doctorProfile.clinic_info.website),
    sidebar_heading: escapeVal(doctorProfile.clinic_info.sidebar_heading),
    sidebar_points: Array.isArray(doctorProfile.clinic_info.sidebar_points)
      ? doctorProfile.clinic_info.sidebar_points.map(escapeVal)
      : doctorProfile.clinic_info.sidebar_points,
  } : doctorProfile?.clinic_info;

  const safeDoctorProfile = doctorProfile ? {
    ...doctorProfile,
    name: escapeVal(doctorProfile.name),
    designation: escapeVal(doctorProfile.designation),
    registration_number: escapeVal(doctorProfile.registration_number),
    organization_name: escapeVal(doctorProfile.organization_name),
    degrees: Array.isArray(doctorProfile.degrees)
      ? doctorProfile.degrees.map(escapeVal)
      : doctorProfile.degrees,
    clinic_info: safeClinicInfo,
  } : doctorProfile;

  return {
    patient: safePatient,
    consultationData: safeConsultation,
    doctorProfile: safeDoctorProfile,
  };
}

export { escapeHtml };

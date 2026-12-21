/* eslint-disable no-useless-escape, react-hooks/exhaustive-deps, no-unused-vars */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { patientAPI, staffAPI, clinicSettingsAPI, billingAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import toast from 'react-hot-toast';
// Subcomponents (we will refactor these next)
import PatientForm from './receptionist/PatientForm';
import VoiceController from './receptionist/VoiceController';
import TranscriptPanel from './receptionist/TranscriptPanel';
import RecentPatients from './receptionist/RecentPatients';
import HowToUseGuide from './receptionist/HowToUseGuide';
import PatientReportsUpload from './receptionist/PatientReportsUpload';
import BillReceipt from './billing/BillReceipt';
import NewBillModal from './billing/NewBillModal';
import { canCreateOrPayBill, round2, getErrorMessage } from '../utils/billing.util';
import { HelpCircle, Stethoscope, Sparkles, Globe, MessageSquare, History, UserPlus, ChevronDown, ChevronUp, Users, Mic, MicOff, Loader2, X } from 'lucide-react';
import Loader from './loader/Loader';
import { getTodayIST, toISTDateString } from '../utils/date.util';
import { v4 as uuidv4 } from 'uuid';
import { parsePatientNameTitle, composePatientName, getGenderForTitle, computeDobFromAge } from '../utils/patientTitle.util';
import FeedbackModal from './common/FeedbackModal';
import { extractDateAfterTrigger } from '../utils/voiceDate.util';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../utils/formDraft.util';
import { useFormDraftSync } from '../hooks/useFormDraft';

// Translation object
const translations = {
  en: {
    title: "Receptionist Voice Assistant",
    listening: "Listening... Speak now!",
    patientInfo: "Patient Information",
    name: "Name",
    age: "Age",
    gender: "Gender",
    phone: "Phone",
    email: "Email",
    address: "Address",
    chiefComplaint: "Chief Complaint",
    male: "Male",
    female: "Female",
    other: "Other",
    voiceTranscript: "Voice Transcript",
    recentPatients: "Recent Patients",
    noPatients: "No patients found",
    savePatient: "Save Patient",
    searchPatients: "Search Patients",
    howToUse: "How to Use",
    instructions: [
      "Click 'Start' to begin voice recording",
      "Speak clearly in Hindi or English",
      "Click 'Stop' when finished",
      "Review patient information",
      "Click 'Save Patient' to save to database"
    ]
  },
  hi: {
    title: "रिसेप्शनिस्ट वॉइस असिस्टेंट",
    listening: "सुन रहे हैं... अब बोलिए!",
    patientInfo: "मरीज की जानकारी",
    name: "नाम",
    age: "उम्र",
    gender: "लिंग",
    phone: "फोन",
    email: "ईमेल",
    address: "पता",
    chiefComplaint: "मुख्य समस्या",
    male: "पुरुष",
    female: "महिला",
    other: "अन्य",
    voiceTranscript: "वॉइस ट्रांसक्रिप्ट",
    recentPatients: "हाल के मरीज",
    noPatients: "कोई मरीज नहीं मिला",
    savePatient: "मरीज बचाएं",
    searchPatients: "मरीज खोजें",
    howToUse: "उपयोग कैसे करें",
    instructions: [
      "वॉइस रिकॉर्डिंग शुरू करने के लिए 'स्टार्ट' पर क्लिक करें",
      "हिंदी या अंग्रेजी में स्पष्ट रूप से बोलें",
      "होने पर 'स्टॉप' पर क्लिक करें",
      "मरीज की जानकारी देखें",
      "डेटाबेस में सेव करने के लिए 'मरीज बचाएं' पर क्लिक करें"
    ]
  }
};

export default function ReceptionistVoiceApp() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const receptionistDraftKey = buildDraftKey('receptionist_patient_form', { user });
  const [initialDraft] = useState(() => readFormDraft(receptionistDraftKey));
  const [language, setLanguage] = useState('en');
  const [isListening, setIsListening] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState(() => initialDraft?.transcript || '');
  const [clinicDoctors, setClinicDoctors] = useState([]);
  const clinicDoctorsRef = useRef([]);
  const [isPediatricNeurology, setIsPediatricNeurology] = useState(false);

  // Check clinic types to determine if Pediatric Neurology section should be active
  const checkClinicType = async () => {
    try {
      const [typesRes, selectedRes] = await Promise.all([
        clinicSettingsAPI.getTypes(),
        clinicSettingsAPI.getSelectedTypes()
      ]);
      if (typesRes?.success && selectedRes?.success) {
        const allTypes = Array.isArray(typesRes.data)
          ? typesRes.data
          : (typesRes.data?.types || []);
        const selectedIds = Array.isArray(selectedRes.data)
          ? selectedRes.data
          : (selectedRes.data?.selectedTypeIds || []);
        const pedNeuroType = allTypes.find(t => t.subtype_key === 'pediatric_neurology');
        if (pedNeuroType && selectedIds.map(Number).includes(Number(pedNeuroType.id))) {
          setIsPediatricNeurology(true);
        } else {
          setIsPediatricNeurology(false);
        }
      }
    } catch (err) {
      console.error('Failed to check clinic type:', err);
    }
  };

  useEffect(() => {
    checkClinicType();
  }, []);

  // Default form state — reused on init and after successful save
  const defaultClinicFee = user?.clinic_info?.consultation_fees !== undefined ? user.clinic_info.consultation_fees : '';
  const defaultDoctorId  = (user?.role === 'doctor' || user?.role === 'admin') ? user.id : '';
  const EMPTY_FORM = {
    id: null,
    patient_code: '',
    isUnlocked: false,
    name_title: '',
    name: '',
    age: '',
    dob_mode: 'dob',
    age_input: '',
    age_unit: 'years',
    gender: '',
    phone: '',
    email: '',
    address: '',
    chiefComplaint: '',
    consultation_fees: defaultClinicFee,
    assigned_doctor_id: defaultDoctorId,
    bp: '',
    temperature: '',
    sugar: '',
    weight: '',
    height: '',
    spo2: '',
    pulse: '',
    vital_status: 'normal',
    visit_type: 'new',
    visit_purpose: 'consultation',
    consent_given: false,
    birth_history: {
      term_status: '',
      birth_weight: '',
      cried_after_birth: null,
      nicu_stay: '',
      vent_support: null,
      vent_days: '',
      neonatal_seizures: null,
      hypoglycemia: null,
      other: ''
    },
    date_of_birth: null,
    appointment_date: getTodayIST(),
    head_circumference_cm: '',
    opd_bill_id: null,
    opd_bill_number: null,
    service_bill_id: null,
    service_bill_number: null,
    today_bill_id: null,
    today_bill_number: null,
    today_visit_patient_id: null,
    opd_service_id: null,
    opd_service_name: 'OPD Consultation',
    opd_gst_percent: 0,
    opd_fee_source: 'clinic_default',
    opd_collect: true,
    opd_payment_mode: 'CASH',
    opd_payment_amount: defaultClinicFee !== '' && defaultClinicFee !== null ? String(defaultClinicFee) : '',
    opd_reference_no: ''
  };

  const initialPatientData = initialDraft?.patientData
    ? {
        ...EMPTY_FORM,
        ...initialDraft.patientData,
        birth_history: {
          ...EMPTY_FORM.birth_history,
          ...(initialDraft.patientData.birth_history || {}),
        },
      }
    : EMPTY_FORM;

  const [patientData, setPatientData] = useState(initialPatientData);
  const [voiceFilledFields, setVoiceFilledFields] = useState({});
  const [recognition, setRecognition] = useState(null);
  const [allPatients, setAllPatients] = useState([]);
  const [phoneMatchedPatients, setPhoneMatchedPatients] = useState(null);
  const [isPhoneMatchActive, setIsPhoneMatchActive] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const isSavingRef = useRef(false);
  const [isLoadingPatients, setIsLoadingPatients] = useState(false);
  const [showHowToGuide, setShowHowToGuide] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [mobileRecentOpen, setMobileRecentOpen] = useState(true);
  const [showTranscriptPopover, setShowTranscriptPopover] = useState(false);
  const voicePopoverRef = useRef(null);

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (voicePopoverRef.current && !voicePopoverRef.current.contains(e.target)) {
        setShowTranscriptPopover(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);
  const [receiptBill, setReceiptBill] = useState(null);
  const [manualOpdPatient, setManualOpdPatient] = useState(null);
  const serviceBillBuilderRef = useRef(null);
  const generateIdempotencyKey = () =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : uuidv4();
  const registrationIdempotencyKeyRef = useRef(generateIdempotencyKey());

  const openBillReceiptById = async (billOrId) => {
    try {
      const billId = typeof billOrId === 'object' ? billOrId?.id : billOrId;
      if (!billId) return;
      const res = await billingAPI.getBill(billId);
      const fullBill = res.data?.data || res.data;
      if (fullBill) setReceiptBill(fullBill);
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load bill receipt'));
    }
  };

  // ─── Patient Reports state ────────────────────────────────────────────────
  const [stagedReports, setStagedReports] = useState([]);
  const [existingReports, setExistingReports] = useState([]);
  const stagedReportsRef = useRef([]);
  const existingReportsRef = useRef([]);

  useEffect(() => {
    stagedReportsRef.current = stagedReports;
  }, [stagedReports]);

  useEffect(() => {
    existingReportsRef.current = existingReports;
  }, [existingReports]);

  // ─── liveFormRef: single source of truth for savePatient ──────────────────
  // Written synchronously on EVERY field change so savePatient never reads
  // stale React state. React state (patientData) drives the UI; this ref
  // drives the API call.
  const liveFormRef = useRef({ ...initialPatientData });

  const { clearDraft: clearReceptionistDraft } = useFormDraftSync({
    draftKey: receptionistDraftKey,
    value: { patientData, transcript },
    enabled: Boolean(user?.id),
    shouldPersist: (val) => {
      const p = val?.patientData || {};
      return Boolean(
        p.id || p.name || p.phone || p.email || p.address || p.chiefComplaint ||
        p.bp || p.temperature || p.sugar || p.weight || p.height || p.spo2 || p.pulse ||
        p.date_of_birth || p.age_input || val?.transcript
      );
    },
  });

  const handleClearForm = () => {
    if (!confirmClearForm('Are you sure you want to clear this form? All unsaved patient details will be lost.')) {
      return;
    }
    clearReceptionistDraft(true);
    stagedReportsRef.current.forEach(item => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setStagedReports([]);
    setExistingReports([]);
    stagedReportsRef.current = [];
    existingReportsRef.current = [];
    liveFormRef.current = { ...EMPTY_FORM };
    setPatientData({ ...EMPTY_FORM });
    serviceBillBuilderRef.current?.reset();
    registrationIdempotencyKeyRef.current = generateIdempotencyKey();
    setVoiceFilledFields({});
    setTranscript('');
    toast.success(language === 'hi' ? 'फॉर्म साफ़ हो गया' : 'Form cleared');
  };

  // patientDataRef — kept only for voice recognition callbacks (processVoiceCommand)
  const patientDataRef = useRef(patientData);
  const isListeningRef = useRef(isListening);
  const recognitionRef = useRef(recognition);

  useEffect(() => {
    patientDataRef.current = patientData;
  }, [patientData]);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    recognitionRef.current = recognition;
  }, [recognition]);

  // Keep clinicDoctorsRef in sync so processVoiceCommand never reads stale data
  useEffect(() => {
    clinicDoctorsRef.current = clinicDoctors;
  }, [clinicDoctors]);
  
  const t = translations[language];

  useEffect(() => {
    if ('webkitSpeechRecognition' in window || 'SpeechRecognition' in window) {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognitionInstance = new SpeechRecognition();
      recognitionInstance.continuous = true;
      recognitionInstance.interimResults = true;
      recognitionInstance.lang = language === 'hi' ? 'hi-IN' : 'en-US';

      recognitionInstance.onresult = (event) => {
        let finalTranscript = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          }
        }
        if (finalTranscript) {
          setTranscript(prev => prev + ' ' + finalTranscript);
          processVoiceCommand(finalTranscript);
        }
      };

      recognitionInstance.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        if (event.error === 'no-speech' || event.error === 'aborted') {
          return; // Ignore pause errors and manual stops
        }
        setIsListening(false);
        // Added by Qaisar Moin: Custom error code for better tracking
        toast.error('[SYS-SPEECH-ERR] Voice recognition error. Please try again.');
      };

      recognitionInstance.onend = () => {
        if (isListeningRef.current) {
          try {
            recognitionInstance.start();
          } catch(e) {
            console.debug(e);
          }
        }
      };

      setRecognition(recognitionInstance);

      // CLEANUP: stop recognition on unmount so mic is released for other pages
      return () => {
        isListeningRef.current = false;
        try { recognitionInstance.stop(); } catch (_) {
            console.debug(_);
        }
      };
    }
  }, [language]); // Add language dependency back for dynamic language change

  // Helper: convert spoken digit words to numerals
  const wordsToNumbers = (text) => {
    const wordMap = {
      'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
      'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9',
      'शून्य': '0', 'एक': '1', 'दो': '2', 'तीन': '3', 'चार': '4',
      'पाँच': '5', 'पांच': '5', 'छह': '6', 'सात': '7', 'आठ': '8', 'नौ': '9',
      'ten': '10', 'eleven': '11', 'twelve': '12', 'thirteen': '13', 'fourteen': '14',
      'fifteen': '15', 'sixteen': '16', 'seventeen': '17', 'eighteen': '18', 'nineteen': '19',
      'twenty': '20', 'thirty': '30', 'forty': '40', 'fifty': '50', 'sixty': '60',
      'seventy': '70', 'eighty': '80', 'ninety': '90'
    };
    
    // First pass: single digit words
    let result = text.replace(
      /\b(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|शून्य|एक|दो|तीन|चार|पाँच|पांच|छह|सात|आठ|नौ)\b/gi,
      (match) => wordMap[match.toLowerCase()] ?? match
    );

    // Second pass: handle "hundred" modifiers (e.g. "6 hundred" -> "600", "six hundred" -> "600")
    result = result.replace(/(\d+)\s+(?:hundred|सौ)/gi, (match, p1) => String(parseInt(p1, 10) * 100));
    
    // Third pass: handle standalone "hundred" or "hundreds" meaning 100
    result = result.replace(/\b(?:hundred|hundreds|सौ)\b/gi, "100");

    // Fourth pass: handle "thousand" modifiers
    result = result.replace(/(\d+)\s+(?:thousand|हज़ार|हजार)/gi, (match, p1) => String(parseInt(p1, 10) * 1000));
    
    // Fifth pass: standalone thousand
    result = result.replace(/\b(?:thousand|thousands|हज़ार|हजार)\b/gi, "1000");

    return result;
  };

  const processVoiceCommand = (text) => {
    setIsProcessing(true);
    // Convert spoken digit words to numerals for better matching
    const normalizedText = wordsToNumbers(text);
    const lowerText = normalizedText.toLowerCase();
    let fieldUpdated = false;
    
    // Extract patient name - more flexible patterns
    if (lowerText.includes('नाम') || lowerText.includes('naam') || lowerText.includes('name')) {
      const nameMatch = normalizedText.match(/(?:नाम|naam|name)\s+(.+?)(?:\s+उम्र|\s+age|\s+फोन|\s+phone|\s+mobile|\s+मोबाइल|\s+email|\s+address|\s+लिंग|\s+gender|\s+date\s+of\s+birth|\s+dob|\s+जन्म|\s+appointment|\s+अपॉइंटमेंट|\s+chief|\s+blood|\s+vitals|$)/i);
      if (nameMatch) {
        const cleanName = nameMatch[1].trim().replace(/\s+/g, ' ');
        const parsedName = parsePatientNameTitle(cleanName);
        const autoGender = getGenderForTitle(parsedName.title);
        setPatientData(prev => {
          const next = {
            ...prev,
            name_title: parsedName.title || prev.name_title,
            name: parsedName.name,
            ...(autoGender ? { gender: autoGender } : {}),
          };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, name: true, ...(autoGender ? { gender: true } : {}) }));
        fieldUpdated = true;
      }
    }

    // Extract Date of Birth & Appointment Date dynamically (non-hardcoded)
    const dateFieldConfigs = [
      {
        field: 'date_of_birth',
        regex: /(?:date\s+of\s+birth|d\.?\s*o\.?\s*b\.?|birth\s*date|जन्म\s*तिथि|जन्मतिथि|जन्मदिन)\s*(?:is|hai|है|:)?\s*(.+?)(?=\s+(?:उम्र|age|फोन|phone|mobile|मोबाइल|email|ईमेल|address|पता|लिंग|gender|appointment|अपॉइंटमेंट|chief|blood|vitals|stop)\b|$)/i
      },
      {
        field: 'appointment_date',
        regex: /(?:appointment\s+date|visit\s+date|booking\s+date|appointment|अपॉइंटमेंट\s*(?:डेट|तारीख)?)\s*(?:is|for|on|hai|है|:)?\s*(.+?)(?=\s+(?:उम्र|age|फोन|phone|mobile|मोबाइल|email|ईमेल|address|पता|लिंग|gender|date\s+of\s+birth|dob|जन्म|chief|blood|vitals|stop)\b|$)/i
      }
    ];

    let dobExtractedInTurn = false;
    for (const { field, regex } of dateFieldConfigs) {
      const parsedDate = extractDateAfterTrigger(normalizedText, regex);
      if (parsedDate) {
        if (field === 'date_of_birth') {
          dobExtractedInTurn = true;
        }
        setPatientData(prev => {
          const next = field === 'date_of_birth'
            ? { ...prev, [field]: parsedDate, dob_mode: 'dob', age_input: '', age_unit: 'years' }
            : { ...prev, [field]: parsedDate };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, [field]: true }));
        fieldUpdated = true;
      }
    }

    // Extract age - handles both "age 25" and "25 age/साल/वर्ष/year"
    if (!dobExtractedInTurn && (lowerText.includes('उम्र') || lowerText.includes('age') || /\d+\s*(साल|वर्ष|year)/.test(lowerText))) {
      // Try keyword-first: "age 24", then number-first: "24 साल"
      const ageMatchA = normalizedText.match(/(?:उम्र|age)\s+(\d+)/i);
      const ageMatchB = normalizedText.match(/(\d+)\s*(?:साल|वर्ष|year)/i);
      const ageMatch = ageMatchA || ageMatchB;
      if (ageMatch) {
        const cleanAge = ageMatch[1].trim();
        const { dateOfBirth, ageYears } = computeDobFromAge(cleanAge, 'years');
        setPatientData(prev => {
          const next = {
            ...prev,
            dob_mode: 'age',
            age_input: cleanAge,
            age_unit: 'years',
            age: ageYears || cleanAge,
            ...(dateOfBirth ? { date_of_birth: dateOfBirth } : {}),
          };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, age: true }));
        fieldUpdated = true;
      }
    }

    // Extract gender - Use word boundaries (\b) to prevent "female" triggering "male"
    if (/\b(महिला|female|femail|औरत)\b/.test(lowerText)) {
      setPatientData(prev => {
        const next = { ...prev, gender: 'female' };
        liveFormRef.current = { ...liveFormRef.current, ...next };
        return next;
      });
      setVoiceFilledFields(prev => ({ ...prev, gender: true }));
      fieldUpdated = true;
    } else if (/\b(पुरुष|male|mail|mael|आदमी)\b/.test(lowerText)) {
      setPatientData(prev => {
        const next = { ...prev, gender: 'male' };
        liveFormRef.current = { ...liveFormRef.current, ...next };
        return next;
      });
      setVoiceFilledFields(prev => ({ ...prev, gender: true }));
      fieldUpdated = true;
    }

    // Extract phone/mobile - handles "mobile", "phone", "फोन", "मोबाइल"
    if (
      lowerText.includes('फोन') ||
      lowerText.includes('phone') ||
      lowerText.includes('mobile') ||
      lowerText.includes('मोबाइल')
    ) {
      // Handles: "phone 1234567890", "mobile number 123 333 555", "phone number is 9876543210"
      const phoneMatch =
        normalizedText.match(/(?:फोन|phone|mobile|मोबाइल)\s+number\s+(?:is\s+)?([\d][\d\s\-\+\(\)]*)/i) ||
        normalizedText.match(/(?:फोन|phone|mobile|मोबाइल)\s+(?:is\s+)?([\d][\d\s\-\+\(\)]*)/i);
      if (phoneMatch) {
        // Extract only digits and limit to 10
        const cleanPhone = phoneMatch[1].replace(/\D/g, '').slice(0, 10);
        if (cleanPhone.length >= 3) {
          setPatientData(prev => {
            const next = { ...prev, phone: cleanPhone };
            liveFormRef.current = { ...liveFormRef.current, ...next };
            return next;
          });
          setVoiceFilledFields(prev => ({ ...prev, phone: true }));
          fieldUpdated = true;
        }
      }
    }

    // Extract email — speech API outputs "at" and "dot" as words, not symbols
    // Also handles speech recognition inserting spaces mid-word e.g. "yadav singh" instead of "yadavsingh"
    if (lowerText.includes('email') || lowerText.includes('ईमेल') || lowerText.includes('@') || lowerText.includes(' at ')) {
      // Step 1: isolate the portion after the "email" keyword
      const emailKeywordMatch = normalizedText.match(/(?:email|ईमेल)\s+(.+?)(?:\s+address|\s+phone|\s+mobile|\s+chief|\s+complaint|\s+blood|\s+bp|$)/i);
      let emailRaw = emailKeywordMatch ? emailKeywordMatch[1].trim() : normalizedText;

      // Step 2: convert spoken words → email symbols first (before stripping spaces)
      let emailConverted = emailRaw
        .replace(/\s+at\s+/gi, '@')        // "mohit at gmail" → "mohit@gmail"
        .replace(/\s+dot\s+/gi, '.')        // "gmail dot com" → "gmail.com"
        .replace(/\s+underscore\s+/gi, '_')
        .replace(/\s+dash\s+/gi, '-')
        .replace(/\s+hyphen\s+/gi, '-');

      // Step 3: strip spaces from the local part (before @) since speech recognition
      // often inserts spaces mid-word e.g. "yadav singh@gmail.com" → "yadavsingh@gmail.com"
      if (emailConverted.includes('@')) {
        const atIdx = emailConverted.indexOf('@');
        const localPart = emailConverted.slice(0, atIdx).replace(/\s+/g, '');  // remove all spaces
        const domainPart = emailConverted.slice(atIdx + 1).replace(/\s+/g, ''); // remove all spaces from domain too
        emailConverted = localPart + '@' + domainPart;
      } else {
        emailConverted = emailConverted.replace(/\s+/g, ''); // no @ found, strip all spaces
      }

      // Step 4: match a valid email in the converted string
      const emailMatch = emailConverted.match(/([a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,})/i);
      if (emailMatch) {
        setPatientData(prev => {
          const next = { ...prev, email: emailMatch[1].toLowerCase().trim() };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, email: true }));
        fieldUpdated = true;
      }
    }

    // Extract Address
    if (lowerText.includes('address') || lowerText.includes('पता')) {
      const addressMatch = normalizedText.match(/(?:address|पता)\s+(.+?)(?:\s+फोन|\s+phone|\s+mobile|\s+email|\s+ईमेल|\s+chief|\s+मुख्य|\s+blood|\s+bp|\s+temp|\s+sugar|\s+weight|\s+wait|\s+spo|\s+oxygen|$)/i);
      if (addressMatch) {
        setPatientData(prev => {
          const next = { ...prev, address: addressMatch[1].trim() };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, address: true }));
        fieldUpdated = true;
      }
    }

    // Extract Chief Complaint
    if (lowerText.includes('chief complaint') || lowerText.includes('मुख्य समस्या') || lowerText.includes('complaint') || lowerText.includes('समस्या')) {
      const complaintMatch = normalizedText.match(/(?:chief complaint|मुख्य समस्या|complaint|समस्या)\s+(.+?)(?:\s+address|\s+पता|\s+फोन|\s+phone|\s+mobile|\s+email|\s+ईमेल|\s+blood|\s+bp|\s+temp|\s+sugar|\s+weight|\s+wait|\s+spo|\s+oxygen|$)/i);
      if (complaintMatch) {
        setPatientData(prev => {
          const next = { ...prev, chiefComplaint: complaintMatch[1].trim() };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, chiefComplaint: true }));
        fieldUpdated = true;
      }
    }

    // Extract Doctor Assignment
    // Supports all variants:
    //   "assign doctor Satyam", "assigned doctor Satyam", "doctor assign Satyam", "doctor assigned Satyam"
    //   "assign Dr. Satyam Thakur", "assigned Dr. Satyam Thakur" (Dr. prefix inline)
    //   "assigned Satyam", "assign Satyam" (minimal form)
    //   "डॉक्टर सत्यम"
    const DOCTOR_ASSIGN_TRIGGERS = [
      'doctor assign', 'assign doctor', 'assigned doctor', 'doctor assigned',
      'assign dr', 'assigned dr',   // handles "assigned Dr. Satyam" where speech drops the dot
      'assign',                      // minimal: "assign Satyam Thakur"
      'assigned',                    // minimal: "assigned Satyam Thakur"
      'डॉक्टर'
    ];
    // Use longest-match-first so "assigned doctor" beats "assigned"
    const sortedTriggers = [...DOCTOR_ASSIGN_TRIGGERS].sort((a, b) => b.length - a.length);
    const matchedTrigger = sortedTriggers.find(t => lowerText.includes(t));

    if (matchedTrigger) {
      // Build a regex that finds the trigger then optionally skips a "Dr." prefix
      // and then captures the doctor name up to a field boundary
      const escapedTrigger = matchedTrigger.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const doctorRegex = new RegExp(
        `(?:${escapedTrigger})\\s+(?:dr\\.?\\s*)?(.+?)(?:\\s+name|\\s+age|\\s+gender|\\s+phone|\\s+email|\\s+address|$)`,
        'i'
      );
      const doctorMatch = normalizedText.match(doctorRegex);

      if (doctorMatch) {
        // Strip any residual "Dr." prefix from captured name
        const rawSpoken = doctorMatch[1].trim();
        const cleanSpoken = rawSpoken.replace(/^Dr\.?\s*/i, '').toLowerCase();

        // Always use the ref so we never read stale clinicDoctors state
        const doctors = clinicDoctorsRef.current;

        // Fuzzy match: check if doctor's name overlaps the spoken words
        const matched = doctors.find(d => {
          const cleanDocName = d.name.replace(/^Dr\.?\s*/i, '').toLowerCase();
          return (
            cleanDocName.includes(cleanSpoken) ||
            cleanSpoken.includes(cleanDocName) ||
            cleanSpoken.includes(cleanDocName.split(' ')[0]) || // first-name match
            cleanDocName.split(' ').some(word => word.length > 2 && cleanSpoken.includes(word)) // any word match (skip tiny words)
          );
        });

        if (matched) {
          setPatientData(prev => {
            const next = { ...prev, assigned_doctor_id: matched.id };
            liveFormRef.current = { ...liveFormRef.current, ...next };
            return next;
          });
          setVoiceFilledFields(prev => ({ ...prev, assigned_doctor_id: true }));
          toast.success(`Doctor assigned: ${matched.name}`);
          fieldUpdated = true;
        } else {
          toast.error(`Doctor "${rawSpoken}" not found in clinic. Available: ${doctors.map(d => d.name).join(', ')}`);
        }
      }
    }

    // --- VITALS EXTRACTION ---
    
    // Blood Pressure
    if (lowerText.includes('blood pressure') || lowerText.includes('bp') || lowerText.includes('रक्तचाप')) {
      // Find all matches and take the last one in case user repeats
      const matches = [...normalizedText.matchAll(/(?:blood pressure|bp|रक्तचाप)\s*(?:is)?\s*(\d{2,3})/gi)];
      if (matches.length > 0) {
        const bpMatch = matches[matches.length - 1];
        let cleanBp = bpMatch[1].trim();
        if (!cleanBp.includes('mmHg')) cleanBp += ' mmHg';
        setPatientData(prev => {
          const next = { ...prev, bp: cleanBp };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, bp: true }));
        fieldUpdated = true;
      }
    }

    // Temperature
    if (lowerText.includes('temperature') || lowerText.includes('temp') || lowerText.includes('तापमान') || lowerText.includes('बुखार')) {
      const matches = [...normalizedText.matchAll(/(?:temperature|temp|तापमान|बुखार)\s*(?:is)?\s*(\d{2,3}(?:\.\d{1,2})?)/gi)];
      if (matches.length > 0) {
        const tempMatch = matches[matches.length - 1];
        let cleanTemp = tempMatch[1].trim();
        if (!cleanTemp.includes('°')) cleanTemp += ' °F';
        setPatientData(prev => {
          const next = { ...prev, temperature: cleanTemp };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, temperature: true }));
        fieldUpdated = true;
      }
    }

    // Blood Sugar
    if (lowerText.includes('blood sugar') || lowerText.includes('sugar') || lowerText.includes('शुगर')) {
      const matches = [...normalizedText.matchAll(/(?:blood sugar|sugar|शुगर)\s*(?:is)?\s*(\d{2,3}(?:\.\d{1,2})?)/gi)];
      if (matches.length > 0) {
        const sugarMatch = matches[matches.length - 1];
        let cleanSugar = sugarMatch[1].trim();
        if (!cleanSugar.includes('mg')) cleanSugar += ' mg/dL';
        setPatientData(prev => {
          const next = { ...prev, sugar: cleanSugar };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, sugar: true }));
        fieldUpdated = true;
      }
    }

    // Weight - handles "wait" since voice sometimes transcribes poorly
    if (lowerText.includes('weight') || lowerText.includes('wait') || lowerText.includes('वज़न') || lowerText.includes('वजन')) {
      const matches = [...normalizedText.matchAll(/(?:weight|wait|wet|वज़न|वजन)\s*(?:is)?\s*(\d{1,3}(?:\.\d{1,2})?)/gi)];
      if (matches.length > 0) {
        const weightMatch = matches[matches.length - 1];
        let cleanWeight = weightMatch[1].trim();
        if (!cleanWeight.includes('kg') && !cleanWeight.includes('kilo')) cleanWeight += ' kg';
        setPatientData(prev => {
          const next = { ...prev, weight: cleanWeight };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, weight: true }));
        fieldUpdated = true;
      }
    }

    // Height (cm)
    if (lowerText.includes('height') || lowerText.includes('ऊंचाई') || lowerText.includes('लंबाई')) {
      const matches = [...normalizedText.matchAll(/(?:height|ऊंचाई|लंबाई)\s*(?:is)?\s*(\d{1,3}(?:\.\d{1,2})?)/gi)];
      if (matches.length > 0) {
        const heightMatch = matches[matches.length - 1];
        const cleanHeight = heightMatch[1].trim();
        setPatientData(prev => {
          const next = { ...prev, height: cleanHeight };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, height: true }));
        fieldUpdated = true;
      }
    }

    // SpO2 / Oxygen
    if (lowerText.includes('spo2') || lowerText.includes('spo') || lowerText.includes('oxygen') || lowerText.includes('ऑक्सीजन')) {
      const matches = [...normalizedText.matchAll(/(?:spo\s*2|spo2|spo|oxygen|ऑक्सीजन)\s*(?:is)?\s*(\d{2,3})/gi)];
      if (matches.length > 0) {
        const spo2Match = matches[matches.length - 1];
        let cleanSpo2 = spo2Match[1].trim();
        // Edge case: if transript merged "SPO 2" with "98" giving "SPO 298"
        if (cleanSpo2.length === 3 && cleanSpo2.startsWith('2')) {
          cleanSpo2 = cleanSpo2.substring(1);
        }
        if (!cleanSpo2.includes('%')) cleanSpo2 += '%';
        setPatientData(prev => {
          const next = { ...prev, spo2: cleanSpo2 };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, spo2: true }));
        fieldUpdated = true;
      }
    }

    // ─── BIRTH HISTORY VOICE PARSING ─────────────────────────────────────────
    
    // 1. Term Status: Term, Preterm, Near term
    if (lowerText.includes('near term') || lowerText.includes('नियर टर्म') || lowerText.includes('नियरटर्म')) {
      setPatientData(prev => {
        const next = { ...prev, birth_history: { ...(prev.birth_history || {}), term_status: 'Near term' } };
        liveFormRef.current = { ...liveFormRef.current, ...next };
        return next;
      });
      setVoiceFilledFields(prev => ({ ...prev, birth_term_status: true }));
      fieldUpdated = true;
    } else if (lowerText.includes('preterm') || lowerText.includes('pre term') || lowerText.includes('प्रीटर्म') || lowerText.includes('प्री टर्म') || lowerText.includes('समय से पहले')) {
      setPatientData(prev => {
        const next = { ...prev, birth_history: { ...(prev.birth_history || {}), term_status: 'Preterm' } };
        liveFormRef.current = { ...liveFormRef.current, ...next };
        return next;
      });
      setVoiceFilledFields(prev => ({ ...prev, birth_term_status: true }));
      fieldUpdated = true;
    } else if (/\b(term|टर्म|फुल टर्म|full term)\b/i.test(lowerText) && !lowerText.includes('near') && !lowerText.includes('pre')) {
      setPatientData(prev => {
        const next = { ...prev, birth_history: { ...(prev.birth_history || {}), term_status: 'Term' } };
        liveFormRef.current = { ...liveFormRef.current, ...next };
        return next;
      });
      setVoiceFilledFields(prev => ({ ...prev, birth_term_status: true }));
      fieldUpdated = true;
    }

    // 2. Birth Weight: "birth weight 2.8", "birth weight 3 kg", "जन्म का वजन 2.5 किलो"
    if (lowerText.includes('birth weight') || lowerText.includes('birth wait') || lowerText.includes('जन्म के समय वजन') || lowerText.includes('जन्म का वजन') || lowerText.includes('जन्म वजन')) {
      const match = normalizedText.match(/(?:birth weight|birth wait|जन्म के समय वजन|जन्म का वजन|जन्म वजन)\s*(?:is)?\s*(\d+(?:\.\d+)?)/i);
      if (match) {
        const bWeight = match[1].trim();
        setPatientData(prev => {
          const next = { ...prev, birth_history: { ...(prev.birth_history || {}), birth_weight: bWeight } };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, birth_birth_weight: true }));
        fieldUpdated = true;
      }
    }

    // 3. Cried after birth: "cried yes/no", "जन्म के बाद रोया हां/ना"
    if (lowerText.includes('cried') || lowerText.includes('रोया') || lowerText.includes('रोई')) {
      let criedVal = null;
      if (lowerText.includes('cried yes') || lowerText.includes('cried immediately') || lowerText.includes('रोया हां') || lowerText.includes('रोया था') || lowerText.includes('रोया yes')) {
        criedVal = true;
      } else if (lowerText.includes('cried no') || lowerText.includes('did not cry') || lowerText.includes('नहीं रोया') || lowerText.includes('ना रोया') || lowerText.includes('रोया नहीं')) {
        criedVal = false;
      }
      if (criedVal !== null) {
        setPatientData(prev => {
          const next = { ...prev, birth_history: { ...(prev.birth_history || {}), cried_after_birth: criedVal } };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, birth_cried_after_birth: true }));
        fieldUpdated = true;
      }
    }

    // 4. NICU Stay: "nicu stay 5 days", "nicu 3 days", "एनआईसीयू 4 दिन"
    if (lowerText.includes('nicu') || lowerText.includes('एनआईसीयू')) {
      const match = normalizedText.match(/(?:nicu stay|nicu|एनआईसीयू)\s*(?:is|stay)?\s*(\d+)/i);
      if (match) {
        const nicuDays = match[1].trim();
        setPatientData(prev => {
          const next = { ...prev, birth_history: { ...(prev.birth_history || {}), nicu_stay: nicuDays } };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, birth_nicu_stay: true }));
        fieldUpdated = true;
      }
    }

    // 5. Vent Support & Days: "vent support yes", "vent 3 days", "वेंटिलेटर 2 दिन"
    if (lowerText.includes('vent') || lowerText.includes('ventilator') || lowerText.includes('वेंटिलेटर')) {
      let ventSupportVal = null;
      let ventDaysVal = null;
      const daysMatch = normalizedText.match(/(?:vent support|ventilator|वेंटिलेटर)\s*(?:for)?\s*(\d+)\s*(?:days|दिन)/i);
      if (daysMatch) {
        ventSupportVal = true;
        ventDaysVal = daysMatch[1].trim();
      } else if (lowerText.includes('vent yes') || lowerText.includes('ventilator yes') || lowerText.includes('वेंटिलेटर हां') || lowerText.includes('वेंटिलेटर था')) {
        ventSupportVal = true;
      } else if (lowerText.includes('vent no') || lowerText.includes('ventilator no') || lowerText.includes('वेंटिलेटर नहीं') || lowerText.includes('वेंटिलेटर नहीं था')) {
        ventSupportVal = false;
      }

      if (ventSupportVal !== null) {
        setPatientData(prev => {
          const currentBH = prev.birth_history || {};
          const nextBH = { ...currentBH, vent_support: ventSupportVal };
          if (ventDaysVal !== null) nextBH.vent_days = ventDaysVal;
          else if (!ventSupportVal) nextBH.vent_days = '';
          const next = { ...prev, birth_history: nextBH };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ 
          ...prev, 
          birth_vent_support: true,
          ...(ventDaysVal !== null ? { birth_vent_days: true } : {})
        }));
        fieldUpdated = true;
      }
    }

    // 6. Neonatal Seizures: "seizures yes/no", "दौरे हां/ना", "झटके हां/ना"
    if (lowerText.includes('seizure') || lowerText.includes('seizures') || lowerText.includes('दौरे') || lowerText.includes('झटके') || lowerText.includes('कनवल्शन')) {
      let seizureVal = null;
      if (lowerText.includes('seizure yes') || lowerText.includes('seizures yes') || lowerText.includes('दौरे हां') || lowerText.includes('झटके हां') || lowerText.includes('दौरे थे') || lowerText.includes('झटके थे')) {
        seizureVal = true;
      } else if (lowerText.includes('seizure no') || lowerText.includes('seizures no') || lowerText.includes('no seizure') || lowerText.includes('no seizures') || lowerText.includes('दौरे नहीं') || lowerText.includes('झटके नहीं')) {
        seizureVal = false;
      }
      if (seizureVal !== null) {
        setPatientData(prev => {
          const next = { ...prev, birth_history: { ...(prev.birth_history || {}), neonatal_seizures: seizureVal } };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, birth_neonatal_seizures: true }));
        fieldUpdated = true;
      }
    }

    // 7. Hypoglycemia: "hypoglycemia yes/no", "लो शुगर", "शुगर कम"
    if (lowerText.includes('hypoglycemia') || lowerText.includes('हाइपोग्लाइसीमिया') || lowerText.includes('low sugar') || lowerText.includes('लो शुगर')) {
      let hypoVal = null;
      if (lowerText.includes('hypoglycemia yes') || lowerText.includes('लो शुगर हां') || lowerText.includes('हाइपोग्लाइसीमिया हां') || lowerText.includes('low sugar yes') || lowerText.includes('शुगर कम थी')) {
        hypoVal = true;
      } else if (lowerText.includes('hypoglycemia no') || lowerText.includes('no hypoglycemia') || lowerText.includes('लो शुगर नहीं') || lowerText.includes('हाइपोग्लाइसीमिया नहीं') || lowerText.includes('low sugar no')) {
        hypoVal = false;
      }
      if (hypoVal !== null) {
        setPatientData(prev => {
          const next = { ...prev, birth_history: { ...(prev.birth_history || {}), hypoglycemia: hypoVal } };
          liveFormRef.current = { ...liveFormRef.current, ...next };
          return next;
        });
        setVoiceFilledFields(prev => ({ ...prev, birth_hypoglycemia: true }));
        fieldUpdated = true;
      }
    }

    // Consent Command
    const CONSENT_TRIGGERS = [
      'consent verified', 'consent obtained', 'patient verified', 'patient verify', 
      'verify patient', 'verified patient', 'verify', 'verified',
      'सहमति मिल गई', 'सहमति प्राप्त', 'वेरिफाई', 'सत्यापित'
    ];
    if (CONSENT_TRIGGERS.some(trigger => lowerText.includes(trigger))) {
      setPatientData(prev => {
        const next = { ...prev, consent_given: true };
        liveFormRef.current = { ...liveFormRef.current, ...next };
        return next;
      });
      setVoiceFilledFields(prev => ({ ...prev, consent_given: true }));
      toast.success(language === 'hi' ? 'सहमति दर्ज की गई' : 'Consent verified');
      fieldUpdated = true;
    }

    // Clear All Command
    if (lowerText.includes('clear all') || lowerText.includes('clear') || lowerText.includes('साफ़ करें') || lowerText.includes('सफाई') || lowerText.includes('reset')) {
      clearReceptionistDraft(true);
      liveFormRef.current = { ...EMPTY_FORM };
      setPatientData({ ...EMPTY_FORM });
      setVoiceFilledFields({});
      setTranscript('');
      // Revoke and clear reports
      stagedReportsRef.current.forEach(item => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      setStagedReports([]);
      setExistingReports([]);
      stagedReportsRef.current = [];
      existingReportsRef.current = [];
      toast.success(language === 'hi' ? 'सभी फ़ील्ड साफ़ हो गए हैं' : 'All fields cleared');
      fieldUpdated = true;
    }

    // Save/Submit Command
    if (lowerText.includes('save') || lowerText.includes('submit') || lowerText.includes('सेव') || lowerText.includes('बचाएं') || lowerText.includes('सबमिट')) {
      // Stop mic first
      if (isListeningRef.current && recognitionRef.current) {
        recognitionRef.current.stop();
        setIsListening(false);
      }
      
      // Trigger save
      setTimeout(() => {
        savePatient();
      }, 500);
    }

    setTimeout(() => setIsProcessing(false), 500);
  };

  const toggleListening = () => {
    if (!recognition) {
      alert('Your browser does not support Voice Recognition. Please use Chrome or Edge.');
      return;
    }

    if (isListening) {
      recognition.stop();
      setIsListening(false);
    } else {
      recognition.start();
      setIsListening(true);
      setTranscript('');
    }
  };

  const savePatient = async () => {
    if (isSavingRef.current || loading) return;

    // ─── READ FROM liveFormRef — guaranteed fresh, no stale state issues ────
    // liveFormRef.current is written synchronously in every handleInputChange,
    // handlePatientSelect, and the useEffect that mirrors voice-command state updates.
    const form = liveFormRef.current;
    const visitPurpose = form.visit_purpose === 'service' ? 'service' : 'consultation';
    const isServiceOnly = visitPurpose === 'service';

    const rawName = String(form.name || '').trim();
    const composedName = composePatientName(form.name_title, rawName);

    const trimmedData = {
      name:            composedName,
      age:             String(form.age             || '').trim(),
      gender:          String(form.gender          || '').trim(),
      phone:           String(form.phone           || '').trim(),
      email:           String(form.email           || '').trim(),
      address:         String(form.address         || '').trim(),
      chief_complaint: form.chiefComplaint ? String(form.chiefComplaint).trim() : (isServiceOnly ? '' : 'Patient consultation'),
      doctor_id:       form.assigned_doctor_id || null,
      bp:              String(form.bp              || '').trim(),
      temperature:     String(form.temperature     || '').trim(),
      sugar:           String(form.sugar           || '').trim(),
      weight:          String(form.weight          || '').trim(),
      height:          String(form.height          || '').trim(),
      spo2:            String(form.spo2            || '').trim(),
      pulse_rate:      String(form.pulse || form.pulse_rate || '').trim(),
      // Fee: parse to number if provided, otherwise send null so backend fetches clinic default
      consultation_fees: isServiceOnly
        ? 0
        : ((form.consultation_fees !== '' && form.consultation_fees !== null && form.consultation_fees !== undefined)
          ? Number(form.consultation_fees)
          : null),
      visit_type:      form.visit_type || 'new',
      visit_purpose:   visitPurpose,
      vital_status:    form.vital_status || 'normal',
      consent_given:   form.consent_given ? 1 : 0
    };

    // ─── Validation ──────────────────────────────────────────────────────────
    if (!rawName || rawName.length < 2) {
      toast.error(language === 'hi' ? '[REC-MISSING-NAME] कृपया नाम भरें (कम से कम 2 अक्षर)' : '[REC-MISSING-NAME] Please enter name (minimum 2 characters)');
      return;
    }
    if (form.dob_mode === 'age') {
      if (!String(form.age_input || '').trim() || !form.date_of_birth) {
        toast.error(language === 'hi' ? '[REC-MISSING-AGE] कृपया सही उम्र भरें' : '[REC-MISSING-AGE] Please enter valid age');
        return;
      }
    } else if (trimmedData.age === '') {
      toast.error(language === 'hi' ? '[REC-MISSING-AGE] कृपया उम्र भरें' : '[REC-MISSING-AGE] Please enter age');
      return;
    }
    if (!trimmedData.gender) {
      toast.error(language === 'hi' ? '[REC-MISSING-GENDER] कृपया लिंग चुनें' : '[REC-MISSING-GENDER] Please select gender');
      return;
    }
    if (!trimmedData.doctor_id) {
      toast.error(language === 'hi' ? '[REC-MISSING-DOCTOR] कृपया एक डॉक्टर चुनें' : '[REC-MISSING-DOCTOR] Please assign a doctor before saving');
      return;
    }

    // Phone validation (Mandatory)
    if (!trimmedData.phone || trimmedData.phone.length !== 10) {
      toast.error(language === 'hi' ? 'मोबाइल नंबर अनिवार्य है और 10 अंकों का होना चाहिए' : 'Mobile number is mandatory and must be exactly 10 digits');
      return;
    }

    // Email validation
    if (trimmedData.email) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(trimmedData.email)) {
        toast.error(language === 'hi' ? 'कृपया सही ईमेल पता दर्ज करें' : 'Please enter a valid email address');
        return;
      }
    }

    // --- Vitals Clinical Range Validation ---
    
    // BP: accept systolic-only or systolic/diastolic values separated by / or -.
    if (trimmedData.bp) {
      const bpMatch = trimmedData.bp.match(/^(\d{1,3})(?:\s*[/-]\s*(\d{1,3}))?$/);
      if (!bpMatch) {
        toast.error(language === 'hi' ? 'सही ब्लड प्रेशर प्रारूप उपयोग करें' : 'Please use a valid BP format (e.g. 120/80 or 120-80)');
        return;
      }
      const bpVal = Number(bpMatch[1]);
      if (bpVal < 60 || bpVal > 300) {
        toast.error(language === 'hi' ? 'ब्लड प्रेशर रेंज 60 - 300 होनी चाहिए' : 'BP should be between 60 and 300');
        return;
      }
    }

    // Temp: 13.7°C (56.7°F) - 46.5°C (115.7°F)
    if (trimmedData.temperature) {
      const tempVal = parseFloat(trimmedData.temperature);
      if (!isNaN(tempVal)) {
        if (tempVal < 56.7 || tempVal > 115.7) {
          toast.error(language === 'hi' ? 'तापमान 56.7°F - 115.7°F होना चाहिए' : 'Temperature should be between 56.7°F and 115.7°F');
          return;
        }
      }
    }

    // Sugar: 20 - 2000
    if (trimmedData.sugar) {
      const sugarVal = parseFloat(trimmedData.sugar);
      if (!isNaN(sugarVal)) {
        if (sugarVal < 20 || sugarVal > 2000) {
          toast.error(language === 'hi' ? 'ब्लड शुगर 20 - 2000 mg/dl होना चाहिए' : 'Blood sugar should be between 20 and 2000 mg/dl');
          return;
        }
      }
    }

    // Weight: 1 - 635
    if (trimmedData.weight) {
      const weightVal = parseFloat(trimmedData.weight);
      if (!isNaN(weightVal)) {
        if (weightVal < 1 || weightVal > 635) {
          toast.error(language === 'hi' ? 'वजन 1 - 635 kg होना चाहिए' : 'Weight should be between 1 and 635 kg');
          return;
        }
      }
    }

    // Height: 1 - 250 cm
    if (trimmedData.height) {
      const heightVal = parseFloat(trimmedData.height);
      if (isNaN(heightVal) || heightVal < 1 || heightVal > 250) {
        toast.error(language === 'hi' ? 'ऊंचाई 1 - 250 cm होनी चाहिए' : 'Height should be between 1 and 250 cm');
        return;
      }
    }

    // SpO2: 40 - 100
    if (trimmedData.spo2) {
      const spo2Val = parseFloat(trimmedData.spo2);
      if (!isNaN(spo2Val)) {
        if (spo2Val < 40 || spo2Val > 100) {
          toast.error(language === 'hi' ? 'SpO2 40% - 100% होना चाहिए' : 'SpO2 should be between 40% and 100%');
          return;
        }
      }
    }

    // Pulse: 20 - 300
    if (trimmedData.pulse_rate) {
      const pulseVal = parseFloat(trimmedData.pulse_rate);
      if (!isNaN(pulseVal)) {
        if (pulseVal < 20 || pulseVal > 300) {
          toast.error(language === 'hi' ? 'पल्स रेट 20 - 300 bpm होनी चाहिए' : 'Pulse rate should be between 20 and 300 bpm');
          return;
        }
      }
    }

    // Validate inline service bill items BEFORE saving when Service Only & meaningful items exist
    const rawBuilderPayload = isServiceOnly ? serviceBillBuilderRef.current?.getPayload() : null;
    const rawBuilderItems = rawBuilderPayload?.items || [];
    const hasMeaningfulServiceItems = Boolean(
      isServiceOnly &&
      rawBuilderItems.some((it) => String(it.service_name || '').trim().length > 0 || Number(it.price || 0) > 0)
    );
    const existingTodayBillId = form.today_bill_id || form.service_bill_id || form.opd_bill_id || null;
    const shouldAddToTodayBill = Boolean(existingTodayBillId && isServiceOnly && hasMeaningfulServiceItems);
    const shouldBundleNewServiceBill = Boolean(!form.id && !existingTodayBillId && isServiceOnly && hasMeaningfulServiceItems);
    const shouldCreateServiceBillOnExisting = Boolean(form.id && !existingTodayBillId && isServiceOnly && hasMeaningfulServiceItems);

    let serviceBillPayload = null;
    if (shouldAddToTodayBill || shouldBundleNewServiceBill || shouldCreateServiceBillOnExisting) {
      const serviceValidationError = serviceBillBuilderRef.current?.validate();
      if (serviceValidationError) {
        toast.error(serviceValidationError);
        return;
      }
      const validatedPayload = serviceBillBuilderRef.current?.getPayload() || { items: [], payments: [] };
      serviceBillPayload = {
        items: validatedPayload.items,
        payments: validatedPayload.payments || [],
      };
    }

    // ─── Auto OPD Billing Validation & Payload (Walk-in today by admin/receptionist) ───
    const todayStr = getTodayIST();
    const effectiveApptDate = form.appointment_date ? toISTDateString(form.appointment_date) : todayStr;
    const canAutoOpdBill = Boolean(
      !form.id &&
      !isServiceOnly &&
      canCreateOrPayBill(user) &&
      effectiveApptDate &&
      effectiveApptDate <= todayStr &&
      form.status !== 'historical'
    );
    const opdFeeNum = Math.max(0, round2(trimmedData.consultation_fees || 0));
    const opdGstPct = Math.max(0, round2(form.opd_gst_percent || 0));
    const opdTotalPayable = round2(opdFeeNum + round2((opdFeeNum * opdGstPct) / 100));
    const opdCollectNow = form.opd_collect !== false;

    let opdBillingPayload = null;
    if (canAutoOpdBill && opdFeeNum > 0) {
      let paymentsPayload = [];
      if (opdCollectNow) {
        const payAmt =
          form.opd_payment_amount !== '' &&
          form.opd_payment_amount !== null &&
          form.opd_payment_amount !== undefined
            ? round2(form.opd_payment_amount)
            : opdTotalPayable;

        if (payAmt <= 0) {
          toast.error('Enter OPD payment amount above ₹ 0.00 or select Keep pending');
          return;
        }
        if (payAmt > opdTotalPayable) {
          toast.error('OPD payment amount cannot exceed Total Payable');
          return;
        }
        paymentsPayload = [
          {
            mode: form.opd_payment_mode || 'CASH',
            amount: payAmt,
            reference_no: (form.opd_reference_no || '').trim() || null
          }
        ];
      }
      opdBillingPayload = {
        collect: opdCollectNow,
        fee: opdFeeNum,
        service_id: form.opd_service_id || null,
        payments: paymentsPayload
      };
    }

    isSavingRef.current = true;
    setLoading(true);

    try {
      // ─── 1. Upload newly staged reports if any ────────────────────────────
      let newlyUploadedReports = [];
      const filesToUpload = stagedReportsRef.current;
      if (filesToUpload && filesToUpload.length > 0) {
        const formData = new FormData();
        filesToUpload.forEach(item => {
          formData.append('reports', item.file);
        });

        try {
          const uploadRes = await patientAPI.uploadReports(formData);
          if (uploadRes.success && uploadRes.data?.reports) {
            newlyUploadedReports = uploadRes.data.reports;
          }
        } catch (uploadErr) {
          console.error('Failed to upload reports:', uploadErr);
          toast.error(language === 'hi' ? 'रिपोर्ट्स अपलोड करने में त्रुटि हुई' : 'Failed to upload reports');
          setLoading(false);
          return;
        }
      }

      const combinedReports = [
        ...(existingReportsRef.current || []),
        ...newlyUploadedReports
      ];

      const apiPayload = { 
        ...trimmedData,
        reports: combinedReports,
        birth_history: form.birth_history || null,
        date_of_birth: form.date_of_birth || null,
        appointment_date: form.appointment_date || getTodayIST(),
        head_circumference_cm: form.head_circumference_cm !== '' ? form.head_circumference_cm : null,
        height_cm: form.height !== '' && form.height !== null && form.height !== undefined ? parseFloat(form.height) : null,
        patient_code: form.patient_code || null,
        visit_type: form.visit_type || 'new',
        visit_purpose: visitPurpose,
        vital_status: form.vital_status || 'normal',
        age_mode: form.dob_mode === 'age',
        age_unit: form.age_unit || 'years',
        isLiveVisit: true,
        ...(!form.id ? { registration_idempotency_key: registrationIdempotencyKeyRef.current } : {}),
        ...(shouldBundleNewServiceBill && serviceBillPayload ? { service_billing: serviceBillPayload } : {}),
        ...(opdBillingPayload ? { opd_billing: opdBillingPayload } : {})
      };

      // If form.id is present (updating existing active live queue patient), call updatePatient;
      // if adding service items to today's completed visit's bill (no form.id, but today_visit_patient_id & existingTodayBillId),
      // skip creating a duplicate visit row and directly add items to today's bill;
      // otherwise call createPatient to create a fresh visit row!
      let response;
      if (shouldAddToTodayBill && !form.id && form.today_visit_patient_id) {
        response = { success: true, data: { id: form.today_visit_patient_id } };
      } else if (form.id) {
        response = await patientAPI.updatePatient(form.id, apiPayload);
      } else {
        response = await patientAPI.createPatient(apiPayload);
      }

      if (response.success) {
        const savedPatient = response.data || null;
        const createdOpdBill = response.data?.opd_bill || null;
        const opdBillError = response.data?.opd_bill_error || null;

        let createdServiceBill = response.data?.service_bill || (
          response.data?.service_bill_id
            ? { id: response.data.service_bill_id, bill_number: response.data.service_bill_number }
            : null
        );
        let serviceBillCreateError = null;

        if (shouldAddToTodayBill && serviceBillPayload) {
          try {
            const addRes = await billingAPI.addItems(
              existingTodayBillId,
              serviceBillPayload.items,
              serviceBillPayload.payments
            );
            createdServiceBill = addRes?.data || {
              id: existingTodayBillId,
              bill_number: form.today_bill_number || form.service_bill_number || form.opd_bill_number,
            };
          } catch (billErr) {
            serviceBillCreateError = getErrorMessage(billErr, 'Failed to add items to existing bill');
          }
        } else if (shouldCreateServiceBillOnExisting && serviceBillPayload) {
          try {
            const billRes = await billingAPI.createBill({
              patient_id: Number(form.id),
              bill_type: 'SERVICE',
              merge_today_bill: true,
              items: serviceBillPayload.items,
              payments: serviceBillPayload.payments,
            });
            createdServiceBill = billRes?.data || null;
          } catch (billErr) {
            serviceBillCreateError = getErrorMessage(billErr, 'Failed to create service bill');
          }
        }

        if (serviceBillCreateError) {
          // Patient update succeeded, but bill creation failed: preserve entered BillItemsBuilder items for retry
          fetchPatients();
          toast.success(language === 'hi' ? 'मरीज अपडेट हो गया।' : 'Patient saved.');
          toast.error(
            `Patient was saved, but the service bill was NOT created: ${serviceBillCreateError}. Your entered items are kept — please retry.`,
            { duration: 7000 }
          );
          return;
        }

        // ─── Reset form & reports ───────────────────────────────────────────
        stagedReportsRef.current.forEach(item => {
          if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
        });
        setStagedReports([]);
        setExistingReports([]);
        stagedReportsRef.current = [];
        existingReportsRef.current = [];

        clearReceptionistDraft(true);
        liveFormRef.current = { ...EMPTY_FORM };
        setPatientData({ ...EMPTY_FORM });
        serviceBillBuilderRef.current?.reset();
        registrationIdempotencyKeyRef.current = generateIdempotencyKey();
        setVoiceFilledFields({});
        setTranscript('');
        fetchPatients();

        if (createdServiceBill) {
          toast.success(
            (tObj) => (
              <div className="flex items-center gap-3">
                <span>
                  {language === 'hi'
                    ? `मरीज सेव! सेवा बिल ${createdServiceBill.bill_number}`
                    : `Patient saved! Service Bill ${createdServiceBill.bill_number}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(tObj.id);
                    openBillReceiptById(createdServiceBill);
                  }}
                  className="px-2.5 py-1 rounded-md bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shrink-0"
                >
                  Print receipt
                </button>
              </div>
            ),
            { duration: 7000 }
          );
        } else if (opdBillError) {
          toast.success(language === 'hi' ? 'मरीज सेव हो गया।' : 'Patient saved.');
          toast.error(`OPD bill could not be created: ${opdBillError}`, { duration: 6000 });
        } else if (createdOpdBill) {
          toast.success(
            (tObj) => (
              <div className="flex items-center gap-3">
                <span>
                  {language === 'hi'
                    ? `मरीज सेव! OPD बिल ${createdOpdBill.bill_number}`
                    : `Patient saved! OPD Bill ${createdOpdBill.bill_number}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    toast.dismiss(tObj.id);
                    openBillReceiptById(createdOpdBill);
                  }}
                  className="px-2.5 py-1 rounded-md bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 shrink-0"
                >
                  Print receipt
                </button>
              </div>
            ),
            { duration: 7000 }
          );
        } else {
          toast.success(language === 'hi' ? 'मरीज सफलतापूर्वक सेव हो गया!' : 'Patient saved successfully!');
        }
      } else {
        toast.error((language === 'hi' ? '[API-REC-SAVE-FAIL] मरीज सेव करने में असफल: ' : '[API-REC-SAVE-FAIL] Failed to save patient: ') + response.message);
      }
    } catch (error) {
      console.error('Error saving patient:', error);
      toast.error(language === 'hi' ? '[API-REC-NETWORK-ERR] मरीज सेव करने में त्रुटि। कृपया फिर से कोशिश करें।' : '[API-REC-NETWORK-ERR] Error saving patient. Please try again.');
    } finally {
      isSavingRef.current = false;
      setLoading(false);
    }
  };

  const fetchPatients = async (searchTerm = '') => {
    setIsLoadingPatients(true);
    try {
      const cleanTerm = (searchTerm || '').trim();
      const phoneDigits = cleanTerm.replace(/\D/g, '');

      // Phase 4: If search query is a phone number (5+ digits), use fast indexed candidate match
      if (phoneDigits.length >= 5) {
        const matchRes = await patientAPI.matchPatient({ phone: phoneDigits });
        const matchCandidates = matchRes.data?.data?.candidates || matchRes.data?.candidates;
        if (matchCandidates) {
          setAllPatients(matchCandidates);
          return;
        }
      }

      const response = await patientAPI.getAllPatients({ 
        limit: 10, 
        search: cleanTerm,
        deduplicate: true,
        source: 'Receptionist Voice Assistant page'
      });
      if (response.success) {
        setAllPatients(response.data.patients || []);
      }
    } catch (error) {
      console.error('Error fetching patients:', error);
    } finally {
      setIsLoadingPatients(false);
    }
  };

  // Fetch doctors in the clinic to populate the doctor dropdown
  const fetchClinicDoctors = async () => {
    try {
      const response = await staffAPI.getDoctors();
      if (response.success) {
        setClinicDoctors(response.data.doctors || []);
      }
    } catch (error) {
      console.error('Error fetching clinic doctors:', error);
    }
  };

  useEffect(() => {
    // Initial fetch for doctors
    fetchClinicDoctors();
  }, []);

  // Debounced search for patients
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      fetchPatients(searchQuery);
    }, 500); // 500ms debounce

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  // Keyboard shortcuts for mic control
  useEffect(() => {
    const handleKeyDown = (event) => {
      // Ctrl + M → Mic toggle
      if (event.ctrlKey && event.key.toLowerCase() === 'm') {
        event.preventDefault();
        toggleListening();
      }

      // Spacebar → Mic toggle (only when not focused on input/textarea)
      if (event.code === 'Space' && event.target.tagName !== 'INPUT' && event.target.tagName !== 'TEXTAREA') {
        event.preventDefault();
        toggleListening();
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [toggleListening]);

  const handleInputChange = (fieldOrPatch, value) => {
    const patch = typeof fieldOrPatch === 'object' && fieldOrPatch !== null
      ? fieldOrPatch
      : { [fieldOrPatch]: value };
    // Synchronously update the ref so savePatient always has the latest data
    liveFormRef.current = { ...liveFormRef.current, ...patch };
    setPatientData(prev => ({ ...prev, ...patch }));
    const changedVoiceKeys = Object.keys(patch).filter((key) => voiceFilledFields[key]);
    if (changedVoiceKeys.length > 0) {
      setVoiceFilledFields(prev => {
        const next = { ...prev };
        changedVoiceKeys.forEach((key) => { next[key] = false; });
        return next;
      });
    }
  };

  const handlePhoneCandidatesChange = useCallback((candidates, isActive) => {
    console.log('[SIDEBAR-SYNC] 🔄 Phone match synced to sidebar:', {
      candidatesCount: candidates?.length || 0,
      isActive
    });
    if (isActive) {
      setPhoneMatchedPatients(candidates || []);
      setIsPhoneMatchActive(true);
    } else {
      setPhoneMatchedPatients(null);
      setIsPhoneMatchActive(false);
    }
  }, []);

  const handleSearchChange = (val) => {
    setSearchQuery(val);
    if (val && val.trim().length > 0) {
      setIsPhoneMatchActive(false);
      setPhoneMatchedPatients(null);
    }
  };

  const sidebarPatients = (searchQuery && searchQuery.trim().length > 0)
    ? allPatients
    : (isPhoneMatchActive ? (phoneMatchedPatients || []) : allPatients);

  const handleChangeVitalStatus = async (patient, nextVitalStatus) => {
    try {
      const res = await patientAPI.updateVitalStatus(patient.id, nextVitalStatus);
      const updated = res?.data?.patient || { ...patient, vital_status: nextVitalStatus };
      const applyUpdate = (list) =>
        Array.isArray(list)
          ? list.map((p) => (Number(p.id) === Number(patient.id) ? { ...p, ...updated, vital_status: updated.vital_status || nextVitalStatus } : p))
          : list;

      setAllPatients((prev) => applyUpdate(prev));
      setPhoneMatchedPatients((prev) => applyUpdate(prev));
      if (Number(liveFormRef.current?.id) === Number(patient.id)) {
        const resolved = updated.vital_status || nextVitalStatus;
        liveFormRef.current = { ...liveFormRef.current, vital_status: resolved };
        setPatientData((prev) => ({ ...prev, vital_status: resolved }));
      }
      await fetchPatients(searchQuery);
      const label = nextVitalStatus === 'critical' ? 'Critical' : nextVitalStatus === 'urgent' ? 'Urgent' : 'Normal';
      toast.success(
        language === 'hi'
          ? `${patient.name || 'मरीज'} की कतार प्राथमिकता ${label} की गई`
          : `${patient.name || 'Patient'} moved to ${label} queue priority`
      );
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to update patient queue priority'));
    }
  };

  const handlePatientSelect = (patient) => {
    setIsPhoneMatchActive(false);
    setPhoneMatchedPatients(null);
    const fee = (patient.consultation_fees !== undefined && patient.consultation_fees !== null)
      ? patient.consultation_fees
      : (user?.clinic_info?.consultation_fees ?? '');

    const todayStr = getTodayIST();
    const candidateApptDate = patient.appointment_date ?
      toISTDateString(patient.appointment_date) :
      (patient.created_at ? toISTDateString(patient.created_at) : todayStr);

    const isTodayVisit = !patient.isInactiveDeleted && candidateApptDate === todayStr;
    const isTodayActive = isTodayVisit && ['in', 'in progress', 'scheduled'].includes(patient.status);
    const todayBillId = isTodayVisit ? (patient.service_bill_id || patient.opd_bill_id || null) : null;
    const todayBillNumber = isTodayVisit ? (patient.service_bill_number || patient.opd_bill_number || null) : null;

    const parsedPatientName = parsePatientNameTitle(patient.name);

    const selected = {
      // If already active in today's live queue, preserve id to update existing row; otherwise null to insert a new revisit row!
      id:                 isTodayActive ? patient.id : null,
      previous_patient_id: patient.id,
      patient_code:       patient.patient_code      || '',
      name_title:         parsedPatientName.title,
      name:               parsedPatientName.name,
      age:                patient.age !== undefined && patient.age !== null ? String(patient.age) : '',
      dob_mode:           'dob',
      age_input:          '',
      age_unit:           'years',
      gender:             patient.gender            || '',
      phone:              patient.phone             || '',
      email:              patient.email             || '',
      address:            patient.address           || '',
      chiefComplaint:     patient.chief_complaint   || '',
      consultation_fees:  fee,
      assigned_doctor_id: patient.doctor_id         || '',
      bp:                 patient.bp                || '',
      temperature:        patient.temperature       || '',
      sugar:              patient.sugar             || '',
      weight:             patient.weight            || '',
      height:             patient.height            || (patient.height_cm !== null && patient.height_cm !== undefined ? String(patient.height_cm) : ''),
      spo2:               patient.spo2              || '',
      pulse:              patient.pulse_rate        || patient.pulse || '',
      visit_type:         isTodayActive ? (patient.visit_type || 'new') : 'revisit',
      visit_purpose:      isTodayActive ? (patient.visit_purpose || 'consultation') : 'consultation',
      vital_status:       isTodayActive ? (patient.vital_status || (patient.is_critical ? 'critical' : 'normal')) : 'normal',
      status:             isTodayActive ? (patient.status || 'in') : 'in',
      isLiveVisit:        true,
      isUnlocked:         true,
      birth_history:      patient.birth_history     || EMPTY_FORM.birth_history,
      date_of_birth:      patient.date_of_birth     || null,
      appointment_date:   todayStr,
      head_circumference_cm: patient.head_circumference_cm !== undefined && patient.head_circumference_cm !== null
        ? String(patient.head_circumference_cm)
        : '',
      opd_bill_id:        isTodayVisit ? (patient.opd_bill_id || null) : null,
      opd_bill_number:    isTodayVisit ? (patient.opd_bill_number || null) : null,
      service_bill_id:     isTodayVisit ? (patient.service_bill_id || null) : null,
      service_bill_number: isTodayVisit ? (patient.service_bill_number || null) : null,
      today_bill_id:       todayBillId,
      today_bill_number:   todayBillNumber,
      today_visit_patient_id: isTodayVisit ? patient.id : null,
      opd_service_id:     null,
      opd_service_name:   'OPD Consultation',
      opd_gst_percent:    0,
      opd_fee_source:     'clinic_default',
      opd_collect:        true,
      opd_payment_mode:   'CASH',
      opd_payment_amount: fee !== '' && fee !== null && fee !== undefined ? String(fee) : '',
      opd_reference_no:   ''
    };

    // Synchronously update the ref BEFORE state update to be safe
    liveFormRef.current = { ...selected };
    setPatientData(selected);
    serviceBillBuilderRef.current?.reset();
    registrationIdempotencyKeyRef.current = generateIdempotencyKey();
    setVoiceFilledFields({});

    // Clean previous staged files
    stagedReportsRef.current.forEach(item => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
    });
    setStagedReports([]);
    stagedReportsRef.current = [];

    // Load existing reports from selected patient
    const existingList = Array.isArray(patient.reports) ? patient.reports : [];
    setExistingReports(existingList);
    existingReportsRef.current = existingList;
  };

  const handleDeleteExistingReport = async (report) => {
    const patientId = liveFormRef.current?.id;
    if (!patientId) {
      setExistingReports(prev => prev.filter(r => r.path !== report.path));
      existingReportsRef.current = (existingReportsRef.current || []).filter(r => r.path !== report.path);
      return;
    }

    try {
      const res = await patientAPI.deleteReport(patientId, report.path);
      if (res.success) {
        setExistingReports(prev => prev.filter(r => r.path !== report.path));
        existingReportsRef.current = (existingReportsRef.current || []).filter(r => r.path !== report.path);
        // Also update allPatients list item so it stays in sync
        setAllPatients(prev => prev.map(p => {
          if (p.id === patientId) {
            const currentReps = Array.isArray(p.reports) ? p.reports : [];
            return { ...p, reports: currentReps.filter(r => r.path !== report.path) };
          }
          return p;
        }));
        toast.success(language === 'hi' ? 'रिपोर्ट स्थायी रूप से हटा दी गई' : 'Report permanently deleted');
      } else {
        toast.error(res.message || 'Failed to delete report');
      }
    } catch (err) {
      console.error('Failed to delete report:', err);
      toast.error(language === 'hi' ? 'रिपोर्ट हटाने में त्रुटि हुई' : 'Error deleting report');
    }
  };

  const clearTranscript = () => {
    setTranscript('');
  };

  // Check for first-time visit
  useEffect(() => {
    const hasVisited = localStorage.getItem('receptionist-voice-visited');
    if (!hasVisited) {
      setShowHowToGuide(true);
      localStorage.setItem('receptionist-voice-visited', 'true');
    }
  }, []);

  return (
    <div className="flex flex-col xl:h-full space-y-4 xl:overflow-hidden">
      {/* Page Header */}
      <div className="bg-white dark:bg-transparent p-4 px-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4 flex-shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">{t.title}</h1>
            <p className="text-gray-500 dark:text-gray-400 text-sm font-medium mt-1">
              Voice-powered patient registration system
            </p>
          </div>

          {/* Registration Mode Switcher Tabs */}
          <div className="flex items-center p-1 bg-gray-100 dark:bg-gray-800 rounded-xl border border-gray-200/60 dark:border-gray-700 w-fit">
            <button
              type="button"
              className="px-3 py-1.5 bg-white dark:bg-gray-700 text-indigo-600 dark:text-white rounded-lg text-xs font-bold shadow-xs flex items-center gap-1.5 cursor-default"
            >
              <UserPlus className="w-3.5 h-3.5" />
              {language === 'hi' ? 'नया मरीज़' : 'New Patient'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/previous-patient-register')}
              className="px-3 py-1.5 text-gray-600 dark:text-gray-300 hover:text-amber-700 dark:hover:text-amber-300 hover:bg-white/80 dark:hover:bg-gray-700/60 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5"
              title="Register a previous / historical patient with past medical records"
            >
              <History className="w-3.5 h-3.5 text-amber-500" />
              {language === 'hi' ? 'पुराना मरीज़' : 'Register Previous Patient'}
            </button>
          </div>
        </div>
        
        <div className="flex items-center space-x-3">
          {/* Compact Voice Mic Pill + Transcript Popover in Header */}
          <div ref={voicePopoverRef} className="relative flex items-center">
            <div className="flex items-center rounded-full border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 p-0.5 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  toggleListening();
                  if (!isListening) setShowTranscriptPopover(true);
                }}
                disabled={isProcessing}
                title="Space • Ctrl+M"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                  isProcessing
                    ? 'bg-amber-100 text-amber-700 cursor-not-allowed'
                    : isListening
                      ? 'bg-indigo-600 text-white shadow-sm animate-pulse'
                      : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 hover:text-indigo-600'
                }`}
              >
                {isProcessing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : isListening ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span className="hidden sm:inline">
                  {isProcessing
                    ? (language === 'hi' ? 'प्रोसेसिंग...' : 'Processing...')
                    : isListening
                      ? (language === 'hi' ? 'सुन रहे हैं...' : 'Listening...')
                      : (language === 'hi' ? 'वॉइस' : 'Tap to speak')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setShowTranscriptPopover((prev) => !prev)}
                className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold transition-colors flex items-center gap-1 ${
                  showTranscriptPopover || isListening
                    ? 'text-indigo-600 dark:text-indigo-300'
                    : 'text-gray-500 dark:text-gray-400 hover:text-gray-800 dark:hover:text-gray-200'
                }`}
                title="Toggle voice transcript"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${isListening ? 'bg-green-500 animate-ping' : transcript ? 'bg-indigo-500' : 'bg-gray-300'}`} />
                <span className="hidden md:inline">
                  {isListening ? (language === 'hi' ? 'सक्रिय' : 'Active') : (language === 'hi' ? 'ट्रांसक्रिप्ट' : 'Transcript')}
                </span>
              </button>
            </div>

            {showTranscriptPopover && (
              <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 z-50 bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 bg-gray-50 dark:bg-gray-900/60 border-b border-gray-100 dark:border-gray-700">
                  <span className="text-[11px] font-bold text-gray-500 dark:text-gray-400 font-mono">
                    Space • Ctrl+M • {language === 'hi' ? 'स्वाभाविक बोलें' : 'Speak naturally'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowTranscriptPopover(false)}
                    className="p-0.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                    aria-label="Close transcript"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <TranscriptPanel
                  transcript={transcript}
                  onClear={clearTranscript}
                  language={language}
                  translations={translations}
                  isListening={isListening}
                />
              </div>
            )}
          </div>

          <div className="flex items-center space-x-3">
            {/* Feedback Button */}
            <button
              onClick={() => setFeedbackOpen(true)}
              className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-purple-600 border border-purple-200 rounded-full hover:bg-purple-50 transition-colors bg-white shadow-sm"
            >
              <MessageSquare className="w-4 h-4" />
              Feedback
            </button>

            <button
              onClick={() => setShowHowToGuide(true)}
              className="p-2 text-gray-400 hover:text-blue-600 text-blue-600 dark:text-blue-400 transition-colors"
              title="How to Use"
            >
              <HelpCircle className="w-6 h-6" />
            </button>
          </div>
        </div>
      </div>

      {/* Main Grid Layout */}
      <div className="flex-1 lg:min-h-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-full pb-6">
          
          {/* MAIN PANEL: Patient Form (Col 8 on lg, Col 9 on xl) */}
          <div className="lg:col-span-8 xl:col-span-9 bg-[#f8fafc] dark:bg-transparent flex flex-col h-full overflow-hidden relative pb-4 order-1">
            <PatientForm
              patientData={patientData}
              onChange={handleInputChange}
              onSave={savePatient}
              onClearForm={handleClearForm}
              loading={loading}
              language={language}
              voiceFilledFields={voiceFilledFields}
              translations={translations}
              clinicDoctors={clinicDoctors}
              userRole={user?.role}
              isPediatricNeurology={isPediatricNeurology}
              onViewOpdBill={(billId) => openBillReceiptById(billId)}
              onViewServiceBill={(billId) => openBillReceiptById(billId)}
              onCreateManualOpdBill={(p) => setManualOpdPatient(p)}
              billBuilderRef={serviceBillBuilderRef}
              onPhoneCandidatesChange={handlePhoneCandidatesChange}
              reportsProps={{
                stagedFiles: stagedReports,
                setStagedFiles: setStagedReports,
                existingReports,
                onDeleteExistingReport: handleDeleteExistingReport,
                language,
                disabled: loading,
              }}
            />
          </div>

          {/* RIGHT PANEL: Recent Patients (Visible only on xl desktops) */}
          <div className="hidden lg:col-span-4 xl:col-span-3 lg:flex bg-white dark:bg-gray-800 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col h-full overflow-hidden pb-4 p-0 order-3">
             <RecentPatients
               patients={sidebarPatients}
               searchQuery={searchQuery}
               onSearchChange={handleSearchChange}
               onPatientSelect={handlePatientSelect}
               language={language}
               translations={translations}
               loading={isLoadingPatients}
               showStatus={true}
               selectedPatientId={patientData?.id || null}
               canCreateOpdBill={canCreateOrPayBill(user)}
               onCreateOpdBill={(p) => setManualOpdPatient(p)}
               onViewOpdBill={(billId) => openBillReceiptById(billId)}
               onCreateServiceBill={(p) => navigate(`/billing?patient_id=${p.id}`)}
               onViewServiceBill={(billId) => openBillReceiptById(billId)}
               onChangeVitalStatus={handleChangeVitalStatus}
             />
          </div>

          {/* Recent Patients top collapsible stack for smaller screens (< lg) */}
          <div className="order-first lg:hidden bg-white dark:bg-gray-800 rounded-3xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
            <button
              type="button"
              onClick={() => setMobileRecentOpen(prev => !prev)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-left hover:bg-gray-50 dark:hover:bg-gray-700/40 transition-colors"
            >
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-200">
                <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                {language === 'hi' ? 'हालिया मरीज़' : 'Recent Patients'}
                <span className="px-2 py-0.5 text-[11px] rounded-full bg-blue-50 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300 font-semibold">
                  {sidebarPatients.length}
                </span>
              </span>
              {mobileRecentOpen ? (
                <ChevronUp className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              )}
            </button>
            {mobileRecentOpen && (
              <div className="h-[260px] flex flex-col overflow-hidden border-t border-gray-100 dark:border-gray-700 pb-2">
                <RecentPatients
                  patients={sidebarPatients}
                  searchQuery={searchQuery}
                  onSearchChange={handleSearchChange}
                  onPatientSelect={handlePatientSelect}
                  language={language}
                  translations={translations}
                  loading={isLoadingPatients}
                  showStatus={true}
                  selectedPatientId={patientData?.id || null}
                  canCreateOpdBill={canCreateOrPayBill(user)}
                  onCreateOpdBill={(p) => setManualOpdPatient(p)}
                  onViewOpdBill={(billId) => openBillReceiptById(billId)}
                  onCreateServiceBill={(p) => navigate(`/billing?patient_id=${p.id}`)}
                  onViewServiceBill={(billId) => openBillReceiptById(billId)}
                  onChangeVitalStatus={handleChangeVitalStatus}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* How to Use Guide */}
      <HowToUseGuide
        isOpen={showHowToGuide}
        onClose={(open) => setShowHowToGuide(open)}
        language={language}
      />
      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {manualOpdPatient && (
        <NewBillModal
          billType="OPD"
          initialPatient={manualOpdPatient}
          doctors={clinicDoctors}
          onClose={() => setManualOpdPatient(null)}
          onCreated={(createdBill) => {
            const targetId = manualOpdPatient?.id;
            setManualOpdPatient(null);
            if (createdBill?.id && targetId && Number(liveFormRef.current?.id) === Number(targetId)) {
              handleInputChange('opd_bill_id', createdBill.id);
              handleInputChange('opd_bill_number', createdBill.bill_number || null);
            }
            fetchPatients(searchQuery);
            if (createdBill?.id) {
              openBillReceiptById(createdBill);
            }
          }}
        />
      )}

      {receiptBill && (
        <BillReceipt
          bill={receiptBill}
          onClose={() => setReceiptBill(null)}
        />
      )}
    </div>
  );
}

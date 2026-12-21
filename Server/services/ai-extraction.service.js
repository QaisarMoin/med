class AIExtractionService {
  constructor() {
    this.apiUrl = "https://openrouter.ai/api/v1/chat/completions";
    this.model = process.env.OPENROUTER_MODEL || "openai/gpt-4o-mini";
  }

  async extractMedicalData(text, language = 'en', clinicMedicines = [], clinicTests = [], clinicPackages = []) {
    try {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) {
        throw new Error('OPENROUTER_API_KEY is not configured');
      }

      const systemPrompt = this.buildSystemPrompt(language, clinicMedicines, clinicTests, clinicPackages);
      const userPrompt = this.buildUserPrompt(text);

      const timeoutMs = Math.max(5000, parseInt(process.env.AI_TIMEOUT_MS || '30000', 10) || 30000);
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);

      let response;
      try {
        response = await fetch(this.apiUrl, {
          method: "POST",
          signal: controller.signal,
          headers: {
            "Authorization": `Bearer ${apiKey}`,
            "Content-Type": "application/json",
            "HTTP-Referer": process.env.CLIENT_URL || "https://medbrainix.com",
            "X-Title": "MedBrainix AI Doctor Assist"
          },
          body: JSON.stringify({
            model: this.model,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: userPrompt }
            ],
            max_tokens: 900,
            temperature: 0.1,
            response_format: { type: "json_object" }
          })
        });
      } finally {
        clearTimeout(timeoutHandle);
      }

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`OpenRouter API error (${response.status}): ${errorBody}`);
      }

      const result = await response.json();
      const rawOutput = result.choices?.[0]?.message?.content || '';
      const extractedData = this.safeJSONParse(rawOutput);
      
      return this.normalizeStructure(extractedData);

    } catch (error) {
      console.warn('[AI Service] Primary HuggingFace LLM unavailable or out of credits:', error.message);
      console.log('[AI Service] Activating resilient clinical transcript parser & package matcher fallback...');
      
      const fallbackData = this.fallbackExtractMedicalData(text, clinicMedicines, clinicTests, clinicPackages);
      return this.normalizeStructure(fallbackData);
    }
  }

  buildSystemPrompt(language, clinicMedicines = [], clinicTests = [], clinicPackages = []) {
    // Build dynamic medicine list from clinic's catalog
    const medList = clinicMedicines.length > 0
      ? clinicMedicines.map(m => m.name).join(', ')
      : 'Paracetamol, Amoxicillin, Azithromycin, Pantoprazole, Cetirizine, Ibuprofen, Multivitamin';

    // Build dynamic test list from clinic's catalog
    const testList = clinicTests.length > 0
      ? clinicTests.map(t => t.name).join(', ')
      : 'CBC, Liver Function Test (LFT), Kidney Function Test (KFT), Lipid Profile, Thyroid Profile, Urine Routine, HbA1c, X-Ray, Ultrasound';

    // Build dynamic course packages list from clinic's protocols
    const packageList = clinicPackages.length > 0
      ? clinicPackages.map(p => `• ID: ${p.id} | Name: "${p.package_name}" | Triggers: ${p.disease_keywords || p.package_name} | Age Fit: ${p.target_age_group || 'ALL'}`).join('\n')
      : 'No predefined course packages configured';

    const basePrompt = `You are a medical data extraction AI.
Your task is to analyze medical text and return ONLY valid JSON.
No explanation, no markdown, no extra text.

**CRITICAL EXTRACTION RULES:**
1. **Clinical Notes & Provisional Diagnosis Boundaries**: 
   - The doctor will say "Provisional diagnosis" or "diagnosis" or "Provisional" or "diagnosis is" or "Provisional is" to start the diagnosis section, and "note is" or "clinical notes" or "notes" or "clinical" or "clinical notes is" or "clinical notes are" to start the notes section.
   - Extract EVERYTHING between "Provisional diagnosis..." and "...note is" into \`diagnosis.provisional\`.
   - Extract EVERYTHING after "note is..." (until the next section like tests/medicines begins) into \`diagnosis.notes\`.
   - Extract these *verbatim* (word-for-word). Do NOT summarize, shorten, or mix them up.
2. **Medicines**: When extracting medications, ALWAYS try to match the spoken/dictated name to the clinic's registered medicine catalog (listed below). Prefer exact or closest match from the catalog in 95% of cases. Only use a free-text name if there is clearly no matching entry.
   - **Clinic Medicine Catalog**: ${medList}
3. **Tests**: When extracting recommended tests, ALWAYS try to match the spoken/dictated name to the clinic's registered test catalog (listed below). Prefer exact or closest match from the catalog in 95% of cases.
   - **Clinic Test Catalog**: ${testList}
4. **Course Package / Clinical Protocol Matching**:
   - The clinic has the following saved Clinical Course Packages / Protocols:
${packageList}
   - Evaluate the patient's symptoms, clinical notes, and provisional diagnosis from the transcript.
   - If the condition or diagnosis clearly matches one of the saved packages above (by disease keywords or clinical match), set:
     "matchedPackage": { "id": <package_id_number>, "name": "<exact_package_name>" }
   - If NO package from the clinic's list matches the diagnosis or symptoms, you MUST set:
     "matchedPackage": null
   - Do NOT guess or invent a package not present in the list above.

Return JSON strictly in this format:
{
  "diagnosis": {
    "provisional": "",
    "notes": ""
  },
  "matchedPackage": null,
  "testsRecommended": [],
  "medications": [
    {
      "name": "Medicine Name",
      "dosage": "dose",
      "timing": ["morning", "evening"],
      "foodRelation": "afterFood",
      "duration": "5 days",
      "instructions": ""
    }
  ],
  "doctorAdvice": "",
  "followUp": {
    "afterDays": 7,
    "instructions": ""
  }
}`;

    return language === 'hindi' 
      ? basePrompt + '\n\nRespond in English regardless of input language.' 
      : basePrompt;
  }

  buildUserPrompt(text) {
    return `Analyze the following medical case and extract structured data.

MEDICAL TEXT:
"""${text}"""`;
  }

  safeJSONParse(rawOutput) {
    try {
      const jsonStart = rawOutput.indexOf("{");
      const jsonEnd = rawOutput.lastIndexOf("}") + 1;
      
      if (jsonStart === -1 || jsonEnd === -1) {
        throw new Error('No valid JSON found in AI response');
      }

      const jsonString = rawOutput.slice(jsonStart, jsonEnd);
      return JSON.parse(jsonString);
    } catch (error) {
      console.error('JSON parsing failed:', error);
      throw error;
    }
  }

  // Parse any timing format into a clean string array ["morning","night",...]
  parseTiming(raw) {
    const VALID = ['morning', 'afternoon', 'evening', 'night'];
    if (!raw) return ['morning']; // sensible fallback

    // If already an array - filter to valid values
    if (Array.isArray(raw)) {
      const result = raw
        .map(v => String(v).toLowerCase().trim())
        .filter(v => VALID.includes(v));
      return result.length > 0 ? result : ['morning'];
    }

    // If it's an object {morning:true, night:true}
    if (typeof raw === 'object') {
      const result = VALID.filter(k => raw[k]);
      return result.length > 0 ? result : ['morning'];
    }

    // If it's a free-text string — extract keywords
    if (typeof raw === 'string') {
      const lower = raw.toLowerCase();
      const result = VALID.filter(t => lower.includes(t));
      return result.length > 0 ? result : ['morning'];
    }

    return ['morning'];
  }

  // Extract foodRelation from text like "(after food)" or "before food"
  parseFoodRelation(raw, existingRelation) {
    const VALID_RELATIONS = ['beforeFood', 'afterFood', 'withFood', 'noRelation'];
    if (existingRelation && VALID_RELATIONS.includes(existingRelation)) return existingRelation;

    const text = typeof raw === 'string' ? raw.toLowerCase() : '';
    if (text.includes('before food') || text.includes('before meal')) return 'beforeFood';
    if (text.includes('after food') || text.includes('after meal')) return 'afterFood';
    if (text.includes('with food') || text.includes('with meal')) return 'withFood';
    return 'afterFood'; // default
  }

  categorizeTest(testName) {
    const name = testName.toLowerCase();
    
    if (name.includes('blood') || name.includes('cbc') || name.includes('lipid') || 
        name.includes('liver') || name.includes('kidney') || name.includes('sugar') ||
        name.includes('thyroid') || name.includes('hba1c')) {
      return 'blood';
    }
    
    if (name.includes('x-ray') || name.includes('ct') || name.includes('mri') || 
        name.includes('ultrasound') || name.includes('pet') || name.includes('mammogram')) {
      return 'imaging';
    }
    
    if (name.includes('urine') || name.includes('stool') || name.includes('swab') || 
        name.includes('culture') || name.includes('sputum') || name.includes('csf')) {
      return 'laboratory';
    }
    
    if (name.includes('ecg') || name.includes('echo') || name.includes('stress') || 
        name.includes('holter') || name.includes('tmt')) {
      return 'cardiac';
    }
    
    return 'other';
  }

  scorePackageMatch(diagTarget, notesTarget, lowerText, pkg) {
    let bestScore = 0;
    const kws = (pkg.disease_keywords || '').split(',').map(k => k.trim().toLowerCase()).filter(k => k.length >= 2);
    const pkgName = (pkg.package_name || '').toLowerCase();

    // 1. Check against package name
    if (diagTarget && pkgName === diagTarget) {
      bestScore = Math.max(bestScore, 200);
    } else if (diagTarget && (pkgName.includes(diagTarget) || diagTarget.includes(pkgName))) {
      bestScore = Math.max(bestScore, 120);
    }

    // 2. Check against disease keywords
    for (const kw of kws) {
      if (diagTarget) {
        if (diagTarget === kw) {
          bestScore = Math.max(bestScore, 150 + kw.length);
        } else {
          const kwRegex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          if (kwRegex.test(diagTarget)) {
            bestScore = Math.max(bestScore, 100 + kw.length);
          } else if (diagTarget.includes(kw)) {
            bestScore = Math.max(bestScore, 60 + kw.length);
          }
        }
      }

      // 3. Check against transcript / notes if diagnosis score is not high
      const kwRegex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (notesTarget && kwRegex.test(notesTarget)) {
        bestScore = Math.max(bestScore, 40 + kw.length);
      } else if (kwRegex.test(lowerText)) {
        bestScore = Math.max(bestScore, 20 + kw.length);
      }
    }

    return bestScore;
  }

  fallbackExtractMedicalData(text, clinicMedicines = [], clinicTests = [], clinicPackages = []) {
    if (!text || typeof text !== 'string') {
      return this.getEmptyStructure();
    }

    const cleanText = text.trim();
    const lower = cleanText.toLowerCase();

    // 1. Extract Provisional Diagnosis & Notes following clinic boundaries
    let provisional = '';
    let notes = '';

    const diagMatch = cleanText.match(/(?:provisional\s+diagnosis\s*(?:is|:)?|diagnosis\s*(?:is|:)?|provisional\s*(?:is|:)?)\s*(.+?)(?=\s*(?:\b(?:clinical\s+)?notes?\b|\btests?\b|\bmedicines?\b|\bmedications?\b|\badvice\b|\bfollow\s*up\b|[.,;\n]|$))/i);
    if (diagMatch && diagMatch[1]) {
      provisional = diagMatch[1].trim();
    }

    const notesMatch = cleanText.match(/(?:(?:clinical\s+)?notes?\s*(?:is|are|:)?|note\s*(?:is|:)?)\s*(.+?)(?=\s*(?:\btests?\b|\bmedicines?\b|\bmedications?\b|\badvice\b|\bfollow\s*up\b|$))/i);
    if (notesMatch && notesMatch[1]) {
      notes = notesMatch[1].trim();
    }

    // If provisional diagnosis wasn't explicitly found, search package triggers in text
    if (!provisional) {
      for (const pkg of clinicPackages) {
        const kws = (pkg.disease_keywords || '')
          .split(',')
          .map(k => k.trim())
          .filter(k => k.length >= 3);
        for (const kw of kws) {
          const kwRegex = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
          if (kwRegex.test(lower)) {
            provisional = kw;
            break;
          }
        }
        if (provisional) break;
      }
    }

    // 2. Scored Package Matching
    let matchedPackage = null;
    const diagTarget = (provisional || '').toLowerCase().trim();
    const notesTarget = (notes || '').toLowerCase().trim();

    let topScore = 0;
    let topPkg = null;

    for (const pkg of clinicPackages) {
      const score = this.scorePackageMatch(diagTarget, notesTarget, lower, pkg);
      if (score > topScore) {
        topScore = score;
        topPkg = pkg;
      }
    }

    if (topScore >= 50 && topPkg) {
      matchedPackage = {
        id: topPkg.id,
        name: topPkg.package_name
      };
    }

    // 3. Tests Extraction
    const testsRecommended = [];
    const testsMatch = cleanText.match(/(?:tests?\s*(?:are|is|:|recommended)?)\s*(.+?)(?=\s*(?:\bmedicines?\b|\bmedications?\b|\badvice\b|\bfollow\s*up\b|$))/i);
    const testSnippet = testsMatch ? testsMatch[1] : '';

    const allKnownTests = clinicTests.length > 0 ? clinicTests : [
      { name: 'CBC' }, { name: 'Widal Test' }, { name: 'Liver Function Test (LFT)' },
      { name: 'Kidney Function Test (KFT)' }, { name: 'Lipid Profile' }, { name: 'Thyroid Profile' },
      { name: 'Urine Routine' }, { name: 'HbA1c' }, { name: 'X-Ray' }, { name: 'Ultrasound' }, { name: 'Endoscopy' }
    ];

    allKnownTests.forEach(t => {
      const tName = t.name || '';
      if (!tName) return;
      const tRegex = new RegExp(`\\b${tName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (tRegex.test(testSnippet) || tRegex.test(lower)) {
        if (!testsRecommended.some(existing => existing.toLowerCase() === tName.toLowerCase())) {
          testsRecommended.push(tName);
        }
      }
    });

    // 4. Medications Extraction
    const medications = [];
    const medsMatch = cleanText.match(/(?:(?:medicines?|medications?)\s*(?:are|is|:|prescribed)?)\s*(.+?)(?=\s*(?:\badvice\b|\bfollow\s*up\b|$))/i);
    const medSnippet = medsMatch ? medsMatch[1] : '';

    const allKnownMeds = clinicMedicines.length > 0 ? clinicMedicines : [
      { name: 'Paracetamol' }, { name: 'Amoxicillin' }, { name: 'Azithromycin' },
      { name: 'Pantoprazole' }, { name: 'Cetirizine' }, { name: 'Ibuprofen' },
      { name: 'Cefixime' }, { name: 'Ofloxacin' }, { name: 'ORS' }
    ];

    allKnownMeds.forEach(m => {
      const mName = m.name || '';
      if (!mName) return;
      const mRegex = new RegExp(`\\b${mName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      if (mRegex.test(medSnippet) || mRegex.test(lower)) {
        if (!medications.some(existing => existing.name.toLowerCase() === mName.toLowerCase())) {
          const doseMatch = lower.match(new RegExp(`${mName.toLowerCase()}\\s*([0-9]+\\s*(?:mg|ml|mcg|gm|g|tablet|tab|cap)?(?:\\s*tablet)?)`, 'i'));
          const dosage = doseMatch && doseMatch[1] ? doseMatch[1].trim() : (m.dosage || '1 Tablet');

          const timing = [];
          if (lower.includes('morning') || lower.includes('subah') || lower.includes('od') || lower.includes('bd') || lower.includes('tds')) timing.push('morning');
          if (lower.includes('afternoon') || lower.includes('dopahar') || lower.includes('tds')) timing.push('afternoon');
          if (lower.includes('evening') || lower.includes('sham')) timing.push('evening');
          if (lower.includes('night') || lower.includes('raat') || lower.includes('bedtime') || lower.includes('bd') || lower.includes('tds')) timing.push('night');

          const durMatch = lower.match(/([0-9]+\s*(?:days?|weeks?|months?))/i);
          const duration = durMatch ? durMatch[1].trim() : '5 days';

          let foodRelation = 'afterFood';
          if (lower.includes('before food') || lower.includes('empty stomach') || lower.includes('khali pet')) foodRelation = 'beforeFood';
          if (lower.includes('with food')) foodRelation = 'withFood';

          medications.push({
            name: mName,
            dosage,
            timing: timing.length > 0 ? timing : ['morning', 'night'],
            foodRelation,
            duration,
            instructions: ''
          });
        }
      }
    });

    // 5. Advice Extraction
    let doctorAdvice = '';
    const advMatch = cleanText.match(/(?:advice\s*(?:is|:)?)\s*(.+?)(?=\s*(?:\bfollow\s*up\b|$))/i);
    if (advMatch && advMatch[1]) {
      doctorAdvice = advMatch[1].trim();
    }

    // 6. Follow-up Extraction
    let afterDays = 7;
    const fuMatch = lower.match(/follow\s*up\s*(?:after|in)?\s*([0-9]+)\s*days?/i);
    if (fuMatch && fuMatch[1]) {
      afterDays = parseInt(fuMatch[1], 10);
    }

    return {
      diagnosis: {
        provisional,
        notes
      },
      matchedPackage,
      testsRecommended,
      medications,
      doctorAdvice,
      followUp: {
        afterDays,
        instructions: ''
      }
    };
  }

  normalizeStructure(data) {
    return {
      diagnosis: {
        provisional: data.diagnosis?.provisional || '',
        notes: data.diagnosis?.notes || ''
      },
      matchedPackage: (data.matchedPackage && (data.matchedPackage.id || data.matchedPackage.name))
        ? {
            id: data.matchedPackage.id ? Number(data.matchedPackage.id) : null,
            name: String(data.matchedPackage.name || '').trim()
          }
        : null,
      testsRecommended: Array.isArray(data.testsRecommended) 
        ? data.testsRecommended.map((test, index) => ({
            id: Math.floor(Date.now() + index),
            name: typeof test === 'string' ? test : test.name || 'Unknown Test',
            category: this.categorizeTest(typeof test === 'string' ? test : test.name || ''),
            urgency: 'routine',
            instructions: ''
          }))
        : [],
      medications: Array.isArray(data.medications)
        ? data.medications.map((med, index) => {
            const parsedTiming = this.parseTiming(med.timing);
            return {
              id: Math.floor(Date.now() + index + 100),
              name: med.name || 'Unknown Medicine',
              dosage: med.dosage || 'As directed',
              timing: parsedTiming,
              foodRelation: this.parseFoodRelation(
                typeof med.timing === 'string' ? med.timing : '',
                med.foodRelation
              ),
              duration: med.duration || '5 days',
              instructions: med.instructions || ''
            };
          })
        : [],
      doctorAdvice: data.doctorAdvice || '',
      followUp: {
        afterDays: data.followUp?.afterDays || 7,
        instructions: data.followUp?.instructions || ''
      }
    };
  }

  // ✅ ADDED BACK (ONLY FIX)
  validateExtractedData(data) {
    const errors = [];
    
    if (!data.diagnosis.provisional && !data.diagnosis.notes) {
      errors.push('No diagnosis information found');
    }
    
    if (!Array.isArray(data.testsRecommended)) {
      errors.push('Tests should be an array');
    }
    
    if (!Array.isArray(data.medications)) {
      errors.push('Medications should be an array');
    }
    
    return {
      isValid: errors.length === 0,
      errors: errors
    };
  }

  getEmptyStructure() {
    return {
      diagnosis: { provisional: '', notes: '' },
      matchedPackage: null,
      testsRecommended: [],
      medications: [],
      doctorAdvice: '',
      followUp: { afterDays: 7, instructions: '' }
    };
  }
}

module.exports = new AIExtractionService();
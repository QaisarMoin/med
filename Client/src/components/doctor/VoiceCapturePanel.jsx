import React from 'react';
import { Mic, MicOff, Brain, Trash2, Download, AlertCircle } from 'lucide-react';
import Loader from '../loader/Loader';

// Added by Qaisar Moin: Hindi Translations for Voice Capture Panel
export const VOICE_TRANSLATIONS = {
  en: {
    alertSpeakFirst: 'Please speak some medical content first!',
    alertExtractFail: 'Failed to extract medical data. Please try again.',
    listening: 'Listening...',
    clickToStart: 'Click to Start',
    speakClearly: 'Speak clearly',
    tapMic: 'Tap the microphone',
    voiceTranscript: 'Voice Transcript',
    placeholder: 'Your voice will appear here...',
    extracting: 'Extracting...',
    extractMedicalData: 'Extract Medical Data',
    aiAnalysisDesc: 'AI will analyze the transcript and extract structured medical data',
    aiExtractedData: 'AI Extracted Data',
    applyToForm: 'Apply to Form',
    diagnosis: 'Diagnosis:',
    tests: 'Tests:',
    medications: 'Medications:',
    advice: 'Advice:',
    voiceCommands: 'Voice Commands',
    voiceCommandSave: '• "Save" or "सेव" - Save consultation',
    voiceCommandPrint: '• "Print" or "प्रिंट" - Print prescription',
    voiceCommandExtract: '• "Extract Medical Data" or "डेटा निकालो" - AI extract',
    voiceCommandClear: '• "Clear all" or "सब मिटाओ" - Reset form'
  },
  hindi: {
    alertSpeakFirst: 'कृपया पहले कुछ मेडिकल जानकारी बोलें!',
    alertExtractFail: 'मेडिकल डेटा निकालने में विफल। कृपया पुनः प्रयास करें।',
    listening: 'सुन रहा हूँ...',
    clickToStart: 'शुरू करने के लिए क्लिक करें',
    speakClearly: 'साफ बोलें',
    tapMic: 'माइक पर टैप करें',
    voiceTranscript: 'आवाज़ का ट्रांसक्रिप्ट (Voice Transcript)',
    placeholder: 'आपकी आवाज़ यहाँ दिखाई देगी...',
    extracting: 'निकाल रहा हूँ...',
    extractMedicalData: 'मेडिकल डेटा निकालें (Extract Data)',
    aiAnalysisDesc: 'AI ट्रांसक्रिप्ट का विश्लेषण करेगा और मेडिकल डेटा निकालेगा',
    aiExtractedData: 'AI द्वारा निकाला गया डेटा (Extracted Data)',
    applyToForm: 'फॉर्म पर लागू करें (Apply)',
    diagnosis: 'निदान (Diagnosis):',
    tests: 'टेस्ट (Tests):',
    medications: 'दवाइयां (Medications):',
    advice: 'सलाह (Advice):',
    voiceCommands: 'आवाज़ के निर्देश (Voice Commands)',
    voiceCommandSave: '• "Save" या "सेव" - कंसल्टेशन सेव करें',
    voiceCommandPrint: '• "Print" या "प्रिंट" - पर्चा प्रिंट करें',
    voiceCommandExtract: '• "Extract Medical Data" या "डेटा निकालो" - AI से डेटा निकालें',
    voiceCommandClear: '• "Clear all" या "सब मिटाओ" - फॉर्म रीसेट करें'
  }
};

export default function VoiceCapturePanel({
  isListening,
  isProcessing,
  transcript,
  aiAnalysis,
  onToggleListening,
  onTranscriptChange,
  onAIAnalysis,
  isExtracting,
  onExtract,
  language = 'en',
  patientName = '',
  doctorName = ''
}) {
  const t = VOICE_TRANSLATIONS[language] || VOICE_TRANSLATIONS.en;

  const clearTranscript = () => {
    onTranscriptChange('');
    onAIAnalysis(null);
  };

  const applyAIAnalysis = () => {
    // This is handled by the parent component through the useEffect
    // The AI analysis is automatically applied when it changes
    console.log('AI Analysis ready to be applied:', aiAnalysis);
  };

  return (
    <div className="space-y-3">
      {/* 3 Voice Cards side-by-side on desktop (Mic | Transcript + Extract | Commands) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
        {/* Voice Control */}
        <div className="lg:col-span-3 bg-indigo-50 dark:bg-indigo-900/20 border border-indigo-100/80 dark:border-indigo-800/40 rounded-2xl p-4 text-center shadow-sm flex flex-col items-center justify-center">
          <button
            onClick={onToggleListening}
            disabled={isProcessing}
            className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto transition-all shadow-sm active:scale-95 ${
              isListening
                ? 'bg-red-50 hover:bg-red-100 animate-pulse'
                : 'bg-white dark:bg-gray-800 hover:bg-indigo-50 dark:hover:bg-indigo-900/30'
            } ${isProcessing ? 'opacity-50 cursor-not-allowed' : ''}`}
          >
            {isListening ? (
              <MicOff className="w-6 h-6 text-red-500" />
            ) : (
              <Mic className="w-6 h-6 text-indigo-600" />
            )}
          </button>
          
          <div className="mt-3">
            <p className="text-sm font-bold text-gray-600 dark:text-gray-300">
              {isListening ? t.listening : t.clickToStart}
            </p>
            <p className="text-[10px] text-gray-400 mt-1 uppercase tracking-widest font-medium">
              {isListening ? t.speakClearly : t.tapMic}
            </p>
          </div>
        </div>

        {/* Transcript + Extract button */}
        <div className="lg:col-span-6 flex flex-col gap-2">
          <div className="bg-white dark:bg-gray-800 border border-gray-100 dark:border-gray-700 rounded-2xl p-3.5 shadow-sm flex-1 min-h-[120px] max-h-40 flex flex-col">
            <div className="flex items-center justify-between mb-2">
              <h3 className="text-[10px] font-bold text-gray-800 dark:text-gray-100 uppercase tracking-widest">{t.voiceTranscript}</h3>
              <button
                onClick={clearTranscript}
                className="text-gray-300 hover:text-red-500 transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto">
              <textarea
                value={transcript}
                onChange={(e) => onTranscriptChange(e.target.value)}
                placeholder={t.placeholder}
                className="w-full h-full bg-transparent text-sm text-gray-600 dark:text-gray-300 resize-none outline-none focus:outline-none placeholder-gray-300 dark:placeholder-gray-500"
              />
            </div>
          </div>

          <div className="relative">
            <button
              onClick={onExtract}
              disabled={!transcript.trim() || isExtracting}
              className="w-full flex items-center justify-center space-x-2 px-3 py-2 bg-[#8b5cf6] text-white rounded-xl hover:bg-[#7c3aed] disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md shadow-purple-500/20 font-bold text-xs"
            >
              <Brain className="w-4 h-4" />
              <span>{isExtracting ? t.extracting : t.extractMedicalData}</span>
            </button>
            {isExtracting && <Loader message={t.extracting} />}
          </div>
        </div>

        {/* Voice Commands Help */}
        <div className="lg:col-span-3 bg-orange-50/60 dark:bg-orange-950/20 border border-orange-100 dark:border-orange-900/40 rounded-2xl p-3.5 flex flex-col justify-center">
          <div className="flex items-start space-x-2">
            <AlertCircle className="w-4 h-4 text-orange-500 mt-0.5 shrink-0" />
            <div>
              <h4 className="text-[10px] font-bold text-orange-800 dark:text-orange-300 uppercase tracking-widest">{t.voiceCommands}</h4>
              <ul className="text-xs text-orange-700 dark:text-orange-200 mt-2 space-y-1 font-medium">
                <li>{t.voiceCommandExtract}</li>
                <li>{t.voiceCommandSave}</li>
                <li>{t.voiceCommandPrint}</li>
                <li>{t.voiceCommandClear}</li>
              </ul>
            </div>
          </div>
        </div>
      </div>

      {/* AI Analysis Results */}
      {aiAnalysis && (
        <div className="bg-gradient-to-br from-blue-50 to-purple-50 border border-blue-200 rounded-lg p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-medium text-blue-900">{t.aiExtractedData}</h3>
            <button
              onClick={applyAIAnalysis}
              className="text-xs px-2 py-1 bg-blue-600 text-white rounded hover:bg-blue-700 transition-colors"
            >
              {t.applyToForm}
            </button>
          </div>
          
          <div className="space-y-2 text-xs">
            {aiAnalysis.diagnosis?.provisional && (
              <div>
                <span className="font-medium text-blue-700">{t.diagnosis}</span>
                <span className="text-blue-600 text-blue-600 dark:text-blue-400 ml-1">{aiAnalysis.diagnosis.provisional}</span>
              </div>
            )}
            
            {aiAnalysis.testsRecommended && aiAnalysis.testsRecommended.length > 0 && (
              <div>
                <span className="font-medium text-blue-700">{t.tests}</span>
                <span className="text-blue-600 text-blue-600 dark:text-blue-400 ml-1">
                  {aiAnalysis.testsRecommended.map(test => test.name).join(', ')}
                </span>
              </div>
            )}
            
            {aiAnalysis.medications && aiAnalysis.medications.length > 0 && (
              <div>
                <span className="font-medium text-blue-700">{t.medications}</span>
                <span className="text-blue-600 text-blue-600 dark:text-blue-400 ml-1">
                  {aiAnalysis.medications.map(med => med.name).join(', ')}
                </span>
              </div>
            )}
            
            {aiAnalysis.doctorAdvice && (
              <div>
                <span className="font-medium text-blue-700">{t.advice}</span>
                <span className="text-blue-600 text-blue-600 dark:text-blue-400 ml-1">{aiAnalysis.doctorAdvice}</span>
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
}

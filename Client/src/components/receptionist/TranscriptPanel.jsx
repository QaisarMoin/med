import React from 'react';
import { FileText, Trash2 } from 'lucide-react';

export default function TranscriptPanel({ 
  transcript, 
  onClear, 
  language,
  isListening // Added prop to show active/standby state
}) {

  return (
    <div className="bg-white dark:bg-gray-800 flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between px-4 py-2">
        <div className="flex items-center space-x-1.5">
          <svg className="w-3.5 h-3.5 text-gray-400 stroke-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" d="M3 10h18M3 14h18m-9-4v8m-7 0h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
          </svg>
          <h3 className="text-xs font-bold text-gray-800 dark:text-gray-100 tracking-wide">Transcript</h3>
        </div>
        
        <div className="flex items-center space-x-2">
          {transcript && (
            <button
              onClick={onClear}
              className="p-0.5 text-gray-400 hover:text-red-500 transition-colors"
              title={language === 'hi' ? 'साफ़ करें' : 'Clear'}
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
          <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${isListening ? 'bg-green-50 dark:bg-green-900/20 text-green-600 border-green-100' : 'bg-[#f8fafc] text-[#94a3b8] border-[#e2e8f0]'}`}>
            {isListening ? (language === 'hi' ? 'सक्रिय' : 'Active') : (language === 'hi' ? 'स्टैंडबाय' : 'Standby')}
          </span>
        </div>
      </div>

      <div className="h-px bg-gray-100 dark:bg-gray-700 mx-4"></div>

      {/* Transcript Content */}
      <div className="px-4 py-2 overflow-y-auto min-h-[68px] max-h-[115px]">
        {transcript ? (
          <div className="space-y-1.5 pb-1">
            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-wrap font-medium">
              {transcript}
            </p>
            <div className="flex items-center text-[10px] text-gray-400 font-bold tracking-wider pt-1 border-t border-gray-50 dark:border-gray-700">
              <span>{transcript.split(/\s+/).filter(w => w.length > 0).length} WORDS</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-center h-[52px] text-gray-300 opacity-70">
            <p className="text-xs font-medium italic">
              {language === 'hi' ? 'आवाज़ यहाँ दिखाई देगी...' : 'Voice will appear here'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

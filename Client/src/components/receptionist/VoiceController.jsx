import React from 'react';
import { Mic, MicOff, Loader2 } from 'lucide-react';

export default function VoiceController({ 
  isListening, 
  isProcessing, 
  onToggle, 
  language
}) {
  return (
    <div className="flex items-center gap-3 w-full">
      {/* Compact Microphone Button */}
      <button
        onClick={onToggle}
        disabled={isProcessing}
        className={`relative w-12 h-12 shrink-0 rounded-full flex items-center justify-center transition-all duration-300 focus:outline-none ${
          isProcessing ? 'bg-yellow-50 cursor-not-allowed' :
          isListening ? 'bg-indigo-50 dark:bg-indigo-900/30' : 'bg-gray-50 dark:bg-gray-900/50 hover:bg-gray-100 dark:hover:bg-gray-700/50'
        }`}
      >
        {isListening && (
          <div className="absolute inset-0 rounded-full border border-indigo-500/30 animate-[ping_1.5s_cubic-bezier(0,0,0.2,1)_infinite]" />
        )}
        <div className={`absolute inset-1 rounded-full border transition-colors ${isListening ? 'border-indigo-200' : 'border-gray-200/70 dark:border-gray-700'}`} />
        <div className={`relative z-10 ${isProcessing ? 'text-yellow-500' : isListening ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-400'}`}>
          {isProcessing ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : isListening ? (
            <Mic className="w-5 h-5" />
          ) : (
            <MicOff className="w-5 h-5" />
          )}
        </div>
      </button>

      {/* Compact Status Text Block */}
      <div className="min-w-0 flex-1">
        <p className={`text-xs font-bold transition-colors truncate ${isListening ? 'text-indigo-600 dark:text-indigo-400 animate-pulse' : 'text-gray-700 dark:text-gray-200'}`}>
           {isProcessing ? (language === 'hi' ? 'प्रोसेसिंग...' : 'Processing...') : 
            isListening ? (language === 'hi' ? 'सुन रहे हैं...' : 'Listening...') :
            (language === 'hi' ? 'बोलने के लिए टैप करें' : 'Tap to speak')}
        </p>
        <p className="text-[10px] text-gray-400 font-medium tracking-wide mt-0.5 font-mono opacity-80 truncate">
          Space • Ctrl+M • {language === 'hi' ? 'स्वाभाविक बोलें' : 'Speak naturally'}
        </p>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, ArrowRight, Loader2, FileText, CheckCircle2 } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { Helmet } from 'react-helmet';
import Logo from '../assets/Logo.png';

const ConsultationPage = () => {
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleAccept = async () => {
    if (!accepted) return;
    
    setLoading(true);
    try {
      const response = await api.post('/auth/accept-consultation');
      
      // Update local storage
      const userStr = localStorage.getItem('user');
      if (userStr) {
        try {
          const userObj = JSON.parse(userStr);
          userObj.consultation_accepted = 1;
          localStorage.setItem('user', JSON.stringify(userObj));
        } catch (e) {
          console.error(e);
        }
      }

      toast.success('Agreement accepted!');
      
      // Navigate to tutorial via window.location.href to force AuthContext refresh
      setTimeout(() => {
        window.location.href = '/tutorial';
      }, 1000);
      
    } catch (e) {
      console.error(e);
      toast.error('An error occurred. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <Helmet>
        <title>Consultation Agreement - MedBrainix</title>
      </Helmet>

      <div className="max-w-2xl w-full bg-white rounded-[2rem] shadow-2xl overflow-hidden border border-slate-100 animate-in fade-in zoom-in duration-500">
        
        {/* Header with Logo */}
        <div className="bg-white px-8 pt-10 pb-6 text-center">
          <div className="flex justify-center mb-6">
            <div className="relative">
              <img src={Logo} alt="MedBrainix Logo" className="h-16 w-auto" />
              <div className="absolute -top-2 -right-2">
                <div className="bg-brand-500 text-white p-1 rounded-full shadow-lg">
                  <ShieldCheck className="w-4 h-4" />
                </div>
              </div>
            </div>
          </div>
          <h1 className="text-2xl md:text-3xl font-black text-slate-900 mb-2">
            Professional Consultation Agreement
          </h1>
          <p className="text-slate-500 font-medium">
            Please read and accept the terms to activate your workspace.
          </p>
        </div>

        <div className="px-8 py-6">
          {/* Scrollable Agreement Content */}
          <div className="bg-slate-50 rounded-2xl p-6 border border-slate-100 max-h-[300px] overflow-y-auto mb-8 text-slate-600 text-sm leading-relaxed space-y-4 custom-scrollbar">
            <div className="flex items-center gap-2 text-brand-600 font-bold mb-2">
              <FileText className="w-4 h-4" />
              <span>Terms of Professional Use</span>
            </div>
            
            <p className="font-semibold text-slate-800">1. Role of Artificial Intelligence</p>
            <p>
              MedBrainix provides AI-powered transcription and clinical extraction tools designed specifically for healthcare environments. These tools are intended to assist healthcare professionals by automating documentation and highlighting clinical data. The AI-generated summaries and suggested diagnoses are for informational purposes only.
            </p>

            <p className="font-semibold text-slate-800">2. Professional Responsibility</p>
            <p>
              As a qualified healthcare professional, you maintain full and ultimate responsibility for all clinical decisions, diagnoses, prescriptions, and patient advice. You must independently verify all data extracted or suggested by the MedBrainix AI before applying it to a patient's medical record or treatment plan.
            </p>

            <p className="font-semibold text-slate-800">3. Data Privacy & Consent</p>
            <p>
              By using our voice-recording features, you confirm that you will obtain appropriate verbal or written consent from patients before recording any consultation. MedBrainix adheres to strict data privacy standards; however, the security of patient data also depends on your professional handling of the device and account credentials.
            </p>

            <p className="font-semibold text-slate-800">4. Ethical Practice</p>
            <p>
              You agree to use MedBrainix tools ethically and solely within the scope of your professional medical training. The system must not be used to replace direct doctor-patient interaction or as the sole basis for clinical judgment.
            </p>
          </div>

          {/* Acceptance Checkbox */}
          <div 
            className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex items-start gap-4 mb-8 ${
              accepted 
                ? 'bg-brand-50 border-brand-200' 
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
            onClick={() => setAccepted(!accepted)}
          >
            <div className={`mt-1 flex-shrink-0 w-6 h-6 rounded-md border-2 flex items-center justify-center transition-colors ${
              accepted ? 'bg-brand-500 border-brand-500' : 'bg-white border-slate-300'
            }`}>
              {accepted && <CheckCircle2 className="w-4 h-4 text-white" />}
            </div>
            <div>
              <p className={`font-bold text-sm ${accepted ? 'text-brand-900' : 'text-slate-700'}`}>
                I confirm that I have read the Professional Consultation Agreement.
              </p>
              <p className="text-xs text-slate-500 mt-1">
                I understand my role as a medical professional in verifying AI-generated data.
              </p>
            </div>
          </div>

          {/* Action Button */}
          <button 
            onClick={handleAccept}
            disabled={!accepted || loading}
            className={`w-full py-4 rounded-2xl font-bold flex items-center justify-center gap-2 transition-all shadow-lg ${
              accepted && !loading
                ? 'bg-brand-500 hover:bg-brand-600 text-white shadow-brand-500/25 hover:-translate-y-1'
                : 'bg-slate-100 text-slate-400 cursor-not-allowed shadow-none'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Processing...
              </>
            ) : (
              <>
                Accept and Continue
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>

        <div className="bg-slate-50 px-8 py-4 text-center">
            <p className="text-[10px] text-slate-400 font-medium tracking-wider uppercase">
                Secure Professional Onboarding &bull; MedBrainix AI 2.0
            </p>
        </div>
      </div>
      
      <p className="mt-8 text-slate-400 text-sm font-medium flex items-center gap-2">
        <span className="w-2 h-2 bg-brand-500 rounded-full"></span>
        Protected by Medical-Grade Privacy Infrastructure
      </p>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f1f5f9;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #e2e8f0;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #cbd5e1;
        }
      `}</style>
    </div>
  );
};

export default ConsultationPage;

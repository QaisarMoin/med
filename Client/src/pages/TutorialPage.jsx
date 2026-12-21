import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Video, Check, Loader2, Play, SkipForward, Layout, Zap } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { Helmet } from 'react-helmet';

const TutorialPage = () => {
  const [loading, setLoading] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  // eslint-disable-next-line no-unused-vars
  const navigate = useNavigate();

  // Custom styles for animations
  const animationStyles = `
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes slideUp {
      from { transform: translateY(20px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    @keyframes zoomIn {
      from { transform: scale(0.95); opacity: 0; }
      to { transform: scale(1); opacity: 1; }
    }
    .animate-fadeIn { animation: fadeIn 0.7s ease-out forwards; }
    .animate-slideUp { animation: slideUp 0.7s ease-out forwards; }
    .animate-zoomIn { animation: zoomIn 0.5s ease-out forwards; }
  `;

  const handleStart = () => {
    setHasInteracted(true);
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      // eslint-disable-next-line no-unused-vars
      const response = await api.post('/auth/complete-tutorial');
      
      toast.success('Tutorial completed!');

      // Update local storage so we don't get bounced back by the stale cache
      const userStr = localStorage.getItem('user');
      if (userStr) {
        try {
          const userObj = JSON.parse(userStr);
          userObj.tutorial_completed = 1;
          localStorage.setItem('user', JSON.stringify(userObj));
        } catch (e) {
          console.error(e);
        }
      }

      // Small delay to let toast show, then force reload so useAuth fetches new profile
      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 1000);
      
    } catch (e) {
      console.error(e);
      toast.error('An error occurred while marking tutorial complete.');
      setLoading(false);
    }
  };

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      // eslint-disable-next-line no-unused-vars
      const response = await api.post('/auth/complete-tutorial');
      
      toast.success('Tutorial completed!');

      // Update local storage so we don't get bounced back by the stale cache
      const userStr = localStorage.getItem('user');
      if (userStr) {
        try {
          const userObj = JSON.parse(userStr);
          userObj.tutorial_completed = 1;
          localStorage.setItem('user', JSON.stringify(userObj));
        } catch (e) {
          console.error(e);
        }
      }

      // Small delay to let toast show, then force reload so useAuth fetches new profile
      setTimeout(() => {
        window.location.href = '/subscription';
      }, 1000);
      
    } catch (e) {
      console.error(e);
      toast.error('An error occurred while marking tutorial complete.');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-950 flex flex-col items-center justify-center p-4 md:p-8">
      <Helmet>
              <title>Clinic Dashboard - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      <style>{animationStyles}</style>
      <div className="max-w-4xl w-full bg-white dark:bg-gray-900 rounded-[2.5rem] shadow-2xl shadow-indigo-500/10 overflow-hidden border border-slate-100 dark:border-gray-800 animate-zoomIn">
        
        {/* Header Section */}
        <div className="bg-gradient-to-br from-indigo-600 to-violet-700 px-8 py-12 text-center relative overflow-hidden">
          {/* Decorative circles */}
          <div className="absolute -top-24 -left-24 w-64 h-64 bg-white/10 rounded-full blur-3xl"></div>
          <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-indigo-400/20 rounded-full blur-3xl"></div>
          
          <div className="relative z-10">
            <div className="bg-white/20 backdrop-blur-md p-4 rounded-2xl inline-block mb-6 shadow-xl border border-white/30 animate-slideUp">
              <Video className="w-12 h-12 text-white" />
            </div>
            <h1 className="text-3xl md:text-5xl font-black text-white mb-4 tracking-tight animate-slideUp" style={{ animationDelay: '0.1s' }}>
              Welcome to AI Doctor
            </h1>
            <p className="text-indigo-100 text-lg md:text-xl max-w-2xl mx-auto font-medium opacity-90 animate-slideUp" style={{ animationDelay: '0.2s' }}>
              Transform your clinic with our voice-powered management system. 
              Let's get you started with a quick tour.
            </p>
          </div>
        </div>

        <div className="p-6 md:p-10">
          {!hasInteracted ? (
            <div className="w-full aspect-video bg-slate-50 dark:bg-gray-800 rounded-3xl border-2 border-dashed border-slate-200 dark:border-gray-700 flex flex-col items-center justify-center p-8 text-center transition-all hover:border-indigo-300 group cursor-pointer animate-fadeIn" onClick={handleStart}>
              <div className="w-20 h-20 bg-indigo-600 rounded-full flex items-center justify-center mb-6 shadow-xl shadow-indigo-600/40 group-hover:scale-110 transition-transform">
                <Play className="w-8 h-8 text-white fill-current ml-1" />
              </div>
              <h3 className="text-2xl font-bold text-slate-800 dark:text-white mb-2">Ready to explore?</h3>
              <p className="text-slate-500 dark:text-gray-400 max-w-sm mb-8">
                Click to start the step-by-step video tutorial and learn how to navigate your new clinic workspace.
              </p>
              <button 
                onClick={handleStart}
                className="px-10 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-2xl transition-all shadow-lg shadow-indigo-600/30 hover:-translate-y-1 active:scale-95"
              >
                Start Tutorial
              </button>
            </div>
          ) : (
            <div className="space-y-8 animate-fadeIn">
              {/* Video Container */}
              <div className="relative group">
                <div className="absolute -inset-1 bg-gradient-to-r from-indigo-500 to-violet-600 rounded-[2rem] blur opacity-25 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
                <div className="relative w-full aspect-video bg-black rounded-[1.8rem] overflow-hidden shadow-2xl">
                  <iframe
                    className="w-full h-full"
                    src={`https://www.youtube.com/embed/ebL9i6AWGKA?si=mnQqvd-wskGEeJYD&autoplay=1&rel=0&showinfo=0&origin=${window.location.origin}&enablejsapi=1`}
                    title="YouTube video player"
                    frameBorder="0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                  ></iframe>
                </div>
              </div>

              {/* Tips & Guidance */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-6 bg-slate-50 dark:bg-gray-800/50 rounded-2xl border border-slate-100 dark:border-gray-800 flex items-start gap-4">
                  <div className="bg-indigo-100 dark:bg-indigo-900/30 p-3 rounded-xl">
                    <Layout className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800 dark:text-white mb-1">Efficient Dashboard</h4>
                    <p className="text-sm text-slate-600 dark:text-gray-400 leading-relaxed">
                      Our system is designed for speed. Learn how to navigate between patient records and consultation screens seamlessly.
                    </p>
                  </div>
                </div>
                <div className="p-6 bg-slate-50 dark:bg-gray-800/50 rounded-2xl border border-slate-100 dark:border-gray-800 flex items-start gap-4">
                   <div className="bg-violet-100 dark:bg-violet-900/30 p-3 rounded-xl">
                    <Check className="w-6 h-6 text-violet-600 dark:text-violet-400" />
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-800 dark:text-white mb-1">Smart Recording</h4>
                    <p className="text-sm text-slate-600 dark:text-gray-400 leading-relaxed">
                      Learn how to use audio recordings to automate patient records and prescription generation.
                    </p>
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4 pt-8 border-t border-slate-100 dark:border-gray-800">
                <button 
                  onClick={handleComplete}
                  disabled={loading}
                  className="group flex items-center gap-2 text-slate-500 dark:text-gray-400 font-semibold hover:text-slate-800 dark:hover:text-white transition-colors"
                >
                  <SkipForward className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                  Skip Tutorial
                </button>
                
                <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
                  <button 
                    onClick={handleSubscribe}
                    className="flex items-center justify-center gap-2 px-10 py-4 bg-white dark:bg-gray-800 border-2 border-indigo-100 dark:border-gray-700 text-indigo-600 dark:text-indigo-400 font-bold rounded-[1.2rem] transition-all shadow-lg hover:bg-slate-50 dark:hover:bg-gray-700 hover:-translate-y-1 active:scale-95"
                  >
                    <Zap className="w-6 h-6" />
                    Subscribe Plan
                  </button>
                    <button 
                    onClick={handleComplete}
                    disabled={loading}
                    className="flex items-center justify-center gap-2 px-10 py-4 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white font-bold rounded-[1.2rem] transition-all shadow-xl shadow-indigo-500/25 hover:-translate-y-1 active:scale-95 disabled:opacity-50 disabled:hover:translate-y-0"
                    >
                    {loading ? (
                        <>
                        <Loader2 className="w-6 h-6 animate-spin" />
                        Setting Up Workspace...
                        </>
                    ) : (
                        <>
                        <Check className="w-6 h-6" />
                        Mark as Completed
                        </>
                    )}
                    </button>
                </div>
              </div>
            </div>
          )}
        </div>

      </div>
      
      <p className="mt-8 text-slate-400 dark:text-gray-600 text-sm font-medium flex items-center gap-2">
        <span className="w-2 h-2 bg-indigo-500 rounded-full animate-pulse"></span>
        Secured by DoaGuru AI Doctor System
      </p>
    </div>
  );
};

export default TutorialPage;

import { useState, useEffect, useRef } from 'react';
import { Mail, Lock, Eye, EyeOff, Stethoscope, Star, CheckCircle2, ChevronRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import toast from 'react-hot-toast';
import { authAPI } from '../services/api';
import Loader from '../components/loader/Loader';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Navbar from '../landing-page/components/Navbar';
import {Helmet} from 'react-helmet';

export default function ClinicLogin() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formData, setFormData] = useState({
    userId: '',
    password: ''
  });

  const containerRef = useRef(null);
  const leftColRef = useRef(null);
  const rightColRef = useRef(null);

  const { login, handleOAuthCallback } = useAuth();
  const { isDark, setIsDark } = useTheme();

  useEffect(() => {
    let previousState = isDark;
    if (isDark) setIsDark(false);
    return () => {
      if (previousState) setIsDark(true);
    };
  }, [isDark, setIsDark]);

  useGSAP(() => {
    const tl = gsap.timeline();
    tl.fromTo(leftColRef.current, 
      { x: -50, opacity: 0 }, 
      { x: 0, opacity: 1, duration: 0.8, ease: 'power3.out', force3D: true }
    );
    tl.fromTo(rightColRef.current, 
      { x: 50, opacity: 0 }, 
      { x: 0, opacity: 1, duration: 0.8, ease: 'power3.out', force3D: true }, 
      "-=0.6"
    );
  }, { scope: containerRef, dependencies: [] });

  useEffect(() => {
    let active = true;
    (async () => {
      const authResult = await handleOAuthCallback();
      if (!active || !authResult) return;
      if (authResult.success) {
        toast.success(authResult.message);
      } else {
        toast.error(`[AUTH-OAUTH-FAIL] ${authResult.error}`);
      }
    })();
    return () => { active = false; };
  }, [handleOAuthCallback]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.userId || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }
    setLoading(true);
    try {
      const response = await authAPI.login({
        email: formData.userId,
        password: formData.password
      });
      if (response.success && response.data) {
        // Redirtect to clinic dashboard specifically
        login(response.data.token, response.data.user, '/clinic-dashboard');
        toast.success('Admin access granted! Redirecting...');
      } else {
        toast.error(response.message || 'Login failed.');
      }
    } catch (error) {
       console.error("Clinic Login error:", error);
       toast.error(error.response?.data?.message || 'Authentication error occurred');
    } finally {
      setLoading(false);
    }
  };

  // eslint-disable-next-line no-unused-vars
  const handleGmailLogin = () => {
    const authBase = import.meta.env.VITE_API_BASE_URL 
      ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
      : window.location.origin;
    window.location.href = `${authBase}/auth/google`;
  };

  return (
    <div ref={containerRef} className="h-screen bg-slate-50 dark:bg-gray-900 font-sans selection:bg-indigo-100 flex flex-col overflow-hidden">
      {loading && <Loader message={'Authenticating Admin...'} />}
       <Helmet>
              <title>Clinic Dashboard - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      <Navbar />
      
      <main className="flex-1 flex items-center justify-center p-6 sm:p-12 overflow-y-auto pt-24 no-scrollbar">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col lg:flex-row items-stretch gap-0 rounded-[3rem] overflow-hidden shadow-2xl bg-white dark:bg-gray-800 min-h-[600px] max-h-[90vh]">
            
            {/* Left Column - Indigo/Cyan Theme */}
            <div ref={leftColRef} className="lg:w-1/2 bg-[#0a051a] p-10 lg:p-16 flex flex-col justify-between relative overflow-hidden hidden lg:flex">
              <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-600/20 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
              <div className="absolute bottom-0 left-0 w-80 h-80 bg-cyan-600/10 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2"></div>
              
              <div className="relative z-10">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-400 text-xs font-bold uppercase tracking-wider mb-8">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Clinic Administrator Portal</span>
                </div>
                
                <h1 className="text-4xl lg:text-5xl font-black text-white tracking-tighter leading-[1.1] mb-8">
                  Manage your clinic <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-300 to-cyan-300">
                    with surgical precision
                  </span>
                </h1>

                <div className="space-y-6">
                  {[
                    { title: "Staff Supervision", desc: "Monitor efficiency across your medical team." },
                    { title: "Advanced Settings", desc: "Customize clinic procedures and digital intake." },
                    { title: "Revenue Insights", desc: "Track clinic performance and growth metrics." }
                  ].map((feat, i) => (
                    <div key={i} className="flex gap-4">
                      <div className="mt-1 flex-shrink-0">
                        <CheckCircle2 className="w-5 h-5 text-indigo-400" />
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white mb-0.5">{feat.title}</h4>
                        <p className="text-slate-400 text-xs leading-relaxed">{feat.desc}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="relative z-10 pt-6 border-t border-white/10">
                <div className="flex items-center gap-4 px-5 py-3 bg-white dark:bg-gray-800/5 rounded-2xl border border-white/5 backdrop-blur-sm">
                  <div className="bg-gradient-to-br from-indigo-500 to-cyan-500 p-2 rounded-xl">
                    <Stethoscope className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-white">MedBrainix. Clinic Admin</p>
                    <p className="text-[10px] text-slate-400">Secure administrative access</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column - Login Form */}
            <div ref={rightColRef} className="w-full lg:w-1/2 bg-white dark:bg-gray-800 p-10 lg:p-16 flex flex-col justify-center overflow-y-auto">
              <div className="max-w-md mx-auto w-full">
                <div className="mb-8">
                  <h2 className="text-3xl font-black text-slate-900 tracking-tighter mb-2">Clinic Access</h2>
                  <p className="text-sm text-slate-500">Authorized access for registered clinic owners.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Admin Email</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type="email" 
                        name="userId"
                        required
                        placeholder="admin@clinicname.com"
                        value={formData.userId}
                        onChange={handleChange}
                        className="w-full pl-12 pr-5 py-3.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none text-slate-900 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-1.5">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">Master Password</label>
                      {/* <a href="#" className="text-[10px] font-bold text-indigo-600 text-indigo-600 dark:text-indigo-400 hover:text-indigo-700">Forgot?</a> */}
                    </div>
                    <div className="relative">
                      <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type={showPassword ? 'text' : 'password'}
                        name="password"
                        required
                        placeholder="••••••••"
                        value={formData.password}
                        onChange={handleChange}
                        className="w-full pl-12 pr-12 py-3.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition-all outline-none text-slate-900 text-sm"
                      />
                      <button 
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <button 
                    type="submit"
                    className="w-full flex items-center justify-center space-x-2 px-8 py-4 bg-indigo-600 hover:bg-indigo-700 text-white font-black text-base rounded-2xl transition-all shadow-xl shadow-indigo-500/20 hover:shadow-indigo-500/40 hover:-translate-y-1 mt-6"
                  >
                    <span>Login to Registry</span>
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </form>

                <div className="flex items-center gap-4 my-8">
                  <div className="flex-1 h-px bg-slate-100"></div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">OR</span>
                  <div className="flex-1 h-px bg-slate-100"></div>
                </div>

                <div className="text-center">
                  <p className="text-sm text-slate-600">
                    Need to launch a new clinic?{' '}
                    <Link to="/clinic-signup" className="text-indigo-600 text-indigo-600 dark:text-indigo-400 hover:text-cyan-600 font-bold transition-all">
                      Register Here
                    </Link>
                  </p>
                </div>

                <p className="mt-10 text-center text-xs text-slate-500">
                  Secure administrator login portal. By continuing you agree to our <a href="#" className="underline">Terms</a>.
                </p>
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}


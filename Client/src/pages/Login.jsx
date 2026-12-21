import { useState, useEffect, useRef } from 'react';
import { Mail, Lock, Eye, EyeOff, Star, CheckCircle2, ChevronRight } from 'lucide-react';
import Logo from '../assets/Logo.png';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import toast from 'react-hot-toast';
import { authAPI } from '../services/api';
import Loader from '../components/loader/Loader';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Navbar from '../landing-page/components/Navbar';
import { Helmet } from 'react-helmet';

export default function DoctorLogin() {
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

    // Show flash message if redirected due to session expiration
    const flashMsg = sessionStorage.getItem('auth_flash_message');
    if (flashMsg) {
      toast.error(flashMsg, { id: 'auth-flash', duration: 5000 });
      sessionStorage.removeItem('auth_flash_message');
    }

    return () => {
      if (previousState) setIsDark(true);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
        login(response.data.token, response.data.user);
        toast.success('Login successful! Redirecting...');
      } else {
        toast.error(response.message || 'Login failed. Please try again.');
      }
    } catch (error) {
       console.error("Authentication Error:", error);
       toast.error(error.response?.data?.message || 'An error occurred during authentication');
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
    <div ref={containerRef} className="min-h-screen bg-slate-50 dark:bg-gray-900 font-sans selection:bg-brand-100 flex flex-col">
      <Helmet>
              <title>Clinic Login - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      {loading && <Loader message={'Authenticating...'} />}
      <Navbar />
      
      <main className="flex-1 flex items-center justify-center p-4 sm:p-12 pt-24 mt-4 md:mt-20">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col lg:flex-row items-stretch gap-0 rounded-[2rem] lg:rounded-[3rem] overflow-hidden shadow-2xl bg-white dark:bg-gray-800 lg:max-h-[85vh]">
            
            {/* Left Column - Indigo/Pink Theme */}
            <div ref={leftColRef} className="lg:w-1/2 bg-[#050b1a] p-10 lg:p-16 flex flex-col justify-between relative overflow-hidden hidden lg:flex">
              <div className="absolute top-0 right-0 w-80 h-80 bg-brand-500/20 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
              <div className="absolute bottom-0 left-0 w-80 h-80 bg-brand-600/10 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2"></div>
              
              <div className="relative z-10">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 text-xs font-bold uppercase tracking-wider mb-8">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Secure Medical Access</span>
                </div>
                
                <h1 className="text-4xl lg:text-5xl font-black text-white tracking-tighter leading-[1.1] mb-8">
                  Welcome back to <br />
                   <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 to-brand-300">
                    Modern Healthcare
                  </span>
                </h1>

                <div className="space-y-6">
                  {[
                    { title: "Secure Data Isolation", desc: "HIPAA-compliant infrastructure for patient privacy." },
                    { title: "Unified Dashboard", desc: "Integrated views for doctor, staff, and patients." },
                    { title: "AI-Powered Intake", desc: "Revolutionize diagnostics with voice-first assistants." }
                  ].map((feat, i) => (
                    <div key={i} className="flex gap-4">
                      <div className="mt-1 flex-shrink-0">
                        <CheckCircle2 className="w-5 h-5 text-brand-400" />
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
                  <div className="w-10 h-10 flex-shrink-0 flex items-center justify-center">
                    <img src={Logo} alt="Logo" className="w-16 h-16 object-contain scale-[1.3] transform-gpu origin-center" />
                  </div>
                  <div>
                    <p className="text-xs font-bold ">MedBrainix. Staff Login</p>
                    <p className="text-[10px] text-slate-400">Authorized personnel only</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column - Login Form */}
            <div ref={rightColRef} className="w-full lg:w-1/2 bg-white dark:bg-gray-800 p-8 lg:p-16 flex flex-col justify-center">
              <div className="max-w-md mx-auto w-full">
                <div className="mb-8">
                  <h2 className="text-3xl font-black text-slate-900 tracking-tighter mb-2">Staff Login</h2>
                  <p className="text-sm text-slate-500">Enter your credentials to access the clinic system.</p>
                </div>

                <form onSubmit={handleSubmit} className="space-y-10">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-3.5 uppercase tracking-wider">Email Address</label>
                    <div className="relative">
                      <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input 
                        type="email" 
                        name="userId"
                        required
                        placeholder="doctor@clinic.com"
                        value={formData.userId}
                        onChange={handleChange}
                        className="w-full pl-12 pr-5 py-3.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between items-center mb-3.5">
                      <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider">Password</label>
                      {/* <a href="#" className="text-[10px] font-bold text-brand-500 dark:text-brand-400 hover:text-brand-600">Forgot?</a> */}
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
                        className="w-full pl-12 pr-12 py-3.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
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
                    className="w-full flex items-center justify-center space-x-2 px-8 py-4 bg-brand-500 hover:bg-brand-600 text-white font-black text-base rounded-2xl transition-all shadow-xl shadow-brand-500/10 hover:shadow-brand-600/20 hover:-translate-y-1 mt-6"
                  >
                    <span>Login Support</span>
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </form>

                {/* <div className="flex items-center gap-4 my-8">
                  <div className="flex-1 h-px bg-slate-100"></div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">OR</span>
                  <div className="flex-1 h-px bg-slate-100"></div>
                </div> */}

                {/* <button
                  onClick={handleGmailLogin}
                  className="w-full flex items-center justify-center space-x-3 px-8 py-3.5 border-2 border-slate-100 rounded-2xl text-slate-600 font-bold text-sm hover:border-blue-100 hover:bg-blue-50 bg-blue-50 dark:bg-blue-900/20/30 transition-all"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24">
                    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"/>
                    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"/>
                  </svg>
                  <span>Continue with Gmail</span>
                </button> */}

                {/* <p className="mt-10 text-center text-xs text-slate-500">
                  Not at MedBrainix clinic? <Link to="/landing" className="text-brand-500 dark:text-brand-400 font-bold hover:underline">Get started for free</Link>
                </p> */}
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}


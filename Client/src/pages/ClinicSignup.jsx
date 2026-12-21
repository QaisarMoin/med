import { useState, useEffect, useRef } from 'react';
import { Mail, Lock, User, Eye, EyeOff, Stethoscope, Building, MapPin, Phone, Star, CheckCircle2, ChevronRight, CreditCard, ShieldCheck } from 'lucide-react';
import Logo from '../assets/Logo.png';
// eslint-disable-next-line no-unused-vars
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
import { trackEvent } from '../utils/tracker';
import { pushDataLayerEvent } from '../utils/consent.util';
import BotProtectionField from '../components/common/BotProtectionField';


export default function ClinicSignup() {
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [formStep, setFormStep] = useState(1); // 1 = Admin & Clinic Info, 2 = Plan & Card Details
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
    clinic_name: '',
    clinic_phone: '',
    clinic_address: '',
    // Subscriptions/Plan preference
    target_plan_type: 'single',
    target_billing_cycle: 'monthly',
    _hp: '',
    cf_turnstile_token: ''
  });

  const containerRef = useRef(null);
  const leftColRef = useRef(null);
  const rightColRef = useRef(null);

  const { isDark, setIsDark } = useTheme();

  useEffect(() => {
    let previousState = isDark;
    if (isDark) setIsDark(false);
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

  const handleChange = (e) => {
    let { name, value } = e.target;
    if (name === 'clinic_phone') {
      value = value.replace(/\D/g, '').slice(0, 10);
    }
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleNextStep = () => {
    if (!formData.email || !formData.password || !formData.name || !formData.confirmPassword || !formData.clinic_name || !formData.clinic_phone) {
      toast.error('Please fill in all required fields including phone number');
      return;
    }
    if (formData.clinic_phone.length !== 10) {
      toast.error('Phone number must be exactly 10 digits');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setFormStep(2);
    if (rightColRef.current) {
      rightColRef.current.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (formStep === 1) {
      handleNextStep();
      return;
    }
    if (!formData.email || !formData.password || !formData.name || !formData.confirmPassword || !formData.clinic_name || !formData.clinic_phone) {
      toast.error('Please fill in all required fields including phone number');
      return;
    }
    if (formData.clinic_phone.length !== 10) {
      toast.error('Phone number must be exactly 10 digits');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
        toast.error('Passwords do not match');
        return;
    }

    setLoading(true);
    try {
      const response = await authAPI.register({
        name: formData.name,
        email: formData.email,
        password: formData.password,
        clinic_name: formData.clinic_name,
        clinic_phone: formData.clinic_phone || '',
        clinic_address: formData.clinic_address || '',
        target_plan_type: formData.target_plan_type,
        target_billing_cycle: formData.target_billing_cycle,
        _hp: formData._hp,
        ...(formData.cf_turnstile_token ? { cf_turnstile_token: formData.cf_turnstile_token } : {})
      });

      if (response.success) {
        // GTM Event (consent-gated)
        pushDataLayerEvent({
          event: "registration_complete",
          method: "email",
          contact_method: "clinic_phone"
        });

        // Trigger Meta Conversion Tracking
        trackEvent({
          eventName: 'CompleteRegistration',
          user: { email: formData.email, name: formData.name, phone: formData.clinic_phone },
          customData: { clinic_name: formData.clinic_name, plan: formData.target_plan_type }
        });

        toast.success('Registration successful! Redirecting...');
        setTimeout(() => { window.location.href = '/login'; }, 2000);
      } else {
         toast.error(response.message || 'Registration failed.');
      }
    } catch (error) {
       console.error("Signup error:", error);
       toast.error(error.response?.data?.message || 'Error occurred during registration');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div ref={containerRef} className="min-h-screen bg-slate-50 dark:bg-gray-900 font-sans selection:bg-brand-100 flex flex-col">
      <Helmet>
              <title>Clinic Signup - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      {loading && <Loader message={'Designing your clinic...'} />}
      <Navbar />
      
      <main className="flex-1 flex items-center justify-center p-4 sm:p-12 pt-24 mt-4 lg:mt-20">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col lg:flex-row items-stretch gap-0 rounded-[2rem] lg:rounded-[3rem] overflow-hidden shadow-2xl bg-white dark:bg-gray-800 min-h-[600px] lg:max-h-[90vh]">
            
            {/* Left Column - Indigo/Pink High Tech Theme */}
            <div ref={leftColRef} className="lg:w-1/2 bg-[#020817] p-10 lg:p-16 flex flex-col justify-between relative overflow-hidden hidden lg:flex">
              <div className="absolute top-0 right-0 w-80 h-80 bg-brand-500/20 rounded-full blur-[100px] -translate-y-1/2 translate-x-1/2"></div>
              <div className="absolute bottom-0 left-0 w-80 h-80 bg-brand-600/10 rounded-full blur-[100px] translate-y-1/2 -translate-x-1/2"></div>
              
              <div className="relative z-10">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 text-xs font-bold uppercase tracking-wider mb-8">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Launch your Clinic Today</span>
                </div>
                
                <h1 className="text-4xl lg:text-5xl font-black text-white tracking-tighter leading-[1.1] mb-8">
                  Build your digital <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 to-brand-300">
                    medical empire
                  </span>
                </h1>

                <div className="space-y-6">
                  {[
                    { title: "Instant Boarding", desc: "Get your workspace ready in under 60 seconds." },
                    { title: "Team Management", desc: "Onboard doctors and staff with granular permissions." },
                    { title: "White-label Portal", desc: "Personalized waiting rooms for your patient base." }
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
                    <img src={Logo} alt="Logo" className="w-24 h-24 object-contain scale-[1.3] transform-gpu origin-center" />
                  </div>
                  <div>
                    <p className="text-xs font-bold "></p>
                    <p className="text-[15px] text-black">Over 25+ providers registered</p>
                  </div>
                </div>
              </div>
              {/* <div className="relative z-10 pt-6 border-t border-white/10">
                <div className="flex items-center gap-4 px-5 py-3 bg-white dark:bg-gray-800/5 rounded-2xl border border-white/5 backdrop-blur-sm">
                  <div className="bg-gradient-to-br from-brand-500 to-brand-500 p-2 rounded-xl">
                    <Stethoscope className="w-5 h-5 text-white" />
                  </div>
                  <div>
                    <p className="text-xs font-bold text-black"></p>
                    <p className="text-[10px] text-slate-400">Over 1k+ providers registered</p>
                  </div>
                </div>
              </div> */}
            </div>

            {/* Right Column - Registration Form (Scrollable) */}
            <div ref={rightColRef} className="w-full lg:w-1/2 bg-white dark:bg-gray-800 flex flex-col justify-center">
              <div className="p-8 lg:p-16">
                <div className="max-w-md mx-auto w-full">
                  <div className="mb-6">
                    <h2 className="text-3xl font-black text-slate-900 tracking-tighter mb-1">Create Clinic</h2>
                    <p className="text-xs text-slate-500">Register as an administrator to start managing.</p>
                  </div>

                  {/* Step Progress Bar */}
                  <div className="mb-6 flex items-center justify-between text-xs font-bold uppercase tracking-wider bg-slate-50 dark:bg-gray-900/50 px-4 py-2.5 rounded-xl border border-slate-100 dark:border-gray-800">
                    <span className={formStep === 1 ? 'text-brand-600 font-black' : 'text-slate-400'}>
                      1. Admin & Clinic
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-350" />
                    <span className={formStep === 2 ? 'text-brand-600 font-black' : 'text-slate-400'}>
                      2. Free Trial & Card
                    </span>
                  </div>

                  <form onSubmit={handleSubmit} className="space-y-6">
                    {formStep === 1 && (
                      <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                        {/* section: Admin info */}
                        <div className="space-y-4">
                          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50 dark:bg-gray-900 px-3 py-1.5 rounded-lg inline-block">Administrator Details</div>
                          
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Full Name</label>
                              <div className="relative">
                                <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                  type="text" 
                                  name="name"
                                  required
                                  placeholder="Dr. John"
                                  value={formData.name}
                                  onChange={handleChange}
                                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Email</label>
                              <div className="relative">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                  type="email" 
                                  name="email"
                                  required
                                  placeholder="admin@med.com"
                                  value={formData.email}
                                  onChange={handleChange}
                                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
                                />
                              </div>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Password</label>
                              <div className="relative">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                  type={showPassword ? 'text' : 'password'}
                                  name="password"
                                  required
                                  placeholder="••••••••"
                                  value={formData.password}
                                  onChange={handleChange}
                                  className="w-full pl-10 pr-10 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
                                />
                                <button 
                                  type="button" 
                                  onClick={() => setShowPassword(!showPassword)}
                                  className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                                >
                                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Confirm</label>
                              <div className="relative">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                  type="password" 
                                  name="confirmPassword"
                                  required
                                  placeholder="••••••••"
                                  value={formData.confirmPassword}
                                  onChange={handleChange}
                                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
                                />
                              </div>
                            </div>
                          </div>
                        </div>

                        {/* section: Clinic info */}
                        <div className="space-y-4">
                          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50 dark:bg-gray-900 px-3 py-1.5 rounded-lg inline-block">Clinic Configuration</div>
                          
                          <div>
                            <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Full Clinic Name</label>
                            <div className="relative">
                              <Building className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                              <input 
                                type="text" 
                                name="clinic_name"
                                required
                                placeholder="City Wellness Center"
                                value={formData.clinic_name}
                                onChange={handleChange}
                                className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none text-slate-900 text-sm"
                              />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Support Phone</label>
                              <div className="relative">
                                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                  type="tel" 
                                  name="clinic_phone"
                                  required
                                  maxLength={10}
                                  pattern="\d{10}"
                                  inputMode="numeric"
                                  placeholder="10-digit support number"
                                  value={formData.clinic_phone}
                                  onChange={handleChange}
                                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-slate-900 text-sm"
                                />
                              </div>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">Address</label>
                              <div className="relative">
                                <MapPin className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                <input 
                                  type="text" 
                                  name="clinic_address"
                                  placeholder="Location..."
                                  value={formData.clinic_address}
                                  onChange={handleChange}
                                  className="w-full pl-10 pr-4 py-2.5 bg-slate-50 dark:bg-gray-900 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all outline-none text-slate-900 text-sm"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}

                    {formStep === 2 && (
                      <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
                        {/* section: Plan and Payment details (Trial Verification) */}
                        <div className="space-y-4">
                          <div className="text-[10px] font-black text-slate-400 uppercase tracking-widest bg-slate-50 dark:bg-gray-900 px-3 py-1.5 rounded-lg inline-block">15-Day Free Trial Configuration</div>
                          
                          {/* Plan Selection Card Group */}
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Single Doctor plan card */}
                            <div 
                              onClick={() => setFormData(prev => ({ ...prev, target_plan_type: 'single' }))}
                              className={`p-4 rounded-2xl border-2 cursor-pointer transition-all duration-300 ${
                                formData.target_plan_type === 'single'
                                  ? 'border-brand-500 bg-brand-50/10 shadow-md shadow-brand-500/5'
                                  : 'border-slate-100 hover:border-slate-200 bg-white dark:bg-gray-800'
                              }`}
                            >
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-xs font-bold text-slate-900">Starter Plan</span>
                                <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                  formData.target_plan_type === 'single' ? 'border-brand-500' : 'border-slate-300'
                                }`}>
                                  {formData.target_plan_type === 'single' && <div className="w-2 h-2 rounded-full bg-brand-500" />}
                                </div>
                              </div>
                              <p className="text-[10px] text-slate-500 leading-tight">1 Active Doctor. Great for independent clinics.</p>
                              <p className="text-xs font-black text-brand-600 mt-2">
                                {formData.target_billing_cycle === 'yearly' ? 'INR 8,148 / year' : 'INR 799 / month'}
                              </p>
                            </div>

                            {/* Multi Doctor plan card */}
                            <div 
                              onClick={() => setFormData(prev => ({ ...prev, target_plan_type: 'multiple' }))}
                              className={`p-4 rounded-2xl border-2 cursor-pointer transition-all duration-300 ${
                                formData.target_plan_type === 'multiple'
                                  ? 'border-brand-500 bg-brand-50/10 shadow-md shadow-brand-500/5'
                                  : 'border-slate-100 hover:border-slate-200 bg-white dark:bg-gray-800'
                              }`}
                            >
                              <div className="flex justify-between items-center mb-1">
                                <span className="text-xs font-bold text-slate-900">Pro Plan</span>
                                <div className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                                  formData.target_plan_type === 'multiple' ? 'border-brand-500' : 'border-slate-300'
                                }`}>
                                  {formData.target_plan_type === 'multiple' && <div className="w-2 h-2 rounded-full bg-brand-500" />}
                                </div>
                              </div>
                              <p className="text-[10px] text-slate-500 leading-tight">Multiple Doctors & Receptionists supported.</p>
                              <p className="text-xs font-black text-brand-600 mt-2">
                                {formData.target_billing_cycle === 'yearly' ? 'INR 16,308 / year' : 'INR 1,599 / month'}
                              </p>
                            </div>
                          </div>

                          {/* Billing Cycle selector pills */}
                          <div className="flex bg-slate-50 dark:bg-gray-900 p-1 rounded-xl">
                            <button
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, target_billing_cycle: 'monthly' }))}
                              className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all ${
                                formData.target_billing_cycle === 'monthly'
                                  ? 'bg-white text-brand-500 shadow-sm'
                                  : 'text-slate-550 dark:text-slate-400 hover:text-slate-700'
                              }`}
                            >
                              Monthly Billing
                            </button>
                            <button
                              type="button"
                              onClick={() => setFormData(prev => ({ ...prev, target_billing_cycle: 'yearly' }))}
                              className={`flex-1 py-1.5 text-[10px] font-bold rounded-lg transition-all flex items-center justify-center space-x-1 ${
                                formData.target_billing_cycle === 'yearly'
                                  ? 'bg-white text-brand-500 shadow-sm'
                                  : 'text-slate-550 dark:text-slate-400 hover:text-slate-700'
                              }`}
                            >
                              <span>Yearly Billing</span>
                              <span className="text-[9px] bg-emerald-500 text-white px-1 py-0.5 rounded font-black scale-90">Save 15%</span>
                            </button>
                          </div>
                        </div>

                        {/* Trial Info Notice (No card stored upfront) */}
                        <div className="bg-[#f8fafc] dark:bg-gray-900/40 border border-slate-100 dark:border-gray-800 p-4 rounded-2xl">
                          <div className="flex items-start space-x-2 bg-brand-50/50 p-3 rounded-xl border border-brand-100/50">
                            <ShieldCheck className="w-4 h-4 text-brand-500 mt-0.5 flex-shrink-0" />
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-normal">
                              <span className="font-bold text-slate-900 dark:text-white">14-Day Free Trial:</span> Start immediately with no credit card required. You can upgrade or pay via Razorpay Checkout anytime inside your dashboard.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {formStep === 1 ? (
                      <button 
                        type="submit"
                        className="w-full flex items-center justify-center space-x-2 px-8 py-4 bg-brand-500 hover:bg-brand-600 text-white font-black text-base rounded-2xl transition-all shadow-xl shadow-brand-500/10 hover:shadow-brand-600/20 hover:-translate-y-1 mt-4"
                      >
                        <span>Next: Set Up Free Trial</span>
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    ) : (
                      <>
                        <BotProtectionField
                          honeypotValue={formData._hp}
                          onHoneypotChange={(val) => setFormData((prev) => ({ ...prev, _hp: val }))}
                          onTokenChange={(token) => setFormData((prev) => ({ ...prev, cf_turnstile_token: token }))}
                        />

                        <div className="flex gap-4 mt-4 animate-in fade-in">
                          <button
                            type="button"
                            onClick={() => setFormStep(1)}
                            className="flex-1 py-4 bg-slate-100 dark:bg-gray-700 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold rounded-2xl text-base transition-all"
                          >
                            Back
                          </button>
                          <button 
                            type="submit"
                            className="flex-[2] flex items-center justify-center space-x-2 px-8 py-4 bg-brand-500 hover:bg-brand-600 text-white font-black text-base rounded-2xl transition-all shadow-xl shadow-brand-500/10 hover:shadow-brand-600/20 hover:-translate-y-1"
                          >
                            <span>Create My Medical Workspace</span>
                            <ChevronRight className="w-5 h-5" />
                          </button>
                        </div>
                      </>
                    )}
                  </form>

                  <div className="text-center mt-8">
                    <p className="text-sm text-slate-600">
                      Already using MedBrainix?{' '}
                      <Link to="/login" className="text-brand-500 dark:text-brand-400 font-bold hover:underline transition-all">
                        Sign In Here
                      </Link>
                    </p>
                  </div>

                  <p className="mt-8 text-center text-[10px] text-slate-400 leading-relaxed">
                    By launching a clinic, you agree to our <a href="#" className="underline">Digital Service Agreement</a> and <a href="#" className="underline">Patient Security Protocol</a>.
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </main>
    </div>
  );
}


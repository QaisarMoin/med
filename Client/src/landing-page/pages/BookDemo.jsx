import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronRight, CheckCircle2, Star } from 'lucide-react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import Navbar from '../components/Navbar';
import { Helmet } from 'react-helmet';
import { trackEvent } from '../../utils/tracker';
import { pushDataLayerEvent } from '../../utils/consent.util';
import BotProtectionField from '../../components/common/BotProtectionField';

const BookDemo = () => {
  const navigate = useNavigate();
  const containerRef = useRef(null);
  const leftColRef = useRef(null);
  const rightColRef = useRef(null);

  const [formData, setFormData] = useState({
    fullName: '',
    email: '',
    company: '',
    companySize: '1-10',
    _hp: '',
    cf_turnstile_token: ''
  });

  const [showSuccessModal, setShowSuccessModal] = useState(false);

  const [status, setStatus] = useState({
    submitting: false,
    submitted: false,
    error: null
  });

  useGSAP(() => {
    const tl = gsap.timeline();

    tl.fromTo(leftColRef.current,
      { x: -50, opacity: 0 },
      { x: 0, opacity: 1, duration: 1, ease: 'power3.out' }
    );

    tl.fromTo(rightColRef.current,
      { x: 50, opacity: 0 },
      { x: 0, opacity: 1, duration: 1, ease: 'power3.out' },
      "-=0.7"
    );
  }, { scope: containerRef });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setStatus({ submitting: true, submitted: false, error: null });

    try {
      const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://medbrainix.com/api';
      const response = await fetch(`${BASE_URL}/demo/book`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(formData),
      });

      const data = await response.json();

      if (response.ok) {
        // GTM Event (consent-gated, no raw PII)
        pushDataLayerEvent({
          event: "demo_requested",
          method: "form",
          delivery_method: "email"
        });

        // Trigger Meta Conversion Tracking
        trackEvent({
          eventName: 'Lead',
          user: { email: formData.email, name: formData.fullName, phone: formData.phone },
          customData: { clinic_name: formData.company, team_size: formData.companySize }
        });

        setStatus({ submitting: false, submitted: true, error: null });
        setShowSuccessModal(true);
      } else {
        setStatus({ submitting: false, submitted: false, error: data.message || 'Something went wrong.' });
      }
    } catch (err) {
      console.error('Submission error:', err);
      setStatus({ submitting: false, submitted: false, error: 'Failed to connect to the server.' });
    }
  };

  return (
    <div ref={containerRef} className="h-screen bg-slate-50 font-sans selection:bg-brand-100 flex flex-col overflow-hidden mt-10">
      <Helmet>
              <title>Book a Free Demo – MedBrainix AI Clinic Software</title>
              <meta name="description" content="See MedBrainix in action. Book a free demo and discover how voice-powered AI can simplify prescriptions, EMR & clinic management for your practice." />
              <link rel="canonical" href="https://medbrainix.com/book-demo" />
            </Helmet>
      <Navbar />

      <main className="flex-1 flex items-center justify-center p-6 sm:p-12 overflow-y-auto pt-24 no-scrollbar">
        <div className="max-w-7xl mx-auto w-full">
          <div className="flex flex-col lg:flex-row items-stretch gap-0 rounded-[3rem] overflow-hidden shadow-[0_20px_60px_rgba(65,182,176,0.25)] bg-white min-h-[600px] max-h-[90vh]">

            {/* Left Column - Information Box */}
            <div ref={leftColRef} className="lg:w-1/2 bg-[#0a1a14] p-10 lg:p-16 flex flex-col justify-between relative overflow-hidden hidden lg:flex">
              {/* Decorative Background Elements */}
              <div className="absolute top-0 right-0 w-64 h-64 bg-brand-500/10 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>

              <div className="relative z-10">
                <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-brand-500/10 border border-brand-500/20 text-brand-400 text-xs font-bold uppercase tracking-wider mb-6">
                  <Star className="w-3 h-3 fill-current" />
                  <span>Trusted by 500+ Clinics</span>
                </div>

                <h1 className="text-3xl lg:text-5xl font-black text-white tracking-tighter leading-[1.1] mb-8">
                  Modern healthcare <br />
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-300 to-brand-300">
                    management that scales
                  </span>
                </h1>

                <div className="space-y-6">
                  {[
                    { title: "20% more efficiency", desc: "Our AI-powered insights help clinics save hours weekly." },
                    { title: "AI Voice Assistant", desc: "Revolutionary receptionist & doctor assistants via voice." },
                    { title: "Patient Tracking", desc: "Seamless onboarding with waiting room tracking." }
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
                <div className="flex items-center gap-4 px-5 py-3 bg-white/5 rounded-xl border border-white/5">
                  <div className="w-10 h-10 rounded-full overflow-hidden border-2 border-brand-400/50 flex-shrink-0">
                    <img src="/check150.jpeg" alt="Sales Representative" />
                  </div>
                  <div>
                    <p className="text-xs font-medium text-white">"We're here to help you modernize."</p>
                    <p className="text-[10px] text-brand-400">Alison M. — Head of Operations</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column - Booking Form */}
            <div ref={rightColRef} className="w-full lg:w-1/2 bg-white p-10 lg:p-16 flex flex-col justify-center overflow-y-auto">
              <div className="max-w-md mx-auto w-full">
                <h2 className="text-2xl lg:text-3xl font-black text-brand-950 tracking-tighter mb-1">Tell us about your clinic</h2>
                <p className="text-sm text-slate-500 mb-8">We'll get back to you within 2 business hours.</p>

                <form onSubmit={handleSubmit} className="space-y-4 lg:space-y-5">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">First and Last Name</label>
                        <input
                          type="text"
                          required
                          value={formData.fullName}
                          placeholder="Dr. John Doe"
                          className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-brand-950 text-sm"
                          onChange={(e) => setFormData({...formData, fullName: e.target.value})}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Work Email</label>
                        <input
                          type="email"
                          required
                          value={formData.email}
                          placeholder="john@clinicname.com"
                          className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-brand-950 text-sm"
                          onChange={(e) => setFormData({...formData, email: e.target.value})}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Clinic Name</label>
                        <input
                          type="text"
                          required
                          value={formData.company}
                          placeholder="City Wellness Center"
                          className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-brand-950 text-sm"
                          onChange={(e) => setFormData({...formData, company: e.target.value})}
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1.5 uppercase tracking-wider">Team Size</label>
                        <div className="relative">
                          <select
                            value={formData.companySize}
                            className="w-full px-5 py-3.5 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all outline-none text-brand-950 appearance-none text-sm"
                            onChange={(e) => setFormData({...formData, companySize: e.target.value})}
                          >
                            <option value="1-10">1-10 Employees</option>
                            <option value="11-50">11-50 Employees</option>
                            <option value="51-200">51-200 Employees</option>
                            <option value="201+">201+ Employees</option>
                          </select>
                          <div className="absolute right-5 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400">
                            <ChevronRight className="w-4 h-4 rotate-90" />
                          </div>
                        </div>
                      </div>

                      <BotProtectionField
                        honeypotValue={formData._hp}
                        onHoneypotChange={(val) => setFormData((prev) => ({ ...prev, _hp: val }))}
                        onTokenChange={(token) => setFormData((prev) => ({ ...prev, cf_turnstile_token: token }))}
                      />

                      {status.error && (
                        <p className="text-xs font-bold text-red-500">{status.error}</p>
                      )}

                      <button
                        type="submit"
                        disabled={status.submitting}
                        className={`w-full group relative flex items-center justify-center space-x-3 px-8 py-4 bg-brand-500 hover:bg-brand-700 text-white font-black text-base rounded-2xl transition-all shadow-xl shadow-[#41b6b0]/30 hover:shadow-[#41b6b0]/50 hover:-translate-y-1 ${status.submitting ? 'opacity-70 cursor-not-allowed' : ''}`}
                      >
                        <span>{status.submitting ? 'Scheduling...' : 'Schedule my Demo'}</span>
                        {!status.submitting && <ChevronRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />}
                      </button>
                </form>

                <p className="mt-6 text-center text-[10px] text-slate-400 leading-relaxed">
                  By clicking "Schedule my Demo", you agree to our <a href="#" className="underline">Terms of Service</a> and <a href="#" className="underline">Privacy Policy</a>.
                </p>
              </div>
            </div>

          </div>
        </div>
      </main>

      {/* Success Modal Popup */}
      {showSuccessModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
          <div className="relative w-full max-w-md bg-white rounded-3xl p-8 shadow-2xl border border-slate-100 text-center transform transition-all animate-in zoom-in-95 duration-300">
            
            {/* Success Badge Icon */}
            <div className="w-16 h-16 mx-auto mb-5 rounded-full bg-emerald-100 border-4 border-emerald-50 text-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-500/20">
              <CheckCircle2 className="w-8 h-8 text-emerald-600" />
            </div>

            <h3 className="text-2xl font-black text-slate-900 mb-2 tracking-tight">
              Thank You for Booking! 🎉
            </h3>

            <p className="text-sm text-slate-600 mb-6 leading-relaxed">
              Your demo request has been successfully submitted! A confirmation email has been sent to <span className="font-bold text-slate-900 underline decoration-brand-500">{formData.email}</span>. Our team will contact you shortly.
            </p>

            {/* Summary Box */}
            <div className="bg-slate-50 rounded-2xl p-4 mb-6 text-left border border-slate-100 space-y-2 text-xs text-slate-600">
              <div className="flex justify-between items-center">
                <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">Name</span>
                <span className="font-bold text-slate-800">{formData.fullName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">Clinic / Company</span>
                <span className="font-bold text-slate-800">{formData.company}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-semibold text-slate-400 uppercase tracking-wider text-[10px]">Team Size</span>
                <span className="font-bold text-slate-800">{formData.companySize}</span>
              </div>
            </div>

            {/* Action Button */}
            <button
              onClick={() => {
                setShowSuccessModal(false);
                navigate('/thank-you');
              }}
              className="w-full py-3.5 px-6 bg-brand-500 hover:bg-brand-700 text-white font-black text-sm rounded-xl transition-all shadow-lg shadow-[#41b6b0]/30 hover:shadow-[#41b6b0]/50 hover:-translate-y-0.5"
            >
              Awesome, Got It!
            </button>

          </div>
        </div>
      )}
    </div>
  );
};

export default BookDemo;

import React, { useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Check, User, Mail, Building2, MessageSquare, Send, Sparkles } from 'lucide-react';

const pricingPlans = [
  // {
  //   name: "Basic",
  //   price: "19",
  //   annualPrice: "15",
  //   description: "Perfect for solo practitioners starting out.",
  //   features: ["Up to 100 patients/month", "Basic appointment scheduling", "Standard email support", "HIPAA compliant storage"],
  //   highlighted: false
  // },
  {
    name: "Single Doctor",
    price: "799",
    annualPrice: "679",
    description: "Your complete AI-powered clinic assistant — all in one place.",
    mrpm: "1199",
    mrpa: "1019",
    features: ["Unlimited patient management",

      "Create prescriptions instantly with an AI voice assistant, no typing or writing needed",

      "Patients can view real-time waiting status & queue updates",

      "24/7 priority support access",
      "Receptionists can register and manage patients using voice commands",
      "Automated alerts via WhatsApp & Email",
      //  "Seamless billing & payment integrations",
      "Receptionists can register patients using voice across all doctors",

      "Advanced performance & patient analytics",


      "Enterprise-grade support"
    ],
    highlighted: true
  },
  {
    name: "Multiple Doctor",
    price: `1599`,
    annualPrice: "1359",
    description: "Designed for growing clinics that need scale, control, and collaboration.",
    mrpm: "4999",
    mrpa: "4099",
    singleD: "+ ₹499 per extra doctor",
    singleDA: "+ ₹424 per extra doctor",
    features: ["Everything in Single Doctor plan", "Up to 3 Doctors included", "Dedicated Admin Panel",
      "Centralized dashboard to manage all doctors, staff, and receptionists",
      "Monitor live queues and patient flow for every doctor in real-time",
      "Add, manage, or remove doctors and staff with full control",
      "Dedicated, personalized dashboards for every doctor built for focus and efficiency."
      //  "Fully white-labeled patient portal",
      // "Flexible on-premise & cloud deployment", 
      // "Enterprise-grade support"
    ],
    highlighted: false
  }
];

const Pricing = () => {
  const [billingCycle, setBillingCycle] = useState('monthly'); // 'monthly', 'annually', 'enterprise'
  const isAnnual = billingCycle === 'annually';
  const isEnterprise = billingCycle === 'enterprise';
  const sectionRef = useRef(null);
  const proCardRef = useRef(null);

  useGSAP(() => {
    const cards = gsap.utils.toArray('.pricing-card');

    gsap.fromTo(cards,
      { y: 60, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        stagger: 0.15,
        duration: 0.8,
        ease: "power3.out",
        scrollTrigger: {
          trigger: sectionRef.current,
          start: "top 80%",
          toggleActions: "play none none reverse"
        }
      }
    );
  }, { scope: sectionRef, dependencies: [] });

  return (
    <section ref={ sectionRef } id="pricing" className="py-24 bg-slate-50 relative overflow-hidden">

      {/* Background decorations */ }
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full max-w-3xl h-1/2 bg-brand-500/10 blur-[120px] rounded-full pointer-events-none"></div>

      <div className="max-w-7xl mx-auto px-6 lg:px-8 relative z-10">

        <div className="text-center mb-16">
          <h2 className="text-4xl md:text-5xl font-black tracking-tighter text-brand-950 mb-6">
            AI Clinic Management Software Pricing ,Plans for Every Clinic in India
          </h2>
          <p className="text-lg text-brand-800 max-w-2xl mx-auto mb-10">
            Affordable medical practice management software in India. Choose the clinic automation software for doctors that fits your practice's needs.
          </p>

          {/* Toggle */ }
          <div className="inline-flex items-center p-1 bg-slate-200/50 rounded-full border border-slate-200 relative w-full max-w-[400px]">
            <button
              onClick={ () => setBillingCycle('monthly') }
              className={ `flex-1 px-4 py-2.5 rounded-full text-sm font-semibold transition-all duration-300 relative z-10 ${billingCycle === 'monthly' ? 'text-brand-950' : 'text-slate-500 hover:text-slate-700'}` }
            >
              Monthly
            </button>
            <button
              onClick={ () => setBillingCycle('annually') }
              className={ `flex-1 px-4 py-2.5 rounded-full text-sm font-semibold transition-all duration-300 relative z-10 ${billingCycle === 'annually' ? 'text-brand-950' : 'text-slate-500 hover:text-slate-700'}` }
            >
              Annually
            </button>
            <button
              onClick={ () => setBillingCycle('enterprise') }
              className={ `flex-1 px-4 py-2.5 rounded-full text-sm font-semibold transition-all duration-300 relative z-10 ${billingCycle === 'enterprise' ? 'text-brand-950' : 'text-slate-500 hover:text-slate-700'}` }
            >
              Enterprise
            </button>

            {/* Animated Slider Background */ }
            <div
              className="absolute h-[85%] top-[7.5%] bg-white rounded-full shadow-sm transition-all duration-300 ease-out z-0 border border-slate-100"
              style={ {
                width: 'calc(33.33% - 6px)',
                left: billingCycle === 'monthly' ? '3px' : billingCycle === 'annually' ? 'calc(33.33% + 3px)' : 'calc(66.66% + 3px)'
              } }
            />
          </div>
        </div>

        { isEnterprise ? (
          <div className="max-w-4xl mx-auto pricing-card">
            <div className="bg-white rounded-[2.5rem] p-10 md:p-16 shadow-[0_20px_50px_rgba(65,182,176,0.15)] border border-slate-100 relative overflow-hidden group">
              <div className="absolute top-0 right-0 w-64 h-64 bg-brand-500/5 rounded-full blur-3xl -mt-8 -mr-8 transition-colors group-hover:bg-brand-500/10"></div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 relative z-10">
                <div>
                  <h3 className="text-3xl font-black text-brand-950 mb-6 tracking-tight">Enterprise Solutions</h3>
                  <p className="text-brand-800 mb-8 leading-relaxed">
                    Custom deployment, dedicated servers, and priority 24/7 support. Perfect for multi-branch hospital chains and medical institutions.
                  </p>

                  <ul className="space-y-4">
                    { [
                      "Build any feature you need with our flexible, no-limit system tailored to your clinic",
                      "Use an AI assistant trained to match your clinic’s workflow and preferences",
                      "Request new features anytime and get them delivered quickly without long wait times",
                      "Automate your entire clinic workflow from patient entry to billing and follow-ups",
                      "Get actionable insights that help you grow, optimize, and increase revenue",
                      "Connect seamlessly with any software, lab, pharmacy, or third-party system you use",
                      "Experience high-speed performance with a stable, reliable, and downtime-free system",
                      "Work with a dedicated expert who understands and manages your clinic needs",
                      "Manage unlimited branches and doctors from a single, centralized dashboard",
                    ].map((feature, i) => (
                      <li key={ i } className="flex items-center gap-3">
                        <div className="p-1 rounded-full bg-brand-50">
                          <Check className="w-3.5 h-3.5 text-brand-500" />
                        </div>
                        <span className="text-sm font-medium text-slate-700">{ feature }</span>
                      </li>
                    )) }
                  </ul>
                </div>

                <form
                  className="bg-slate-50/50 p-8 rounded-[2rem] border border-slate-100 shadow-inner relative group/form"
                  onSubmit={ async (e) => {
                    e.preventDefault();
                    const target = e.target;
                    const fullName = target[0].value;
                    const email = target[1].value;
                    const company = target[2].value;
                    const message = target[3].value;

                    if (!fullName || !email || !company) return;

                    const btn = target.querySelector('button');
                    const originalText = btn.innerHTML;
                    btn.disabled = true;
                    btn.innerHTML = '<span class="flex items-center gap-2 justify-center"><svg class="animate-spin h-4 w-4 text-white" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path></svg> Sending...</span>';

                    try {
                      const BASE_URL = import.meta.env.VITE_API_BASE_URL || "https://medbrainix.com/api";
                      const response = await fetch(`${BASE_URL}/demo/book`, {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ fullName, email, company, message })
                      });

                      const data = await response.json();
                      if (response.ok) {
                        target.innerHTML = `
                          <div class="text-center py-12 px-6">
                            <div class="w-20 h-20 bg-brand-50 rounded-full flex items-center justify-center mx-auto mb-8 shadow-xl shadow-brand-500/10">
                              <svg class="w-10 h-10 text-brand-500" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5" d="M5 13l4 4L19 7"></path></svg>
                            </div>
                            <h4 class="text-2xl font-black text-brand-950 mb-3">Request Received!</h4>
                            <p class="text-brand-800 font-medium mb-8">Our enterprise team will reach out within 2 business hours to schedule your personalized demo.</p>
                            <div class="inline-flex items-center gap-2 text-brand-500 font-bold text-sm bg-brand-50 px-4 py-2 rounded-full">
                              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 10V3L4 14h7v7l9-11h-7z"></path></svg>
                              Priority Leads
                            </div>
                          </div>
                        `;
                      } else {
                        alert(data.message || 'Submission failed. Please try again.');
                        btn.disabled = false;
                        btn.innerHTML = originalText;
                      }
                    } catch (err) {
                      console.error('Submission error:', err);
                      alert('Failed to connect to the server.');
                      btn.disabled = false;
                      btn.innerHTML = originalText;
                    }
                  } }
                >
                  <div className="space-y-6">

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Full Name</label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-brand-500 transition-colors">
                          <User className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          required
                          placeholder="Dr. John Doe"
                          className="w-full pl-11 pr-5 py-4 rounded-2xl bg-white border border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-sm font-semibold text-brand-950 placeholder:text-slate-300 shadow-sm"
                        />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Work Email</label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-brand-500 transition-colors">
                          <Mail className="w-4 h-4" />
                        </div>
                        <input
                          type="email"
                          required
                          placeholder="john@clinic.com"
                          className="w-full pl-11 pr-5 py-4 rounded-2xl bg-white border border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-sm font-semibold text-brand-950 placeholder:text-slate-300 shadow-sm"
                        />
                      </div>

                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Clinic/Hospital Name</label>
                      <div className="relative group">
                        <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none text-slate-400 group-focus-within:text-brand-500 transition-colors">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <input
                          type="text"
                          required
                          placeholder="Global Healthcare Institute"
                          className="w-full pl-11 pr-5 py-4 rounded-2xl bg-white border border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-sm font-semibold text-brand-950 placeholder:text-slate-300 shadow-sm"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em] ml-1">Custom Requirements</label>
                      <div className="relative group">
                        <div className="absolute top-4 left-0 pl-4 flex items-start pointer-events-none text-slate-400 group-focus-within:text-brand-500 transition-colors">
                          <MessageSquare className="w-4 h-4" />
                        </div>
                        <textarea
                          rows="3"
                          placeholder="Tell us about your specific needs..."
                          className="w-full pl-11 pr-5 py-4 rounded-2xl bg-white border border-slate-200 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 transition-all outline-none text-sm font-semibold text-brand-950 placeholder:text-slate-300 shadow-sm resize-none"
                        ></textarea>
                      </div>
                    </div>
                  </div>

                  <button className="w-full py-5 rounded-2xl bg-gradient-to-r from-brand-500 to-brand-500 text-white font-black text-sm shadow-xl shadow-[#41b6b0]/20 hover:shadow-[#41b6b0]/40 hover:-translate-y-0.5 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-3 mt-5">
                    <Send className="w-4 h-4" />
                    Request Priority Access
                  </button>
                  <p className="text-[10px] text-center text-slate-400 font-medium">
                    <Sparkles className="w-3 h-3 inline-block mr-1 text-yellow-400" />
                    Enterprise team typically responds within 4 business hours.
                  </p>
                </form>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-stretch max-w-4xl mx-auto">
            { pricingPlans.map((plan, idx) => (
              <div
                key={ idx }
                ref={ plan.highlighted ? proCardRef : null }
                className={ `pricing-card premium-card rounded-[2.5rem] p-10 flex flex-col relative transition-all duration-500 ${plan.highlighted
                  ? 'bg-brand-500 text-white scale-105 z-10 border-brand-400 shadow-2xl shadow-[#41b6b0]/40'
                  : 'bg-white text-brand-950 border-slate-100 shadow-xl'
                  }` }
              >
                { plan.highlighted && (
                  <div className="relative top-0 left-1/2 -translate-x-1/2 -translate-y-1/2 px-6 py-2 text-[10px] font-black uppercase tracking-[0.25em] text-white bg-brand-500 rounded-full shadow-[0_4px_20px_rgba(65,182,176,0.4)] border border-brand-300 z-20 whitespace-nowrap  text-center">
                    Most Popular
                  </div>
                ) }

                <div className="mb-8">
                  <h3 className={ `text-2xl font-bold mb-2 ${plan.highlighted ? 'text-white' : 'text-brand-950'}` }>
                    { plan.name }
                  </h3>
                  <p className={ `text-sm ${plan.highlighted ? 'text-brand-100' : 'text-slate-500'}` }>
                    { plan.description }
                  </p>
                </div>

                <span className={ `line-through text-2xl font-black  ${plan.highlighted ? 'text-slate-800' : 'text-orange-500'
                  }` }>
                  { !isAnnual ? plan.mrpm : "" }
                  { isAnnual ? plan.mrpa : "" }
                </span>

                <div className="mb-8">
                  <div className="flex items-center gap-3">
                    <span className={ `text-6xl font-black tracking-tighter` }>
                      ₹{ isAnnual ? plan.annualPrice : plan.price }
                    </span>
                    { isAnnual && (
                      <span className="text-[15px] font-bold text-brand-500 bg-brand-50 border border-brand-100 px-2 py-1 rounded-lg animate-bounce">
                        15% OFF
                      </span>
                    ) }
                  </div>
                  <span className="text-2xl font-black tracking-tighter">
                    { plan.singleD && !isAnnual ? `${plan.singleD} (Excl. GST)` : '' }
                    { plan.singleD && isAnnual ? `${plan.singleDA} (Excl. GST)` : '' }
                  </span>

                  <span className={ `text-lg font-medium ${plan.highlighted ? 'text-brand-200' : 'text-slate-500'}` }>
                    /mo (Excl. GST)
                  </span>
                </div>

                <div className="h-px w-full bg-slate-100/10 mb-8"></div>

                <ul className="space-y-4 mb-10 flex-grow">
                  { plan.features.map((feature, i) => (
                    <li key={ i } className="flex items-start">
                      <div className={ `mt-0.5 p-0.5 rounded-full ${plan.highlighted ? 'bg-brand-500/30' : 'bg-brand-50'}` }>
                        <Check className={ `w-3.5 h-3.5 shrink-0 ${plan.highlighted ? 'text-white' : 'text-brand-500'}` } />
                      </div>
                      <span className={ `ml-3 text-sm ${plan.highlighted ? 'text-brand-50' : 'text-brand-800'}` }>
                        { feature }
                      </span>
                    </li>
                  )) }
                </ul>

                <Link
                  to="/clinic-signup"
                  onClick={ () => window.scrollTo(0, 0) }
                  className={ `w-full py-4 rounded-2xl text-center text-sm font-bold transition-all duration-300 transform hover:scale-[1.02] active:scale-[0.98] ${plan.highlighted
                    ? 'bg-white text-brand-500 shadow-xl shadow-brand-900/20 hover:bg-slate-50'
                    : 'bg-slate-900 text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800'
                    }` }>
                  Get Started
                </Link>
              </div>
            )) }
          </div>
        ) }
      </div>
    </section>
  );
};

export default Pricing;

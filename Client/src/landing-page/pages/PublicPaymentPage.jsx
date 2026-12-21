import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { 
  ShieldCheck, 
  ChevronLeft, 
  CreditCard, 
  CheckCircle2, 
  Loader2, 
  Zap, 
  Lock,
  ArrowRight,
  Info
} from 'lucide-react';
import gsap from 'gsap';
import { trackEvent } from '../../utils/tracker';


const PLANS = {
  single: {
    name: "Single Doctor",
    monthly: 799,
    annually: 8148, // 15% discount on 799/mo is handled via the annual flag in UI usually, but here fixed values serve best.
    id: "single"
  },
  multi: {
    name: "Multiple Doctor",
    monthly: 1599,
    annually: 16308,
    id: "multi"
  }
};

const PaymentPage = () => {
  const [searchParams] = useSearchParams();
  const [loading, setLoading] = useState(false);
  const [paymentStep, setPaymentStep] = useState('summary'); // 'summary' | 'processing' | 'success'
  
  const planId = searchParams.get('plan') || 'single';
  const billing = searchParams.get('billing') || 'monthly';
  
  const plan = PLANS[planId] || PLANS.single;
  const price = billing === 'annually' ? plan.annually : plan.monthly;
  const gstAmount = Math.round(price * 0.18);
  const totalAmount = price + gstAmount;

  useEffect(() => {
    // Manage dark mode classes just like LandingPage
    const htmlEl = document.documentElement;
    const bodyEl = document.body;
    const wasDarkHtml = htmlEl.classList.contains('dark');
    const wasDarkBody = bodyEl.classList.contains('dark');

    htmlEl.classList.remove('dark');
    bodyEl.classList.remove('dark');
    
    // Premium entry animation with cleanup
    const ctx = gsap.context(() => {
      gsap.from('.payment-container', {
        y: 30,
        opacity: 0,
        duration: 0.8,
        ease: 'power3.out',
        clearProps: 'all' // Ensure we don't leave lingering styles
      });
    });

    return () => {
      ctx.revert(); // Cleanup GSAP
      if (wasDarkHtml) htmlEl.classList.add('dark');
      if (wasDarkBody) bodyEl.classList.add('dark');
    };
  }, []);

  const handleRazorpayPayment = async () => {
    setLoading(true);
    setPaymentStep('processing');

    // Load Razorpay script
    const loadScript = (src) => {
      return new Promise((resolve) => {
        if (document.querySelector(`script[src="${src}"]`)) {
          resolve(true);
          return;
        }
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve(true);
        script.onerror = () => resolve(false);
        document.body.appendChild(script);
      });
    };

    const res = await loadScript('https://checkout.razorpay.com/v1/checkout.js');

    if (!res) {
      alert('Razorpay SDK failed to load. Are you online?');
      setLoading(false);
      setPaymentStep('summary');
      return;
    }

    const BASE_URL = import.meta.env.VITE_API_BASE_URL || 'https://medbrainix.com/api';
    // const BASE_URL = import.meta.env.PROD 
    //   ? 'https://aidoctorassist.dentalguru.software/api' 
    //   : 'http://localhost:5050/api';

    try {
      const authToken = typeof window !== 'undefined' ? window.localStorage?.getItem('token') : null;
      const authHeaders = {
        'Content-Type': 'application/json',
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      };

      // 1. Create order on server
      const response = await fetch(`${BASE_URL}/payment/create-order`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ 
          plan: `${planId}_${billing}`
        }),
      });

      const data = await response.json();

      if (!data.success) {
        throw new Error(data.message || 'Failed to create order');
      }

      // 2. Open Razorpay Checkout
      const options = {
        key: data.keyId,
        amount: data.amount,
        currency: data.currency,
        name: "MedBrainix",
        description: `Subscription for ${plan.name} (${billing})`,
        image: "https://aidoctorassist.dentalguru.software/logo.png",
        order_id: data.orderId,
        handler: async function (response) {
          // 3. Verify payment on server
          const verifyRes = await fetch(`${BASE_URL}/payment/verify`, {
            method: 'POST',
            headers: authHeaders,
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            }),
          });

          const verifyData = await verifyRes.json();

          if (verifyData.success) {
            setPaymentStep('success');

            // Trigger Meta Conversion Tracking
            trackEvent({
              eventName: 'Purchase',
              eventId: response.razorpay_payment_id,
              customData: { value: totalAmount, currency: 'INR', plan_name: plan.name, billing_cycle: billing }
            });

            // Auto redirect to login/dashboard after 3 seconds
            setTimeout(() => {
              window.location.href = '/login';
            }, 3000);
          } else {
            alert('Payment verification failed. Please contact support.');
            setPaymentStep('summary');
          }
        },
        prefill: {
          name: "",
          email: "",
          contact: ""
        },
        notes: {
          address: "Corporate Office"
        },
        theme: {
          color: "#4f46e5"
        },
        modal: {
          ondismiss: function() {
            setLoading(false);
            setPaymentStep('summary');
          }
        }
      };

      const paymentObject = new window.Razorpay(options);
      paymentObject.open();

    } catch (error) {
      console.error("Payment error:", error);
      alert(error.message);
      setLoading(false);
      setPaymentStep('summary');
    }
  };

  return (
    <div className="h-screen lg:overflow-hidden bg-[#020617] text-white selection:bg-brand-500/30 font-sans antialiased overflow-x-hidden">
      {/* Premium Mesh Background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none z-0">
        <div className="absolute top-[-10%] left-[-10%] w-[70%] h-[70%] bg-brand-500/20 blur-[120px] rounded-full animate-pulse-slow"></div>
        <div className="absolute bottom-[10%] right-[-10%] w-[60%] h-[60%] bg-brand-500/10 blur-[100px] rounded-full animate-float"></div>
        <div className="absolute top-[20%] right-[10%] w-[40%] h-[40%] bg-brand-500/15 blur-[120px] rounded-full animate-pulse-slow" style={{ animationDelay: '2s' }}></div>
        {/* Grain Overlay */}
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none bg-[url('https://grainy-gradients.vercel.app/noise.svg')]"></div>
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-6 py-4 lg:py-6 flex flex-col items-center">
        {/* Navigation Header */}
        <div className="w-full flex justify-between items-center mb-6 px-4">
          <Link to="/" className="flex items-center gap-3 text-slate-200 hover:text-brand-400 transition-all group py-2 px-4 rounded-full hover:bg-white/5 border border-transparent hover:border-white/10">
            <ChevronLeft className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
            <span className="text-sm font-semibold tracking-wide">Return to Shop</span>
          </Link>
          <div className="flex items-center gap-3 bg-white/5 backdrop-blur-md py-2 px-5 rounded-full border border-white/10 shadow-xl">
            <div className="w-2 h-2 bg-brand-500 rounded-full animate-pulse"></div>
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-300">Secure AES-256 Link</span>
          </div>
        </div>

        {paymentStep !== 'success' ? (
          <div className="w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center h-full payment-container">
            {/* Left Section: Information & Summary */}
            <div className="lg:col-span-7 space-y-6">
              <div className="space-y-6">
                <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-brand-500/10 border border-brand-500/20 rounded-full text-brand-400 text-[10px] font-black uppercase tracking-widest">
                  <Zap className="w-3 h-3" />
                  Subscription Portal
                </div>
                <h1 className="text-5xl lg:text-5xl font-black tracking-tight leading-[1.1] text-white">
                  Unlock <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-400 via-brand-400 to-brand-400">Unlimited</span> Potential.
                </h1>
                <p className="text-base text-slate-400 max-w-xl leading-relaxed font-medium">
                  Experience the future of clinic management. No typing, just voice. No waiting, just flow.
                </p>
              </div>

              {/* Plan Detail Card */}
              <div className="relative group">
                <div className="absolute -inset-1 bg-gradient-to-r from-brand-500 via-brand-500 to-brand-500 rounded-[2.5rem] blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200"></div>
                <div className="relative bg-slate-900/60 backdrop-blur-2xl border border-white/10 rounded-[2.5rem] p-6 overflow-hidden">
                  <div className="flex justify-between items-start mb-10">
                    <div className="flex items-center gap-5">
                      <div className="w-16 h-16 bg-gradient-to-br from-brand-500 to-brand-500 rounded-2xl flex items-center justify-center shadow-2xl shadow-[#41b6b0]/50 transform rotate-3 hover:rotate-0 transition-transform duration-500">
                        <Zap className="w-8 h-8 text-white" />
                      </div>
                      <div>
                        <h3 className="text-2xl font-bold text-white">{plan.name}</h3>
                        <div className="flex gap-2 items-center mt-1">
                          <span className="text-sm font-bold text-brand-400 uppercase tracking-tighter">{billing} plan</span>
                          <span className="w-1 h-1 bg-slate-600 rounded-full"></span>
                          <span className="text-sm text-slate-500">Billed {billing === 'annually' ? 'yearly' : 'monthly'}</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-6">
                    <div className="space-y-4">
                      {[
                        "All AI Voice Features",
                        "Unlimited Patient Queue",
                        "Priority WhatsApp Support",
                        "Advanced Analytics Dashboard"
                      ].map((item, i) => (
                        <div key={i} className="flex items-center gap-3 text-slate-300">
                          <div className="w-5 h-5 rounded-full bg-brand-500/10 flex items-center justify-center border border-brand-500/20">
                            <CheckCircle2 className="w-3 h-3 text-brand-400" />
                          </div>
                          <span className="text-sm font-medium">{item}</span>
                        </div>
                      ))}
                    </div>
                    <div className="bg-white/5 rounded-3xl p-6 border border-white/10 space-y-4">
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Subtotal (Base)</span>
                        <span className="text-white font-mono font-bold">₹{price.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">GST (18%)</span>
                        <span className="text-white font-mono font-bold">₹{gstAmount.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-slate-400">Platform Fee</span>
                        <span className="text-brand-400 font-bold uppercase text-[10px]">Waived</span>
                      </div>
                      <div className="h-px bg-white/10"></div>
                      <div className="flex justify-between items-end pt-2">
                        <span className="text-xs font-bold text-slate-500 uppercase tracking-widest">Grand Total</span>
                        <span className="text-3xl font-black text-white">₹{totalAmount.toLocaleString()}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-4 p-5 bg-brand-500/5 border border-brand-500/20 rounded-3xl">
                    <ShieldCheck className="w-5 h-5 text-brand-400 shrink-0" />
                    <p className="text-[11px] text-brand-200/60 leading-relaxed font-medium">
                      Protected by standard PCI-DSS. By subscribing, you agree to our 14-day refund policy and terms of service. You can cancel manually from your profile at any time.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Section: Payment Action Card */}
            <div className="lg:col-span-5 relative">
              <div className="lg:sticky lg:top-6 space-y-6">
                {/* Main Card */}
                <div className="bg-white rounded-[3rem] p-6 text-slate-950 shadow-[0_30px_100px_rgba(65,182,176,0.15)] border border-[#41b6b0]/30 overflow-hidden relative">
                  {/* Decorative Elements for the light card */}
                  <div className="absolute top-0 right-0 w-32 h-32 bg-brand-50 rounded-full blur-3xl -mr-16 -mt-16 opacity-50"></div>
                  
                  <div className="relative text-center mb-6">
                    <div className="w-20 h-20 bg-brand-50 rounded-3xl flex items-center justify-center mx-auto mb-6 shadow-sm border border-brand-100 rotate-6 group-hover:rotate-0 transition-transform">
                      <CreditCard className="w-10 h-10 text-brand-500" />
                    </div>
                    <h2 className="text-3xl font-black tracking-tight mb-2">Checkout</h2>
                    <p className="text-slate-500 font-medium">Safe & secure checkout powered by Razorpay</p>
                  </div>

                  <div className="space-y-4 mb-10">
                    <div className="p-1 bg-slate-50 rounded-[2rem] border border-slate-100">
                      <div className="bg-white rounded-[1.8rem] p-6 shadow-sm border border-slate-100 transition-all hover:shadow-md">
                        <div className="flex justify-between items-center mb-4">
                          <span className="text-xs font-black text-slate-400 uppercase tracking-widest">Plan Selection</span>
                          <span className="text-[10px] font-bold bg-brand-50 text-brand-500 px-3 py-1 rounded-full uppercase">{billing}</span>
                        </div>
                        <div className="flex justify-between items-end">
                          <div>
                            <span className="text-2xl font-black block">{plan.name}</span>
                            <span className="text-slate-400 text-sm font-medium">Total platform access</span>
                          </div>
                          <div className="text-right">
                            <span className="text-2xl font-black text-brand-500">₹{totalAmount.toLocaleString()}</span>
                            <span className="text-slate-400 text-[10px] block font-bold">Billed Today</span>
                          </div>
                        </div>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-3 px-6 py-4 bg-brand-50 border border-brand-100 rounded-2xl">
                      <ShieldCheck className="w-5 h-5 text-brand-500" />
                      <span className="text-xs font-bold text-brand-700">Bank-grade security encryption active</span>
                    </div>
                  </div>

                  <button
                    onClick={handleRazorpayPayment}
                    disabled={loading}
                    className="w-full relative py-4 bg-slate-950 hover:bg-slate-900 text-white font-black rounded-[2rem] shadow-[0_20px_50px_rgba(65,182,176,0.35)] active:scale-[0.98] transition-all group overflow-hidden disabled:opacity-75"
                  >
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000"></div>
                    {loading ? (
                      <div className="flex items-center justify-center gap-3">
                        <Loader2 className="w-6 h-6 animate-spin text-white/50" />
                        <span className="text-lg">Creating Secure Session...</span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-center gap-3">
                        <span className="text-xl">Pay Securely Now</span>
                        <ArrowRight className="w-6 h-6 group-hover:translate-x-1 transition-all" />
                      </div>
                    )}
                  </button>

                  <div className="mt-8 flex items-center justify-center gap-6 opacity-30 grayscale hover:grayscale-0 transition-all">
                    {/* Placeholder logos for card networks */}
                    <div className="h-4 w-auto flex items-center font-black italic text-slate-800 text-xs">VISA</div>
                    <div className="h-4 w-auto flex items-center font-black italic text-slate-800 text-xs">MASTERCARD</div>
                    <div className="h-4 w-auto flex items-center font-black italic text-slate-800 text-xs">UPI</div>
                    <div className="h-4 w-auto flex items-center font-black italic text-slate-800 text-xs">RUPAY</div>
                  </div>
                </div>

                <div className="hidden lg:block text-center space-y-4 px-10">
                  <p className="text-xs text-slate-500 font-medium leading-relaxed">
                    By proceeding, you verify that you are at least 18 years old and competent to enter into this agreement.
                  </p>
                  <div className="flex justify-center gap-4 opacity-50">
                    <Link to="#" className="text-[10px] font-bold text-slate-400 hover:text-white uppercase tracking-widest border-b border-transparent hover:border-slate-400">Refunds</Link>
                    <Link to="#" className="text-[10px] font-bold text-slate-400 hover:text-white uppercase tracking-widest border-b border-transparent hover:border-slate-400">Terms</Link>
                    <Link to="#" className="text-[10px] font-bold text-slate-400 hover:text-white uppercase tracking-widest border-b border-transparent hover:border-slate-400">Contact</Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          /* High Fidelity Success Screen */
          <div className="w-full max-w-2xl text-center py-20 px-8 relative overflow-hidden animate-success-reveal payment-container">
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-brand-500/20 blur-[120px] rounded-full pulse-brand"></div>
            
            <div className="relative">
              <div className="w-32 h-32 bg-brand-500 rounded-full flex items-center justify-center mx-auto mb-10 shadow-[0_20px_60px_rgba(65,182,176,0.4)] border-4 border-white/20 scale-animation">
                <CheckCircle2 className="w-16 h-16 text-white" />
              </div>
              
              <h2 className="text-6xl font-black mb-6 tracking-tight">Payment Verified!</h2>
              <p className="text-2xl text-slate-300 mb-12 font-medium">
                Your clinic dashboard is being prepared. <br />
                <span className="text-brand-400">Please wait for a moment...</span>
              </p>
              
              <div className="flex flex-col items-center gap-6">
                <div className="w-12 h-12 rounded-full border-t-4 border-l-4 border-brand-500 animate-spin"></div>
                <span className="text-xs font-black text-slate-500 uppercase tracking-[0.3em]">Redirecting to system</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes success-reveal {
          from { opacity: 0; transform: scale(0.95); }
          to { opacity: 1; transform: scale(1); }
        }
        .animate-success-reveal {
          animation: success-reveal 0.8s cubic-bezier(0.16, 1, 0.3, 1) forwards;
        }
        @keyframes float {
          0%, 100% { transform: translateY(0) translateX(0); }
          50% { transform: translateY(-30px) translateX(20px); }
        }
        .animate-float {
          animation: float 10s ease-in-out infinite;
        }
        @keyframes pulse-slow {
          0%, 100% { opacity: 0.3; transform: scale(1); }
          50% { opacity: 0.6; transform: scale(1.1); }
        }
        .animate-pulse-slow {
          animation: pulse-slow 8s ease-in-out infinite;
        }
        .scale-animation {
          animation: scalePulse 2s infinite cubic-bezier(0.4, 0, 0.2, 1);
        }
        @keyframes scalePulse {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.05); }
        }
        .pulse-brand {
          animation: pulseEmerald 4s infinite ease-in-out;
        }
        @keyframes pulseEmerald {
          0%, 100% { opacity: 0.2; transform: translate(-50%, -50%) scale(1); }
          50% { opacity: 0.4; transform: translate(-50%, -50%) scale(1.2); }
        }
      `}</style>
    </div>
  );
};

export default PaymentPage;

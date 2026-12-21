import { useState, useEffect } from 'react';
import { 
  ShieldAlert, 
  CheckCircle2, 
  Loader2, 
  ArrowRight, 
  X, 
  Zap, 
  Users, 
  Plus, 
  Minus,
  Sparkles,
  Smartphone,
  LogOut
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { useNavigate, useLocation } from 'react-router-dom';
import api from '../services/api';
import { Helmet } from 'react-helmet';
import { trackEvent } from '../utils/tracker';
import { pushDataLayerEvent } from '../utils/consent.util';


const PaymentPage = () => {
  const [loading, setLoading] = useState(false);
  const [paymentStep, setPaymentStep] = useState('plan'); // 'plan' | 'checkout' | 'success'
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [billingCycle, setBillingCycle] = useState(location.state?.billingCycle || 'monthly');
  const [selectedPlan, setSelectedPlan] = useState(location.state?.planType || user?.clinic_info?.plan_type || null);
  
  const activeExtraDoctors = location.state?.extraDoctors ?? user?.clinic_info?.extra_doctors ?? 0;
  
  const [extraDoctors, setExtraDoctors] = useState(
    location.state?.isAddSlotsMode 
      ? 1 // Represent new count in add slots mode
      : activeExtraDoctors
  );
  const [credits, setCredits] = useState(0);
  // eslint-disable-next-line no-unused-vars
  const [fetchingCredits, setFetchingCredits] = useState(true);
  const [backendPlans, setBackendPlans] = useState(null);
  
  const [allStaff, setAllStaff] = useState([]);
  const [selectedDoctors, setSelectedDoctors] = useState([]);

  // If we came from "Add More Slots", we skip the selection and go straight to checkout-style config for Mutli-Doctor
  const isAddSlotsMode = location.state?.isAddSlotsMode;

  useEffect(() => {
    window.scrollTo(0, 0);

    const initData = async () => {
      try {
        setFetchingCredits(true);
        
        // Fetch plans from backend first
        const plansRes = await api.get('/subscription/plans'); // Assuming proxy points to api
        if (plansRes.success) {
           setBackendPlans(plansRes.data);
        }

        // Fetch staff to allow selection
        const staffRes = await api.get('/auth/staff');
        if (staffRes.success) {
          const staffArr = staffRes.data || [];
          setAllStaff(staffArr);
          
          // Pre-select logic
          const activeDocs = staffArr.filter(s => s.role === 'doctor' && s.billing_status === 'active');
          setSelectedDoctors(activeDocs.map(d => d.id));
        }

        // Fetch credits
        if (!isAddSlotsMode) {
           const response = await api.get('/auth/calculate-upgrade'); // Back to original GET endpoint
           if (response.success) setCredits(response.data.credits || 0);
        }
      } catch (err) {
         console.error('Failed fetching data', err);
      } finally {
        setFetchingCredits(false);
      }
    };

    initData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Recalculate extraDoctors based on selection in renewal mode
  useEffect(() => {
    if (selectedPlan === 'multiple' && !isAddSlotsMode) {
      // 3 doctors are free
      const extra = Math.max(0, selectedDoctors.length - 3);
      setExtraDoctors(extra);
    }
  }, [selectedDoctors, selectedPlan, isAddSlotsMode]);

  // Price Constants mapped dynamically from backend
  const PRICES = backendPlans ? {
    monthly: { 
       single: backendPlans.SINGLE_DOCTOR_MONTHLY.basePrice, 
       multiple: backendPlans.MULTI_DOCTOR_MONTHLY.basePrice,
       extra: backendPlans.MULTI_DOCTOR_MONTHLY.perDoctorCost 
    },
    yearly: { 
       single: backendPlans.SINGLE_DOCTOR_YEARLY.basePrice / 12, 
       multiple: backendPlans.MULTI_DOCTOR_YEARLY.basePrice / 12,
       extra: backendPlans.MULTI_DOCTOR_YEARLY.perDoctorCost / 12 
    }
  } : {
    monthly: { single: 799, multiple: 1599, extra: 499 },
    yearly: { single: 679, multiple: 1359, extra: 424 }
  };

  const getSubtotal = (planType, count) => {
    const cycle = PRICES[billingCycle];
    let total = cycle[planType] || cycle.single; // Default to single if type is unknown

    if (isAddSlotsMode) {
      // ONLY charge for NEW doctors
      total = count * cycle.extra;
    } else {
      // normal plan purchase
      if (planType === 'multiple') {
        total += count * cycle.extra;
      }
    }
    return billingCycle === 'yearly' ? total * 12 : total;
  };

  const calculateTotal = (planType, count) => {
    const baseSubtotal = getSubtotal(planType, count);
    const subtotal = Math.max(0, baseSubtotal - credits);
    const gst = Math.round(subtotal * 0.18);
    return subtotal + gst;
  };

  const handlePlanSelect = (type) => {
    setSelectedPlan(type);
    if (type === 'single') {
      // Single plan ONLY has exactly 1 doctor (Admin). No extra doctors.
      setExtraDoctors(0);
    } else if (type === 'multiple') {
      // In multiple plan, 4 slots (Admin + 3 Addl) are included. extra doctors are slots beyond 4.
      const currentBase = (user?.clinic_info?.plan_type === 'multiple' ? 4 : 1);
      const totalSlots = currentBase + activeExtraDoctors;
      // We automatically give them at least 4 slots for free
      setExtraDoctors(Math.max(0, totalSlots - 4));
    }
    setPaymentStep('checkout');
  };

  const handleRazorpayPayment = async () => {
    setLoading(true);
    
    const finalAmount = calculateTotal(selectedPlan, extraDoctors);
    
    // If it's a completely free proration upgrade, skip razorpay
    if (finalAmount <= 0) {
      await processUpgradeSuccess(finalAmount);
      return;
    }

    // 1. Load Razorpay Script (or check if already loaded via index.html)
    if (!window.Razorpay) {
      const loadScript = (src) => {
        return new Promise((resolve) => {
          const script = document.createElement('script');
          script.src = src;
          script.onload = () => resolve(true);
          script.onerror = () => resolve(false);
          document.body.appendChild(script);
        });
      };

      const isLoaded = await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      if (!isLoaded) {
        toast.error('Razorpay SDK failed to load. Please check your internet or disable ad-blockers.');
        setLoading(false);
        return;
      }
    }

    try {
      // 2. Create Dynamic Order (server computes authoritative amount from DB + plan selection)
      const orderRes = await api.post('/payment/create-dynamic-order', {
        planType: selectedPlan,
        billingCycle,
        extraDoctors,
        isAddSlotsMode: Boolean(isAddSlotsMode),
        addedSlots: isAddSlotsMode ? extraDoctors : 0,
      });
      
      if (!orderRes.success) {
        throw new Error(orderRes.message || 'Failed to initialize payment');
      }

      if (orderRes.isFree) {
        await processUpgradeSuccess(0);
        return;
      }

      // 3. Open Razorpay Checkout overlay
      const options = {
        key: orderRes.keyId,
        amount: orderRes.amount,
        currency: orderRes.currency,
        name: "MedBrainix",
        description: isAddSlotsMode ? `Adding ${extraDoctors} Doctor Slots` : `Subscription for ${selectedPlan} (${billingCycle})`,
        image: `${window.location.origin}/logo.png`,
        order_id: orderRes.orderId,
        handler: async function (response) {
          // 4. Verify Payment (using landing page verifier endpoint)
          const verifyRes = await api.post('/payment/verify', {
            razorpay_order_id: response.razorpay_order_id,
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_signature: response.razorpay_signature
          });

          if (verifyRes.success) {
            // Trigger Meta Conversion Tracking
            trackEvent({
              eventName: 'Purchase',
              eventId: response.razorpay_payment_id,
              user: { email: user?.email, phone: clinicInfo?.phone, name: user?.name },
              customData: { value: finalAmount, currency: 'INR', plan_type: selectedPlan, billing_cycle: billingCycle }
            });

            // 5. Commit verified upgrade on server
            await processUpgradeSuccess(finalAmount, {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              payment_id: response.razorpay_payment_id,
              payment_method: 'razorpay',
              payment_email: user?.email || "",
              payment_contact: clinicInfo?.phone || ""
            });
          } else {
            toast.error('Payment verification failed. Please contact support.');
            setLoading(false);
          }
        },
        prefill: {
          name: user?.name || clinicInfo?.name || "",
          email: user?.email || clinicInfo?.email || "",
          contact: clinicInfo?.phone || ""
        },
        theme: {
          color: "#4f46e5"
        },
        modal: {
          ondismiss: function() {
            setLoading(false);
            // Record failure/cancellation
            api.post('/auth/record-payment-failure', {
              planType: selectedPlan,
              billingCycle: billingCycle,
              amount: finalAmount,
              reason: 'User cancelled or closed the payment modal',
              order_id: orderRes.orderId
            }).catch(err => console.error('Failed to record payment cancellation:', err));
          }
        }
      };

      const paymentObject = new window.Razorpay(options);
      
      // Handle actual payment failures
      paymentObject.on('payment.failed', function (response) {
        setLoading(false);
        api.post('/auth/record-payment-failure', {
          planType: selectedPlan,
          billingCycle: billingCycle,
          amount: finalAmount,
          reason: response.error.description || 'Payment Failed',
          payment_id: response.error.metadata.payment_id,
          order_id: response.error.metadata.order_id
        }).catch(err => console.error('Failed to record payment failure:', err));
      });

      paymentObject.open();

    } catch (err) {
      console.error(err);
      toast.error(err?.response?.data?.message || err.message || 'Payment initialization failed.');
      setLoading(false);
    }
  };

  const processUpgradeSuccess = async (finalAmount, paymentDetails = {}) => {
    try {
      setPaymentStep('processing');
      const payloadExtraDocs = isAddSlotsMode ? activeExtraDoctors + extraDoctors : extraDoctors;
      
      await api.post('/auth/upgrade-plan', {
        planType: selectedPlan,
        billingCycle: billingCycle,
        extraDoctors: payloadExtraDocs,
        amountPaid: finalAmount,
        isAddSlotsMode: isAddSlotsMode || false,
        addedSlots: isAddSlotsMode ? extraDoctors : 0,
        selectedDoctors: selectedPlan === 'multiple' && !isAddSlotsMode ? selectedDoctors : null,
        doctorIdToReactivate: location.state?.doctorIdToReactivate || null,
        ...paymentDetails // Includes payment_id, method, email, contact
      });
      
      toast.success('Payment successful! Subscription activated.');

      // GTM Qaisar Moin - start (consent-gated)
      pushDataLayerEvent({
        event: "purchase_complete",
        value: finalAmount,
        currency: "INR",
        plan_name: selectedPlan
      });
      // GTM Qaisar Moin - end

      setPaymentStep('success');
      setTimeout(() => {
        window.location.href = '/dashboard';
      }, 2000);
    // eslint-disable-next-line no-unused-vars
    } catch (err) {
      toast.error('Subscription update failed after payment. Please contact support.');
      setLoading(false);
      setPaymentStep('checkout');
    }
  };

  const clinicInfo = user?.clinic_info;
  let isExpired = clinicInfo?.subscription_status === 'expired';
  if (clinicInfo?.subscription_status === 'active' && clinicInfo?.subscription_end_date) {
    if (new Date() > new Date(clinicInfo.subscription_end_date)) isExpired = true;
  } else if (clinicInfo?.subscription_status === 'trial' && clinicInfo?.trial_end_date) {
    if (new Date() > new Date(clinicInfo.trial_end_date)) isExpired = true;
  }

  const checkIsLocked = (targetPlan, targetCycle) => {
    if (isExpired || !clinicInfo?.plan_type) return false;
    
    // Define hierarchy ranks
    const getRank = (plan, cycle) => {
      if (plan === 'single' && cycle === 'monthly') return 1;
      if (plan === 'single' && cycle === 'yearly') return 2;
      if (plan === 'multiple' && cycle === 'monthly') return 3;
      if (plan === 'multiple' && cycle === 'yearly') return 4;
      return 0;
    };

    const currentRank = getRank(clinicInfo.plan_type, clinicInfo.billing_cycle);
    const targetRank = getRank(targetPlan, targetCycle);

    // Lock if the target plan is a downgrade (lower rank) than the current plan
    if (targetRank < currentRank) return true;

    return false;
  };
  
  const checkIsCurrent = (targetPlan, targetCycle) => {
    if (isExpired || !clinicInfo?.plan_type) return false;
    return clinicInfo.plan_type === targetPlan && clinicInfo.billing_cycle === targetCycle;
  };

  const isSingleLocked = checkIsLocked('single', billingCycle);
  const isSingleCurrent = checkIsCurrent('single', billingCycle);

  const isMultiLocked = checkIsLocked('multiple', billingCycle);
  const isMultiCurrent = checkIsCurrent('multiple', billingCycle);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-gray-900 flex flex-col items-center py-12 px-6">
      <Helmet>
        <title>Clinic Payment - MedBrainix</title>
        <noscript>
          {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
          height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
        </noscript>
      </Helmet>
      
      {/* Top Header with Account Info & Logout */}
      <header className="w-full max-w-5xl flex items-center justify-between py-3.5 px-6 mb-8 bg-white dark:bg-gray-800 rounded-2xl shadow-md border border-slate-200/80 dark:border-gray-700/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-600 to-indigo-600 flex items-center justify-center text-white font-black text-lg shadow-md shadow-blue-500/20">
            M
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white leading-tight">MedBrainix</h2>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                Plan Inactive
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {user?.clinic_info?.name || user?.organization_name || 'Clinic Admin'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="hidden sm:flex flex-col text-right">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{user?.email}</span>
            
          </div>

          <button
            onClick={logout}
            className="flex items-center gap-2 px-4 py-2 text-sm font-bold text-red-600 dark:text-red-400 hover:text-white dark:hover:text-white bg-red-50 hover:bg-red-600 dark:bg-red-950/40 dark:hover:bg-red-600 rounded-xl transition-all duration-200 border border-red-200 dark:border-red-900/60 shadow-sm active:scale-95"
            title="Logout and switch account"
          >
            <LogOut className="w-4 h-4" />
            <span>Logout</span>
          </button>
        </div>
      </header>
      
      {/* Direct Add Slots Mode UI */}
      {paymentStep === 'plan' && isAddSlotsMode && (
        <div className="max-w-2xl w-full animate-in zoom-in-95 duration-500">
           <div className="bg-white dark:bg-gray-800 rounded-[3rem] shadow-2xl p-10 border border-blue-500/30 relative overflow-hidden">
              <div className="absolute top-0 right-0 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2"></div>
              
              <div className="relative z-10">
                <div className="flex items-center gap-6 mb-10">
                  <div className="p-4 bg-blue-600 text-white rounded-[1.5rem] shadow-xl shadow-blue-500/30">
                    <Users className="w-8 h-8" />
                  </div>
                  <div>
                    <h2 className="text-3xl font-black text-slate-900 dark:text-white tracking-tight">Add Doctor Slots</h2>
                    <p className="text-slate-500 font-medium">Purchase additional doctor seats instantly.</p>
                  </div>
                </div>

                <div className="space-y-8 mb-12">
                   <div className="flex items-center justify-between p-6 bg-slate-50 dark:bg-gray-900/50 rounded-3xl border border-slate-100 dark:border-gray-700">
                      <div>
                        <p className="text-xs font-bold uppercase tracking-widest text-slate-400 mb-1">New Doctors to Add</p>
                        <p className="text-lg font-black text-slate-900 dark:text-white">How many new slots?</p>
                      </div>
                      <div className="flex items-center gap-6 bg-white dark:bg-gray-800 p-2 rounded-2xl shadow-sm border border-slate-100 dark:border-gray-700">
                        <button 
                          onClick={() => setExtraDoctors(Math.max(1, extraDoctors - 1))}
                          className="w-10 h-10 rounded-xl bg-slate-50 dark:bg-gray-700 hover:bg-slate-100 flex items-center justify-center text-slate-600 transition-colors"
                        >
                          <Minus className="w-5 h-5" />
                        </button>
                        <span className="text-2xl font-black text-slate-900 dark:text-white w-8 text-center">{extraDoctors}</span>
                        <button 
                          onClick={() => setExtraDoctors(extraDoctors + 1)}
                          className="w-10 h-10 rounded-xl bg-blue-600 hover:bg-blue-700 flex items-center justify-center text-white transition-colors shadow-lg shadow-blue-500/20"
                        >
                          <Plus className="w-5 h-5" />
                        </button>
                      </div>
                   </div>

                   <div className="grid grid-cols-2 gap-4">
                      <div className="p-5 rounded-3xl bg-slate-50 dark:bg-gray-900/50 border border-slate-100 dark:border-gray-700">
                         <p className="text-[10px] font-bold uppercase text-slate-400 mb-1">Cost Per Doctor (Excl. GST)</p>
                         <p className="text-2xl font-black text-slate-900 dark:text-white">₹{PRICES[billingCycle].extra}</p>
                      </div>
                      <div className="p-5 rounded-3xl bg-blue-50 dark:bg-blue-900/10 border border-blue-100 dark:border-blue-900/30">
                         <p className="text-[10px] font-bold uppercase text-blue-600 mb-1">Instant Charge (Excl. GST)</p>
                         <p className="text-2xl font-black text-blue-600">₹{extraDoctors * PRICES[billingCycle].extra}</p>
                      </div>
                   </div>
                </div>

                <div className="flex flex-col gap-4">
                   <div className="flex justify-between items-center p-4 bg-blue-600 text-white rounded-3xl shadow-2xl shadow-blue-500/30">
                      <span className="font-bold ml-4 text-sm">Total Payable Now<br/><span className="text-[10px] opacity-80">(Incl. 18% GST)</span></span>
                      <span className="text-3xl font-black mr-4">₹{calculateTotal('multiple', extraDoctors)}</span>
                   </div>
                   <button 
                     onClick={() => setPaymentStep('checkout')}
                     className="w-full py-5 bg-slate-900 dark:bg-white dark:text-slate-900 text-white font-black rounded-3xl hover:translate-y-[-2px] transition-all active:scale-95 text-lg"
                   >
                     Proceed to Checkout
                   </button>
                   <button 
                     onClick={() => navigate('/subscription')}
                     className="w-full py-3 text-slate-400 font-bold hover:text-slate-600 transition-colors"
                   >
                     Cancel and Go Back
                   </button>
                </div>
              </div>
           </div>
        </div>
      )}

      {paymentStep === 'plan' && !isAddSlotsMode && (
        <div className="max-w-6xl w-full animate-in fade-in slide-in-from-bottom-8 duration-700">
          <div className="text-center mb-12">
            <h1 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-white mb-6">
              {location.state?.planType === 'multiple' ? 'Expand Your ' : 'Choose Your Power '}
              <span className="text-blue-600">{location.state?.planType === 'multiple' ? 'Team' : 'Plan'}</span>
            </h1>
            
            {/* Billing Toggle */}
            <div className="flex items-center justify-center gap-4 mb-8">
              <span className={`text-sm font-bold ${billingCycle === 'monthly' ? 'text-blue-600' : 'text-slate-500'}`}>Monthly</span>
              <button 
                onClick={() => setBillingCycle(c => c === 'monthly' ? 'yearly' : 'monthly')}
                className="w-14 h-7 bg-slate-200 dark:bg-slate-700 rounded-full relative transition-colors"
              >
                <div className={`absolute top-1 w-5 h-5 bg-white rounded-full shadow-md transition-all ${billingCycle === 'yearly' ? 'left-8 bg-blue-600' : 'left-1'}`} />
              </button>
              <span className={`text-sm font-bold ${billingCycle === 'yearly' ? 'text-blue-600' : 'text-slate-500'}`}>
                Yearly <span className="ml-1 text-[10px] bg-green-100 text-green-600 px-2 py-0.5 rounded-full">Save 15%</span>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-5xl mx-auto">
            {/* Single Doctor Plan */}
            <div className={`bg-white dark:bg-gray-800 rounded-[2.5rem] p-8 shadow-xl border-2 border-transparent transition-all flex flex-col relative overflow-hidden ${isSingleLocked ? 'opacity-80 scale-[0.98]' : 'hover:border-blue-500/20'} ${isSingleCurrent ? 'ring-4 ring-blue-500/30' : ''}`}>
              {isSingleLocked && <div className="absolute inset-0 bg-slate-100/50 dark:bg-gray-900/60 z-20 backdrop-blur-[1px]"></div>}
              
              <div className="flex items-center gap-4 mb-6 z-10">
                <div className="p-3 bg-blue-50 dark:bg-blue-900/30 rounded-2xl text-blue-600">
                  <Zap className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-slate-900 dark:text-white">Single Doctor</h3>
                  <p className="text-slate-500 text-sm">Perfect for individual practitioners</p>
                </div>
              </div>
              
              <div className="mb-8 z-10">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-slate-900 dark:text-white">₹{PRICES[billingCycle].single}</span>
                  <span className="text-slate-500 font-bold">/mo (Excl. GST)</span>
                </div>
                {billingCycle === 'yearly' && (
                  <p className="text-xs text-green-600 font-bold mt-1">Billed annually (₹{PRICES.yearly.single * 12})</p>
                )}
              </div>

              <ul className="space-y-4 mb-10 flex-1 z-10">
                {[
                  'Unlimited Patient Management',
                  'AI Voice Prescription Assistant',
                  'Real-time Waiting Room Updates',
                  'Automated Alerts (SMS/Email)',
                  '24/7 Priority Support'
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-3 text-slate-600 dark:text-slate-300 text-sm">
                    <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    <span className="font-medium">{f}</span>
                  </li>
                ))}
              </ul>

              <button 
                onClick={() => handlePlanSelect('single')}
                disabled={isSingleLocked || isSingleCurrent}
                className={`w-full py-4 text-white font-bold rounded-2xl shadow-lg transition-all flex items-center justify-center gap-2 group z-30
                  ${isSingleCurrent ? 'bg-emerald-500 cursor-not-allowed' : isSingleLocked ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed hidden' : 'bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700'}`}
              >
                {isSingleCurrent ? 'Active Plan' : isSingleLocked ? 'Locked' : 'Get Started'}
                {!isSingleLocked && !isSingleCurrent && <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />}
              </button>
            </div>

            {/* Multiple Doctor Plan */}
            <div className={`bg-white dark:bg-gray-800 rounded-[2.5rem] p-8 shadow-2xl border-2 transition-all flex flex-col relative overflow-hidden ${isMultiLocked ? 'opacity-80 scale-[0.98] border-transparent' : 'border-blue-500 hover:scale-105'} ${isMultiCurrent ? 'ring-4 ring-blue-500/30' : ''}`}>
              {isMultiLocked && <div className="absolute inset-0 bg-slate-100/50 dark:bg-gray-900/60 z-20 backdrop-blur-[1px]"></div>}
              
              {!isMultiLocked && (
                <div className="absolute top-0 right-0 bg-blue-500 text-white text-[10px] font-black px-4 py-1 rounded-bl-xl uppercase tracking-tighter z-30">
                  Most Popular
                </div>
              )}
              
              <div className="flex items-center gap-4 mb-6 z-10">
                <div className="p-3 bg-purple-50 dark:bg-purple-900/30 rounded-2xl text-purple-600">
                  <Users className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-slate-900 dark:text-white">Multiple Doctor</h3>
                  <p className="text-slate-500 text-sm">Scale your growing clinic (Admin + 3 Additional Doctors included)</p>
                </div>
              </div>
              
              <div className="mb-8 z-10">
                <div className="flex items-baseline gap-1">
                  <span className="text-4xl font-black text-slate-900 dark:text-white">₹{PRICES[billingCycle].multiple}</span>
                  <span className="text-slate-500 font-bold">/mo (Excl. GST)</span>
                </div>
                <p className="text-xs text-blue-600 font-bold mt-1">+ ₹{PRICES[billingCycle].extra} per doctor/mo (Excl. GST)</p>
              </div>

              {/* Doctor Counter */}
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-4 mb-8 border border-slate-100 dark:border-slate-700 z-10">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-slate-700 dark:text-slate-300">Additional Doctors</span>
                  <div className="flex items-center gap-4">
                    <button 
                      onClick={() => setExtraDoctors(d => Math.max(activeExtraDoctors, d - 1))}
                      disabled={isMultiLocked || isMultiCurrent || extraDoctors <= activeExtraDoctors}
                      className="w-8 h-8 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center shadow-sm border border-slate-200 dark:border-slate-600 text-slate-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="text-lg font-black text-blue-600 w-4 text-center">{extraDoctors}</span>
                    <button 
                      onClick={() => setExtraDoctors(d => d + 1)}
                      disabled={isMultiLocked || isMultiCurrent}
                      className="w-8 h-8 rounded-full bg-white dark:bg-gray-800 flex items-center justify-center shadow-sm border border-slate-200 dark:border-slate-600 text-slate-600 disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <ul className="space-y-4 mb-10 flex-1 z-10">
                {[
                  'Everything in Single Doctor Plan',
                  'Admin + 3 Additional Doctors included',
                  'Multi-doctor Collaboration',
                  'Receptionist Patient Management',
                  'Advanced Performance Analytics',
                  'Enterprise-grade Security'
                ].map((f, i) => (
                  <li key={i} className="flex items-start gap-3 text-slate-600 dark:text-slate-300 text-sm">
                    <Sparkles className="w-5 h-5 text-blue-500 shrink-0" />
                    <span className="font-medium">{f}</span>
                  </li>
                ))}
              </ul>

              <button 
                onClick={() => handlePlanSelect('multiple')}
                disabled={isMultiLocked || isMultiCurrent}
                className={`w-full py-4 font-bold rounded-2xl shadow-xl transition-all flex items-center justify-center gap-2 group z-30
                  ${isMultiCurrent ? 'bg-emerald-500 text-white cursor-not-allowed' : isMultiLocked ? 'bg-slate-300 dark:bg-slate-700 text-slate-500 cursor-not-allowed hidden' : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-500/20'}`}
              >
                {isMultiCurrent ? 'Active Plan' : isMultiLocked ? 'Locked' : 'Choose Multi-Doctor'}
                {!isMultiLocked && !isMultiCurrent && <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />}
              </button>
            </div>
          </div>
        </div>
      )}

      {paymentStep === 'checkout' && (
        <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-[2.5rem] shadow-2xl p-8 relative overflow-hidden animate-in zoom-in-95 duration-300">
          <button onClick={() => setPaymentStep('plan')} className="absolute top-6 left-6 text-slate-400 hover:text-slate-600">
            <X className="w-6 h-6" />
          </button>
          
          <div className="text-center mt-6 mb-8">
            <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2 tracking-tight">Checkout</h2>
            <p className="text-slate-500 font-medium">Safe & Secure UPI Payment</p>
          </div>
          
          <div className="bg-slate-50 dark:bg-gray-900/50 rounded-3xl p-6 mb-8 border border-slate-100 dark:border-gray-700">
            <div className="flex justify-between items-center mb-4 pb-4 border-b border-slate-200 dark:border-gray-700">
              <span className="text-slate-500 font-bold uppercase text-[10px] tracking-widest">Selected Plan</span>
              <span className="text-slate-900 dark:text-white font-black capitalize">{selectedPlan} Doctor</span>
            </div>
            
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <span className="text-slate-500 text-sm">Base Price ({billingCycle})</span>
                <span className="text-slate-700 dark:text-slate-300 font-bold">₹{PRICES[billingCycle][selectedPlan]}</span>
              </div>
              
              {/* Highlight included doctors for Multi-Doctor plan as per user request */}
              {selectedPlan === 'multiple' && (
                <div className="space-y-1 py-1">
                  <div className="flex justify-between items-center text-slate-500 text-sm">
                    <span>Includes 3 Additional Slots</span>
                    <span className="line-through opacity-50">₹{(PRICES[billingCycle].extra * 3).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center text-emerald-600 font-bold text-xs uppercase tracking-tight">
                    <span>Multi-Doctor Bundle Discount</span>
                    <span>-₹{(PRICES[billingCycle].extra * 3).toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 px-3 bg-emerald-50 dark:bg-emerald-900/10 rounded-xl border border-emerald-100 dark:border-emerald-900/30 animate-in fade-in slide-in-from-left-4">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-emerald-500" />
                      <span className="text-emerald-700 dark:text-emerald-400 text-[10px] font-black uppercase">Admin + 3 Doctors Active</span>
                    </div>
                    <span className="text-emerald-600 dark:text-emerald-400 font-black text-sm">FREE</span>
                  </div>
                </div>
              )}
              {selectedPlan === 'multiple' && extraDoctors > 0 && (
                <div className="flex justify-between items-center animate-in fade-in slide-in-from-right-4">
                  <span className="text-slate-500 text-sm">Extra Doctors ({extraDoctors})</span>
                  <span className="text-slate-700 dark:text-slate-300 font-bold">₹{extraDoctors * PRICES[billingCycle].extra}</span>
                </div>
              )}
              {billingCycle === 'yearly' && (
                <div className="flex justify-between items-center pt-2 text-emerald-600 font-bold text-xs uppercase">
                  <span>Annually (12 months)</span>
                  <span>x12</span>
                </div>
              )}
            </div>
            
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-gray-700">
               <div className="flex justify-between items-center text-slate-500">
                 <span className="text-sm font-bold">Subtotal (Base)</span>
                 <span className="font-bold">₹{getSubtotal(selectedPlan, extraDoctors).toLocaleString()}</span>
               </div>
               
               {credits > 0 && (
                 <div className="flex justify-between items-center text-blue-600 animate-pulse">
                   <span className="text-sm font-bold">Upgrade Credit Applied</span>
                   <span className="font-bold">-₹{Math.min(credits, getSubtotal(selectedPlan, extraDoctors)).toLocaleString()}</span>
                 </div>
               )}
               
               <div className="flex justify-between items-center text-slate-500">
                 <span className="text-sm font-bold">GST (18%)</span>
                 <span className="font-bold">₹{Math.round(Math.max(0, getSubtotal(selectedPlan, extraDoctors) - credits) * 0.18).toLocaleString()}</span>
               </div>
            </div>

            {selectedPlan === 'multiple' && !isAddSlotsMode && allStaff.filter(s => s.role === 'doctor').length > 0 && (
              <div className="pt-6 border-t border-slate-200 dark:border-gray-700 mt-6">
                <p className="text-sm font-bold text-slate-900 dark:text-white mb-1">Select Doctors to Renew</p>
                <p className="text-[10px] uppercase font-bold text-emerald-600 mb-4 tracking-widest bg-emerald-50 max-w-fit px-2 py-0.5 rounded-full border border-emerald-100">You selected {selectedDoctors.length} doctors</p>
                <div className="space-y-2 max-h-48 overflow-y-auto pr-2 custom-scrollbar">
                  {allStaff.filter(s => s.role === 'doctor').map(doc => (
                    <label key={doc.id} className="flex items-center justify-between p-3 rounded-xl border border-slate-100 dark:border-gray-700 bg-slate-50 dark:bg-gray-800 cursor-pointer hover:border-blue-300">
                       <div className="flex items-center gap-3">
                         <input 
                           type="checkbox" 
                           checked={selectedDoctors.includes(doc.id)} 
                           onChange={(e) => {
                             if (e.target.checked) setSelectedDoctors(prev => [...prev, doc.id]);
                             else setSelectedDoctors(prev => prev.filter(id => id !== doc.id));
                           }}
                           className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500"
                         />
                         <div>
                           <p className="text-sm font-bold text-slate-800 dark:text-white leading-none">{doc.name}</p>
                           <p className="text-[10px] text-slate-500 mt-1">{doc.email}</p>
                         </div>
                       </div>
                       {selectedDoctors.includes(doc.id) && <CheckCircle2 className="w-4 h-4 text-emerald-500" />}
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-between items-center pt-6 mt-6 border-t border-slate-200 dark:border-gray-700">
              <span className="text-slate-900 dark:text-white font-black text-xl">Total Payable</span>
              <span className="text-blue-600 font-black text-3xl">₹{calculateTotal(selectedPlan, extraDoctors).toLocaleString()}</span>
            </div>
          </div>

          <button
            onClick={handleRazorpayPayment}
            disabled={loading}
            className="w-full py-5 bg-slate-900 dark:bg-blue-600 hover:bg-slate-800 dark:hover:bg-blue-700 text-white font-black rounded-2xl shadow-xl hover:-translate-y-0.5 transition-all flex items-center justify-center gap-3 disabled:opacity-75"
          >
            {loading ? (
              <>
                <Loader2 className="w-6 h-6 animate-spin text-white/70" />
                <span className="text-lg">Processing...</span>
              </>
            ) : (
              <>
                <Smartphone className="w-6 h-6 text-blue-400 dark:text-white" />
                <span className="text-lg uppercase tracking-wider">Pay</span>
              </>
            )}
          </button>
        </div>
      )}

      {paymentStep === 'success' && (
        <div className="max-w-md w-full bg-white dark:bg-gray-800 rounded-[3rem] shadow-2xl p-12 flex flex-col items-center text-center animate-in bounce-in duration-700">
          <div className="w-24 h-24 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-500 rounded-full flex items-center justify-center mb-8 shadow-inner">
            <CheckCircle2 className="w-12 h-12" />
          </div>
          <h2 className="text-3xl font-black text-slate-900 dark:text-white mb-4 tracking-tight">Payment Successful!</h2>
          <p className="text-slate-500 dark:text-slate-400 text-lg mb-8 font-medium">Your clinic has been upgraded to <span className="text-blue-600 capitalize">{selectedPlan}</span>.</p>
          <div className="flex items-center gap-3 bg-blue-50 dark:bg-blue-900/20 px-6 py-3 rounded-2xl text-blue-600 dark:text-blue-400 font-bold">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span>Redirecting to Dashboard...</span>
          </div>
        </div>
      )}
    </div>
  );
};

export default PaymentPage;

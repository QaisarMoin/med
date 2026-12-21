import React from 'react';
import { useAuth } from '../context/AuthContext';
import { formatDateIST, formatTimeIST } from '../utils/date.util';
import { 
  Smartphone, 
  Wallet,
  Calendar, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight,
  ShieldCheck,
  Zap,
  Users,
  Plus,
  MessageSquare,
  CreditCard,
  Loader2,
  X
} from 'lucide-react';
import FeedbackModal from '../components/common/FeedbackModal';
import { useNavigate } from 'react-router-dom';
import api, { staffAPI } from '../services/api';
import { Helmet } from 'react-helmet';
import toast from 'react-hot-toast';
const Subscription = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const clinicInfo = user?.clinic_info;

  const { subscription_status, trial_end_date, subscription_end_date, plan_type, extra_doctors, billing_cycle } = clinicInfo || {};
  const { checkAuthStatus, loading: authLoading } = useAuth();
  
  const getTimeRemaining = () => {
    let targetDate = null;
    if (subscription_status === 'active') {
      targetDate = subscription_end_date;
    } else if (subscription_status === 'trial') {
      targetDate = trial_end_date;
    }
    
    if (!targetDate) return { days: 0, hours: 0, mins: 0, seconds: 0, total: 0, infinite: subscription_status === 'active' };
    
    const total = Date.parse(targetDate) - Date.parse(new Date());
    const seconds = Math.floor((total / 1000) % 60);
    const mins = Math.floor((total / (1000 * 60)) % 60);
    const hours = Math.floor((total / (1000 * 60 * 60)) % 24);
    const days = Math.floor(total / (1000 * 60 * 60 * 24));
    
    return { total, days, hours, mins, seconds, infinite: false };
  };

  const [timeLeft, setTimeLeft] = React.useState(getTimeRemaining());
  const [refreshing, setRefreshing] = React.useState(false);
  const [feedbackOpen, setFeedbackOpen] = React.useState(false);
  const [staff, setStaff] = React.useState([]);

  // Auto-renewal management state
  const [subDetails, setSubDetails] = React.useState(null);
  const [loadingDetails, setLoadingDetails] = React.useState(true);

  const fetchSubscriptionDetails = React.useCallback(async () => {
    try {
      const res = await api.get('/subscription/current');
      if (res.success) {
        setSubDetails(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch subscription details:', err);
    } finally {
      setLoadingDetails(false);
    }
  }, []);

  const handleRefresh = React.useCallback(async () => {
    setRefreshing(true);
    await checkAuthStatus();
    await fetchSubscriptionDetails();
    try {
      const res = await api.get('/auth/staff');
      if (res.success) setStaff(res.data);
    // eslint-disable-next-line no-unused-vars
    } catch (err) {
      // ignore empty catch
    }
    setTimeout(() => setRefreshing(false), 500);
  }, [checkAuthStatus, fetchSubscriptionDetails]);

  React.useEffect(() => {
    handleRefresh();
  }, [handleRefresh]);

  React.useEffect(() => {
    setTimeLeft(getTimeRemaining());
    const timer = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      const remaining = getTimeRemaining();
      setTimeLeft(remaining);
      // Auto refresh exactly when time is up to sync renewal status automatically!
      if (remaining.total <= 0 && remaining.total > -2000 && subscription_status !== 'expired') {
        handleRefresh();
      }
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicInfo]);

  const daysLeft = timeLeft.days;
  const isTrial = subscription_status === 'trial';
  const isExpired = subscription_status === 'expired' || (!timeLeft.infinite && timeLeft.total <= 0);

  const getPlanName = () => {
    if (isTrial) return 'Free Trial';
    const plan = plan_type === 'multiple' ? 'Multiple Doctor' : 'Single Doctor';
    return `${plan} Plan`;
  };

  const goToPayment = (isAddSlots = false) => {
    try {
      if (!navigate) {
        throw new Error('Navigation not available');
      }
      navigate('/payment', { 
        state: { 
          planType: plan_type || 'single', 
          billingCycle: billing_cycle || 'monthly', 
          extraDoctors: extra_doctors || 0,
          isAddSlotsMode: isAddSlots
        } 
      });
    } catch (err) {
      console.error('Navigation failed:', err);
      window.location.href = '/payment'; // Hard fallback
    }
  };

  const handleToggleAutoRenew = async () => {
    const nextStatus = !subDetails?.autoRenew;
    
    if (!nextStatus) {
      const confirmCancel = window.confirm(
        "Are you sure you want to cancel your automatic renewal? Your subscription will expire at the end of the term, and clinic access will be suspended unless reactivated."
      );
      if (!confirmCancel) return;
    }

    try {
      const res = await api.post('/subscription/update-autorenew', { autoRenew: nextStatus });
      if (res.success) {
        toast.success(res.message);
        await fetchSubscriptionDetails();
      } else {
        toast.error(res.message || 'Failed to update auto-renewal settings.');
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Error updating settings');
    }
  };

  const handleReactivateDoctor = async (doctorId) => {
    try {
      const response = await staffAPI.reactivateDoctor(doctorId);
      if (response && response.success) {
        toast.success(response.message || 'Doctor reactivated successfully');
        checkAuthStatus(); // refresh user and clinic context
        handleRefresh(); // refresh the staff list
      }
    } catch (err) {
      const msg = err.response?.data?.message || err.message || '';
      const isSlotError = err.response?.status === 403 || 
                          msg.toLowerCase().includes('limit') || 
                          msg.toLowerCase().includes('slot') || 
                          msg.toLowerCase().includes('purchase');

      if (isSlotError) {
         toast((t) => (
           <div className="flex flex-col gap-2">
             <p className="font-bold text-slate-900">Slot Limit Reached</p>
             <p className="text-sm text-slate-600">Purchase an additional slot to reactivate?</p>
             <div className="flex gap-2 mt-2">
               <button 
                 onClick={() => {
                   toast.dismiss(t.id);
                   navigate('/payment', { state: { planType: 'multiple', isAddSlotsMode: true, doctorIdToReactivate: doctorId }});
                 }}
                 className="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 rounded-lg text-sm font-bold transition-colors"
               >
                 Purchase Slot
               </button>
               <button 
                 onClick={() => toast.dismiss(t.id)} 
                 className="bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-sm font-bold transition-colors"
               >
                 Cancel
               </button>
             </div>
           </div>
         ), { duration: 8000, position: 'bottom-center' });
      } else {
        toast.error(msg || 'Failed to reactivate doctor. Please check your slot limits.');
      }
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
      <Helmet>
              <title>Clinic Dashboard - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight">Subscription</h1>
          <p className="text-gray-500 dark:text-gray-400">Manage your clinic's billing and plan details</p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setFeedbackOpen(true)}
            className="flex items-center gap-2 px-4 py-2 bg-white dark:bg-gray-800 border border-purple-100 dark:border-purple-900/30 text-purple-600 dark:text-purple-400 rounded-xl hover:bg-purple-50 transition-all shadow-sm font-bold text-sm"
          >
            <MessageSquare size={16} />
            Feedback
          </button>

          <button 
            onClick={handleRefresh}
            disabled={refreshing || authLoading}
            className="flex items-center gap-2 px-4 py-2 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 rounded-xl transition-all font-medium text-sm"
          >
            <Zap className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Syncing...' : 'Sync with Database'}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Current Plan Card */}
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] p-8 shadow-xl shadow-blue-500/5 border border-gray-100 dark:border-gray-700 relative overflow-hidden group">
            {/* Background Decorative element */}
            <div className="absolute -top-24 -right-24 w-64 h-64 bg-blue-500/5 rounded-full blur-3xl group-hover:bg-blue-500/10 transition-colors duration-500"></div>
            
            <div className="relative z-10">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-6">
                <div className={`p-3 rounded-2xl ${isTrial ? 'bg-amber-100 text-amber-600' : 'bg-blue-100 text-blue-600'}`}>
                  {isTrial ? <Zap className="w-6 h-6" /> : <ShieldCheck className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">
                    {getPlanName()}
                  </h3>
                  <p className="text-sm text-gray-500 font-medium">
                    {isTrial ? 'Full access to all features' : 
                     plan_type === 'multiple' ? `Base includes 3 Additional Doctors (+ ${extra_doctors || 0} extra slots)` :
                     `Single doctor access`}
                  </p>
                </div>
              </div>
                <div className={`px-4 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${isExpired ? 'bg-red-100 text-red-600' : 'bg-emerald-100 text-emerald-600'}`}>
                  {isExpired ? 'Expired' : 'Active'}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
                <div className="bg-gray-50 dark:bg-gray-900/50 p-6 rounded-3xl border border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-3 mb-2">
                    <Calendar className="w-4 h-4 text-gray-400" />
                    <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">
                      {isTrial ? 'Trial Time Remaining' : 'Plan Status'}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    {!isTrial ? (
                      <div className="flex flex-col">
                        <span className="text-3xl font-black text-emerald-500 uppercase tracking-tight flex items-center gap-2">
                          <ShieldCheck className="w-8 h-8 text-emerald-500 animate-bounce" style={{ animationDuration: '3s' }} />
                          ACTIVE
                        </span>
                        <span className="text-xs text-slate-400 mt-2 font-medium">
                          {subDetails?.autoRenew 
                            ? 'Renews automatically via saved card'
                            : 'Expires at the end of the current term'}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col">
                        <div className="flex items-baseline gap-2">
                          {timeLeft.infinite ? (
                            <span className="text-4xl font-black text-gray-900 dark:text-white">∞</span>
                          ) : (
                            <span className={`text-3xl font-black font-mono tracking-tight ${timeLeft.total <= 30000 ? 'text-red-500 animate-pulse' : timeLeft.total <= 3600000 ? 'text-amber-500' : 'text-gray-900 dark:text-white'}`}>
                              {timeLeft.total <= 0 ? (
                                '00h 00m 00s'
                              ) : (
                                <>
                                  {daysLeft > 0 && `${daysLeft}d `}
                                  {String(Math.max(0, timeLeft.hours)).padStart(2, '0')}h{' '}
                                  {String(Math.max(0, timeLeft.mins)).padStart(2, '0')}m{' '}
                                  {String(Math.max(0, timeLeft.seconds || 0)).padStart(2, '0')}s
                                </>
                              )}
                            </span>
                          )}
                        </div>
                        
                        {!timeLeft.infinite && (
                          <div className="mt-3 flex items-center gap-2">
                            {timeLeft.total <= 0 ? (
                              <div className="flex items-center gap-2 text-red-500 text-xs font-black animate-pulse">
                                <AlertCircle className="w-4 h-4" />
                                <span>Renewal pending check...</span>
                              </div>
                            ) : timeLeft.total <= 60000 ? (
                              <div className="flex items-center gap-2 text-red-500 text-xs font-black animate-pulse">
                                <Zap className="w-4 h-4" />
                                <span>Auto-renewal starting soon!</span>
                              </div>
                            ) : (
                              <div className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 text-xs font-medium">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                                <span>Auto-Renewal locks at 00s</span>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-gray-50 dark:bg-gray-900/50 p-6 rounded-3xl border border-gray-100 dark:border-gray-700">
                  <div className="flex items-center gap-3 mb-2">
                    <Wallet className="w-4 h-4 text-gray-400" />
                    <span className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-widest">Ending On</span>
                  </div>
                  <div className="text-xl font-bold text-gray-900 dark:text-white">
                    {timeLeft.infinite ? (
                      'Indefinite'
                    ) : (
                      <>
                        {formatDateIST(isTrial ? trial_end_date : subscription_end_date, 'D MMMM YYYY')}
                        <span className="text-sm font-medium text-gray-400 ml-2">
                          at {formatTimeIST(isTrial ? trial_end_date : subscription_end_date, 'hh:mm A')}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={goToPayment}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-2xl shadow-lg shadow-blue-500/25 transition-all flex items-center justify-center gap-2 group"
                >
                  {isTrial ? 'Upgrade to Premium' : 'Renew Subscription'}
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </button>
              </div>

              {/* Payment Security Info (Raw card storage disabled — payments handled via Razorpay Checkout) */}
              <div className="mt-8 pt-8 border-t border-slate-100 dark:border-gray-700">
                <h4 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2 mb-2">
                  <ShieldCheck className="w-5 h-5 text-indigo-600" />
                  Secure Checkout via Razorpay
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 leading-relaxed">
                  For your security, MedBrainix does not store credit/debit card numbers or CVVs. Use the Upgrade or Renew button above to complete payments securely with Razorpay.
                </p>
              </div>
            </div>
          </div>

          {/* Auto-Renewal Management Panel */}
          <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] p-8 shadow-xl shadow-blue-500/5 border border-gray-100 dark:border-gray-700 relative overflow-hidden">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-2xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600">
                  <CreditCard className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900 dark:text-white">Billing & Renewals</h3>
                  <p className="text-sm text-gray-500 font-medium">Manage renewal preferences and checkout</p>
                </div>
              </div>
            </div>

            {loadingDetails ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="w-8 h-8 text-indigo-600 animate-spin" />
              </div>
            ) : (
              <div className="space-y-6">
                {/* Auto-renew toggle card */}
                <div className="p-5 rounded-3xl bg-slate-50 dark:bg-gray-900/50 border border-slate-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <h4 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      Auto-Renewal Status
                      <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-bold tracking-wider ${subDetails?.autoRenew ? 'bg-emerald-100 text-emerald-600' : 'bg-amber-100 text-amber-600'}`}>
                        {subDetails?.autoRenew ? 'Active' : 'Disabled (Cancelled)'}
                      </span>
                    </h4>
                    <p className="text-xs text-gray-500 mt-1 leading-normal max-w-md">
                      {subDetails?.autoRenew 
                        ? 'Your plan is active until the end of your current term. You can renew anytime via Razorpay Checkout.'
                        : 'Auto-renewal is disabled. Renew via Razorpay Checkout before expiry to keep workspace access uninterrupted.'}
                    </p>
                  </div>
                  <div>
                    <button
                      onClick={handleToggleAutoRenew}
                      className={`px-5 py-2.5 rounded-xl font-bold text-xs transition-all shadow-sm ${
                        subDetails?.autoRenew
                          ? 'bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200'
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-indigo-600/10'
                      }`}
                    >
                      {subDetails?.autoRenew ? 'Cancel Subscription' : 'Reactivate Auto-Renewal'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Features Checklist */}
          <div className="bg-gray-50 dark:bg-gray-900/50 rounded-[2rem] p-8 border border-gray-100 dark:border-gray-700">
            <h4 className="text-lg font-bold text-gray-800 dark:text-white mb-6">Included in your plan</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {[
                'Unlimited AI Voice Consultations',
                'Patient Waiting Room Tracking',
                'Unlimited Patient Records',
                'Prescription Management',
                'Advanced Data Security',
                'Multi-user Staff Access'
              ].map((feature, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="bg-emerald-100 dark:bg-emerald-900/30 p-1 rounded-full">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  </div>
                  <span className="text-sm font-medium text-gray-700 dark:text-gray-300">{feature}</span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Info Column */}
        <div className="space-y-6">
          

          <div className="p-6 bg-white dark:bg-gray-800 rounded-3xl border border-gray-100 dark:border-gray-700">
            <h5 className="font-bold text-gray-900 dark:text-white mb-3">Subscription Policy</h5>
            <ul className="text-xs text-gray-500 dark:text-gray-400 space-y-3 leading-relaxed">
              <li>• Billing is processed monthly or annually.</li>
              <li>• You can cancel anytime to stop renewal.</li>
              <li>• Access continues until the end of the term.</li>
              <li>• Multi-clinic discounts are available upon request.</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Manage Doctors Section for Multiple Plan */}
      {plan_type === 'multiple' && (
        <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] shadow-xl border border-slate-100 dark:border-gray-700 overflow-hidden animate-in fade-in slide-in-from-bottom-6 duration-1000">
          <div className="p-8 border-b border-slate-50 dark:border-gray-700 bg-slate-50/50 dark:bg-gray-900/30 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-blue-600 text-white rounded-2xl shadow-lg shadow-blue-500/20">
                <Users className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-xl font-bold text-gray-900 dark:text-white">Manage Clinic Doctors</h3>
                <p className="text-sm text-gray-500 font-medium">Scaling your healthcare team</p>
              </div>
            </div>
            <div className="flex flex-col items-end">
              <span className="text-2xl font-black text-blue-600">{staff.filter(s => s.role === 'doctor' || s.role === 'admin').length} / {(plan_type === 'multiple' ? 4 : 1) + (extra_doctors || 0)}</span>
              <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400">Slots Filled</span>
            </div>
          </div>
          
          <div className="p-8 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {staff.filter(s => s.role === 'doctor' || s.role === 'admin').map((doc) => (
                <div key={doc.id} className="p-4 rounded-3xl bg-slate-50 dark:bg-gray-900/50 border border-slate-100 dark:border-gray-700 flex items-center gap-4 group hover:border-blue-200 dark:hover:border-blue-900/50 transition-all">
                  <div className="w-12 h-12 rounded-2xl bg-white dark:bg-gray-800 shadow-sm flex items-center justify-center text-blue-600 font-bold text-lg border border-slate-100 dark:border-gray-700">
                    {doc.name.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate flex items-center gap-2">
                      {doc.name} 
                      {doc.role === 'admin' && <span className="text-[10px] bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full uppercase">Admin</span>}
                      {doc.billing_status === 'suspended_by_plan' && <span className="text-[10px] bg-red-100 text-red-600 px-2 py-0.5 rounded-full uppercase">Suspended</span>}
                    </p>
                    <p className="text-xs text-slate-500 truncate">{doc.email}</p>
                  </div>
                  {doc.billing_status === 'suspended_by_plan' ? (
                    <button 
                      onClick={() => handleReactivateDoctor(doc.id)}
                      className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg shadow-md hover:-translate-y-0.5 transition-all"
                    >
                      Reactivate
                    </button>
                  ) : (
                    <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.5)]"></div>
                  )}
                </div>
              ))}
              
              {/* Empty Slots */}
              {Array.from({ length: Math.max(0, (plan_type === 'multiple' ? 4 : 1) + (extra_doctors || 0) - staff.filter(s => s.role === 'doctor' || s.role === 'admin').length) }).map((_, i) => (
                <div 
                  key={`empty-${i}`} 
                  onClick={() => navigate('/settings/team')}
                  className="p-4 rounded-3xl border-2 border-dashed border-slate-200 dark:border-gray-700 flex items-center justify-center gap-3 text-slate-400 hover:border-blue-400 hover:text-blue-500 transition-all cursor-pointer group"
                >
                  <Plus className="w-5 h-5 group-hover:scale-110 transition-transform" />
                  <span className="text-sm font-bold">Add Doctor</span>
                </div>
              ))}
            </div>

            <div className="bg-blue-50 dark:bg-blue-900/20 rounded-[2rem] p-6 flex flex-col md:flex-row items-center justify-between gap-6">
              <div className="flex items-center gap-4">
                <div className="w-12 h-12 bg-white dark:bg-gray-800 rounded-2xl flex items-center justify-center text-blue-600 shadow-sm">
                  <Plus className="w-6 h-6" />
                </div>
                <div>
                  <p className="font-bold text-blue-900 dark:text-blue-100">Need more doctor slots?</p>
                  <p className="text-sm text-blue-600/80 dark:text-blue-400/80 font-medium tracking-tight">Expand your clinic's capacity instantly.</p>
                </div>
              </div>
              <button 
                onClick={() => goToPayment(true)}
                className="px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white font-black rounded-2xl shadow-xl shadow-blue-500/20 hover:-translate-y-1 transition-all active:scale-95 whitespace-nowrap"
              >
                Add More Slots
              </button>
            </div>
          </div>
        </div>
      )}
      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
};

export default Subscription;

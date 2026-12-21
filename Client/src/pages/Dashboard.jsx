import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { patientAPI, staffAPI, statsAPI, doctorProfileAPI, billingAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { getUserAvatar } from '../utils/avatar.util';
import { Menu, Search, Maximize, Bell, Settings, CheckCircle, XCircle, ShieldAlert, MessageSquare, IndianRupee, ArrowRight } from 'lucide-react';
import { hasBillingModuleAccess, formatINR, getTodayIST } from '../utils/billing.util';
import { formatDateIST, formatTimeIST, getDateOffsetIST, toMomentIST } from '../utils/date.util';
import { useVisibilityPolling } from '../hooks/useVisibilityPolling';
import { LineChart, Line, XAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import FeedbackModal from '../components/common/FeedbackModal';
import { Helmet } from 'react-helmet';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export default function Dashboard() {
  // eslint-disable-next-line no-unused-vars
  const { user, logout, loading } = useAuth();
  const [patients, setPatients] = useState([]);
  const [activeStaff, setActiveStaff] = useState([]);
  const [stats, setStats] = useState(null);
  const [todayCollection, setTodayCollection] = useState(null);
  const [doctorProfile, setDoctorProfile] = useState(null);
  const canViewBilling = hasBillingModuleAccess(user);
  const showTodayCollectionCard = Boolean(canViewBilling && user?.role !== 'doctor');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [revenueFilter, setRevenueFilter] = useState(() => (user?.role === 'admin' ? 'today-ALL' : 'today-Me'));
  const hasUserChangedFilterRef = React.useRef(false);
  const [selectedStaffId, setSelectedStaffId] = useState('all');
  const [genderViewMode, setGenderViewMode] = useState('percent'); // 'percent' | 'count'
  
  const [showWarning, setShowWarning] = useState(false);
  const [daysLeft, setDaysLeft] = useState(0);

  useEffect(() => {
    if (!user?.role) return;
    if (!hasUserChangedFilterRef.current) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setRevenueFilter(user.role === 'admin' ? 'today-ALL' : 'today-Me');
      return;
    }
    if (user.role !== 'admin') {
      setRevenueFilter((prev) => (prev.endsWith('-ALL') ? prev.replace('-ALL', '-Me') : prev));
    }
  }, [user?.role]);

  useEffect(() => {
    if (user?.clinic_info?.subscription_status === 'trial' && user.clinic_info.trial_end_date) {
      const endDate = new Date(user.clinic_info.trial_end_date);
      const today = new Date();
      const diffTime = endDate.getTime() - today.getTime();
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      if (diffDays <= 4 && diffDays > 0) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setDaysLeft(diffDays);
        setShowWarning(true);
      }
    }
  }, [user]);

  useEffect(() => {
    let interval;
    
    const fetchRealPatients = async () => {
      try {
        // Fetch up to 30 patients to ensure we have enough after filtering
        const res = await patientAPI.getAllPatients({ 
          todayOnly: true, 
          limit: 30,
          source: 'Doctor Consultation page' 
        });
        const fetched = res?.data?.patients || [];
        
        // Filter out completed and cancelled patients to show only the active waiting queue
        const activeQueue = fetched.filter(
          (p) => p.status !== 'completed' && p.status !== 'cancelled'
        );
        
        setPatients(activeQueue.slice(0, 5));
      } catch (error) {
        console.error("Dashboard: Error fetching patients", error);
      }
    };

    const fetchActiveStaff = async () => {
      try {
        const docsRes = await staffAPI.getDoctors();
        const recsRes = await staffAPI.getReceptionists();

        const doctors = docsRes?.data?.doctors || docsRes?.data || docsRes || [];
        const receptionists = recsRes?.data?.receptionists || recsRes?.data || recsRes || [];

        // Filter active and slice top 3
        const activeDocs = Array.isArray(doctors) ? doctors.filter(d => Boolean(d.status === 'active' || !d.status)).slice(0, 3).map(d => ({ ...d, role: 'Doctor' })) : [];
        const activeRecs = Array.isArray(receptionists) ? receptionists.filter(r => Boolean(r.status === 'active' || !r.status)).slice(0, 3).map(r => ({ ...r, role: 'Receptionist' })) : [];

        setActiveStaff([...activeDocs, ...activeRecs].slice(0, 6)); // Top 3 of each
      } catch (error) {
         console.error("Dashboard: Error fetching staff list", error);
      }
    };

    const fetchDashboardStats = async () => {
      try {
        const res = await statsAPI.getDashboardStats(
          user?.role === 'admin' && selectedStaffId !== 'all'
            ? { staff_id: selectedStaffId }
            : {}
        );
        setStats(res?.data || res || null);
      } catch (error) {
        console.error("Dashboard: Error fetching stats", error);
      }
    };

    const fetchProfileData = async () => {
      if (user?.role === 'doctor' || user?.role === 'admin') {
        try {
           const res = await doctorProfileAPI.getProfile();
           setDoctorProfile(res?.data || null);
        } catch (error) {
           console.error("Dashboard: Error fetching doctor profile", error);
        }
      }
    };

    const fetchTodayCollection = async () => {
      if (!showTodayCollectionCard) return;
      try {
        const res = await billingAPI.dailyCollection(getTodayIST(), {
          headers: { 'X-No-Retry': 'true' }
        });
        if (res?.success) {
          setTodayCollection(res.data || null);
        }
      } catch (error) {
        console.debug("Dashboard: Error fetching today's collection", error);
      }
    };

    // Fetch only if user is loaded and authenticated; pause polling when tab is hidden (11.1)
    let cancelled = false;
    const handleVisibilityChange = () => {
      if (cancelled || loading || !user) return;
      if (document.visibilityState === 'hidden') {
        if (interval) {
          clearInterval(interval);
          interval = undefined;
        }
      } else {
        fetchRealPatients();
        fetchDashboardStats();
        fetchTodayCollection();
        if (!interval) {
          interval = setInterval(() => {
            if (document.visibilityState !== 'hidden') {
              fetchRealPatients();
              fetchDashboardStats();
              fetchTodayCollection();
            }
          }, 10000);
        }
      }
    };

    if (!loading && user) {
        fetchRealPatients();
        fetchActiveStaff();
        fetchDashboardStats();
        fetchProfileData();
        fetchTodayCollection();
        if (document.visibilityState !== 'hidden') {
          interval = setInterval(() => {
            if (document.visibilityState !== 'hidden') {
              fetchRealPatients();
              fetchDashboardStats();
              fetchTodayCollection();
            }
          }, 10000); // Auto-refresh every 10 seconds while visible
        }
        document.addEventListener('visibilitychange', handleVisibilityChange);
    }
    
    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [loading, user, selectedStaffId, showTodayCollectionCard]);

  const maleCount = parseInt(stats?.patients?.male || 0, 10);
  const femaleCount = parseInt(stats?.patients?.female || 0, 10);
  const otherCount = parseInt(stats?.patients?.other || 0, 10);
  const totalGenderCount = maleCount + femaleCount + otherCount;

  const malePct = totalGenderCount > 0 ? Number(((maleCount / totalGenderCount) * 100).toFixed(1)) : 0;
  const femalePct = totalGenderCount > 0 ? Number(((femaleCount / totalGenderCount) * 100).toFixed(1)) : 0;
  const otherPct = totalGenderCount > 0 ? Number(((otherCount / totalGenderCount) * 100).toFixed(1)) : 0;

  const dominantGender = femaleCount >= maleCount
    ? { label: 'Female', pct: femalePct }
    : { label: 'Male', pct: malePct };

  const dynamicGenderData = [
    { name: 'Male', value: maleCount, color: '#1d4ed8' },
    { name: 'Female', value: femaleCount, color: '#41b6b0' },
    ...(otherCount > 0 ? [{ name: 'Other', value: otherCount, color: '#8b5cf6' }] : []),
  ];

  const staffFilterOptions = React.useMemo(() => {
    const list = stats?.staff?.list;
    return Array.isArray(list) ? list : [];
  }, [stats?.staff?.list]);

  const selectedStaff = React.useMemo(() => {
    if (user?.role !== 'admin' || selectedStaffId === 'all') return null;
    return stats?.staff?.selected || staffFilterOptions.find(s => String(s.id) === String(selectedStaffId)) || null;
  }, [user?.role, selectedStaffId, stats?.staff?.selected, staffFilterOptions]);

  const isStaffFiltered = Boolean(user?.role === 'admin' && selectedStaffId !== 'all' && selectedStaff);
  const periodScope = revenueFilter.startsWith('today')
    ? 'today'
    : revenueFilter.startsWith('weekly')
      ? 'weekly'
      : revenueFilter.startsWith('yearly')
        ? 'yearly'
        : 'monthly';
  const effectivePeriodFilter = isStaffFiltered ? `${periodScope}-Me` : revenueFilter;

  const handleStaffFilterChange = (nextStaffId) => {
    hasUserChangedFilterRef.current = true;
    setSelectedStaffId(nextStaffId);
    if (nextStaffId !== 'all') {
      setRevenueFilter(`${periodScope}-Me`);
    } else {
      setRevenueFilter(`${periodScope}-ALL`);
    }
  };

  const dynamicRevenueData = React.useMemo(() => {
    const isMe = effectivePeriodFilter.includes('-Me');
    const isAdmin = user?.role === 'admin';
    const isDoctor = user?.role === 'doctor';
    const isReceptionist = user?.role === 'receptionist';
    const showRegChart = isStaffFiltered
      ? (selectedStaff.role === 'receptionist' || selectedStaff.role === 'admin')
      : isReceptionist;
    
    // Choose chart source based on role or selected staff filter
    let chartSource = stats?.chart?.rawRevenueChart; // default
    let dataKey = 'revenue_all';

    if (isStaffFiltered) {
      if (selectedStaff.role === 'doctor') {
        chartSource = stats?.chart?.rawRevenueChart;
        dataKey = 'revenue_me';
      } else {
        chartSource = stats?.chart?.rawRegistrationChart;
        dataKey = 'count_me';
      }
    } else if (isAdmin) {
      dataKey = isMe ? 'revenue_me' : 'revenue_all';
    } else if (isDoctor) {
      chartSource = stats?.chart?.rawRevenueChart;
      dataKey = 'revenue_me';
    } else if (isReceptionist) {
      chartSource = stats?.chart?.rawRegistrationChart;
      dataKey = isMe ? 'count_me' : 'count_all';
    }

    if (periodScope === 'today') {
      const hourlyChartSource = showRegChart
        ? stats?.chart?.rawHourlyRegistrationChart
        : stats?.chart?.rawHourlyRevenueChart;
      const byHour = new Map((hourlyChartSource || []).map((h) => [Number(h.hour), h]));
      return Array.from({ length: 24 }, (_, hr) => ({
        name: String(hr).padStart(2, '0'),
        value: byHour.get(hr)?.[dataKey] || 0,
      }));
    }

    if (periodScope === 'weekly') {
      const weeklyChartSource = showRegChart
        ? stats?.chart?.rawWeeklyRegistrationChart
        : stats?.chart?.rawWeeklyRevenueChart;
      if (Array.isArray(weeklyChartSource) && weeklyChartSource.length > 0) {
        return weeklyChartSource.map((entry) => ({
          name: formatDateIST(entry.date, 'DD MMM'),
          value: entry[dataKey] || 0,
        }));
      }
      return Array.from({ length: 7 }, (_, i) => {
        const dStr = getDateOffsetIST(i - 6);
        return {
          name: formatDateIST(dStr, 'DD MMM'),
          value: 0,
        };
      });
    }

    if (periodScope === 'monthly') {
      const dailyChartSource = showRegChart ? stats?.chart?.rawDailyRegistrationChart : stats?.chart?.rawDailyRevenueChart;
      if (!dailyChartSource) return [];
      const istNow = toMomentIST(new Date());
      const daysInMonth = istNow.daysInMonth();
      const dailyData = Array.from({ length: daysInMonth }, (_, i) => ({
        name: `${i + 1}`,
        value: 0
      }));
      dailyChartSource.forEach(entry => {
        if (entry.day >= 1 && entry.day <= daysInMonth) {
          dailyData[entry.day - 1].value = entry[dataKey] || 0;
        }
      });
      return dailyData;
    }

    if (!chartSource) return [];
    const monthsData = Array.from({ length: 12 }, (_, i) => ({
      name: MONTH_NAMES[i],
      value: 0
    }));
    chartSource.forEach(entry => {
      if (entry.month >= 1 && entry.month <= 12) {
        monthsData[entry.month - 1].value = entry[dataKey] || 0;
      }
    });
    return monthsData;
  }, [stats, effectivePeriodFilter, periodScope, user, isStaffFiltered, selectedStaff]);

  const displayValue = React.useMemo(() => {
    const role = user?.role;
    let source = stats?.revenue; // Admin & Doctor default (billing revenue)

    if (isStaffFiltered) {
      source = selectedStaff.role === 'doctor' ? stats?.revenue : stats?.registrations;
    } else if (role === 'receptionist') {
      source = stats?.registrations;
    }

    if (!source) return 0;

    switch(effectivePeriodFilter) {
      case 'today-ALL': return source.todayAll;
      case 'today-Me':  return source.todayMe;
      case 'weekly-ALL': return source.weeklyAll ?? 0;
      case 'weekly-Me':  return source.weeklyMe ?? 0;
      case 'monthly-ALL': return source.monthlyAll;
      case 'monthly-Me':  return source.monthlyMe;
      case 'yearly-ALL': return source.yearlyAll;
      case 'yearly-Me':  return source.yearlyMe;
      default: return 0;
    }
  }, [stats, effectivePeriodFilter, user, isStaffFiltered, selectedStaff]);

  const secondaryPeriodCount = React.useMemo(() => {
    if (isStaffFiltered) {
      if (selectedStaff.role === 'doctor') {
        const c = stats?.consultations?.[`${periodScope}Me`] ?? 0;
        return `${c} Consultation${c === 1 ? '' : 's'}`;
      }
      const rev = stats?.revenue?.[`${periodScope}Me`] ?? 0;
      if (selectedStaff.role === 'admin' && rev > 0) {
        return `Doctor Revenue: ${formatINR(rev)}`;
      }
      return null;
    }
    if (user?.role === 'doctor') {
      const c = stats?.consultations?.[`${periodScope}Me`] ?? 0;
      return `${c} Consultation${c === 1 ? '' : 's'}`;
    }
    return null;
  }, [isStaffFiltered, selectedStaff, stats, periodScope, user?.role]);

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-brand-500"></div>
      </div>
    );
  }

  return (
    <div className="bg-[#f8fafc] dark:bg-transparent
     font-sans text-slate-800 dark:text-gray-200 -mx-4 sm:-mx-6 -my-4 sm:-mb-6 min-h-[calc(100vh-1rem)]">
      <Helmet>
              <title>Clinic Dashboard - MedBrainix</title>
              <noscript>
    {`<iframe src="https://www.googletagmanager.com/ns.html?id=GTM-W6SVZHPK"
    height="0" width="0" style="display:none;visibility:hidden"></iframe>`}
  </noscript>
            </Helmet>
      {/* Top Header */}
      <header className="flex items-center justify-end px-8 py-4 bg-white dark:bg-gray-800 border-b border-gray-100 dark:border-gray-700 border">


        {/* <div className="flex items-center bg-gray-50 dark:bg-gray-900/50 rounded-full px-4 py-2.5 w-96 max-w-md hidden md:flex">
          <Menu className="w-5 h-5 text-gray-400 mr-4 cursor-pointer" />
          <Search className="w-4 h-4 text-gray-400 mr-2" />
          <input 
            type="text" 
            placeholder="Search" 
            className="bg-transparent border-none outline-none text-sm w-full text-gray-600 dark:text-gray-300 placeholder-gray-400 dark:placeholder-gray-500"
          />
        </div> */}
        {/* Mobile search fallback icon */}
        {/* <div className="md:hidden flex items-center bg-gray-50 dark:bg-gray-900/50 rounded-full p-2.5">
          <Menu className="w-5 h-5 text-gray-400 mr-2 cursor-pointer" />
          <Search className="w-5 h-5 text-gray-400" />
        </div> */}

        <div className="flex items-center space-x-6">
          {/* Feedback Button */}
          <button
            onClick={() => setFeedbackOpen(true)}
            title="Share Feedback"
            className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 rounded-lg hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors shadow-sm bg-white dark:bg-gray-800"
          >
            <MessageSquare className="w-4 h-4" />
            <span className="hidden sm:inline">Feedback</span>
          </button>

          <div className="flex items-center text-right mr-4">
            <div className="mr-3 hidden sm:block">
              <p className="text-sm font-semibold text-gray-800 dark:text-gray-100">{user?.name || 'Johen Doe'}</p>
              <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">{user?.role || 'ADMIN'}</p>
            </div>
            <img src={getUserAvatar(user)} alt="admin" className="w-10 h-10 rounded-full border border-gray-100 dark:border-gray-700 object-cover bg-white dark:bg-gray-800" />
          </div>
        </div>
      </header>

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* 10-day Warning Popup */}
      {showWarning && (
        <div className="bg-yellow-50 max-w-[1400px] mx-auto mt-4 mx-4 sm:mx-8 rounded-xl border border-yellow-200 p-4 flex flex-col sm:flex-row items-center justify-between shadow-sm animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="bg-yellow-100 p-2 rounded-lg text-yellow-600">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <p className="font-medium text-yellow-800">
              Your trial will expire in <span className="font-bold">{daysLeft} days</span>. Please upgrade.
            </p>
          </div>
          <button 
            onClick={() => window.location.href = '/payment'}
            className="mt-3 sm:mt-0 whitespace-nowrap px-5 py-2 sm:py-2 bg-yellow-400 hover:bg-yellow-500 text-yellow-900 font-bold rounded-lg transition-colors text-sm shadow-sm"
          >
            Upgrade Now
          </button>
        </div>
      )}

      {/* Main Content Grid */}
      <main className="p-4 sm:p-8 max-w-[1400px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8">
          
          {/* ----- LEFT COLUMN (6 cols) ----- */}
          <div className="lg:col-span-12 xl:col-span-6 flex flex-col gap-6 sm:gap-8">
            
            {/* Welcome Greeting */}
            <div className="flex flex-col sm:flex-row justify-between items-start pt-2 px-2 gap-4 sm:gap-0">
              <div>
                <h1 className="text-3xl font-bold text-brand-500 dark:text-brand-400 mb-2 sm:mb-3">Hi {user?.name?.split(' ')[0] || 'Mary'}</h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 leading-relaxed max-w-sm">
                  Welcome {user?.name || 'Mary gary'} We are proud to you with us.<br className="hidden sm:block" />
                  We all have faith that you'll deliver result & make us all proud.
                </p>
              </div>
              <p className="text-sm text-gray-400 font-medium">{formatDateIST(new Date(), 'D MMM YYYY')}</p>
            </div>

            {/* Today's Collection Card (Admin / Receptionist only; Doctors see My Revenue) */}
            {showTodayCollectionCard && (
              <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 sm:p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-gray-100 dark:border-gray-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-400">
                    <IndianRupee className="w-3.5 h-3.5 text-brand-500" />
                    <span>Today&apos;s Collection</span>
                  </div>
                  <p className="text-2xl sm:text-3xl font-extrabold font-mono text-brand-500 dark:text-brand-400">
                    {formatINR(todayCollection?.total_collected || 0)}
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold text-gray-600 dark:text-gray-300">
                    <span>Cash: <strong className="font-mono text-gray-900 dark:text-white">{formatINR(todayCollection?.cash || 0)}</strong></span>
                    <span className="text-gray-300 dark:text-gray-600">&bull;</span>
                    <span>UPI: <strong className="font-mono text-gray-900 dark:text-white">{formatINR(todayCollection?.upi || 0)}</strong></span>
                    <span className="text-gray-300 dark:text-gray-600">&bull;</span>
                    <span>Card: <strong className="font-mono text-gray-900 dark:text-white">{formatINR(todayCollection?.card || 0)}</strong></span>
                    <span className="text-gray-300 dark:text-gray-600">&bull;</span>
                    <span>Other: <strong className="font-mono text-gray-900 dark:text-white">{formatINR(todayCollection?.other || 0)}</strong></span>
                    {Number(todayCollection?.pending_balance || 0) > 0 && (
                      <>
                        <span className="text-gray-300 dark:text-gray-600">&bull;</span>
                        <span className="text-amber-600 dark:text-amber-400">
                          Pending: <strong className="font-mono">{formatINR(todayCollection.pending_balance)}</strong>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <Link
                  to="/billing"
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-xs sm:text-sm font-bold shadow-sm shadow-brand-500/20 transition-all whitespace-nowrap self-start sm:self-center"
                >
                  Open Billing
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            )}

            {/* Revenue Widget */}
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 sm:p-7 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-gray-100 dark:border-gray-700/50 flex-grow flex flex-col justify-between">
              <div className="flex flex-wrap justify-between items-center gap-3 mb-6 sm:mb-8">
                <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">
                  {isStaffFiltered
                    ? (selectedStaff.role === 'doctor'
                        ? `Revenue • ${selectedStaff.name}`
                        : `Registrations • ${selectedStaff.name}`)
                    : (user?.role === 'admin' ? 'Revenue' : (user?.role === 'doctor' ? 'My Revenue' : 'Registrations'))}
                </h2>
                <div className="flex flex-wrap items-center gap-2">
                  {user?.role === 'admin' && (
                    <select
                      className="bg-slate-100 dark:bg-gray-800 text-gray-800 dark:text-gray-100 border border-gray-200 dark:border-gray-600 px-3 py-1.5 sm:py-2 rounded-xl text-xs sm:text-sm font-bold outline-none cursor-pointer max-w-[200px] truncate"
                      value={selectedStaffId}
                      onChange={(e) => handleStaffFilterChange(e.target.value)}
                      title="Filter by Staff Name (Receptionist / Doctor / Admin)"
                    >
                      <option value="all">All Staff</option>
                      {staffFilterOptions.map((member) => {
                        const roleLabel = member.role === 'receptionist'
                          ? 'Receptionist'
                          : member.role === 'doctor'
                            ? 'Doctor'
                            : 'Admin';
                        return (
                          <option key={member.id} value={String(member.id)}>
                            {member.name} ({roleLabel})
                          </option>
                        );
                      })}
                    </select>
                  )}

                  <select
                    aria-label="Revenue period filter"
                    className="bg-brand-500 text-white px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl text-sm flex items-center font-bold shadow-sm shadow-brand-500/20 outline-none cursor-pointer appearance-none pr-8"
                    style={{ backgroundImage: 'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%23FFFFFF%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.4-12.8z%22%2F%3E%3C%2Fsvg%3E")', backgroundRepeat: 'no-repeat', backgroundPosition: 'right .7em top 50%', backgroundSize: '.65em auto' }}
                    value={effectivePeriodFilter}
                    onChange={(e) => {
                      hasUserChangedFilterRef.current = true;
                      setRevenueFilter(e.target.value);
                    }}
                  >
                    {isStaffFiltered ? (
                      <>
                        <option value="today-Me">Today</option>
                        <option value="weekly-Me">Weekly</option>
                        <option value="monthly-Me">Monthly</option>
                        <option value="yearly-Me">Yearly</option>
                      </>
                    ) : (
                      <>
                        {user?.role === 'admin' && <option value="today-ALL">Today - All</option>}
                        <option value="today-Me">Today - Me</option>
                        {user?.role === 'admin' && <option value="weekly-ALL">Weekly - All</option>}
                        <option value="weekly-Me">Weekly - Me</option>
                        {user?.role === 'admin' && <option value="monthly-ALL">Monthly - All</option>}
                        <option value="monthly-Me">Monthly - Me</option>
                        {user?.role === 'admin' && <option value="yearly-ALL">Yearly - All</option>}
                        <option value="yearly-Me">Yearly - Me</option>
                      </>
                    )}
                  </select>
                </div>
              </div>
              
              <div className="flex flex-wrap items-end gap-6 sm:gap-12 mb-6 sm:mb-8">
                <div>
                  <p className="text-xs sm:text-sm text-gray-400 font-bold mb-1 tracking-wider uppercase">Selected Period</p>
                  <div className="flex items-baseline gap-2.5">
                    <p className="text-2xl sm:text-3xl font-bold text-brand-500 dark:text-brand-400">
                      {isStaffFiltered
                        ? (selectedStaff.role === 'doctor' ? formatINR(displayValue) : (displayValue || 0))
                        : (user?.role === 'admin' || user?.role === 'doctor' ? formatINR(displayValue) : (displayValue || 0))}
                    </p>
                    {isStaffFiltered && selectedStaff.role !== 'doctor' && (
                      <span className="text-xs font-semibold text-gray-400">Patients Registered</span>
                    )}
                  </div>
                </div>
                {secondaryPeriodCount && (
                  <div className="px-3 py-1.5 rounded-xl bg-teal-50 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/40 text-xs font-bold text-teal-700 dark:text-teal-300">
                    {secondaryPeriodCount}
                  </div>
                )}
              </div>

              <div className="h-60 sm:h-72 w-full -ml-2 sm:-ml-4">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={dynamicRevenueData} margin={{ top: 10, right: 10, left: 20, bottom: 0 }}>
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      tick={{ fontSize: 12, fill: '#9ca3af', fontWeight: 500 }} 
                      dy={10} 
                      padding={{ left: 15, right: 15 }}
                      minTickGap={5}
                      interval="preserveStartEnd"
                    />
                    <Tooltip 
                      contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                      cursor={{ stroke: '#e5e7eb', strokeWidth: 1 }}
                      formatter={(value) => {
                        if (isStaffFiltered) {
                          return selectedStaff.role === 'doctor' ? [formatINR(value), 'Revenue'] : [value, 'Registrations'];
                        }
                        if (user?.role === 'admin' || user?.role === 'doctor') return [formatINR(value), 'Revenue'];
                        return [value, 'Registrations'];
                      }}
                    />
                    <Line 
                      type="monotone" 
                      dataKey="value" 
                      stroke="#41b6b0" 
                      strokeWidth={4} 
                      dot={{ r: 4, strokeWidth: 3, fill: '#fff', stroke: '#41b6b0' }} 
                      activeDot={{ r: 6, fill: '#41b6b0', stroke: '#fff', strokeWidth: 3 }} 
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

          </div>

          {/* ----- MIDDLE COLUMN (3 cols) ----- */}
          <div className="lg:col-span-6 xl:col-span-3 flex flex-col gap-6 sm:gap-8">
            
            {/* Today's Appointment */}
            <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-gray-100 dark:border-gray-700/50 flex flex-col h-[400px] xl:h-[530px]">
              <div className="p-5 sm:p-6 pb-2 sm:pb-4 border-b border-gray-50/50 sm:border-none">
                <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Today's Appointment</h2>
              </div>
              <div className="overflow-y-auto flex-grow px-4 sm:px-6 space-y-4 sm:space-y-6 pt-2 sm:pt-0 pb-6 scrollbar-hide">
                {patients.length > 0 ? patients.map((patient, index) => {
                   const timeString = formatTimeIST(patient.created_at, 'hh:mm A');
                   return (
                     <div key={patient.id} className={`flex items-center justify-between ${index !== patients.length - 1 ? 'pb-4 sm:pb-6 border-b border-gray-100 dark:border-gray-700' : ''}`}>
                       <div className="flex items-center space-x-3 sm:space-x-4">
                         <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-brand-100 text-brand-500 dark:text-brand-400 flex items-center justify-center font-bold flex-shrink-0">
                           {patient.name.charAt(0).toUpperCase()}
                         </div>
                         <div className="min-w-0">
                           <p className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate pr-2">{patient.name}</p>
                           <p className={`text-[10px] sm:text-[11px] font-bold mt-0.5 ${patient.status === 'cancelled' ? 'text-red-500' : 'text-brand-500 dark:text-brand-400'}`}>
                              {patient.status.toUpperCase()}
                           </p>
                         </div>
                       </div>
                       <div className="flex items-center space-x-1 sm:space-x-2 flex-shrink-0">
                         <div className="w-2 h-2 rounded-full bg-brand-400 mr-1.5 animate-pulse"></div>
                         <span className="text-xs sm:text-[13px] font-bold text-gray-600 dark:text-gray-300">{timeString}</span>
                       </div>
                     </div>
                   );
                }) : (
                  <div className="flex flex-col items-center justify-center h-full opacity-50">
                     <p className="text-sm font-semibold text-gray-500 dark:text-gray-400">No appointments today</p>
                  </div>
                )}
              </div>
            </div>

            {/* Patient Gender */}
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 sm:p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-gray-100 dark:border-gray-700/50 min-h-[225px] flex flex-col justify-between">
              <div className="flex justify-between items-center">
                <h2 className="text-base font-bold text-gray-800 dark:text-gray-100">Patient Gender</h2>
                <button
                  type="button"
                  onClick={() => setGenderViewMode((m) => (m === 'percent' ? 'count' : 'percent'))}
                  className="bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 px-3 py-1.5 rounded-xl text-xs font-bold hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors"
                >
                  View: {genderViewMode === 'percent' ? '%' : 'Count'}
                </button>
              </div>
              
              <div className="flex items-center justify-between flex-grow mt-4 gap-3">
                <div className="w-[105px] h-[105px] sm:w-[120px] sm:h-[120px] relative flex-shrink-0">
                   <ResponsiveContainer width="100%" height="100%">
                     <PieChart>
                       <Pie data={dynamicGenderData} innerRadius={35} outerRadius={50} paddingAngle={0} dataKey="value" stroke="none">
                         {dynamicGenderData.map((entry, index) => (
                           <Cell key={`cell-${index}`} fill={entry.color} />
                         ))}
                       </Pie>
                     </PieChart>
                   </ResponsiveContainer>
                   <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none text-center px-1">
                     {genderViewMode === 'percent' ? (
                       <>
                         <span className="text-sm sm:text-base font-extrabold text-brand-500 leading-tight">
                           {dominantGender.pct.toFixed(1)}%
                         </span>
                         <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide">
                           {totalGenderCount > 0 ? dominantGender.label : '—'}
                         </span>
                       </>
                     ) : (
                       <>
                         <span className="text-sm sm:text-base font-extrabold text-brand-500 leading-tight">
                           {totalGenderCount.toLocaleString('en-IN')}
                         </span>
                         <span className="text-[9px] font-bold text-gray-400 uppercase tracking-wide">
                           Total
                         </span>
                       </>
                     )}
                   </div>
                </div>
                
                <div className="space-y-3 pr-1 min-w-0">
                  <div>
                    <div className="flex items-center space-x-2">
                       <div className="w-2.5 h-2.5 rounded-full bg-[#1d4ed8] flex-shrink-0"></div>
                      <span className="text-sm sm:text-base font-bold text-gray-800 dark:text-gray-100 leading-none">
                        {genderViewMode === 'percent' ? `${malePct.toFixed(1)}%` : maleCount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[10px] sm:text-[11px] font-semibold text-gray-400 ml-4.5 mt-1">
                      Male ({genderViewMode === 'percent' ? maleCount.toLocaleString('en-IN') : `${malePct.toFixed(1)}%`})
                    </p>
                  </div>
                  <div>
                    <div className="flex items-center space-x-2">
                      <div className="w-2.5 h-2.5 rounded-full bg-[#41b6b0] flex-shrink-0"></div>
                      <span className="text-sm sm:text-base font-bold text-gray-800 dark:text-gray-100 leading-none">
                        {genderViewMode === 'percent' ? `${femalePct.toFixed(1)}%` : femaleCount.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="text-[10px] sm:text-[11px] font-semibold text-gray-400 ml-4.5 mt-1">
                      Female ({genderViewMode === 'percent' ? femaleCount.toLocaleString('en-IN') : `${femalePct.toFixed(1)}%`})
                    </p>
                  </div>
                  {otherCount > 0 && (
                    <div>
                      <div className="flex items-center space-x-2">
                        <div className="w-2.5 h-2.5 rounded-full bg-[#8b5cf6] flex-shrink-0"></div>
                        <span className="text-sm sm:text-base font-bold text-gray-800 dark:text-gray-100 leading-none">
                          {genderViewMode === 'percent' ? `${otherPct.toFixed(1)}%` : otherCount.toLocaleString('en-IN')}
                        </span>
                      </div>
                      <p className="text-[10px] sm:text-[11px] font-semibold text-gray-400 ml-4.5 mt-1">
                        Other ({genderViewMode === 'percent' ? otherCount.toLocaleString('en-IN') : `${otherPct.toFixed(1)}%`})
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

          </div>

          {/* ----- RIGHT COLUMN (3 cols) ----- */}
          <div className="lg:col-span-6 xl:col-span-3 flex flex-col gap-6 sm:gap-8">
            
            {/* Profile Widget */}
            <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 sm:p-6 shadow-[0_2px_10px_-3px_rgba(6,81,237,0.1)] border border-gray-100 dark:border-gray-700/50 flex flex-col min-h-[400px] xl:flex-grow">
               <div className="w-full flex justify-between items-start mb-6">
                 <h2 className="text-lg font-bold text-gray-800 dark:text-gray-100">Profile</h2>
                 {/* <button className="p-2 bg-gray-50 dark:bg-gray-900/50 rounded-xl text-gray-400 hover:text-gray-600 dark:text-gray-300 transition-colors"><Settings className="w-4 h-4" /></button> */}
               </div>
               
               <div className="flex flex-col items-center">
                  <img src={getUserAvatar(user)} alt="Doctor profile" className="w-[80px] h-[80px] sm:w-[100px] sm:h-[100px] rounded-full ring-4 ring-brand-50 ring-offset-2 mb-4 object-cover bg-white dark:bg-gray-800 p-1" />
                 <h3 className="text-xl sm:text-2xl font-bold text-gray-800 dark:text-gray-100 text-center mb-1">
                   {user?.role === 'receptionist'
                     ? (user?.name || 'Receptionist')
                     : (/^dr\.?\s/i.test(user?.name || '') ? user.name : `Dr. ${user?.name || 'Doctor'}`)}
                 </h3>
                 <p className="text-[12px] sm:text-[13px] font-medium text-gray-400 text-center mb-6 sm:mb-8">
                   {user?.role === 'receptionist'
                     ? 'Front Desk / Receptionist'
                     : (doctorProfile?.designation || user?.specialization || (user?.role === 'admin' ? 'Clinic Administrator' : 'Medical Doctor'))}
                 </p>
               </div>
               
               <div className="flex justify-center w-full mb-6 sm:mb-8 pb-6 sm:pb-8 border-b border-gray-100 dark:border-gray-700">
                 <div className="text-center">
                    <p className="text-[10px] sm:text-[11px] font-bold text-gray-400 mb-1.5 uppercase tracking-wide">Total Patients</p>
                    <p className="text-2xl sm:text-3xl font-bold text-brand-500 dark:text-brand-400">{(stats?.patients?.total || 0).toLocaleString('en-IN')}</p>
                 </div>
               </div>

               {/* Active Staff List (Replacing Reviews) */}
               <div className="flex-grow space-y-3 sm:space-y-4">
                 <h3 className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-4">Active Staff</h3>
                 
                 {activeStaff.length > 0 ? activeStaff.map((staff, idx) => (
                   <div key={`${staff.id}-${idx}`} className="flex items-start space-x-3 p-2 sm:p-3 bg-gray-50 dark:bg-gray-900/50/80 rounded-2xl hover:bg-gray-100 dark:bg-gray-800 transition-colors border border-gray-100 dark:border-gray-700/50">
                      <img src={getUserAvatar(staff)} alt={staff.name} className="w-10 h-10 sm:w-12 sm:h-12 rounded-full mt-0.5 object-cover flex-shrink-0 bg-white dark:bg-gray-800 shadow-sm" />
                      <div className="flex flex-col justify-center">
                        <p className="text-[13px] sm:text-sm font-bold text-gray-800 dark:text-gray-100 mb-0.5">{staff.name}</p>
                        <p className={`text-[10px] sm:text-[11px] font-bold leading-tight pr-2 ${staff.role === 'Doctor' ? 'text-brand-500 dark:text-brand-400' : 'text-orange-500'}`}>
                           {staff.role} {staff.specialization ? `• ${staff.specialization}` : ''}
                        </p>
                      </div>
                   </div>
                 )) : (
                   <div className="text-center py-4 opacity-50">
                     <p className="text-xs font-semibold text-gray-500 dark:text-gray-400">No active staff found.</p>
                   </div>
                 )}
               </div>
            </div>

            {/* Note: Patient file is specifically omitted as requested */}

          </div>

        </div>
      </main>
    </div>
  );
}

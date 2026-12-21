import React, { useState, useEffect, useCallback } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Receipt,
  Plus,
  Eye,
  CreditCard,
  Ban,
  Search,
  RotateCcw,
  Wallet,
  Smartphone,
  IndianRupee,
  Clock,
  ShieldAlert,
  Calendar,
  FilePlus2,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../context/AuthContext';
import { billingAPI, staffAPI, patientAPI } from '../services/api';
import {
  BILL_STATUSES,
  hasBillingModuleAccess,
  canCreateOrPayBill,
  canCancelBill,
  canEditOrRemoveBillItem,
  formatINR,
  formatBillDate,
  getTodayIST,
  getErrorMessage,
} from '../utils/billing.util';
import { formatDateIST } from '../utils/date.util';
import NewBillModal from '../components/billing/NewBillModal';
import BillReceipt from '../components/billing/BillReceipt';
import AddPaymentModal from '../components/billing/AddPaymentModal';
import CancelBillModal from '../components/billing/CancelBillModal';
import AddItemsModal from '../components/billing/AddItemsModal';
import BillItemRevisionModal from '../components/billing/BillItemRevisionModal';

const STATUS_STYLES = {
  PAID: 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  PARTIAL: 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  PENDING: 'bg-orange-50 dark:bg-orange-950/30 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800',
  CANCELLED: 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
};

const formatDoctorLabel = (name) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) return '';
  return /^dr\.?\s/i.test(trimmed) ? trimmed : `Dr. ${trimmed}`;
};

const getBillServiceLabel = (bill) => {
  if (Number(bill.items_count || 0) > 1) return '—';
  if (bill.bill_type === 'OPD') {
    const doc = formatDoctorLabel(bill.doctor_name);
    return doc ? `Consultation • ${doc}` : 'Consultation';
  }
  return bill.single_item_name || '—';
};

const BillingPage = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const hasAccess = hasBillingModuleAccess(user);
  const allowCreatePay = canCreateOrPayBill(user);
  const allowCancel = canCancelBill(user);
  const allowEditItems = canEditOrRemoveBillItem(user);

  const todayIST = getTodayIST();

  // Daily collection state
  const [collectionDate, setCollectionDate] = useState(todayIST);
  const [dailyReport, setDailyReport] = useState(null);
  const [loadingReport, setLoadingReport] = useState(true);

  // Doctors & Services dropdowns
  const [doctors, setDoctors] = useState([]);
  const [services, setServices] = useState([]);

  // Filters & Pagination
  const [filters, setFilters] = useState({
    from: todayIST,
    to: todayIST,
    status: '',
    bill_type: '',
    payment_mode: '',
    service_id: '',
    doctor_id: '',
    patient_code: '',
    search: '',
  });
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalRecords: 0,
  });

  // Bills list
  const [bills, setBills] = useState([]);
  const [loadingBills, setLoadingBills] = useState(true);

  // Modals
  const [newBillOpen, setNewBillOpen] = useState(false);
  const [preselectedPatient, setPreselectedPatient] = useState(null);
  const [preselectedBillType, setPreselectedBillType] = useState('SERVICE');
  const [receiptBill, setReceiptBill] = useState(null);
  const [loadingReceiptId, setLoadingReceiptId] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [cancelTarget, setCancelTarget] = useState(null);
  const [addItemsTarget, setAddItemsTarget] = useState(null);
  const [itemRevisionTarget, setItemRevisionTarget] = useState(null);

  const fetchDailyCollection = useCallback(async (targetDate) => {
    setLoadingReport(true);
    try {
      const res = await billingAPI.dailyCollection(targetDate);
      if (res?.success) {
        setDailyReport(res.data || null);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load daily collection'));
    } finally {
      setLoadingReport(false);
    }
  }, []);

  const fetchBills = useCallback(async (activeFilters, pageNum) => {
    setLoadingBills(true);
    try {
      const requestParams = {
        ...activeFilters,
        page: pageNum,
        limit: 20,
      };
      if (!activeFilters.from && !activeFilters.to) {
        requestParams.all_dates = 1;
      }
      const res = await billingAPI.listBills(requestParams);
      if (res?.success) {
        setBills(Array.isArray(res.data) ? res.data : []);
        if (res.pagination) {
          setPagination({
            currentPage: res.pagination.currentPage || pageNum,
            totalPages: res.pagination.totalPages || 1,
            totalRecords: res.pagination.totalRecords || 0,
          });
        }
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to load bills'));
    } finally {
      setLoadingBills(false);
    }
  }, []);

  // Load doctors and active services once
  useEffect(() => {
    if (!hasAccess) return;
    staffAPI
      .getDoctors()
      .then((res) => {
        const docs = res?.data?.doctors || res?.data || [];
        setDoctors(Array.isArray(docs) ? docs : []);
      })
      .catch(() => {});
    billingAPI
      .listServices({ active: 1 })
      .then((res) => {
        const list = res?.data || [];
        setServices(Array.isArray(list) ? list : []);
      })
      .catch(() => {});
  }, [hasAccess]);

  // Load daily collection when collectionDate changes
  useEffect(() => {
    if (!hasAccess) return;
    fetchDailyCollection(collectionDate);
  }, [hasAccess, collectionDate, fetchDailyCollection]);

  // Load bills when filters or page change
  useEffect(() => {
    if (!hasAccess) return;
    fetchBills(filters, page);
  }, [hasAccess, filters, page, fetchBills]);

  // Handle entry point from PatientRecords ("Create Bill" button with pre-selected patient)
  useEffect(() => {
    if (!hasAccess || !allowCreatePay) return;

    const statePatient = location.state?.createBillPatient;
    const stateBillType = location.state?.billType === 'OPD' ? 'OPD' : 'SERVICE';
    const paramPatientId = searchParams.get('patient_id');

    if (statePatient?.id) {
      setPreselectedPatient(statePatient);
      setPreselectedBillType(stateBillType);
      setNewBillOpen(true);
      navigate(location.pathname, { replace: true, state: {} });
      return;
    }

    if (paramPatientId) {
      patientAPI
        .getPatientById(paramPatientId)
        .then((res) => {
          const pat = res?.data?.patient || res?.data;
          if (pat?.id) {
            setPreselectedPatient(pat);
            setPreselectedBillType('SERVICE');
            setNewBillOpen(true);
          }
        })
        .catch((err) => {
          toast.error(getErrorMessage(err, 'Could not load selected patient'));
        })
        .finally(() => {
          const next = new URLSearchParams(searchParams);
          next.delete('patient_id');
          setSearchParams(next, { replace: true });
        });
    }
  }, [hasAccess, allowCreatePay, location.pathname, location.state, navigate, searchParams, setSearchParams]);

  const refreshAll = () => {
    fetchDailyCollection(collectionDate);
    fetchBills(filters, page);
  };

  const handleOpenReceipt = async (billRow) => {
    if (loadingReceiptId) return;
    setLoadingReceiptId(billRow.id);
    try {
      const res = await billingAPI.getBill(billRow.id);
      if (res?.success && res?.data) {
        setReceiptBill(res.data);
      }
    } catch (err) {
      toast.error(getErrorMessage(err, 'Failed to open bill receipt'));
    } finally {
      setLoadingReceiptId(null);
    }
  };

  const handleCollectionDateChange = (value) => {
    const nextDate = value || getTodayIST();
    setCollectionDate(nextDate);
    setFilters((prev) => ({
      ...prev,
      from: nextDate,
      to: nextDate,
    }));
    setPage(1);
  };

  const handleFilterChange = (field, value) => {
    const nextFilters = { ...filters, [field]: value };
    setFilters(nextFilters);
    if (
      (field === 'from' || field === 'to') &&
      nextFilters.from &&
      nextFilters.to &&
      nextFilters.from === nextFilters.to
    ) {
      setCollectionDate(nextFilters.from);
    }
    setPage(1);
  };

  const handleResetFilters = () => {
    const today = getTodayIST();
    setCollectionDate(today);
    setFilters({
      from: today,
      to: today,
      status: '',
      bill_type: '',
      payment_mode: '',
      service_id: '',
      doctor_id: '',
      patient_code: '',
      search: '',
    });
    setPage(1);
  };

  if (!hasAccess) {
    return (
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-10 text-center space-y-3">
        <ShieldAlert className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-gray-900 dark:text-white">Access Restricted</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          Your account role does not have access to the billing module.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-8">
      {/* Compact Page Header with Inline Payment Mode & Collection Summary */}
      <div className="bg-white dark:bg-gray-800/60 p-4 sm:px-5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center flex-shrink-0">
              <Receipt className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white leading-tight">
                Billing &amp; Receipts
              </h1>
              <p className="text-[11px] text-gray-400 mt-0.5">
                {dailyReport?.bills_count ?? 0} active bill(s) &middot; Billed: {formatINR(dailyReport?.total_billed || 0)}
                {(filters.from !== collectionDate || filters.to !== collectionDate) && (
                  <span className="ml-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                    &middot; Range:{' '}
                    {!filters.from && !filters.to
                      ? 'All Dates'
                      : `${filters.from ? formatDateIST(filters.from, 'DD MMM') : 'Start'}–${
                          filters.to ? formatDateIST(filters.to, 'DD MMM') : 'Today'
                        }`}
                  </span>
                )}
              </p>
            </div>
          </div>

          {/* Inline Payment Mode & Summary Pills in Header */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/40 flex items-center gap-1.5">
              <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-[10px] font-bold uppercase text-emerald-700 dark:text-emerald-300">Cash</span>
              <span className="text-xs font-extrabold font-mono text-gray-900 dark:text-white">
                {loadingReport ? '—' : formatINR(dailyReport?.cash || 0)}
              </span>
            </div>

            <div className="px-2.5 py-1.5 rounded-xl bg-indigo-50/80 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/40 flex items-center gap-1.5">
              <Smartphone className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
              <span className="text-[10px] font-bold uppercase text-indigo-700 dark:text-indigo-300">UPI</span>
              <span className="text-xs font-extrabold font-mono text-gray-900 dark:text-white">
                {loadingReport ? '—' : formatINR(dailyReport?.upi || 0)}
              </span>
            </div>

            <div className="px-2.5 py-1.5 rounded-xl bg-blue-50/80 dark:bg-blue-950/30 border border-blue-200/70 dark:border-blue-800/40 flex items-center gap-1.5">
              <CreditCard className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span className="text-[10px] font-bold uppercase text-blue-700 dark:text-blue-300">Card</span>
              <span className="text-xs font-extrabold font-mono text-gray-900 dark:text-white">
                {loadingReport ? '—' : formatINR(dailyReport?.card || 0)}
              </span>
            </div>

            <div className="px-2.5 py-1.5 rounded-xl bg-teal-50/80 dark:bg-teal-950/30 border border-teal-200/70 dark:border-teal-800/40 flex items-center gap-1.5">
              <IndianRupee className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span className="text-[10px] font-bold uppercase text-teal-700 dark:text-teal-300">Collected</span>
              <span className="text-xs font-extrabold font-mono text-teal-700 dark:text-teal-300">
                {loadingReport ? '—' : formatINR(dailyReport?.total_collected || 0)}
              </span>
            </div>

            <div className="px-2.5 py-1.5 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-800/40 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="text-[10px] font-bold uppercase text-amber-700 dark:text-amber-300">Pending</span>
              <span className="text-xs font-extrabold font-mono text-amber-700 dark:text-amber-300">
                {loadingReport ? '—' : formatINR(dailyReport?.pending_balance || 0)}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900">
              <Calendar className="w-3.5 h-3.5 text-gray-400" />
              <input
                type="date"
                aria-label="Daily collection date"
                value={collectionDate}
                onChange={(e) => handleCollectionDateChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-gray-800 dark:text-gray-100 focus:outline-none"
              />
            </div>

            {allowCreatePay && (
              <button
                type="button"
                onClick={() => {
                  setPreselectedPatient(null);
                  setPreselectedBillType('SERVICE');
                  setNewBillOpen(true);
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-[#6366f1] hover:bg-[#4f46e5] text-white text-xs font-bold shadow-md shadow-indigo-500/20 transition-all active:scale-95"
              >
                <Plus className="w-4 h-4" />
                New Bill
              </button>
            )}
          </div>
        </div>

        {/* Doctor-wise breakup pills */}
        {Array.isArray(dailyReport?.doctor_breakup) && dailyReport.doctor_breakup.length > 0 && (
          <div className="pt-2 border-t border-gray-100 dark:border-gray-700 flex flex-wrap items-center gap-2 text-xs">
            <span className="font-bold text-gray-500 dark:text-gray-400">Doctor Breakup:</span>
            {dailyReport.doctor_breakup.map((d, idx) => (
              <span
                key={d.doctor_id ?? `common-${idx}`}
                className="px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 font-medium"
              >
                {d.doctor_name}: <strong>{formatINR(d.total_amount)}</strong> ({d.bills_count})
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Filters Bar */}
      <div className="bg-white dark:bg-gray-800/60 p-3.5 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-9 gap-2.5 items-end">
          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">From</label>
            <input
              type="date"
              value={filters.from}
              onChange={(e) => handleFilterChange('from', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">To</label>
            <input
              type="date"
              value={filters.to}
              onChange={(e) => handleFilterChange('to', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) => handleFilterChange('status', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            >
              <option value="">All Statuses</option>
              {BILL_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Bill Type</label>
            <select
              aria-label="Filter by bill type"
              value={filters.bill_type}
              onChange={(e) => handleFilterChange('bill_type', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            >
              <option value="">All Types</option>
              <option value="OPD">OPD</option>
              <option value="SERVICE">Service</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Payment Mode</label>
            <select
              aria-label="Filter by payment mode"
              value={filters.payment_mode}
              onChange={(e) => handleFilterChange('payment_mode', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            >
              <option value="">All Modes</option>
              <option value="CASH">CASH</option>
              <option value="UPI">UPI</option>
              <option value="CARD">CARD</option>
              <option value="OTHER">OTHER</option>
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Service</label>
            <select
              aria-label="Filter by service"
              value={filters.service_id}
              onChange={(e) => handleFilterChange('service_id', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            >
              <option value="">All Services</option>
              {services.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">Doctor</label>
            <select
              value={filters.doctor_id}
              onChange={(e) => handleFilterChange('doctor_id', e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs font-medium text-gray-900 dark:text-white"
            >
              <option value="">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={String(d.id)}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold uppercase text-gray-400 mb-1">
              Search
            </label>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                aria-label="Search bills"
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                placeholder="Name, code or bill #"
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900 text-xs text-gray-900 dark:text-white"
              />
            </div>
          </div>

          <div>
            <button
              type="button"
              onClick={handleResetFilters}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
        </div>
      </div>

      {/* Bills Table Card */}
      <div className="bg-white dark:bg-gray-800/60 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
        {loadingBills ? (
          <div className="flex items-center justify-center h-64">
            <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-500" />
          </div>
        ) : bills.length === 0 ? (
          <div className="p-14 text-center text-gray-400 space-y-2">
            <Receipt className="w-12 h-12 mx-auto opacity-30" />
            <p className="text-sm font-medium">No bills found for the selected filters.</p>
          </div>
        ) : (
          <>
            {/* Desktop / Tablet Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[880px] text-left">
                <thead>
                  <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-[10.5px] font-bold uppercase tracking-wider text-gray-400">
                    <th className="px-5 py-3.5">Bill No</th>
                    <th className="px-4 py-3.5">Date</th>
                    <th className="px-4 py-3.5">Patient</th>
                    <th className="px-4 py-3.5">Service</th>
                    <th className="px-4 py-3.5 text-right">Final</th>
                    <th className="px-4 py-3.5 text-right">Received</th>
                    <th className="px-4 py-3.5 text-right">Balance</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-700 text-xs sm:text-sm">
                  {bills.map((bill) => {
                    const isCancelled = bill.status === 'CANCELLED';
                    const canAddPay =
                      allowCreatePay &&
                      !isCancelled &&
                      bill.status !== 'PAID' &&
                      Number(bill.balance_amount) > 0;
                    const canCancelThis = allowCancel && !isCancelled;

                    return (
                      <tr
                        key={bill.id}
                        className="hover:bg-gray-50 dark:hover:bg-gray-900/40 transition-colors"
                      >
                        <td className="px-5 py-3.5 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          <span>{bill.bill_number}</span>
                          {Number(bill.revision_count || 0) > 0 && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                              REVISED
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-gray-600 dark:text-gray-300 whitespace-nowrap">
                          {formatBillDate(bill.created_at)}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-bold text-gray-900 dark:text-white leading-tight">
                            {bill.patient_name || 'Patient'}
                          </p>
                          <p className="text-[11px] text-gray-500 dark:text-gray-400 font-mono">
                            {bill.patient_code} &middot; {bill.patient_phone || '—'}
                          </p>
                        </td>
                        <td className="px-4 py-3.5 text-xs font-medium text-gray-700 dark:text-gray-300">
                          {getBillServiceLabel(bill)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-bold text-gray-900 dark:text-white">
                          {formatINR(bill.final_amount)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {formatINR(bill.received_amount)}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-amber-600 dark:text-amber-400">
                          {formatINR(bill.balance_amount)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                              STATUS_STYLES[bill.status] || 'bg-gray-100 text-gray-700 border-gray-200'
                            }`}
                          >
                            {bill.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleOpenReceipt(bill)}
                              disabled={loadingReceiptId === bill.id}
                              title="View / Print Receipt"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 transition-colors"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              View
                            </button>

                            {allowCreatePay && !isCancelled && (
                              <button
                                type="button"
                                onClick={() => setAddItemsTarget(bill)}
                                title="Add Items"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 transition-colors"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" />
                                Add Items
                              </button>
                            )}

                            {canAddPay && (
                              <button
                                type="button"
                                onClick={() => setPaymentTarget(bill)}
                                title="Add Payment"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 transition-colors"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                Pay
                              </button>
                            )}

                            {canCancelThis && (
                              <button
                                type="button"
                                onClick={() => setCancelTarget(bill)}
                                title="Cancel Bill"
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-50 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400 hover:bg-rose-100 transition-colors"
                              >
                                <Ban className="w-3.5 h-3.5" />
                                Cancel
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-gray-100 dark:divide-gray-700">
              {bills.map((bill) => {
                const isCancelled = bill.status === 'CANCELLED';
                const canAddPay =
                  allowCreatePay &&
                  !isCancelled &&
                  bill.status !== 'PAID' &&
                  Number(bill.balance_amount) > 0;
                const canCancelThis = allowCancel && !isCancelled;

                return (
                  <div key={bill.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono font-bold text-sm text-indigo-600 dark:text-indigo-400">
                          {bill.bill_number}
                          {Number(bill.revision_count || 0) > 0 && (
                            <span className="ml-1.5 px-1.5 py-0.5 text-[9px] font-bold uppercase rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300">
                              REVISED
                            </span>
                          )}
                        </span>
                        <p className="text-sm font-bold text-gray-900 dark:text-white">
                          {bill.patient_name}
                        </p>
                        <p className="text-[11px] text-gray-500 dark:text-gray-400 font-mono">
                          {bill.patient_code} &middot; {bill.patient_phone || '—'}
                        </p>
                      </div>
                      <span
                        className={`inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                          STATUS_STYLES[bill.status] || 'bg-gray-100 text-gray-700'
                        }`}
                      >
                        {bill.status}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-xs bg-gray-50 dark:bg-gray-900/50 p-2.5 rounded-xl">
                      <div>
                        <span className="text-[10px] text-gray-400 block">Final</span>
                        <strong className="font-mono">{formatINR(bill.final_amount)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">Received</span>
                        <strong className="font-mono text-emerald-600">{formatINR(bill.received_amount)}</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-gray-400 block">Balance</span>
                        <strong className="font-mono text-amber-600">{formatINR(bill.balance_amount)}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <span className="text-[11px] text-gray-400">{formatBillDate(bill.created_at)}</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleOpenReceipt(bill)}
                          className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-50 text-indigo-600"
                        >
                          View / Print
                        </button>
                        {allowCreatePay && !isCancelled && (
                          <button
                            type="button"
                            onClick={() => setAddItemsTarget(bill)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-blue-50 text-blue-700"
                          >
                            Add Items
                          </button>
                        )}
                        {canAddPay && (
                          <button
                            type="button"
                            onClick={() => setPaymentTarget(bill)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-700"
                          >
                            Add Payment
                          </button>
                        )}
                        {canCancelThis && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(bill)}
                            className="px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-50 text-rose-600"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* Pagination */}
        {!loadingBills && pagination.totalRecords > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-gray-100 dark:border-gray-700">
            <p className="text-xs font-bold text-gray-400 uppercase tracking-wider">
              Page {pagination.currentPage} of {pagination.totalPages} &middot;{' '}
              {pagination.totalRecords} bill(s)
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3.5 py-1.5 rounded-xl border border-gray-200 dark:border-gray-700 text-xs font-bold text-gray-600 dark:text-gray-300 disabled:opacity-40"
              >
                &larr; Previous
              </button>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                className="px-3.5 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-900/30 text-xs font-bold text-indigo-600 dark:text-indigo-300 disabled:opacity-40"
              >
                Next &rarr;
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Modals */}
      {newBillOpen && allowCreatePay && (
        <NewBillModal
          initialPatient={preselectedPatient}
          doctors={doctors}
          billType={preselectedBillType}
          onClose={() => {
            setNewBillOpen(false);
            setPreselectedPatient(null);
            setPreselectedBillType('SERVICE');
          }}
          onCreated={(createdBill) => {
            refreshAll();
            if (createdBill) {
              setReceiptBill(createdBill);
            }
          }}
        />
      )}

      {receiptBill && (
        <BillReceipt
          bill={receiptBill}
          canPay={allowCreatePay}
          canCancel={allowCancel}
          canAddItems={allowCreatePay}
          canEditItems={allowEditItems}
          onClose={() => setReceiptBill(null)}
          onAddPayment={(b) => setPaymentTarget(b)}
          onCancelBill={(b) => setCancelTarget(b)}
          onAddItems={(b) => setAddItemsTarget(b)}
          onEditItem={(item, b) => setItemRevisionTarget({ mode: 'edit', bill: b, item })}
          onRemoveItem={(item, b) => setItemRevisionTarget({ mode: 'remove', bill: b, item })}
        />
      )}

      {addItemsTarget && allowCreatePay && (
        <AddItemsModal
          bill={addItemsTarget}
          doctors={doctors}
          onClose={() => setAddItemsTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAll();
            if (updatedBill) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}

      {itemRevisionTarget && allowEditItems && (
        <BillItemRevisionModal
          mode={itemRevisionTarget.mode}
          bill={itemRevisionTarget.bill}
          item={itemRevisionTarget.item}
          onClose={() => setItemRevisionTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAll();
            if (updatedBill) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}

      {paymentTarget && allowCreatePay && (
        <AddPaymentModal
          bill={paymentTarget}
          onClose={() => setPaymentTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAll();
            if (updatedBill && receiptBill?.id === updatedBill.id) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}

      {cancelTarget && allowCancel && (
        <CancelBillModal
          bill={cancelTarget}
          onClose={() => setCancelTarget(null)}
          onSuccess={(updatedBill) => {
            refreshAll();
            if (updatedBill && receiptBill?.id === updatedBill.id) {
              setReceiptBill(updatedBill);
            }
          }}
        />
      )}
    </div>
  );
};

export default BillingPage;


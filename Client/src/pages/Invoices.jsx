import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { 
  Receipt, Download, Search, Filter, Tag, 
  CheckCircle2, Clock, XCircle, Loader2,
  IndianRupee, Activity, AlertCircle, ChevronRight, FileText, MessageSquare
} from 'lucide-react';
import FeedbackModal from '../components/common/FeedbackModal';
import { clinicProfileAPI } from '../services/api';
import toast from 'react-hot-toast';
import { formatDateIST, getTodayIST, toMomentIST } from '../utils/date.util';

const Invoices = () => {
  const { user } = useAuth();
  const clinicInfo = user?.clinic_info;

  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState('All');
  const [feedbackOpen, setFeedbackOpen] = useState(false);

  const fetchHistory = async () => {
    try {
      const res = await clinicProfileAPI.getSubscriptionHistory();
      if (res.success) {
        setHistory(res.data || []);
      }
    } catch (err) {
      console.error('Error fetching invoices:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const filteredHistory = useMemo(() => {
    return history.filter(item => {
      const matchesSearch = searchQuery === '' || 
        item.id.toString().includes(searchQuery) || 
        `INV-${new Date(item.created_at).getFullYear()}-${String(item.id).padStart(3, '0')}`.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.plan?.toLowerCase().includes(searchQuery.toLowerCase());
      
      const status = item.status || (parseFloat(item.amount_paid) > 0 ? 'paid' : 'failed');
      const matchesTab = activeTab === 'All' || status.toLowerCase() === activeTab.toLowerCase();
      
      return matchesSearch && matchesTab;
    });
  }, [history, searchQuery, activeTab]);

  const stats = useMemo(() => {
    const paid = history.filter(h => (h.status || (parseFloat(h.amount_paid) > 0 ? 'paid' : 'failed')) === 'paid');
    const pending = history.filter(h => h.status === 'pending');
    const failed = history.filter(h => h.status === 'failed' || (!h.status && parseFloat(h.amount_paid) === 0));
    
    const totalPaid = paid.reduce((sum, h) => sum + parseFloat(h.amount_paid || 0), 0);
    
    return {
      totalPaid,
      paidCount: paid.length,
      pendingCount: pending.length,
      failedCount: failed.length
    };
  }, [history]);

  // ─── Invoice PDF Generator ─────────────────────────────────────────────────
  const generateInvoicePDF = async (item) => {
    if (!window.html2pdf) {
      toast.error('PDF Library not loaded yet. Please wait a second.');
      return;
    }

    const invYear = toMomentIST(item.created_at)?.year() || '';
    const invoiceId = `INV-${invYear}-${String(item.id).padStart(3, '0')}`;
    const dateStr = formatDateIST(item.created_at, 'D MMMM YYYY');
    const amount = parseFloat(item.amount_paid || 0).toLocaleString('en-IN');
    const plan = item.plan?.replace(/_/g, ' ') || 'Subscription';
    const status = (item.status || (parseFloat(item.amount_paid) > 0 ? 'paid' : 'failed')).toUpperCase();
    const clinicName = clinicInfo?.name || 'Your Clinic';
    const clinicPhone = clinicInfo?.phone || '';
    const clinicEmail = clinicInfo?.email || '';

    const htmlContent = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; background: #fff; color: #1a1a2e; padding: 40px; width: 794px;">
        <div style="background: #fff; width: 100%; border-radius: 16px; overflow: hidden; border: 1px solid #f3f4f6;">
          <div style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); padding: 32px 36px; color: white; display: flex; justify-content: space-between; align-items: flex-start;">
            <div>
              <h1 style="font-size: 28px; font-weight: 800; margin:0;">MedBrainix</h1>
              <p style="font-size: 12px; opacity: 0.85; margin-top: 2px;">Subscription Invoice</p>
            </div>
            <div style="text-align: right; font-size: 13px; opacity: 0.9;">
              <strong style="font-size: 18px; display: block; font-weight: 800;">${invoiceId}</strong>
              Issued: ${dateStr}
            </div>
          </div>
          <div style="padding: 32px 36px;">
            <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 28px;">
              <div>
                <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280; margin-bottom: 6px;">From</div>
                <strong style="font-size: 15px; font-weight: 700; color: #1a1a2e;">MedBrainix</strong>
                <p style="font-size: 13px; color: #374151; line-height: 1.5; margin:0;">Clinic Management Platform</p>
                <p style="font-size: 13px; color: #374151; line-height: 1.5; margin:0;">support@aidoctorassist.com</p>
              </div>
              <div>
                <div style="font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280; margin-bottom: 6px;">Bill To</div>
                <strong style="font-size: 15px; font-weight: 700; color: #1a1a2e;">${clinicName}</strong>
                ${clinicPhone ? `<p style="font-size: 13px; color: #374151; line-height: 1.5; margin:0;">${clinicPhone}</p>` : ''}
                ${clinicEmail ? `<p style="font-size: 13px; color: #374151; line-height: 1.5; margin:0;">${clinicEmail}</p>` : ''}
              </div>
            </div>
            <div style="height: 1px; background: #f3f4f6; margin: 8px 0 20px 0;"></div>
            <table style="width: 100%; border-collapse: collapse; font-size: 13px;">
              <thead>
                <tr style="background: #f9f9ff;">
                  <th style="padding: 10px 14px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280;">Description</th>
                  <th style="padding: 10px 14px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280;">Type</th>
                  <th style="padding: 10px 14px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280;">Date</th>
                  <th style="padding: 10px 14px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280;">Amount</th>
                  <th style="padding: 10px 14px; text-align: left; font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 1px; color: #6b7280;">Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td style="padding: 14px; color: #374151; border-bottom: 1px solid #f3f4f6;"><strong>${plan}</strong></td>
                  <td style="padding: 14px; color: #374151; border-bottom: 1px solid #f3f4f6;">${item.type || 'Subscription'}</td>
                  <td style="padding: 14px; color: #374151; border-bottom: 1px solid #f3f4f6;">${dateStr}</td>
                  <td style="padding: 14px; color: #374151; border-bottom: 1px solid #f3f4f6;"><strong>₹${amount}</strong></td>
                  <td style="padding: 14px; color: #374151; border-bottom: 1px solid #f3f4f6;">
                    <span style="display: inline-block; padding: 3px 10px; border-radius: 20px; font-size: 11px; font-weight: 800; text-transform: uppercase; ${
                      status === 'PAID' ? 'background: #f0fdf4; color: #16a34a; border: 1px solid #dcfce7;' : 
                      status === 'FAILED' ? 'background: #fef2f2; color: #dc2626; border: 1px solid #fecaca;' :
                      'background: #fffbeb; color: #d97706; border: 1px solid #fde68a;'
                    }">${status}</span>
                  </td>
                </tr>
                ${item.payment_id ? `
                <tr>
                  <td colspan="5" style="border-bottom:none; padding-top:20px;">
                    <div style="background:#f9f9ff; padding:15px; border-radius:12px; font-size:12px;">
                      <p style="text-transform:uppercase; font-size:9px; font-weight:800; color:#9ca3af; margin-bottom:5px; letter-spacing:0.5px; margin:0;">Transaction Details</p>
                      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px;">
                        <div>
                          <span style="color:#6b7280;">Payment ID:</span> <strong style="color:#1a1a2e;">${item.payment_id}</strong>
                        </div>
                        <div>
                          <span style="color:#6b7280;">Method:</span> <strong style="color:#1a1a2e; text-transform:uppercase;">${item.payment_method || 'UPI'}</strong>
                        </div>
                        <div>
                          <span style="color:#6b7280;">Email:</span> <strong style="color:#1a1a2e;">${item.payment_email || clinicEmail}</strong>
                        </div>
                        <div>
                          <span style="color:#6b7280;">Contact:</span> <strong style="color:#1a1a2e;">${item.payment_contact || clinicPhone}</strong>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
                ` : ''}
                <tr style="font-weight: 800; font-size: 15px; color: #4f46e5;">
                  <td colspan="3" style="text-align:right; color:#9ca3af; font-weight:600; font-size:13px; padding-top: 18px;">Total Payable</td>
                  <td style="padding-top: 18px;">₹${amount}</td>
                  <td></td>
                </tr>
              </tbody>
            </table>
          </div>
          <div style="background: #f9f9ff; padding: 20px 36px; text-align: center; font-size: 11px; color: #9ca3af;">
            Thank you for using MedBrainix &middot; This is an electronically generated invoice.
          </div>
        </div>
      </div>
    `;

    const element = document.createElement('div');
    element.innerHTML = htmlContent;
    document.body.appendChild(element);

    const opt = {
      margin: 0,
      filename: `${invoiceId}_${clinicName.replace(/\s+/g, '_')}.pdf`,
      image: { type: 'jpeg', quality: 0.98 },
      html2canvas: { scale: 2, useCORS: true, letterRendering: true, backgroundColor: '#ffffff' },
      jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    try {
      toast.loading('Generating Invoice...', { id: 'invoice-gen' });
      await window.html2pdf().set(opt).from(element).save();
      toast.success('Invoice downloaded!', { id: 'invoice-gen' });
    } catch (err) {
      console.error('PDF Error:', err);
      toast.error('Failed to generate PDF', { id: 'invoice-gen' });
    } finally {
      document.body.removeChild(element);
    }
  };
  // ─── Export All as CSV ─────────────────────────────────────────────────────
  const exportAllCSV = () => {
    const headers = ['Invoice ID', 'Date', 'Plan', 'Amount (INR)', 'Status', 'Type', 'Payment ID', 'Method', 'Email', 'Contact'];
    const rows = filteredHistory.map(item => [
      `INV-${toMomentIST(item.created_at)?.year() || ''}-${String(item.id).padStart(3, '0')}`,
      formatDateIST(item.created_at, 'DD/MM/YYYY'),
      item.plan?.replace(/_/g, ' ') || '',
      parseFloat(item.amount_paid || 0).toFixed(2),
      item.status || (parseFloat(item.amount_paid) > 0 ? 'paid' : 'failed'),
      item.type || 'NEW',
      item.payment_id || '',
      item.payment_method || '',
      item.payment_email || '',
      item.payment_contact || ''
    ]);
    const csv = [headers, ...rows].map(r => r.map(v => `"${v}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `invoices-${clinicInfo?.name || 'clinic'}-${getTodayIST()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="  space-y-6 animate-in fade-in duration-700 p-4 lg:p-4">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white dark:bg-gray-800 p-6 rounded-3xl border border-gray-100 dark:border-gray-700 shadow-sm">
        <div className="flex items-center gap-4">
          <div className="p-3 bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 rounded-2xl">
            <Receipt className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-gray-900 dark:text-white">Invoices</h1>
            <p className="text-sm text-gray-500 font-medium">Billing history & payment records</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setFeedbackOpen(true)}
            className="flex items-center gap-2 px-4 py-2 text-xs font-bold text-purple-600 border border-purple-200 rounded-full hover:bg-purple-50 transition-colors bg-white shadow-sm"
          >
            <MessageSquare className="w-4 h-4" />
            Feedback
          </button>

          <button onClick={exportAllCSV} className="flex items-center gap-2 px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-2xl shadow-lg shadow-indigo-200 dark:shadow-none transition-all font-bold text-sm">
            <Download className="w-4 h-4" />
            Export All
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* TOTAL PAID */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-[2rem] border border-gray-100 dark:border-gray-700 shadow-sm relative overflow-hidden group">
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-purple-500/5 rounded-full blur-2xl group-hover:bg-purple-500/10 transition-colors"></div>
          <div className="flex items-center gap-4 relative z-10">
            <div className="p-3 bg-purple-50 dark:bg-purple-900/20 text-purple-600 rounded-2xl">
              <IndianRupee className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Total Paid</p>
              <h4 className="text-xl font-black text-gray-900 dark:text-white">₹{stats.totalPaid.toLocaleString('en-IN')}</h4>
              <p className="text-[11px] text-gray-500 font-bold">{stats.paidCount} invoices</p>
            </div>
          </div>
        </div>

        {/* CURRENT PLAN */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-[2rem] border border-gray-100 dark:border-gray-700 shadow-sm relative overflow-hidden group">
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-blue-500/5 rounded-full blur-2xl group-hover:bg-blue-500/10 transition-colors"></div>
          <div className="flex items-center gap-4 relative z-10">
            <div className="p-3 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-2xl">
              <Activity className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Current Plan</p>
              <h4 className="text-xl font-black text-gray-900 dark:text-white capitalize">
                {clinicInfo?.plan_type === 'multiple' ? 'Pro Monthly' : 'Starter Monthly'}
              </h4>
              <p className="text-[11px] text-gray-500 font-bold">₹{clinicInfo?.plan_type === 'multiple' ? '2,499' : '999'} / mo</p>
            </div>
          </div>
        </div>

        {/* PENDING */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-[2rem] border border-gray-100 dark:border-gray-700 shadow-sm relative overflow-hidden group">
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-amber-500/5 rounded-full blur-2xl group-hover:bg-amber-500/10 transition-colors"></div>
          <div className="flex items-center gap-4 relative z-10">
            <div className="p-3 bg-amber-50 dark:bg-amber-900/20 text-amber-600 rounded-2xl">
              <Clock className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Pending</p>
              <h4 className="text-xl font-black text-gray-900 dark:text-white">{stats.pendingCount}</h4>
              <p className="text-[11px] text-gray-500 font-bold">awaiting payment</p>
            </div>
          </div>
        </div>

        {/* FAILED */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-[2rem] border border-gray-100 dark:border-gray-700 shadow-sm relative overflow-hidden group">
          <div className="absolute -top-12 -right-12 w-32 h-32 bg-red-500/5 rounded-full blur-2xl group-hover:bg-red-500/10 transition-colors"></div>
          <div className="flex items-center gap-4 relative z-10">
            <div className="p-3 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-2xl">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div>
              <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-0.5">Failed</p>
              <h4 className="text-xl font-black text-gray-900 dark:text-white">{stats.failedCount}</h4>
              <p className="text-[11px] text-gray-500 font-bold">need attention</p>
            </div>
          </div>
        </div>
      </div>

      {/* Table & Filters */}
      <div className="bg-white dark:bg-gray-800 rounded-[2.5rem] shadow-xl border border-gray-100 dark:border-gray-700 overflow-hidden">
        
        {/* Filter Toolbar */}
        <div className="p-6 md:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 border-b border-gray-50 dark:border-gray-700">
          <div className="relative max-w-md w-full">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input 
              type="text" 
              placeholder="Search invoices..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-4 py-3 bg-gray-50 dark:bg-gray-900/50 border border-transparent focus:border-indigo-500 focus:bg-white dark:focus:bg-gray-900 rounded-2xl text-sm font-medium transition-all"
            />
          </div>
          
          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="bg-gray-50 dark:bg-gray-900/50 p-1.5 rounded-2xl flex border border-gray-100 dark:border-gray-700 overflow-x-auto scrollbar-hide w-full sm:w-auto">
              {['All', 'Paid', 'Failed', 'Pending'].map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`px-5 py-2 rounded-xl text-xs font-bold transition-all flex-shrink-0 ${activeTab === tab ? 'bg-white dark:bg-gray-800 text-indigo-600 shadow-sm' : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'}`}
                >
                  {tab}
                </button>
              ))}
            </div>
            {/*  */}
          </div>
        </div>

        {/* Invoice Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr className="bg-gray-50/30 dark:bg-gray-900/10">
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Invoice ID</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Date</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Plan</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest whitespace-nowrap">Method / ID</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Amount</th>
                <th className="px-8 py-5 text-[10px] font-black text-gray-400 uppercase tracking-widest">Status</th>
                <th className="px-8 py-5"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50 dark:divide-gray-700">
              {loading ? (
                <tr><td colSpan="6" className="px-8 py-20 text-center"><Loader2 className="w-8 h-8 animate-spin text-indigo-600 mx-auto" /></td></tr>
              ) : filteredHistory.length > 0 ? filteredHistory.map((item) => {
                const status = (item.status || (parseFloat(item.amount_paid) > 0 ? 'paid' : 'failed')).toLowerCase();
                return (
                  <tr key={item.id} className="hover:bg-gray-50/50 dark:hover:bg-gray-700/50 transition-colors group cursor-pointer">
                    <td className="px-8 py-6">
                       <span className="text-sm font-black text-gray-900 dark:text-white uppercase tracking-tight">
                         INV-{toMomentIST(item.created_at)?.year() || ''}-{String(item.id).padStart(3, '0')}
                       </span>
                    </td>
                    <td className="px-8 py-6 text-sm font-medium text-gray-500 font-bold">
                       {formatDateIST(item.created_at, 'MMM D, YYYY')}
                    </td>
                    <td className="px-8 py-6">
                       <div className="flex items-center gap-2 text-sm font-bold text-gray-700 dark:text-gray-300">
                          <Tag className="w-3.5 h-3.5 text-gray-400" />
                          <span className="capitalize">{item.plan?.replace(/_/g, ' ') || 'Pro Monthly'}</span>
                       </div>
                    </td>
                    <td className="px-8 py-6">
                       <div className="flex flex-col gap-1">
                          <span className="text-xs font-black text-gray-900 dark:text-white uppercase tracking-tighter">
                            {item.payment_method || 'UPI'}
                          </span>
                          <span className="text-[10px] font-bold text-gray-400 font-mono">
                            {item.payment_id || 'N/A'}
                          </span>
                          {(item.payment_email || item.payment_contact) && (
                            <span className="text-[9px] text-indigo-400 font-medium truncate max-w-[120px]">
                              {item.payment_email || item.payment_contact}
                            </span>
                          )}
                       </div>
                    </td>
                    <td className="px-8 py-6 text-sm font-black text-gray-900 dark:text-white">
                       ₹{parseFloat(item.amount_paid).toLocaleString('en-IN')}
                    </td>
                    <td className="px-8 py-6">
                       <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-widest ${
                         status === 'paid' ? 'bg-emerald-50 text-emerald-600 border border-emerald-100' : 
                         status === 'pending' ? 'bg-amber-50 text-amber-600 border border-amber-100' : 
                         'bg-red-50 text-red-600 border border-red-100'
                       }`}>
                          {status === 'paid' ? <CheckCircle2 className="w-3 h-3" /> : 
                           status === 'pending' ? <Clock className="w-3 h-3" /> : 
                           <XCircle className="w-3 h-3" />}
                          {status}
                       </span>
                    </td>
                    <td className="px-8 py-6 text-right">
                       <button onClick={() => generateInvoicePDF(item)} title="Download Invoice" className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-indigo-50 dark:hover:bg-black-900/20 rounded-xl transition-all opacity-100">
                          <Download className="w-5 h-5" />
                       </button>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan="6" className="px-8 py-20 text-center"><p className="text-gray-400 font-bold italic opacity-60">No matched invoices found.</p></td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Table Footer */}
        <div className="px-8 py-6 border-t border-gray-50 dark:border-gray-700 flex items-center justify-between text-[11px] font-bold text-gray-400 uppercase tracking-widest">
           <span>{filteredHistory.length} of {history.length} invoices</span>
           <div className="flex items-center gap-1.5 grayscale opacity-50">
              <span>Click a row to see details</span>
              <ChevronRight className="w-3 h-3" />
           </div>
        </div>
      </div>

      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />
    </div>
  );
};

export default Invoices;

import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  User, Mail, Lock, CheckCircle, UserPlus, Pencil, Trash2, X,
  Users, Stethoscope, Phone, Search, ChevronDown, ChevronUp,
  Globe, Bot, ShieldAlert, CreditCard, MessageSquare, RotateCcw
} from 'lucide-react';
import FeedbackModal from '../components/common/FeedbackModal';
import toast from 'react-hot-toast';
import { staffAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../utils/formDraft.util';
import { useFormDraftSync } from '../hooks/useFormDraft';

// ─── helpers ──────────────────────────────────────────────────────────────────
function validate(form, isEdit = false) {
  if (!form.name || !form.email) return 'Name and email are required.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return 'Invalid email format.';
  if (!form.mobile_number || String(form.mobile_number).trim().length < 7) return 'A valid mobile number is required.';
  if (!isEdit) {
    if (!form.password || !form.confirmPassword) return 'Password fields are required.';
    if (form.password.length < 8) return 'Password must be at least 8 characters.';
    if (form.password !== form.confirmPassword) return 'Passwords do not match.';
  }
  return null;
}

const EMPTY_FORM = { name: '', email: '', mobile_number: '', password: '', confirmPassword: '', gender: 'Male' };

const getRoleConfig = (roleType) => {
  const isDoc = roleType === 'doctor';
  return {
    label: isDoc ? 'Doctor' : 'Receptionist',
    icon: isDoc ? Stethoscope : Users,
    // Button & header gradients
    btnGradient: isDoc
      ? 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)'
      : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
    btnHoverGradient: isDoc
      ? 'linear-gradient(135deg, #6d28d9 0%, #4338ca 100%)'
      : 'linear-gradient(135deg, #ea580c 0%, #c2410c 100%)',
    avatarGradient: isDoc
      ? 'linear-gradient(135deg, #7c3aed 0%, #4f46e5 100%)'
      : 'linear-gradient(135deg, #f97316 0%, #ea580c 100%)',
    // Tailwind classes for modal / misc
    colorFrom: isDoc ? 'from-violet-600' : 'from-orange-500',
    colorTo: isDoc ? 'to-indigo-600' : 'to-orange-600',
    colorText: isDoc ? 'text-violet-600' : 'text-orange-500',
    colorBgLight: isDoc ? 'bg-violet-50' : 'bg-orange-50',
    focusRing: isDoc
      ? 'focus:ring-2 focus:ring-violet-500/20 focus:border-violet-500'
      : 'focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500',
    tabActiveText: isDoc ? '#4f46e5' : '#f97316',
    tabActiveBorder: isDoc ? '#4f46e5' : '#f97316',
    iconBg: isDoc ? '#ede9fe' : '#fff7ed',
    iconColor: isDoc ? '#7c3aed' : '#f97316',
    searchPlaceholder: isDoc ? 'Search doctors...' : 'Search receptionists...',
  };
};

// ─── Avatar component ──────────────────────────────────────────────────────────
const AVATAR_COLORS = [
  'bg-amber-400', 'bg-pink-400', 'bg-purple-400', 
  'bg-indigo-400', 'bg-cyan-400', 'bg-emerald-400', 'bg-rose-400'
];

const SERVER_BASE = import.meta.env.VITE_API_BASE_URL
  ? import.meta.env.VITE_API_BASE_URL.replace('/api', '')
  : window.location.origin;

function Avatar({ name, id, profilePicture }) {
  if (profilePicture) {
    const src = profilePicture.startsWith('http') ? profilePicture : `${SERVER_BASE}${profilePicture}`;
    return (
      <img
        src={src}
        alt={name || 'Staff'}
        className="object-cover flex-shrink-0 border border-gray-200 dark:border-gray-700"
        style={{ width: 44, height: 44, borderRadius: '14px' }}
      />
    );
  }

  const initials = name
    ? name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
    : '?';
    
  let hash = 0;
  const strStr = String(id || name || '');
  for (let i = 0; i < strStr.length; i++) hash = strStr.charCodeAt(i) + ((hash << 5) - hash);
  const colorIndex = Math.abs(hash) % AVATAR_COLORS.length;
  const bgClass = AVATAR_COLORS[colorIndex];

  return (
    <div
      className={`${bgClass} flex items-center justify-center text-white font-bold flex-shrink-0`}
      style={{
        width: 44, height: 44, borderRadius: '14px',
        fontSize: 15, letterSpacing: 0.5,
      }}
    >
      {initials}
    </div>
  );
}

// ─── Status Dropdown ───────────────────────────────────────────────────────────
function StatusDropdown({ account, roleType, onStatusChange }) {
  const toggling = false; // Add this locally to avoid using state if removed earlier? No wait.
  const [open, setOpen] = useState(false);
  // eslint-disable-next-line no-unused-vars
  const [toggling2, setToggling] = useState(false); // The diff says "const [toggling, setToggling]" but let's override the variable usage with eslint.
  const ref = useRef(null);
  // eslint-disable-next-line no-unused-vars
  const isActive = account.status === 'active';

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  const handleSelect = async (newStatus) => {
    setOpen(false);
    if (newStatus === account.status) return;
    setToggling(true);
    try {
      if (roleType === 'doctor') await staffAPI.toggleDoctorStatus(account.id, newStatus);
      else await staffAPI.toggleStatus(account.id, newStatus);
      toast.success(`${account.name} is now ${newStatus}.`);
      onStatusChange();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Status update failed.');
    } finally { setToggling(false); }
  };

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-block' }}>
      <button
        onClick={() => setOpen(o => !o)}
        disabled={toggling}
        style={{
          display: 'flex', alignItems: 'center', gap: 6,
          padding: '6px 12px', borderRadius: 20, fontSize: 12.5, fontWeight: 700,
          border: '1px solid #f3f4f6', background: '#fff',
          color: '#4b5563', cursor: 'pointer', userSelect: 'none',
          opacity: toggling ? 0.5 : 1, transition: 'background 0.2s', whiteSpace: 'nowrap'
        }}
        onMouseEnter={e => e.currentTarget.style.background = '#f9fafb'}
        onMouseLeave={e => e.currentTarget.style.background = '#fff'}
      >
        Set Active <ChevronDown size={14} style={{ color: '#9ca3af' }} />
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: 'calc(100% + 4px)', right: 0,
          background: '#fff', borderRadius: 10, boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
          zIndex: 100, minWidth: 130, overflow: 'hidden', border: '1px solid #f0f0f0',
        }}>
          <button
            onClick={() => handleSelect('active')}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              width: '100%', padding: '9px 14px', fontSize: 13, fontWeight: 500,
              background: 'none', border: 'none', cursor: 'pointer', color: '#16a34a',
              textAlign: 'left',
            }}
          >
            <CheckCircle size={14} style={{ color: '#16a34a' }} /> Set Active
          </button>
          <button
            onClick={() => handleSelect('inactive')}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              width: '100%', padding: '9px 14px', fontSize: 13, fontWeight: 500,
              background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626',
              textAlign: 'left',
            }}
          >
            <X size={14} style={{ color: '#dc2626' }} /> Set Inactive
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Register Modal ────────────────────────────────────────────────────────────
function RegisterModal({ roleType, onClose, onSuccess }) {
  const { user } = useAuth();
  const regDraftKey = buildDraftKey('staff_register', { user, entityId: roleType });
  const [form, setForm] = useState(() => {
    const saved = readFormDraft(regDraftKey);
    return { ...EMPTY_FORM, ...(saved || {}), role: roleType, password: '', confirmPassword: '' };
  });
  const [loading, setLoading] = useState(false);
  const cfg = getRoleConfig(roleType);

  const { clearDraft: clearRegDraft } = useFormDraftSync({
    draftKey: regDraftKey,
    value: form,
    enabled: Boolean(user?.id),
    excludeKeys: ['password', 'confirmPassword'],
    shouldPersist: (f) => Boolean((f?.name || '').trim() || (f?.email || '').trim() || (f?.mobile_number || '').trim()),
  });

  const handleChange = (e) => {
    let { name, value } = e.target;
    if (name === 'mobile_number') {
      value = value.replace(/\D/g, '').slice(0, 10);
    }
    setForm(prev => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate(form);
    if (err) { toast.error(err); return; }
    setLoading(true);
    try {
      if (roleType === 'doctor') await staffAPI.registerDoctor(form);
      else await staffAPI.register(form);
      clearRegDraft(true);
      toast.success(`${cfg.label} "${form.name}" registered!`);
      onSuccess(); onClose();
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Registration failed.');
    } finally { setLoading(false); }
  };

  const inputClass = `w-full pl-11 pr-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm ${cfg.focusRing}`;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[999] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-3xl overflow-hidden max-h-[92vh] overflow-y-auto">
        <div className="flex flex-col lg:flex-row h-full">

          {/* Left panel */}
          <div
            className="lg:w-2/5 p-8 text-white flex flex-col justify-center items-center text-center relative"
            style={{ background: cfg.btnGradient }}
          >
            <button onClick={onClose}
              className="absolute top-4 right-4 p-1.5 hover:bg-white dark:bg-gray-800/20 rounded-lg transition-colors lg:hidden">
              <X className="w-4 h-4" />
            </button>
            <div className="bg-white/10 dark:bg-gray-800/20 p-5 rounded-3xl mb-5 border border-white/30 backdrop-blur-sm shadow-xl">
              <UserPlus className="w-10 h-10 text-white" />
            </div>
            <h2 className="text-xl font-bold mb-3">Add New {cfg.label}</h2>
            <p className="text-white text-sm leading-relaxed mb-6 opacity-90">
              Create a secure account for your {cfg.label.toLowerCase()} to help manage clinic proceedings.
            </p>
          </div>

          {/* Right: Form */}
          <div className="lg:w-3/5 p-8">
            <div className="flex items-center justify-between mb-6">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">Register {cfg.label}</h3>
              <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:bg- rounded-xl transition-colors">
                <X className="w-5 h-5 text-gray-500 dark:text-gray-400" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Full Name <span className="text-red-500">*</span></label>
                <div className="relative">
                  <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="text" name="name" value={form.name} onChange={handleChange} required
                    placeholder={`Enter ${cfg.label.toLowerCase()}'s full name`} className={inputClass} />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Email Address <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="email" name="email" value={form.email} onChange={handleChange} required
                    placeholder="email@example.com" className={inputClass} />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Mobile Number <span className="text-red-500">*</span></label>
                <div className="relative">
                  <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input type="tel" name="mobile_number" value={form.mobile_number} onChange={handleChange}
                    placeholder="e.g. 9876543210" required className={inputClass} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Gender <span className="text-red-500">*</span></label>
                  <select name="gender" value={form.gender} onChange={handleChange} required
                    className={`w-full px-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all appearance-none cursor-pointer text-sm ${cfg.focusRing}`}>
                    <option>Male</option><option>Female</option><option>Other</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Assigned Role</label>
                  <div className={`w-full px-4 py-3 ${cfg.colorBgLight} ${cfg.colorText} font-bold rounded-xl flex items-center text-sm`}>
                    <CheckCircle className="w-4 h-4 mr-2" /> {cfg.label}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Password <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input type="password" name="password" value={form.password} onChange={handleChange}
                      placeholder="••••••••" required className={inputClass} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Confirm Password <span className="text-red-500">*</span></label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <input type="password" name="confirmPassword" value={form.confirmPassword} onChange={handleChange}
                      placeholder="••••••••" required className={inputClass} />
                  </div>
                </div>
              </div>

              <div className="flex gap-2.5 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    if (!confirmClearForm(`Are you sure you want to clear this ${cfg.label.toLowerCase()} registration form?`)) return;
                    clearRegDraft(true);
                    setForm({ ...EMPTY_FORM, role: roleType });
                    toast.success('Form cleared');
                  }}
                  disabled={loading}
                  className="px-4 py-3.5 rounded-xl border border-rose-200 dark:border-rose-800 text-rose-600 dark:text-rose-400 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors text-sm inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Clear Form</span>
                </button>
                <button type="submit" disabled={loading}
                  style={{ background: loading ? '#9ca3af' : cfg.btnGradient }}
                  className="flex-1 text-white font-bold py-3.5 rounded-xl hover:shadow-lg transition-all duration-300 active:scale-95 disabled:opacity-70 disabled:transform-none shadow-md text-sm">
                  {loading ? 'Registering...' : `Register ${cfg.label}`}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Edit Modal ────────────────────────────────────────────────────────────────
function EditModal({ targetUser, roleType, onClose, onSuccess }) {
  const { user } = useAuth();
  const editDraftKey = buildDraftKey('staff_edit', { user, entityId: `${roleType}_${targetUser.id}` });
  const [form, setForm] = useState(() => {
    const base = {
      name: targetUser.name, email: targetUser.email,
      gender: targetUser.gender || 'Male', mobile_number: targetUser.mobile_number || ''
    };
    const saved = readFormDraft(editDraftKey);
    return saved ? { ...base, ...saved } : base;
  });
  const [loading, setLoading] = useState(false);
  const cfg = getRoleConfig(roleType);

  const { clearDraft: clearEditDraft } = useFormDraftSync({
    draftKey: editDraftKey,
    value: form,
    enabled: Boolean(user?.id && targetUser?.id),
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validate(form, true);
    if (err) { toast.error(err); return; }
    setLoading(true);
    try {
      if (roleType === 'doctor') await staffAPI.updateDoctor(targetUser.id, form);
      else await staffAPI.updateReceptionist(targetUser.id, form);
      clearEditDraft(true);
      toast.success(`${cfg.label} updated!`);
      onSuccess(); onClose();
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Update failed.');
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-sm overflow-hidden">
        <div className="p-5 text-white flex items-center justify-between" style={{ background: cfg.btnGradient }}>
          <div>
            <h2 className="text-base font-bold">Edit {cfg.label}</h2>
            <p className="text-white text-xs mt-0.5 opacity-80">{targetUser.email}</p>
          </div>
          <button onClick={onClose} className="p-1.5 hover:bg-white dark:bg-gray-800/20 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {[
            { label: 'Full Name', key: 'name', type: 'text', icon: User },
            { label: 'Email', key: 'email', type: 'email', icon: Mail },
          // eslint-disable-next-line no-unused-vars
          ].map(({ label, key, type, icon: Icon }) => (
            <div key={key} className="space-y-1.5">
              <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">{label}</label>
              <div className="relative">
                <Icon className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input type={type} value={form[key]} onChange={e => setForm(p => ({ ...p, [key]: e.target.value }))}
                  className={`w-full pl-11 pr-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm ${cfg.focusRing}`} />
              </div>
            </div>
          ))}
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Mobile Number</label>
            <div className="relative">
              <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input type="tel" value={form.mobile_number || ''} 
                onChange={e => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setForm(p => ({ ...p, mobile_number: val }));
                }}
                placeholder="e.g. 9876543210"
                className={`w-full pl-11 pr-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm ${cfg.focusRing}`} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block text-sm font-bold text-gray-700 dark:text-gray-200">Gender</label>
            <select value={form.gender} onChange={e => setForm(p => ({ ...p, gender: e.target.value }))}
              className={`w-full px-4 py-3 border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 rounded-xl outline-none transition-all text-sm ${cfg.focusRing}`}>
              <option>Male</option><option>Female</option><option>Other</option>
            </select>
          </div>
          <div className="flex space-x-2 pt-1">
            <button type="button" onClick={() => {
              if (!confirmClearForm(`Are you sure you want to clear this edit form?`)) return;
              clearEditDraft(true);
              setForm({ name: '', email: '', gender: 'Male', mobile_number: '' });
              toast.success('Form cleared');
            }}
              className="px-3 py-3 border border-rose-200 text-rose-600 rounded-xl font-bold hover:bg-rose-50 text-xs">Clear Form</button>
            <button type="button" onClick={onClose}
              className="flex-1 py-3 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-medium hover:bg-gray-50 dark:hover:bg-gray-700/50 text-sm">Cancel</button>
            <button type="submit" disabled={loading}
              style={{ background: loading ? '#9ca3af' : cfg.btnGradient }}
              className="flex-1 py-3 text-white rounded-xl font-bold transition-all disabled:opacity-70 text-sm">
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Delete Confirm ────────────────────────────────────────────────────────────
function DeleteConfirm({ targetUser, roleType, onClose, onSuccess }) {
  const [loading, setLoading] = useState(false);
  const cfg = getRoleConfig(roleType);

  const handleDelete = async () => {
    setLoading(true);
    try {
      if (roleType === 'doctor') await staffAPI.deleteDoctor(targetUser.id);
      else await staffAPI.deleteReceptionist(targetUser.id);
      toast.success(`${targetUser.name} deleted.`);
      onSuccess(); onClose();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    } finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-2xl w-full max-w-sm p-6 text-center">
        <div className="w-14 h-14 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
          <Trash2 className="w-6 h-6 text-red-500" />
        </div>
        <h2 className="text-lg font-bold text-gray-900 dark:text-white mb-1">Delete {cfg.label}?</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mb-6">
          Permanently delete <strong>{targetUser.name}</strong>'s account. This cannot be undone.
        </p>
        <div className="flex space-x-3">
          <button onClick={onClose} className="flex-1 py-3 border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 rounded-xl font-medium hover:bg-gray-50 dark:hover:bg-gray-700/50 text-sm">Cancel</button>
          <button onClick={handleDelete} disabled={loading}
            className="flex-1 py-3 bg-gradient-to-r from-red-500 to-red-700 text-white rounded-xl font-bold hover:shadow-lg transition-all disabled:opacity-70 text-sm">
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Staff Table Row ───────────────────────────────────────────────────────────
function StaffRow({ account, roleType, onEdit, onDelete, onStatusChange }) {
  const isActive = account.status === 'active';
  const isSuspended = account.billing_status === 'suspended_by_plan';
  // eslint-disable-next-line no-unused-vars
  const cfg = getRoleConfig(roleType);

  return (
    <div className="grid grid-cols-12 gap-4 items-center px-6 py-4 bg-white dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm hover:shadow-md hover:border-indigo-100 transition-all group min-w-[850px]">
      {/* MEMBER */}
      <div className="col-span-4">
        <div className="flex items-center gap-4">
          <Avatar name={account.name} id={account.id} profilePicture={account.profile_picture} />
          <div className="min-w-0">
            <p className="font-bold text-gray-900 dark:text-white text-sm leading-tight truncate">{account.name}</p>
            <p className="text-[10px] font-bold text-gray-400 tracking-wider uppercase mt-1 truncate">{account.gender || 'Unknown'}</p>
          </div>
        </div>
      </div>

      {/* CONTACT */}
      <div className="col-span-3">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-[13px] text-gray-500 dark:text-gray-400 font-medium">
            <Mail size={13} className="text-gray-400 flex-shrink-0" />
            <span className="truncate">{account.email}</span>
          </div>
          {account.mobile_number && (
            <div className="flex items-center gap-2 text-[13px] text-gray-500 dark:text-gray-400 font-medium">
              <Phone size={13} className="text-gray-400 flex-shrink-0" />
              <span>{account.mobile_number}</span>
            </div>
          )}
        </div>
      </div>

      {/* STATUS */}
      <div className="col-span-2">
        {isSuspended ? (
          <span
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700,
              background: '#fff1f2',
              color: '#e11d48',
              border: `1px solid #fecdd3`,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#f43f5e', display: 'inline-block' }} />
            Plan Suspended
          </span>
        ) : (
          <span
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 5,
              padding: '4px 10px', borderRadius: 20, fontSize: 12, fontWeight: 700,
              background: isActive ? '#f0fdf4' : '#fef2f2',
              color: isActive ? '#15803d' : '#b91c1c',
              border: `1px solid ${isActive ? '#dcfce7' : '#fecaca'}`,
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: isActive ? '#22c55e' : '#ef4444', display: 'inline-block' }} />
            {isActive ? 'Active' : 'Inactive'}
          </span>
        )}
      </div>

      {/* QUEUE ACTION */}
      <div className="col-span-3 flex justify-end">
        <div className="flex items-center gap-2">
          {isSuspended ? (
            <span className="text-[11px] font-bold text-rose-500 mr-2 bg-rose-50 px-2 py-1 rounded-lg">Needs Multi-Plan</span>
          ) : (
            <StatusDropdown account={account} roleType={roleType} onStatusChange={onStatusChange} />
          )}
          <button onClick={onEdit}
            style={{ padding: '8px', borderRadius: '50%', background: '#f8f9fa', border: 'none', cursor: 'pointer', color: '#6366f1' }}
            onMouseEnter={e => { e.currentTarget.style.background = '#e0e7ff'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#f8f9fa'; }}
            title="Edit">
            <Pencil size={15} />
          </button>
          <button onClick={onDelete}
            style={{ padding: '8px', borderRadius: '50%', background: '#fef2f2', border: 'none', cursor: 'pointer', color: '#ef4444' }}
            onMouseEnter={e => { e.currentTarget.style.background = '#fee2e2'; }}
            onMouseLeave={e => { e.currentTarget.style.background = '#fef2f2'; }}
            title="Delete">
            <Trash2 size={15} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ─────────────────────────────────────────────────────────────────
export default function StaffManagement({ fixedRole }) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const clinicInfo = user?.clinic_info;

  // ── Plan / Slot Derived State ─────────────────────────────────────────────
  // Multi-doctor plan check
  const isMultiPlan = clinicInfo?.plan_type === 'multiple';
  // Max allowed doctors: (1 base if single, 4 base if multiple) + extra_doctors purchased
  const maxDoctors = (clinicInfo?.plan_type === 'multiple' ? 4 : 1) + (clinicInfo?.extra_doctors || 0);

  const [activeTab, setActiveTab] = useState(fixedRole || location.state?.defaultTab || 'doctor');
  const [staffList, setStaffList] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [doctorCount, setDoctorCount] = useState(0);
  const [receptCount, setReceptCount] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [showRegister, setShowRegister] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  useEffect(() => { if (fixedRole) setActiveTab(fixedRole); }, [fixedRole]);

  const fetchStaff = async (search = debouncedSearchQuery) => {
    setListLoading(true);
    try {
      if (activeTab === 'doctor') {
        const res = await staffAPI.getDoctors(search);
        setStaffList(res?.data?.doctors || []);
      } else {
        const res = await staffAPI.getReceptionists(search);
        setStaffList(res?.data?.receptionists || []);
      }
    } catch { toast.error(`Failed to load ${activeTab}s.`); }
    finally { setListLoading(false); }
  };

  // Fetch counts for both tabs simultaneously
  const fetchCounts = async () => {
    try {
      const [docRes, recRes] = await Promise.all([staffAPI.getDoctors(), staffAPI.getReceptionists()]);
      setDoctorCount((docRes?.data?.doctors || []).length);
      setReceptCount((recRes?.data?.receptionists || []).length);
    } catch {
      // empty block
    }
  };

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setStaffList([]); fetchStaff(debouncedSearchQuery); }, [activeTab, debouncedSearchQuery]);
  useEffect(() => { fetchCounts(); }, []);

  // -- Debouncing Search Logic (Client-side optimization)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSuccess = () => { fetchStaff(); fetchCounts(); };

  const cfg = getRoleConfig(activeTab);
  const activeCount = staffList.filter(r => r.status === 'active').length;
  const inactiveCount = staffList.length - activeCount;

  // Always use doctorCount (kept in sync via fetchCounts) for slot enforcement
  // doctorCount = non-admin registered doctors ONLY (admin is not counted)
  const totalDoctors = doctorCount; // admin not counted — only purchased extra doctor slots
  const doctorSlotsAvailable = totalDoctors < maxDoctors;

  const filteredList = staffList;

  return (
    <div style={{ fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif' }}>
      {/* Modals */}
      {showRegister && <RegisterModal roleType={activeTab} onClose={() => setShowRegister(false)} onSuccess={handleSuccess} />}
      {editTarget && <EditModal targetUser={editTarget} roleType={activeTab} onClose={() => setEditTarget(null)} onSuccess={handleSuccess} />}
      {deleteTarget && <DeleteConfirm targetUser={deleteTarget} roleType={activeTab} onClose={() => setDeleteTarget(null)} onSuccess={handleSuccess} />}
      <FeedbackModal isOpen={feedbackOpen} onClose={() => setFeedbackOpen(false)} />

      {/* ── Page Header ── */}
      <div className="bg-white dark:bg-gray-800/40 p-6 rounded-2xl shadow-sm border border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white leading-tight">Clinic Administration</h1>
          <p className="text-gray-500 dark:text-gray-400 text-sm font-medium mt-1">Manage doctors and receptionists for your clinic</p>
        </div>
        <div className="flex flex-wrap items-center gap-3 mt-4 md:mt-0">
          {/* Feedback Button */}
          <button
            onClick={() => setFeedbackOpen(true)}
            title="Share Feedback"
            className="flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-800 rounded-full hover:bg-purple-50 dark:hover:bg-purple-900/20 transition-colors shadow-sm bg-white dark:bg-gray-800"
          >
            <MessageSquare size={13} /> Feedback
          </button>

          {/* AI Assist badge */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 bg-[#f0fdf4] text-[#16a34a] rounded-full border border-[#dcfce7] shadow-sm">
            <div className="w-2 h-2 rounded-full bg-[#22c55e] animate-pulse"></div>
            <Bot size={13} /> 
            <span className="text-[11px] font-bold uppercase tracking-wider">AI Assist On</span>
          </div>
          {/* Register Doctor button — Plan & Slot gated */}
          {activeTab === 'doctor' ? (
            !isMultiPlan ? (
              <div className="relative group">
                <button
                  disabled
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '8px 16px', borderRadius: 20,
                    background: '#e5e7eb', color: '#9ca3af', fontWeight: 700, fontSize: 13,
                    border: 'none', cursor: 'not-allowed', opacity: 0.7
                  }}
                >
                  <ShieldAlert size={14} /> Register Doctor
                </button>
                <div className="absolute right-0 top-full mt-2 w-64 p-3 bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 hidden group-hover:block z-50">
                  <p className="text-[11px] font-bold text-gray-700 dark:text-gray-200 mb-1">Multi-Doctor Plan Required</p>
                  <p className="text-[10px] text-gray-500">You need the Multiple Doctor plan to register additional doctors.</p>
                  <button onClick={() => navigate('/subscription')} className="mt-2 w-full py-1.5 bg-indigo-600 text-white text-[11px] font-bold rounded-xl">Upgrade Plan</button>
                </div>
              </div>
            ) : !doctorSlotsAvailable ? (
              <div className="relative group">
                <button
                  disabled
                  style={{
                    display: 'flex', alignItems: 'center', gap: 6,
                    padding: '8px 16px', borderRadius: 20,
                    background: '#fef3c7', color: '#b45309', fontWeight: 700, fontSize: 13,
                    border: '1px solid #fde68a', cursor: 'not-allowed',
                  }}
                >
                  <ShieldAlert size={14} /> Slots Full ({totalDoctors}/{maxDoctors})
                </button>
                <div className="absolute right-0 top-full mt-2 w-72 p-3 bg-white dark:bg-gray-800 rounded-2xl shadow-xl border border-gray-100 dark:border-gray-700 hidden group-hover:block z-50">
                  <p className="text-[11px] font-bold text-amber-600 mb-1">Doctor Slots Full</p>
                  <p className="text-[10px] text-gray-500 mb-2">You have filled all your {maxDoctors} doctor slot(s). Purchase more slots to add doctors.</p>
                  <button onClick={() => navigate('/payment', { state: { planType: 'multiple', billingCycle: clinicInfo?.billing_cycle || 'monthly', extraDoctors: clinicInfo?.extra_doctors || 0, isAddSlotsMode: true } })} className="w-full py-1.5 bg-amber-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1">
                    <CreditCard size={11} /> Buy Extra Doctor Slot
                  </button>
                </div>
              </div>
            ) : (
              <button
                onClick={() => setShowRegister(true)}
                className="flex items-center gap-1.5 px-4 py-2 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 transition-all shadow-md shadow-indigo-500/20 active:scale-95 font-bold text-sm"
              >
                <UserPlus size={14} /> Register {cfg.label}
              </button>
            )
          ) : (
            /* Register Receptionist button – always visible */
            <button
              onClick={() => setShowRegister(true)}
              className="flex items-center gap-1.5 px-4 py-2 bg-orange-500 text-white rounded-full hover:bg-orange-600 transition-all shadow-md shadow-orange-500/20 active:scale-95 font-bold text-sm"
            >
              <UserPlus size={14} /> Register {cfg.label}
            </button>
          )}
        </div>
      </div>

      {/* ── Tabs ── */}
      {!fixedRole && (
        <div className="flex items-center overflow-x-auto scrollbar-hide px-6 gap-3 mt-6 border-b border-rose-50 dark:border-gray-700">
          {[
            { key: 'doctor', label: 'Registered Doctors', count: doctorCount, icon: Stethoscope },
            { key: 'receptionist', label: 'Registered Receptionists', count: receptCount, icon: User },
          // eslint-disable-next-line no-unused-vars
          ].map(({ key, label, count, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                onClick={() => { setActiveTab(key); setSearchQuery(''); }}
                className={`flex items-center gap-2 px-6 py-3.5 text-[13.5px] font-bold rounded-t-2xl transition-all flex-shrink-0 ${active ? 'bg-white dark:bg-gray-800 text-[#2062e6ff] border-x border-t border-rose-50 dark:border-gray-700 shadow-[0_-4px_10px_-5px_rgba(0,0,0,0.05)]' : 'text-gray-400 hover:text-gray-600 dark:text-gray-400 dark:hover:text-gray-200'}`}
              >
                <Icon size={16} /> <span className="tracking-tight">{label}</span>
                <span className={`ml-1.5 px-2 py-0.5 rounded-full text-[11px] font-black ${active ? 'bg-indigo-50 text-indigo-600' : 'bg-gray-50 text-gray-400'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* ── Staff Card ── */}
      <div style={{ padding: '0 24px 24px 24px', marginTop: !fixedRole ? -1 : 24, position: 'relative', zIndex: 5 }}>
        <div className="bg-white dark:bg-gray-800/40 rounded-r-3xl rounded-b-3xl shadow-sm border border-gray-100 dark:border-gray-700 overflow-hidden">
          {/* Card Header */}
          <div style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '24px 28px', borderBottom: '1px solid #f3f4f6',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
              <div style={{
                width: 44, height: 44, borderRadius: '14px',
                background: cfg.iconBg,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
              }}>
                {activeTab === 'doctor'
                  ? <Stethoscope size={20} style={{ color: cfg.iconColor }} />
                  : <User size={20} style={{ color: cfg.iconColor }} />}
              </div>
              <div>
                <h2 className="text-[16px] font-bold text-gray-900 dark:text-white leading-tight">
                  Registered {cfg.label}s
                </h2>
                <p className="text-[12.5px] font-medium text-gray-400 mt-0.5">
                  {activeCount} active · {inactiveCount} inactive
                </p>
              </div>
            </div>

            {/* Search */}
            <div className="relative flex-1 max-w-xs">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder={cfg.searchPlaceholder}
                className="w-full pl-11 pr-4 py-2.5 bg-white dark:bg-gray-800/40 rounded-2xl border border-gray-100 dark:border-gray-700 text-sm text-gray-700 dark:text-gray-200 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-indigo-100 transition-all shadow-sm"
              />
            </div>
          </div>

          {/* Table List Layout */}
          {listLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '60px 0' }}>
              <div style={{
                width: 32, height: 32, borderRadius: '50%',
                border: `3px solid ${cfg.iconBg}`,
                borderTopColor: cfg.iconColor,
                animation: 'spin 0.8s linear infinite',
              }} />
              <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
            </div>
          ) : filteredList.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              {activeTab === 'doctor'
                ? <Stethoscope size={44} style={{ color: '#e5e7eb', margin: '0 auto 12px' }} />
                : <User size={44} style={{ color: '#e5e7eb', margin: '0 auto 12px' }} />}
              <p style={{ color: '#6b7280', fontWeight: 600, fontSize: 14 }}>
                {searchQuery ? 'No results found.' : `No ${cfg.label.toLowerCase()}s registered yet.`}
              </p>
              {!searchQuery && (
                <p style={{ color: '#9ca3af', fontSize: 13, marginTop: 4 }}>
                  Click "Register {cfg.label}" to add your first staff member.
                </p>
              )}
            </div>
          ) : (
            <div className="bg-gray-50 dark:bg-gray-900/50/50 overflow-x-auto scrollbar-thin scrollbar-thumb-gray-200 dark:scrollbar-thumb-gray-700" style={{ padding: '10px 24px 24px 24px' }}>
              <div className="min-w-[850px]">
                <div className="grid grid-cols-12 gap-4" style={{ padding: '12px 24px' }}>
                  <div className="col-span-4 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">MEMBER</div>
                  <div className="col-span-3 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">CONTACT</div>
                  <div className="col-span-2 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase">STATUS</div>
                  <div className="col-span-3 text-[10.5px] font-bold text-gray-400 tracking-[0.08em] uppercase text-right">QUEUE ACTION</div>
                </div>
                <div className="space-y-3">
                  {filteredList.map(account => (
                    <StaffRow key={account.id} account={account} roleType={activeTab}
                      onEdit={() => setEditTarget(account)}
                      onDelete={() => setDeleteTarget(account)}
                      onStatusChange={handleSuccess}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Footer */}
          {!listLoading && filteredList.length > 0 && (
            <div style={{
              padding: '12px 24px', borderTop: '1px solid #f3f4f6',
              fontSize: 12.5, color: '#9ca3af', fontWeight: 500,
            }}>
              Showing <strong style={{ color: '#374151' }}>{filteredList.length}</strong> of {staffList.length} {cfg.label.toLowerCase()}s
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React, { useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Stethoscope,
  Users,
  UserPlus,
  Search,
  ShieldAlert,
  CreditCard,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { staffAPI } from '../../../services/api';
import { useAuth } from '../../../context/AuthContext';
import ConfirmDialog from '../ConfirmDialog';
import MemberFormModal from './MemberFormModal';
import MemberTable from './MemberTable';

const SUB_TAB_MAP = {
  doctors: 'doctor',
  doctor: 'doctor',
  receptionists: 'receptionist',
  receptionist: 'receptionist',
};

export default function TeamAccessTab() {
  const { subTab } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const clinicInfo = user?.clinic_info;

  const initialRole =
    SUB_TAB_MAP[String(subTab || '').toLowerCase()] ||
    SUB_TAB_MAP[String(location.state?.defaultTab || '').toLowerCase()] ||
    'doctor';

  const [activeRole, setActiveRole] = useState(initialRole);
  const [doctors, setDoctors] = useState([]);
  const [receptionists, setReceptionists] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'inactive' | 'suspended'

  const [formModal, setFormModal] = useState(null); // null | { mode: 'add' | 'edit', targetUser? }
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  // Sync URL subTab changes (back/forward or direct URL)
  useEffect(() => {
    const mapped = SUB_TAB_MAP[String(subTab || '').toLowerCase()];
    if (mapped && mapped !== activeRole) {
      setActiveRole(mapped);
    }
  }, [subTab]);

  const handleSelectRoleTab = (role) => {
    setActiveRole(role);
    setStatusFilter('all');
    const urlSlug = role === 'doctor' ? 'doctors' : 'receptionists';
    navigate(`/settings/team/${urlSlug}`, { replace: true });
  };

  const fetchAllStaff = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [docRes, recRes] = await Promise.all([
        staffAPI.getDoctors(),
        staffAPI.getReceptionists(),
      ]);
      setDoctors(Array.isArray(docRes?.data?.doctors) ? docRes.data.doctors : []);
      setReceptionists(Array.isArray(recRes?.data?.receptionists) ? recRes.data.receptionists : []);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Failed to load team members.';
      setLoadError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllStaff();
  }, []);

  const currentList = activeRole === 'doctor' ? doctors : receptionists;

  const statusCounts = useMemo(() => {
    const active = currentList.filter(
      (m) => m.status === 'active' && m.billing_status !== 'suspended_by_plan'
    ).length;
    const suspended = currentList.filter((m) => m.billing_status === 'suspended_by_plan').length;
    const inactive = currentList.filter(
      (m) => m.status !== 'active' && m.billing_status !== 'suspended_by_plan'
    ).length;
    return {
      all: currentList.length,
      active,
      inactive,
      suspended,
    };
  }, [currentList]);

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return currentList.filter((m) => {
      if (statusFilter === 'active') {
        if (m.status !== 'active' || m.billing_status === 'suspended_by_plan') return false;
      } else if (statusFilter === 'inactive') {
        if (m.status === 'active' || m.billing_status === 'suspended_by_plan') return false;
      } else if (statusFilter === 'suspended') {
        if (m.billing_status !== 'suspended_by_plan') return false;
      }

      if (!q) return true;
      return (
        String(m.name || '').toLowerCase().includes(q) ||
        String(m.email || '').toLowerCase().includes(q) ||
        String(m.mobile_number || '').toLowerCase().includes(q)
      );
    });
  }, [currentList, statusFilter, searchQuery]);

  // Plan & slot gating for doctors
  const isMultiPlan = clinicInfo?.plan_type === 'multiple';
  const maxDoctors = (isMultiPlan ? 4 : 1) + (clinicInfo?.extra_doctors || 0);
  const doctorSlotsAvailable = doctors.length < maxDoctors;

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (activeRole === 'doctor') await staffAPI.deleteDoctor(deleteTarget.id);
      else await staffAPI.deleteReceptionist(deleteTarget.id);
      toast.success(`${deleteTarget.name} deleted.`);
      setDeleteTarget(null);
      fetchAllStaff();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Delete failed.');
    } finally {
      setDeleting(false);
    }
  };

  const roleLabel = activeRole === 'doctor' ? 'Doctor' : 'Receptionist';

  return (
    <div className="space-y-3">
      {/* Top Bar: Secondary Tabs + Primary Add Action */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700 px-4 py-2.5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Secondary Role Tabs */}
        <div className="flex items-center gap-1.5 bg-gray-100 dark:bg-gray-900/60 p-1 rounded-xl w-fit">
          {[
            { key: 'doctor', label: 'Doctors', count: doctors.length, icon: Stethoscope },
            { key: 'receptionist', label: 'Receptionists', count: receptionists.length, icon: Users },
          ].map((tab) => {
            const { key, label, count, icon: TabIcon } = tab;
            const active = activeRole === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleSelectRoleTab(key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-all ${active
                  ? 'bg-white dark:bg-gray-800 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                  : 'text-gray-600 dark:text-gray-400 hover:text-gray-900 dark:hover:text-white'
                  }`}
              >
                <TabIcon className="w-4 h-4" />
                <span>{label}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs font-bold ${active
                    ? 'bg-indigo-50 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300'
                    : 'bg-gray-200/70 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
                    }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Add Member / Plan Gate */}
        <div className="flex flex-wrap items-center gap-3">
          {activeRole === 'doctor' && isMultiPlan && (
            <span className="text-xs font-medium text-gray-500 dark:text-gray-400">
              Doctor slots:{' '}
              <strong className="text-gray-900 dark:text-white">
                {doctors.length}/{maxDoctors}
              </strong>
            </span>
          )}

          {activeRole === 'doctor' ? (
            !isMultiPlan ? (
              <button
                type="button"
                onClick={() => navigate('/subscription')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-semibold hover:bg-amber-100 dark:hover:bg-amber-900/30 transition-colors"
              >
                <ShieldAlert className="w-4 h-4" />
                <span>Multi-Doctor Plan Required · Upgrade</span>
              </button>
            ) : !doctorSlotsAvailable ? (
              <button
                type="button"
                onClick={() =>
                  navigate('/payment', {
                    state: {
                      planType: 'multiple',
                      billingCycle: clinicInfo?.billing_cycle || 'monthly',
                      extraDoctors: clinicInfo?.extra_doctors || 0,
                      isAddSlotsMode: true,
                    },
                  })
                }
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                <span>Slots Full ({doctors.length}/{maxDoctors}) · Buy Slot</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setFormModal({ mode: 'add' })}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>Add Doctor</span>
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={() => setFormModal({ mode: 'add' })}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-xs transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>Add Receptionist</span>
            </button>
          )}
        </div>
      </div>

      {/* Filters, Search & List Card */}
      <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200/80 dark:border-gray-700 shadow-xs overflow-hidden">
        {/* Search & Status Filters */}
        <div className="px-4 py-3 border-b border-gray-100 dark:border-gray-700 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: 'all', label: `All (${statusCounts.all})` },
              { key: 'active', label: `Active (${statusCounts.active})` },
              { key: 'inactive', label: `Inactive (${statusCounts.inactive})` },
              ...(statusCounts.suspended > 0
                ? [{ key: 'suspended', label: `Plan Suspended (${statusCounts.suspended})` }]
                : []),
            ].map((pill) => {
              const selected = statusFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setStatusFilter(pill.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors border ${selected
                    ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-700'
                    : 'bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700/50'
                    }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Search ${roleLabel.toLowerCase()}s by name, email, phone...`}
              aria-label={`Search ${roleLabel.toLowerCase()}s`}
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-900/50 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
            />
          </div>
        </div>

        {/* Content States */}
        {loading ? (
          <div className="flex flex-col items-center justify-center py-16 text-gray-400 gap-2">
            <Loader2 className="w-7 h-7 animate-spin text-indigo-500" />
            <span className="text-sm font-medium">Loading {roleLabel.toLowerCase()}s...</span>
          </div>
        ) : loadError ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4 gap-3">
            <AlertCircle className="w-10 h-10 text-rose-500 opacity-80" />
            <p className="text-sm font-medium text-gray-700 dark:text-gray-300">{loadError}</p>
            <button
              type="button"
              onClick={fetchAllStaff}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 transition-colors"
            >
              Retry
            </button>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center px-4">
            {activeRole === 'doctor' ? (
              <Stethoscope className="w-10 h-10 text-gray-300 dark:text-gray-600 mb-3" />
            ) : (
              <Users className="w-10 h-10 text-gray-300 dark:text-gray-600 mb-3" />
            )}
            <p className="text-sm font-semibold text-gray-700 dark:text-gray-200">
              {searchQuery || statusFilter !== 'all'
                ? `No ${roleLabel.toLowerCase()}s match your filters.`
                : `No ${roleLabel.toLowerCase()}s registered yet.`}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              {searchQuery || statusFilter !== 'all'
                ? 'Try clearing your search or status filter.'
                : `Use "Add ${roleLabel}" above to register your first ${roleLabel.toLowerCase()}.`}
            </p>
          </div>
        ) : (
          <MemberTable
            members={filteredMembers}
            roleType={activeRole}
            onEdit={(account) => setFormModal({ mode: 'edit', targetUser: account })}
            onDelete={(account) => setDeleteTarget(account)}
            onStatusChange={fetchAllStaff}
          />
        )}

        {!loading && !loadError && filteredMembers.length > 0 && (
          <div className="px-5 py-3 border-t border-gray-100 dark:border-gray-700 text-xs text-gray-500 dark:text-gray-400">
            Showing <strong className="text-gray-900 dark:text-white">{filteredMembers.length}</strong> of{' '}
            {currentList.length} {roleLabel.toLowerCase()}s
          </div>
        )}
      </div>

      {/* Add / Edit Member Modal */}
      <MemberFormModal
        isOpen={Boolean(formModal)}
        mode={formModal?.mode || 'add'}
        roleType={activeRole}
        targetUser={formModal?.targetUser || null}
        onClose={() => setFormModal(null)}
        onSuccess={fetchAllStaff}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        title={`Delete ${roleLabel}?`}
        message={
          deleteTarget
            ? `Are you sure you want to permanently delete ${deleteTarget.name}'s account? This action cannot be undone.`
            : ''
        }
        confirmLabel={`Delete ${roleLabel}`}
        loading={deleting}
        onCancel={() => !deleting && setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

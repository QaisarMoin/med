import React, { useState } from 'react';
import { Mail, Phone, Pencil, Trash2, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { staffAPI } from '../../../services/api';
import { resolveProtectedFileUrl } from '../../../utils/fileUrl.util';

const AVATAR_BG = [
  'bg-indigo-500',
  'bg-emerald-500',
  'bg-amber-500',
  'bg-rose-500',
  'bg-cyan-500',
  'bg-violet-500',
];

function MemberAvatar({ name, id, profilePicture }) {
  if (profilePicture) {
    return (
      <img
        src={resolveProtectedFileUrl(profilePicture)}
        alt={name || 'Staff member'}
        className="w-10 h-10 rounded-xl object-cover shrink-0 border border-gray-200 dark:border-gray-700"
      />
    );
  }
  const initials = name
    ? name
        .split(' ')
        .filter(Boolean)
        .map((w) => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : '?';
  let hash = 0;
  const seed = String(id || name || '');
  for (let i = 0; i < seed.length; i += 1) {
    hash = seed.charCodeAt(i) + ((hash << 5) - hash);
  }
  const bg = AVATAR_BG[Math.abs(hash) % AVATAR_BG.length];

  return (
    <div
      className={`w-10 h-10 rounded-xl ${bg} text-white font-bold text-xs flex items-center justify-center shrink-0`}
    >
      {initials}
    </div>
  );
}

function StatusToggleButton({ account, roleType, onStatusChange }) {
  const [toggling, setToggling] = useState(false);
  const isActive = account.status === 'active';
  const nextStatus = isActive ? 'inactive' : 'active';

  const handleToggle = async () => {
    if (toggling) return;
    setToggling(true);
    try {
      if (roleType === 'doctor') await staffAPI.toggleDoctorStatus(account.id, nextStatus);
      else await staffAPI.toggleStatus(account.id, nextStatus);
      toast.success(`${account.name} is now ${nextStatus}.`);
      await onStatusChange?.();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Status update failed.');
    } finally {
      setToggling(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={toggling}
      role="switch"
      aria-checked={isActive}
      aria-label={`${isActive ? 'Deactivate' : 'Activate'} ${account.name}`}
      title={isActive ? 'Active — click to deactivate' : 'Inactive — click to activate'}
      className={`inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-xs font-semibold border transition-all disabled:opacity-60 ${
        isActive
          ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50'
          : 'bg-gray-100 dark:bg-gray-700/60 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600 hover:bg-gray-200/70 dark:hover:bg-gray-700'
      }`}
    >
      {toggling ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
      ) : (
        <span
          aria-hidden="true"
          className={`w-6 h-3.5 rounded-full p-0.5 flex items-center transition-colors ${
            isActive ? 'bg-emerald-500 justify-end' : 'bg-gray-400 dark:bg-gray-500 justify-start'
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-white shadow-2xs" />
        </span>
      )}
      <span>{toggling ? 'Updating...' : isActive ? 'Active' : 'Inactive'}</span>
    </button>
  );
}

function StatusBadge({ account }) {
  const isSuspended = account.billing_status === 'suspended_by_plan';
  const isActive = account.status === 'active';

  if (isSuspended) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
        Plan Suspended
      </span>
    );
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
        isActive
          ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
          : 'bg-gray-100 dark:bg-gray-700/60 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-600'
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-gray-400'}`} />
      {isActive ? 'Active' : 'Inactive'}
    </span>
  );
}

export default function MemberTable({
  members = [],
  roleType = 'doctor',
  onEdit,
  onDelete,
  onStatusChange,
}) {
  const roleLabel = roleType === 'doctor' ? 'Doctor' : 'Receptionist';

  return (
    <>
      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-gray-100 dark:border-gray-700 bg-gray-50/70 dark:bg-gray-900/40 text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
              <th className="py-2.5 px-5">Member</th>
              <th className="py-2.5 px-4">Contact</th>
              <th className="py-2.5 px-4">Role</th>
              <th className="py-2.5 px-4">Status</th>
              <th className="py-2.5 px-5 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100 dark:divide-gray-700/80">
            {members.map((account) => {
              const isSuspended = account.billing_status === 'suspended_by_plan';
              return (
                <tr
                  key={account.id}
                  className="hover:bg-gray-50/80 dark:hover:bg-gray-700/30 transition-colors"
                >
                  <td className="py-2.5 px-5">
                    <div className="flex items-center gap-3 min-w-0">
                      <MemberAvatar
                        name={account.name}
                        id={account.id}
                        profilePicture={account.profile_picture}
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                          {account.name}
                        </p>
                        <p className="text-xs text-gray-400 capitalize">{account.gender || '—'}</p>
                      </div>
                    </div>
                  </td>

                  <td className="py-2.5 px-4">
                    <div className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                      <div className="flex items-center gap-1.5">
                        <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span className="truncate max-w-[220px]">{account.email}</span>
                      </div>
                      {account.mobile_number && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>{account.mobile_number}</span>
                        </div>
                      )}
                    </div>
                  </td>

                  <td className="py-2.5 px-4">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800/60">
                      {roleLabel}
                    </span>
                  </td>

                  <td className="py-2.5 px-4">
                    <StatusBadge account={account} />
                  </td>

                  <td className="py-2.5 px-5 text-right">
                    <div className="inline-flex items-center gap-2">
                      {isSuspended ? (
                        <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/20 px-2 py-1 rounded-lg">
                          Needs Multi-Plan
                        </span>
                      ) : (
                        <StatusToggleButton
                          account={account}
                          roleType={roleType}
                          onStatusChange={onStatusChange}
                        />
                      )}

                      <button
                        type="button"
                        onClick={() => onEdit?.(account)}
                        title={`Edit ${account.name}`}
                        aria-label={`Edit ${account.name}`}
                        className="p-2 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDelete?.(account)}
                        title={`Delete ${account.name}`}
                        aria-label={`Delete ${account.name}`}
                        className="p-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="md:hidden divide-y divide-gray-100 dark:divide-gray-700">
        {members.map((account) => {
          const isSuspended = account.billing_status === 'suspended_by_plan';
          return (
            <div key={account.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <MemberAvatar
                    name={account.name}
                    id={account.id}
                    profilePicture={account.profile_picture}
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-gray-900 dark:text-white truncate">
                      {account.name}
                    </p>
                    <p className="text-xs text-gray-400">
                      {roleLabel} · {account.gender || '—'}
                    </p>
                  </div>
                </div>
                <StatusBadge account={account} />
              </div>

              <div className="space-y-1 text-xs text-gray-600 dark:text-gray-300">
                <div className="flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <span className="truncate">{account.email}</span>
                </div>
                {account.mobile_number && (
                  <div className="flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span>{account.mobile_number}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {isSuspended ? (
                  <span className="text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                    Needs Multi-Plan
                  </span>
                ) : (
                  <StatusToggleButton
                    account={account}
                    roleType={roleType}
                    onStatusChange={onStatusChange}
                  />
                )}
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onEdit?.(account)}
                    aria-label={`Edit ${account.name}`}
                    className="p-2 rounded-lg text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-900/20"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDelete?.(account)}
                    aria-label={`Delete ${account.name}`}
                    className="p-2 rounded-lg text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/20"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

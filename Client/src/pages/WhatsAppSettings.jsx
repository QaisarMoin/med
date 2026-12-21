import { useState, useEffect } from 'react';
import {
  MessageCircle, CheckCircle2, XCircle, Loader2,
  Phone, Key, Copy, ExternalLink, Info, Zap,
  Cake, Gift, RefreshCw, Send, Users, AlertCircle, Clock, RotateCcw
} from 'lucide-react';
import toast from 'react-hot-toast';
import { whatsappAPI, clinicSettingsAPI } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { buildDraftKey, readFormDraft, confirmClearForm } from '../utils/formDraft.util';
import { useFormDraftSync } from '../hooks/useFormDraft';

export default function WhatsAppSettings() {
  const { user } = useAuth();
  const waDraftKey = buildDraftKey('whatsapp_test_phone', { user });
  const [status, setStatus] = useState(null); // null | 'configured' | 'not_configured'
  const [testPhone, setTestPhone] = useState(() => readFormDraft(waDraftKey) || '');
  const [testing, setTesting] = useState(false);
  const [isPediatricNeurology, setIsPediatricNeurology] = useState(null);

  const { clearDraft: clearWaDraft } = useFormDraftSync({
    draftKey: waDraftKey,
    value: testPhone,
    enabled: Boolean(user?.id),
    shouldPersist: (v) => Boolean(String(v || '').trim()),
  });

  useEffect(() => {
    fetchStatus();
    checkClinicType();
  }, []);

  const checkClinicType = async () => {
    try {
      const [typesRes, selectedRes] = await Promise.all([
        clinicSettingsAPI.getTypes(),
        clinicSettingsAPI.getSelectedTypes()
      ]);
      if (typesRes?.success && selectedRes?.success) {
        const allTypes = Array.isArray(typesRes.data)
          ? typesRes.data
          : (typesRes.data?.types || []);
        const selectedIds = Array.isArray(selectedRes.data)
          ? selectedRes.data
          : (selectedRes.data?.selectedTypeIds || []);
        const pedNeuroType = allTypes.find(t => t.subtype_key === 'pediatric_neurology');
        setIsPediatricNeurology(Boolean(pedNeuroType && selectedIds.map(Number).includes(Number(pedNeuroType.id))));
      }
    } catch (err) {
      console.debug('Failed to check clinic type in WhatsAppSettings:', err);
    }
  };

  const fetchStatus = async () => {
    try {
      const res = await whatsappAPI.getStatus();
      setStatus(res?.data?.configured ? 'configured' : 'not_configured');
    } catch {
      setStatus('not_configured');
    }
  };

  const handleTest = async () => {
    if (!testPhone || testPhone.length < 10) {
      toast.error('Enter a valid 10-digit mobile number');
      return;
    }
    setTesting(true);
    try {
      await whatsappAPI.testConnection(testPhone);
      clearWaDraft(true);
      setTestPhone('');
      toast.success('✅ Test message sent! Check WhatsApp on that number.');
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Test failed';
      toast.error(msg);
    } finally {
      setTesting(false);
    }
  };

  // Birthday Wishes State & Handlers
  const [birthdayPatients, setBirthdayPatients] = useState(null);
  const [loadingBirthdays, setLoadingBirthdays] = useState(false);
  const [triggeringBirthdays, setTriggeringBirthdays] = useState(false);
  const [birthdayResults, setBirthdayResults] = useState(null);

  const fetchBirthdayPatients = async () => {
    setLoadingBirthdays(true);
    setBirthdayResults(null);
    try {
      const res = await whatsappAPI.getBirthdayWishesToday();
      const list = res?.data?.data || [];
      setBirthdayPatients(list);
      if (list.length === 0) {
        toast.info("No birthday patients found for today");
      } else {
        toast.success(`Found ${list.length} birthday patient(s) today`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to fetch birthday patients');
    } finally {
      setLoadingBirthdays(false);
    }
  };

  const handleTriggerBirthdayWishes = async () => {
    setTriggeringBirthdays(true);
    try {
      const res = await whatsappAPI.triggerBirthdayWishes();
      const data = res?.data?.data;
      setBirthdayResults(data);
      toast.success(`🎉 Sent: ${data?.sent || 0}, Skipped: ${data?.skipped || 0}, Failed: ${data?.failed || 0}`);
      // Refresh list to update delivery status
      fetchBirthdayPatients();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to trigger birthday wishes');
    } finally {
      setTriggeringBirthdays(false);
    }
  };

  const copyEnvTemplate = () => {
    const text = `WHATSAPP_ACCESS_TOKEN=your_meta_access_token_here\nWHATSAPP_PHONE_NUMBER_ID=your_phone_number_id_here`;
    navigator.clipboard.writeText(text);
    toast.success('Copied to clipboard!');
  };

  return (
    <div style={{ fontFamily: 'Inter, -apple-system, sans-serif', maxWidth: 780, margin: '0 auto', padding: '0 16px 48px' }}>

      {/* Page Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 32 }}>
        <div style={{
          width: 52, height: 52, borderRadius: 16,
          background: 'linear-gradient(135deg, #25D366 0%, #128C7E 100%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          boxShadow: '0 8px 20px rgba(37,211,102,0.25)'
        }}>
          <MessageCircle size={26} color="white" />
        </div>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111827', margin: 0 }}>WhatsApp Integration</h1>
          <p style={{ fontSize: 13, color: '#6b7280', margin: 0, marginTop: 2 }}>
            Connect Meta WhatsApp Business API to send reminders & prescriptions
          </p>
        </div>
        {status === 'configured' && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 20, background: '#f0fdf4', border: '1px solid #dcfce7', fontSize: 12, fontWeight: 700, color: '#15803d' }}>
            <CheckCircle2 size={13} /> Connected
          </div>
        )}
        {status === 'not_configured' && (
          <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px', borderRadius: 20, background: '#fef2f2', border: '1px solid #fecaca', fontSize: 12, fontWeight: 700, color: '#dc2626' }}>
            <XCircle size={13} /> Not Connected
          </div>
        )}
      </div>

      {/* Info card: How to get credentials */}
      <div style={{
        background: 'linear-gradient(135deg, #eff6ff 0%, #f0fdf4 100%)',
        border: '1px solid #bfdbfe', borderRadius: 20, padding: 24, marginBottom: 24
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
          <Info size={18} style={{ color: '#3b82f6', marginTop: 1, flexShrink: 0 }} />
          <div>
            <p style={{ fontSize: 13, fontWeight: 700, color: '#1e40af', margin: '0 0 8px' }}>How to get your WhatsApp API credentials</p>
            <ol style={{ fontSize: 12.5, color: '#374151', margin: 0, paddingLeft: 18, lineHeight: 2 }}>
              <li>Go to <a href="https://developers.facebook.com" target="_blank" rel="noopener noreferrer" style={{ color: '#2563eb', fontWeight: 600 }}>developers.facebook.com <ExternalLink size={10} style={{ display: 'inline' }} /></a></li>
              <li>Create a new App → choose <strong>Business</strong> type</li>
              <li>Add <strong>WhatsApp</strong> product to your app</li>
              <li>Go to WhatsApp → API Setup → copy <strong>Phone Number ID</strong> and <strong>Access Token</strong></li>
              <li>Add both to your server's <code style={{ background: '#e5e7eb', padding: '1px 6px', borderRadius: 4 }}>.env</code> file (see below)</li>
            </ol>
          </div>
        </div>
      </div>

      {/* .env Setup Guide */}
      <div style={{
        background: '#111827', borderRadius: 16, padding: '20px 24px', marginBottom: 24
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Server/.env Configuration</span>
          <button
            onClick={copyEnvTemplate}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '5px 12px', borderRadius: 8, background: '#374151', border: 'none', color: '#d1d5db', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}
          >
            <Copy size={11} /> Copy
          </button>
        </div>
        <pre style={{ margin: 0, fontSize: 13, color: '#34d399', fontFamily: 'monospace', lineHeight: 1.8 }}>
{`WHATSAPP_ACCESS_TOKEN=<your_meta_access_token>
WHATSAPP_PHONE_NUMBER_ID=<your_phone_number_id>`}
        </pre>
      </div>

      {/* Test Connection */}
      <div style={{
        background: '#fff', border: '1px solid #e5e7eb', borderRadius: 20, padding: 28
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
          <div style={{ width: 36, height: 36, borderRadius: 10, background: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Zap size={17} style={{ color: '#16a34a' }} />
          </div>
          <div>
            <p style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: 0 }}>Test Your Connection</p>
            <p style={{ fontSize: 12, color: '#6b7280', margin: 0 }}>Send a test message to verify your credentials are working</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#374151', marginBottom: 6 }}>
              Phone Number (to receive the test message)
            </label>
            <div style={{ position: 'relative' }}>
              <Phone size={15} style={{ position: 'absolute', left: 14, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
              <input
                type="tel"
                value={testPhone}
                maxLength={10}
                pattern="\d{10}"
                inputMode="numeric"
                onChange={e => {
                  const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                  setTestPhone(val);
                }}
                placeholder="e.g. 9876543210"
                style={{
                  width: '100%', paddingLeft: 38, paddingRight: 16, paddingTop: 11, paddingBottom: 11,
                  border: '1px solid #e5e7eb', borderRadius: 12, fontSize: 13, outline: 'none',
                  fontFamily: 'Inter, sans-serif', boxSizing: 'border-box'
                }}
              />
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!confirmClearForm('Are you sure you want to clear this phone number?')) return;
              clearWaDraft(true);
              setTestPhone('');
              toast.success('Form cleared');
            }}
            disabled={testing}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '11px 16px', borderRadius: 12, fontWeight: 700, fontSize: 13,
              border: '1px solid #fecdd3', background: '#fff', color: '#e11d48',
              cursor: 'pointer', whiteSpace: 'nowrap'
            }}
          >
            <RotateCcw size={14} /> Clear Form
          </button>
          <button
            onClick={handleTest}
            disabled={testing || status !== 'configured'}
            style={{
              display: 'flex', alignItems: 'center', gap: 8,
              padding: '11px 22px', borderRadius: 12, fontWeight: 700, fontSize: 13, border: 'none',
              background: status === 'configured' ? 'linear-gradient(135deg,#25D366,#128C7E)' : '#e5e7eb',
              color: status === 'configured' ? '#fff' : '#9ca3af',
              cursor: status === 'configured' ? 'pointer' : 'not-allowed',
              opacity: testing ? 0.7 : 1, whiteSpace: 'nowrap',
              boxShadow: status === 'configured' ? '0 4px 12px rgba(37,211,102,0.3)' : 'none'
            }}
          >
            {testing ? <Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> : <MessageCircle size={15} />}
            {testing ? 'Sending...' : 'Send Test Message'}
          </button>
        </div>

        {status === 'not_configured' && (
          <p style={{ fontSize: 11.5, color: '#b45309', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: '8px 12px', marginTop: 12 }}>
            ⚠️ WhatsApp credentials are not configured yet. Add them to your <code>.env</code> file and restart the server.
          </p>
        )}
      </div>

      {/* 🎂 Card 3: Pediatric Birthday Wishes & Test Trigger */}
      <div style={{
        background: '#fff', borderRadius: 20, border: '1px solid #fbcfe8',
        boxShadow: '0 4px 20px -2px rgba(244,114,182,0.12)', padding: 28, marginBottom: 24
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44, height: 44, borderRadius: 12,
              background: 'linear-gradient(135deg, #f472b6 0%, #db2777 100%)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(219,39,119,0.25)'
            }}>
              <Cake size={22} color="#fff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <h3 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: 0 }}>
                  Automated Pediatric Birthday Wishes
                </h3>
                <span style={{
                  fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999,
                  background: '#fdf2f8', color: '#db2777', border: '1px solid #fbcfe8'
                }}>
                  Meta Template
                </span>
              </div>
              <p style={{ fontSize: 12, color: '#6b7280', margin: '3px 0 0' }}>
                Sends wishes to pediatric patients having a birthday today (Daily at 09:00 AM or on-demand test).
              </p>
            </div>
          </div>

          {/* Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              onClick={fetchBirthdayPatients}
              disabled={loadingBirthdays}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                padding: '9px 16px', borderRadius: 10, fontSize: 12.5, fontWeight: 600,
                border: '1px solid #e5e7eb', background: '#f9fafb', color: '#374151',
                cursor: loadingBirthdays ? 'not-allowed' : 'pointer',
                transition: 'all 0.15s ease'
              }}
            >
              <RefreshCw size={14} style={{ animation: loadingBirthdays ? 'spin 1s linear infinite' : 'none' }} />
              {loadingBirthdays ? 'Checking...' : "Check Today's Birthdays"}
            </button>

            <button
              onClick={handleTriggerBirthdayWishes}
              disabled={triggeringBirthdays || status !== 'configured' || isPediatricNeurology === false}
              style={{
                display: 'flex', alignItems: 'center', gap: 7,
                padding: '9px 18px', borderRadius: 10, fontSize: 12.5, fontWeight: 700,
                border: 'none',
                background: (status === 'configured' && isPediatricNeurology !== false) ? 'linear-gradient(135deg, #ec4899, #be185d)' : '#e5e7eb',
                color: (status === 'configured' && isPediatricNeurology !== false) ? '#fff' : '#9ca3af',
                cursor: (status === 'configured' && !triggeringBirthdays && isPediatricNeurology !== false) ? 'pointer' : 'not-allowed',
                boxShadow: (status === 'configured' && isPediatricNeurology !== false) ? '0 4px 14px rgba(236,72,153,0.3)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              {triggeringBirthdays ? (
                <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
              ) : (
                <Send size={14} />
              )}
              {triggeringBirthdays ? 'Sending Wishes...' : 'Send / Test Wishes Now'}
            </button>
          </div>
        </div>

        {/* Pediatric Neurology Specialty Alert */}
        {isPediatricNeurology === false && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
            background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10,
            marginBottom: 18, fontSize: 12, color: '#92400e'
          }}>
            <AlertCircle size={15} style={{ flexShrink: 0 }} />
            <span>
              <strong>Specialty Restriction:</strong> Birthday wishes are exclusively configured for <strong>Pediatric Neurology</strong> clinics. Enable 'Pediatric Neurology' in <strong>Clinic Profile / Clinic Settings</strong> to activate this feature.
            </span>
          </div>
        )}

        {/* Schedule & Info banner */}
        <div style={{
          display: 'flex', alignItems: 'center', gap: 8, padding: '10px 14px',
          background: '#fdf4ff', border: '1px solid #f5d0fe', borderRadius: 10,
          marginBottom: 18, fontSize: 12, color: '#86198f'
        }}>
          <Clock size={15} style={{ flexShrink: 0 }} />
          <span>
            <strong>Daily Cron Active:</strong> Automatically checks at <strong>09:00 AM every day</strong>. Duplicate prevention ensures each child receives only one birthday wish per calendar year.
          </span>
        </div>

        {/* Results Banner (if job triggered) */}
        {birthdayResults && (
          <div style={{
            background: '#faf5ff', border: '1px solid #e9d5ff', borderRadius: 12,
            padding: '14px 16px', marginBottom: 18
          }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#581c87', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Gift size={16} /> Wish Dispatch Execution Report
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10 }}>
              <div style={{ background: '#fff', borderRadius: 8, padding: '10px 12px', border: '1px solid #f3e8ff' }}>
                <div style={{ fontSize: 11, color: '#6b7280' }}>Total Eligible</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#1f2937' }}>{birthdayResults.total || 0}</div>
              </div>
              <div style={{ background: '#f0fdf4', borderRadius: 8, padding: '10px 12px', border: '1px solid #bbf7d0' }}>
                <div style={{ fontSize: 11, color: '#166534' }}>Sent Successfully</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#15803d' }}>{birthdayResults.sent || 0}</div>
              </div>
              <div style={{ background: '#eff6ff', borderRadius: 8, padding: '10px 12px', border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: 11, color: '#1e40af' }}>Skipped (Already/No Phone)</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#2563eb' }}>{birthdayResults.skipped || 0}</div>
              </div>
              <div style={{ background: '#fef2f2', borderRadius: 8, padding: '10px 12px', border: '1px solid #fecaca' }}>
                <div style={{ fontSize: 11, color: '#991b1b' }}>Failed</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#dc2626' }}>{birthdayResults.failed || 0}</div>
              </div>
            </div>
          </div>
        )}

        {/* Patients List View */}
        {birthdayPatients !== null && (
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#374151' }}>
                Patients Celebrating Today ({birthdayPatients.length})
              </span>
            </div>

            {birthdayPatients.length === 0 ? (
              <div style={{
                textAlign: 'center', padding: '28px 16px', background: '#f9fafb',
                borderRadius: 12, border: '1px dashed #e5e7eb', color: '#6b7280', fontSize: 13
              }}>
                <Cake size={28} color="#d1d5db" style={{ margin: '0 auto 8px' }} />
                <p style={{ margin: 0, fontWeight: 600 }}>No birthday patients found for today</p>
                <p style={{ margin: '4px 0 0', fontSize: 11.5, color: '#9ca3af' }}>
                  Patients with date of birth matching today's date in Pediatric Neurology clinics will appear here.
                </p>
              </div>
            ) : (
              <div style={{ border: '1px solid #f3f4f6', borderRadius: 12, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', color: '#6b7280', fontWeight: 600 }}>
                      <th style={{ padding: '10px 14px' }}>Child Name</th>
                      <th style={{ padding: '10px 14px' }}>Age</th>
                      <th style={{ padding: '10px 14px' }}>Phone Number</th>
                      <th style={{ padding: '10px 14px' }}>Clinic</th>
                      <th style={{ padding: '10px 14px', textAlign: 'center' }}>Wish Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {birthdayPatients.map((p, idx) => (
                      <tr key={p.patient_id || idx} style={{ borderBottom: idx !== birthdayPatients.length - 1 ? '1px solid #f3f4f6' : 'none' }}>
                        <td style={{ padding: '11px 14px', fontWeight: 600, color: '#111827' }}>
                          🎂 {p.name || 'Child'}
                        </td>
                        <td style={{ padding: '11px 14px', color: '#4b5563' }}>
                          {p.age ? `${p.age} yrs` : '-'}
                        </td>
                        <td style={{ padding: '11px 14px', color: '#4b5563', fontFamily: 'monospace' }}>
                          {p.phone || <span style={{ color: '#ef4444' }}>No Phone</span>}
                        </td>
                        <td style={{ padding: '11px 14px', color: '#4b5563' }}>
                          {p.clinic_name || '-'}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                          {p.already_sent ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              background: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0',
                              padding: '3px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700
                            }}>
                              <CheckCircle2 size={12} /> Wish Sent
                            </span>
                          ) : !p.phone ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              background: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca',
                              padding: '3px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600
                            }}>
                              <AlertCircle size={12} /> No Phone
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 4,
                              background: '#fffbeb', color: '#d97706', border: '1px solid #fde68a',
                              padding: '3px 8px', borderRadius: 999, fontSize: 11, fontWeight: 600
                            }}>
                              Pending Send
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}

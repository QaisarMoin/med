import React, { useState, useEffect } from 'react';
import {
  FileText,
  Eye,
  FolderOpen,
  ShieldCheck,
  LayoutList,
  LayoutGrid,
  Download,
  ExternalLink
} from 'lucide-react';
import PatientReportsReviewerModal from './PatientReportsReviewerModal';
import { resolveProtectedFileUrl, downloadProtectedFile } from '../../utils/fileUrl.util';
import api from '../../services/api';
import { formatDateIST } from '../../utils/date.util';

export default function PatientReportsViewer({
  reports = [],
  patientName = 'Patient',
  language = 'en',
  variant = 'default'
}) {
  const [isReviewerOpen, setIsReviewerOpen] = useState(false);
  const [selectedReportId, setSelectedReportId] = useState(null);
  const [blobUrls, setBlobUrls] = useState({});
  const [loadingReports, setLoadingReports] = useState({});
  const [viewMode, setViewMode] = useState(() => {
    try {
      return localStorage.getItem('reports_view_mode') || 'list';
    } catch {
      return 'list';
    }
  });

  const isHindi = language === 'hi' || language === 'hindi';
  const reportList = Array.isArray(reports) ? reports : [];
  const isTimeline = variant === 'timeline';

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const getFullUrl = (relativePath) => {
    if (!relativePath) return '';
    if (blobUrls[relativePath]) return blobUrls[relativePath];
    return resolveProtectedFileUrl(relativePath);
  };

  const isSafeFileUrl = (url) => Boolean(url && (url.startsWith('blob:') || /(?:\?|&)ft=/.test(url)));

  // Fetch authenticated blob URLs for reports that do not have a scoped file token yet
  useEffect(() => {
    let active = true;
    const list = Array.isArray(reports) ? reports : [];
    const created = [];
    (async () => {
      for (const item of list) {
        if (!item?.path || !item.path.startsWith('/uploads/patient_reports/')) continue;
        const resolved = resolveProtectedFileUrl(item.path);
        if (/(?:\?|&)ft=/.test(resolved)) continue;
        const filename = item.path.replace('/uploads/patient_reports/', '');
        setLoadingReports((prev) => ({ ...prev, [item.path]: true }));
        try {
          const res = await api.get(`/files/patient_reports/${encodeURIComponent(filename)}`, {
            responseType: 'blob',
          });
          const blob = res?.data instanceof Blob ? res.data : (res instanceof Blob ? res : null);
          if (active && blob) {
            const url = URL.createObjectURL(blob);
            created.push(url);
            setBlobUrls((prev) => ({ ...prev, [item.path]: url }));
          }
        } catch {
          // Keep the report unavailable rather than falling back to an unprotected URL.
        } finally {
          if (active) setLoadingReports((prev) => ({ ...prev, [item.path]: false }));
        }
      }
    })();
    return () => {
      active = false;
      for (const url of created) {
        URL.revokeObjectURL(url);
      }
      if (created.length) {
        setBlobUrls((previous) => {
          const next = { ...previous };
          for (const [path, url] of Object.entries(next)) {
            if (created.includes(url)) delete next[path];
          }
          return next;
        });
      }
    };
  }, [reports]);

  const handleOpenReviewer = (reportId = null) => {
    setSelectedReportId(reportId);
    setIsReviewerOpen(true);
  };

  const handleSetViewMode = (mode) => {
    setViewMode(mode);
    try {
      localStorage.setItem('reports_view_mode', mode);
    } catch {}
  };

  return (
    <div className={isTimeline ? 'space-y-2' : 'space-y-2.5'}>
      {/* Section Header */}
      {!isTimeline && (
        <div className="flex items-center justify-between gap-1 flex-wrap">
          <div className="flex items-center gap-1.5 min-w-0">
            <FileText className="w-3.5 h-3.5 text-blue-500 dark:text-blue-400 flex-shrink-0" />
            <h3 className="text-xs font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider truncate">
              {isHindi ? 'रिपोर्ट्स (Reports)' : 'Patient Reports'}
            </h3>
            {reportList.length > 0 && (
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200/60 dark:border-blue-800/60 leading-none">
                {reportList.length}
              </span>
            )}
          </div>

          {reportList.length > 0 && (
            <div className="flex items-center gap-1.5 flex-shrink-0">
              {/* List / Grid View Switcher */}
              <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-lg p-0.5 border border-gray-200/80 dark:border-gray-700">
                <button
                  type="button"
                  onClick={() => handleSetViewMode('list')}
                  title={isHindi ? 'सूची दृश्य (List View)' : 'List View'}
                  className={`p-1 rounded-md transition-colors ${
                    viewMode === 'list'
                      ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
                  }`}
                >
                  <LayoutList className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSetViewMode('grid')}
                  title={isHindi ? 'ग्रिड दृश्य (Grid View)' : 'Grid View'}
                  className={`p-1 rounded-md transition-colors ${
                    viewMode === 'grid'
                      ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                      : 'text-gray-400 hover:text-gray-600 dark:hover:text-gray-300'
                  }`}
                >
                  <LayoutGrid className="w-3 h-3" />
                </button>
              </div>

              {/* Review All Button */}
              <button
                type="button"
                onClick={() => handleOpenReviewer(null)}
                className="text-[10px] font-bold text-indigo-600 hover:text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 px-2 py-1 rounded-lg border border-indigo-200/70 dark:border-indigo-800/60 flex items-center gap-1 transition-all active:scale-95 shadow-2xs"
              >
                <Eye className="w-3 h-3 text-indigo-500" />
                <span>{isHindi ? 'सभी देखें' : 'Review All'}</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {reportList.length === 0 ? (
        <div className="border border-dashed border-gray-200 dark:border-gray-700/80 rounded-xl p-3 text-center bg-gray-50/50 dark:bg-gray-800/30 flex items-center justify-center space-x-2 text-gray-400 dark:text-gray-500">
          <FolderOpen className="w-4 h-4 opacity-50 stroke-[1.5]" />
          <span className="text-xs italic font-medium">
            {isHindi ? 'कोई रिपोर्ट उपलब्ध नहीं है' : 'No reports uploaded'}
          </span>
        </div>
      ) : !isTimeline && viewMode === 'list' ? (
        /* Compact & Readable List View */
        <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1 custom-scrollbar">
          {reportList.map((item, idx) => {
            const isPdf = item.type === 'pdf' || (item.name && item.name.toLowerCase().endsWith('.pdf'));
            const fullUrl = getFullUrl(item.path);
            const canOpen = isSafeFileUrl(fullUrl);
            const isLoading = Boolean(loadingReports[item.path]) && !canOpen;

            return (
              <div
                key={item.id || idx}
                onClick={() => canOpen && handleOpenReviewer(item.id || item.path)}
                aria-disabled={!canOpen}
                className={`group relative flex items-center gap-2.5 p-2 rounded-xl bg-white dark:bg-gray-800/90 border border-gray-200/90 dark:border-gray-700/80 shadow-2xs transition-all ${
                  canOpen
                    ? 'hover:border-indigo-400 dark:hover:border-indigo-500 hover:bg-indigo-50/30 dark:hover:bg-indigo-950/20 cursor-pointer hover:shadow-xs active:scale-[0.99]'
                    : 'cursor-wait opacity-75'
                }`}
                title={`${item.name} (${formatFileSize(item.size)}) - Click to review`}
              >
                {/* File Thumbnail / PDF Badge */}
                {isPdf ? (
                  <div className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200/80 dark:border-red-800/60 flex flex-col items-center justify-center text-red-600 dark:text-red-400 flex-shrink-0 group-hover:scale-105 transition-transform">
                    <FileText className="w-3.5 h-3.5" />
                    <span className="text-[7px] font-black leading-none uppercase tracking-tight mt-0.5">
                      {isLoading ? '…' : canOpen ? 'PDF' : 'N/A'}
                    </span>
                  </div>
                ) : (
                  <div className="w-8 h-8 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 flex-shrink-0 group-hover:scale-105 transition-transform relative">
                    {canOpen ? (
                      <img
                        src={fullUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[8px] text-gray-400">
                        {isLoading ? '…' : 'N/A'}
                      </div>
                    )}
                  </div>
                )}

                {/* File Details */}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-gray-800 dark:text-gray-200 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-1.5 text-[10px] text-gray-400 mt-0.5">
                    <span>{formatFileSize(item.size)}</span>
                    {item.percent_saved > 0 && (
                      <>
                        <span className="text-gray-300 dark:text-gray-600">•</span>
                        <span className="text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5" title="Compressed on server">
                          <ShieldCheck className="w-2.5 h-2.5" />
                          {item.percent_saved}% saved
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex items-center gap-0.5 flex-shrink-0">
                  {canOpen && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadProtectedFile(fullUrl, item.name || 'report');
                      }}
                      className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                      title={isHindi ? 'डाउनलोड करें' : `Download ${item.name || 'report'}`}
                      aria-label={`Download ${item.name || 'report'}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <div className="text-gray-400 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 p-1.5 rounded-lg group-hover:bg-indigo-50 dark:group-hover:bg-indigo-950/60 transition-colors">
                    <Eye className="w-3.5 h-3.5" />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* Grid / Timeline Strip */
        <div className={isTimeline ? 'flex flex-wrap gap-2.5' : 'grid grid-cols-2 gap-2 max-h-[220px] overflow-y-auto pr-0.5 custom-scrollbar'}>
          {reportList.map((item, idx) => {
            const isPdf = item.type === 'pdf' || (item.name && item.name.toLowerCase().endsWith('.pdf'));
            const fullUrl = getFullUrl(item.path);
            const canOpen = isSafeFileUrl(fullUrl);
            const isLoading = Boolean(loadingReports[item.path]) && !canOpen;
            const dateLabel = item.uploaded_at || item.created_at ? formatDateIST(item.uploaded_at || item.created_at, 'DD-MMM-YYYY') : '';

            return (
              <div
                key={item.id || idx}
                onClick={() => {
                  if (!canOpen) return;
                  handleOpenReviewer(item.id || item.path);
                }}
                aria-disabled={!canOpen}
                className={`group relative bg-white dark:bg-gray-800/80 border border-gray-200 dark:border-gray-700 rounded-xl p-2 shadow-sm transition-all flex flex-col justify-between ${isTimeline ? 'w-[120px] shrink-0' : ''} ${canOpen ? 'hover:bg-blue-50/40 dark:hover:bg-gray-700/60 cursor-pointer hover:shadow' : 'cursor-wait opacity-75'}`}
              >
                {/* Preview Thumbnail / PDF Box */}
                <div className="flex flex-col items-center text-center">
                  {isPdf ? (
                    <div
                      className={`w-full ${isTimeline ? 'h-16' : 'h-12'} rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex flex-col items-center justify-center text-red-600 dark:text-red-400 group-hover:scale-[1.02] transition-transform relative`}
                    >
                      <FileText className="w-4 h-4 mb-0.5" />
                      <div className="flex items-center gap-1">
                        <span className="text-[9px] font-black tracking-wider uppercase">
                          {isLoading ? (isHindi ? 'लोड हो रहा है' : 'Loading…') : canOpen ? 'PDF' : (isHindi ? 'अनुपलब्ध' : 'Unavailable')}
                        </span>
                        {canOpen && <ExternalLink className="w-2.5 h-2.5 opacity-70 group-hover:opacity-100" />}
                      </div>
                    </div>
                  ) : (
                    <div className={`w-full ${isTimeline ? 'h-16' : 'h-12'} rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-600 relative`}>
                      {canOpen ? (
                        <>
                          <img src={fullUrl} alt={item.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform" />
                          <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                            <Eye className="w-4 h-4" />
                          </div>
                        </>
                      ) : (
                        <div className="h-full flex items-center justify-center text-[10px] text-gray-500">
                          {isLoading ? (isHindi ? 'लोड हो रहा है…' : 'Loading…') : (isHindi ? 'रिपोर्ट उपलब्ध नहीं' : 'Report unavailable')}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Title & Size / Date */}
                  <div className="w-full mt-1.5 px-0.5 text-left flex items-center justify-between gap-1.5">
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[11px] font-semibold text-gray-800 dark:text-gray-200 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
                        title={item.name}
                      >
                        {item.name}
                      </p>
                      <span className="text-[9px] text-gray-400 font-medium block mt-0.5 truncate">
                        {isTimeline && dateLabel ? dateLabel : formatFileSize(item.size)}
                        {!isTimeline && item.percent_saved > 0 ? ` • ${item.percent_saved}%` : ''}
                      </span>
                    </div>
                    {canOpen && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          downloadProtectedFile(fullUrl, item.name || 'report');
                        }}
                        className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 shrink-0 transition-colors"
                        title={isHindi ? 'डाउनलोड करें' : `Download ${item.name || 'report'}`}
                        aria-label={`Download ${item.name || 'report'}`}
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* In-App Full-Screen Reports Reviewer Modal */}
      <PatientReportsReviewerModal
        isOpen={isReviewerOpen}
        onClose={() => setIsReviewerOpen(false)}
        reports={reportList}
        patientName={patientName}
        initialReportId={selectedReportId}
        blobUrls={blobUrls}
        language={language}
      />
    </div>
  );
}

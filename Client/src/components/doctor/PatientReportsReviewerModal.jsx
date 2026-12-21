import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import api from '../../services/api';
import { resolveProtectedFileUrl, downloadProtectedFile } from '../../utils/fileUrl.util';
import {
  X,
  FileText,
  Image as ImageIcon,
  ExternalLink,
  Download,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Maximize2,
  Minimize2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Calendar,
  HardDrive
} from 'lucide-react';

export default function PatientReportsReviewerModal({
  isOpen,
  onClose,
  reports = [],
  patientName = 'Patient',
  initialReportId = null,
  blobUrls = {},
  language = 'en'
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [previewMode, setPreviewMode] = useState('single'); // 'single' (fast 1-page at a time) or 'all' (continuous)
  const [pageBlobUrl, setPageBlobUrl] = useState('');
  const [localBlobUrls, setLocalBlobUrls] = useState({});
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const modalRef = useRef(null);

  const reportList = Array.isArray(reports) ? reports : [];

  // When modal opens or initialReportId changes, select that report
  useEffect(() => {
    if (!isOpen || reportList.length === 0) return;
    if (initialReportId) {
      const idx = reportList.findIndex(r => String(r.id) === String(initialReportId) || r.path === initialReportId);
      if (idx !== -1) {
        setCurrentIndex(idx);
      } else {
        setCurrentIndex(0);
      }
    } else {
      setCurrentIndex(0);
    }
    setCurrentPage(1);
    setZoom(1);
    setRotation(0);
  }, [isOpen, initialReportId, reportList.length]);

  // Sync total pages when current report changes
  useEffect(() => {
    if (!isOpen || reportList.length === 0) return;
    const rep = reportList[currentIndex];
    if (rep?.page_count) {
      setTotalPages(rep.page_count);
    }
    setCurrentPage(1);
  }, [currentIndex, isOpen]);

  // Fetch authenticated blob URLs if not already provided by parent
  useEffect(() => {
    if (!isOpen || reportList.length === 0) return;
    let active = true;
    const created = [];
    (async () => {
      for (const item of reportList) {
        if (!item?.path || !item.path.startsWith('/uploads/patient_reports/')) continue;
        if (blobUrls[item.path] || localBlobUrls[item.path]) continue;
        const resolved = resolveProtectedFileUrl(item.path);
        if (/(?:\?|&)ft=/.test(resolved)) continue;
        const filename = item.path.replace('/uploads/patient_reports/', '');
        try {
          const res = await api.get(`/files/patient_reports/${encodeURIComponent(filename)}`, {
            responseType: 'blob',
          });
          const blob = res?.data instanceof Blob ? res.data : (res instanceof Blob ? res : null);
          if (active && blob) {
            const url = URL.createObjectURL(blob);
            created.push(url);
            setLocalBlobUrls((prev) => ({ ...prev, [item.path]: url }));
          }
        } catch {}
      }
    })();
    return () => {
      active = false;
      created.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [isOpen, reportList, blobUrls]);

  // Fetch authenticated single-page PDF preview via api.js
  useEffect(() => {
    if (!isOpen || reportList.length === 0 || previewMode !== 'single') {
      setPageBlobUrl('');
      return;
    }
    const rep = reportList[currentIndex];
    const repIsPdf = rep && (rep.type === 'pdf' || (rep.name && rep.name.toLowerCase().endsWith('.pdf')));
    if (!repIsPdf || !rep?.path) {
      setPageBlobUrl('');
      return;
    }

    let active = true;
    let createdUrl = '';
    (async () => {
      try {
        const res = await api.get('/patient/reports/page', {
          params: { reportPath: rep.path, page: currentPage },
          responseType: 'blob'
        });
        const total = res?.headers?.['x-total-pages'];
        if (active && total) {
          setTotalPages(parseInt(total, 10));
        }
        const blob = res?.data instanceof Blob ? res.data : (res instanceof Blob ? res : null);
        if (active && blob) {
          createdUrl = URL.createObjectURL(blob);
          setPageBlobUrl(createdUrl);
        }
      } catch {
        if (active) setPageBlobUrl('');
      }
    })();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isOpen, currentIndex, currentPage, previewMode, reportList]);

  // Keyboard navigation: Left/Right arrows to switch reports, Esc to close
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        if (currentIndex < reportList.length - 1) {
          setCurrentIndex(prev => prev + 1);
          setZoom(1);
          setRotation(0);
        }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        if (currentIndex > 0) {
          setCurrentIndex(prev => prev - 1);
          setZoom(1);
          setRotation(0);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, currentIndex, reportList.length, onClose]);

  if (!isOpen || reportList.length === 0) return null;

  const currentReport = reportList[currentIndex] || reportList[0];
  const isPdf = currentReport.type === 'pdf' || (currentReport.name && currentReport.name.toLowerCase().endsWith('.pdf'));

  const getFullUrl = (relativePath) => {
    if (!relativePath) return '';
    if (blobUrls[relativePath]) return blobUrls[relativePath];
    if (localBlobUrls[relativePath]) return localBlobUrls[relativePath];
    return resolveProtectedFileUrl(relativePath);
  };

  const fullUrl = getFullUrl(currentReport.path);

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleZoomIn = () => setZoom(z => Math.min(2.5, Number((z + 0.25).toFixed(2))));
  const handleZoomOut = () => setZoom(z => Math.max(0.5, Number((z - 0.25).toFixed(2))));
  const handleResetView = () => { setZoom(1); setRotation(0); };
  const handleRotateCw = () => setRotation(r => (r + 90) % 360);
  const handleRotateCcw = () => setRotation(r => (r - 90 + 360) % 360);

  const toggleFullscreen = () => {
    if (!modalRef.current) return;
    if (!document.fullscreenElement) {
      modalRef.current.requestFullscreen().catch(() => { });
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => { });
      setIsFullscreen(false);
    }
  };

  const isHindi = language === 'hi' || language === 'hindi';

  return typeof document !== 'undefined' ? createPortal(
    <div className="fixed inset-0 z-[99999] flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div
        ref={modalRef}
        className="bg-white dark:bg-gray-900 rounded-3xl w-full max-w-7xl h-[92vh] flex flex-col shadow-2xl border border-gray-100 dark:border-gray-800 overflow-hidden transform transition-all"
        role="dialog"
        aria-modal="true"
      >
        {/* ── Top Header Toolbar ── */}
        <div className="px-6 py-3.5 bg-gradient-to-r from-gray-50 via-indigo-50/20 to-gray-50 dark:from-gray-900 dark:via-indigo-950/20 dark:to-gray-900 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between gap-4 flex-wrap">
          {/* Left: Patient and Report Meta */}
          <div className="flex items-center space-x-3 min-w-0">
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-white shadow-sm ${isPdf ? 'bg-red-500 shadow-red-500/20' : 'bg-blue-600 shadow-blue-500/20'
              }`}>
              {isPdf ? <FileText className="w-5 h-5" /> : <ImageIcon className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm font-black text-gray-900 dark:text-white truncate max-w-xs sm:max-w-md" title={currentReport.name}>
                  {currentReport.name}
                </h3>
                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                  {currentIndex + 1} of {reportList.length}
                </span>
                {currentReport.percent_saved > 0 && (
                  <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 flex items-center gap-1">
                    <ShieldCheck className="w-3 h-3" />
                    <span>{currentReport.percent_saved}% Compressed</span>
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                <span>Patient: <strong className="text-gray-800 dark:text-gray-200">{patientName}</strong></span>
                <span>•</span>
                <span>Size: <strong className="text-gray-800 dark:text-gray-200">{formatFileSize(currentReport.size)}</strong></span>
                {currentReport.uploaded_at && (
                  <>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(currentReport.uploaded_at).toLocaleDateString([], { day: '2-digit', month: 'short', year: 'numeric' })}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Right: Viewer Controls */}
          <div className="flex items-center space-x-1.5 flex-wrap">
            {/* Zoom Controls */}
            <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-xl p-0.5 border border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={handleZoomOut}
                disabled={zoom <= 0.5}
                className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 disabled:opacity-30 transition-all"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleResetView}
                className="px-2 py-1 text-[11px] font-extrabold text-gray-700 dark:text-gray-200 hover:text-indigo-600 dark:hover:text-indigo-400"
                title="Reset Zoom & Rotation"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={handleZoomIn}
                disabled={zoom >= 2.5}
                className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 disabled:opacity-30 transition-all"
                title="Zoom In"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
            </div>

            {/* Rotation Controls */}
            <div className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-xl p-0.5 border border-gray-200 dark:border-gray-700">
              <button
                type="button"
                onClick={handleRotateCcw}
                className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 transition-all"
                title="Rotate 90° Counter-Clockwise"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleRotateCw}
                className="p-1.5 rounded-lg text-gray-600 dark:text-gray-300 hover:bg-white dark:hover:bg-gray-700 transition-all"
                title="Rotate 90° Clockwise"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </div>

            {/* Open in New Tab / Download */}
            <a
              href={fullUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-indigo-50 hover:text-indigo-600 dark:hover:bg-indigo-950/40 transition-all"
              title={isHindi ? 'नई विंडो में खोलें' : 'Open in new tab'}
            >
              <ExternalLink className="w-4 h-4" />
            </a>

            <button
              type="button"
              onClick={() => downloadProtectedFile(fullUrl, currentReport.name || 'report')}
              className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-emerald-50 hover:text-emerald-600 dark:hover:bg-emerald-950/40 transition-all"
              title="Download Report"
            >
              <Download className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-2 rounded-xl border border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 transition-all"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            {/* Close Button */}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors ml-2"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* ── Main Workspace: Left Report List & Right Viewer ── */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Sidebar: Thumbnails / Report List */}
          <div className="w-72 sm:w-80 border-r border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900/60 flex flex-col flex-shrink-0">
            <div className="p-3.5 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between">
              <span className="text-xs font-black uppercase tracking-wider text-gray-400">
                Uploaded Reports ({reportList.length})
              </span>
              <span className="text-[10px] text-gray-400 font-medium">
                Click to switch
              </span>
            </div>

            <div className="flex-1 overflow-y-auto p-2.5 space-y-2 custom-scrollbar">
              {reportList.map((rep, idx) => {
                const isSelected = idx === currentIndex;
                const isRepPdf = rep.type === 'pdf' || (rep.name && rep.name.toLowerCase().endsWith('.pdf'));
                const repUrl = getFullUrl(rep.path);

                return (
                  <div
                    key={rep.id || idx}
                    onClick={() => {
                      setCurrentIndex(idx);
                      setZoom(1);
                      setRotation(0);
                    }}
                    className={`p-3 rounded-2xl border cursor-pointer transition-all flex items-start space-x-3 ${isSelected
                      ? 'border-indigo-600 bg-indigo-50/80 dark:bg-indigo-950/50 shadow-sm'
                      : 'border-gray-200 dark:border-gray-700/80 bg-white dark:bg-gray-800/80 hover:border-gray-300 dark:hover:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800'
                      }`}
                  >
                    {/* Small thumbnail icon or image preview */}
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 overflow-hidden bg-gray-100 dark:bg-gray-700">
                      {isRepPdf ? (
                        <div className="w-full h-full bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 flex flex-col items-center justify-center border border-red-200 dark:border-red-800">
                          <FileText className="w-4 h-4" />
                          <span className="text-[8px] font-black uppercase">PDF</span>
                        </div>
                      ) : (
                        <img
                          src={repUrl}
                          alt={rep.name}
                          className="w-full h-full object-cover"
                          loading="lazy"
                        />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className={`text-xs font-extrabold truncate leading-tight ${isSelected ? 'text-indigo-900 dark:text-indigo-200' : 'text-gray-800 dark:text-gray-200'
                        }`}>
                        {rep.name}
                      </p>
                      <div className="flex items-center gap-2 mt-1 text-[10px] text-gray-400">
                        <span className="font-semibold text-gray-500 dark:text-gray-400">
                          {formatFileSize(rep.size)}
                        </span>
                        {rep.percent_saved > 0 && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                            • {rep.percent_saved}% saved
                          </span>
                        )}
                      </div>
                      {isSelected && (
                        <span className="inline-block mt-1 text-[9px] font-black uppercase tracking-wider text-indigo-600 dark:text-indigo-400 bg-indigo-100/70 dark:bg-indigo-900/60 px-1.5 py-0.5 rounded-md">
                          Active Document
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Keyboard Shortcut Tip */}
            <div className="p-3 border-t border-gray-100 dark:border-gray-800 text-[10px] text-gray-400 flex items-center justify-between">
              <span>Shortcuts:</span>
              <span className="font-mono bg-gray-100 dark:bg-gray-800 px-1.5 py-0.5 rounded border border-gray-200 dark:border-gray-700">
                ← / → to switch
              </span>
            </div>
          </div>

          {/* Right Main Viewer Pane: On-Demand Streamed Viewer */}
          <div className="flex-1 bg-gray-100 dark:bg-gray-950 overflow-hidden flex flex-col relative">
            {/* Top Page Navigation Bar for PDFs (Single-Page On-Demand / All Pages) */}
            {isPdf && (
              <div className="bg-white/90 dark:bg-gray-900/90 backdrop-blur-md px-4 py-2 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 z-10 flex-wrap">
                {/* View Mode Toggle */}
                <div className="flex items-center gap-1 bg-gray-100 dark:bg-gray-800 p-0.5 rounded-xl border border-gray-200 dark:border-gray-700">
                  <button
                    type="button"
                    onClick={() => setPreviewMode('single')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      previewMode === 'single'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                    }`}
                    title="Loads 1 page at a time (0% lag, fastest for 20-30 pages)"
                  >
                    <span>⚡ Single Page (Fast)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewMode('all')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                      previewMode === 'all'
                        ? 'bg-white dark:bg-gray-700 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                        : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                    }`}
                    title="Continuous scroll of all pages"
                  >
                    <span>📑 All Pages (Continuous)</span>
                  </button>
                </div>

                {/* Page Controls (in Single Page Mode) */}
                {previewMode === 'single' ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                      disabled={currentPage <= 1}
                      className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 disabled:opacity-30 text-xs font-bold transition-all text-gray-700 dark:text-gray-200"
                    >
                      ◀ Prev
                    </button>
                    <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                      Page <strong className="text-indigo-600 dark:text-indigo-400 font-black">{currentPage}</strong> of <strong>{totalPages || 1}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => setCurrentPage(p => Math.min(totalPages || 999, p + 1))}
                      disabled={currentPage >= (totalPages || 1)}
                      className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 disabled:opacity-30 text-xs font-bold transition-all text-gray-700 dark:text-gray-200"
                    >
                      Next ▶
                    </button>
                  </div>
                ) : (
                  <div className="text-[11px] text-gray-400 font-medium">
                    Showing full document ({totalPages || 1} pages)
                  </div>
                )}

                <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/40 px-2 py-0.5 rounded-full border border-emerald-200 dark:border-emerald-800 hidden sm:block">
                  {previewMode === 'single' ? 'Streamed Page: Zero memory bloat' : 'Gzip Streamed'}
                </div>
              </div>
            )}

            {/* Previous / Next Floating Arrows */}
            <div className="absolute top-1/2 left-3 -translate-y-1/2 z-10 pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  if (currentIndex > 0) {
                    setCurrentIndex(prev => prev - 1);
                    setZoom(1);
                    setRotation(0);
                  }
                }}
                disabled={currentIndex === 0}
                className="w-10 h-10 rounded-full bg-white/90 dark:bg-gray-800/90 shadow-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 flex items-center justify-center hover:bg-white dark:hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition-all"
                title="Previous Report (Left Arrow)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            </div>

            <div className="absolute top-1/2 right-3 -translate-y-1/2 z-10 pointer-events-auto">
              <button
                type="button"
                onClick={() => {
                  if (currentIndex < reportList.length - 1) {
                    setCurrentIndex(prev => prev + 1);
                    setZoom(1);
                    setRotation(0);
                  }
                }}
                disabled={currentIndex === reportList.length - 1}
                className="w-10 h-10 rounded-full bg-white/90 dark:bg-gray-800/90 shadow-lg border border-gray-200 dark:border-gray-700 text-gray-700 dark:text-gray-200 flex items-center justify-center hover:bg-white dark:hover:bg-gray-700 disabled:opacity-20 disabled:cursor-not-allowed transition-all"
                title="Next Report (Right Arrow)"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Document Render Area (On-Demand) */}
            <div className="flex-1 w-full h-full overflow-auto flex items-center justify-center p-4">
              {isPdf ? (
                <div
                  className="w-full h-full transition-transform duration-200 ease-out origin-center flex items-center justify-center"
                  style={{
                    transform: `rotate(${rotation}deg) scale(${zoom})`,
                    transformOrigin: 'center center'
                  }}
                >
                  <iframe
                    key={`${currentReport.id || fullUrl}-${previewMode}-${currentPage}`}
                    src={
                      previewMode === 'single' && pageBlobUrl
                        ? `${pageBlobUrl}#toolbar=0`
                        : `${fullUrl}#toolbar=1&navpanes=0`
                    }
                    className="w-full h-full rounded-2xl shadow-lg border border-gray-200 dark:border-gray-800 bg-white"
                    title={currentReport.name}
                  />
                </div>
              ) : (
                <div
                  className="w-full h-full flex items-center justify-center overflow-auto transition-transform duration-200 ease-out"
                  style={{
                    transform: `rotate(${rotation}deg) scale(${zoom})`,
                    transformOrigin: 'center center'
                  }}
                >
                  <img
                    key={currentReport.id || fullUrl}
                    src={fullUrl}
                    alt={currentReport.name}
                    className="max-h-[80vh] max-w-full object-contain rounded-2xl shadow-xl border border-gray-200 dark:border-gray-800 select-none"
                    draggable={false}
                  />
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  ) : null;
}


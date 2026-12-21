import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { 
  UploadCloud, 
  FileText, 
  X, 
  Eye, 
  AlertCircle, 
  CheckCircle2, 
  Image as ImageIcon,
  ExternalLink,
  Trash2,
  Download
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../../services/api';
import { resolveProtectedFileUrl, downloadProtectedFile } from '../../utils/fileUrl.util';

export default function PatientReportsUpload({
  stagedFiles = [],
  setStagedFiles,
  existingReports = [],
  onDeleteExistingReport,
  language = 'en',
  disabled = false
}) {
  const fileInputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewItem, setPreviewItem] = useState(null); // { url, name, type }
  const [deleteConfirmItem, setDeleteConfirmItem] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [existingReportBlobUrls, setExistingReportBlobUrls] = useState({});

  const existingReportPathsKey = JSON.stringify(
    (Array.isArray(existingReports) ? existingReports : [])
      .map((report) => report?.path)
      .filter((path) => typeof path === 'string' && path)
  );

  useEffect(() => {
    let active = true;
    const createdUrls = [];
    const reportPaths = JSON.parse(existingReportPathsKey);

    const loadProtectedPreviews = async () => {
      for (const path of reportPaths) {
        if (!path.startsWith('/uploads/patient_reports/')) continue;
        if (resolveProtectedFileUrl(path).includes('?ft=')) continue;

        const filename = path.slice('/uploads/patient_reports/'.length);
        try {
          const blob = await api.get(`/files/patient_reports/${encodeURIComponent(filename)}`, {
            responseType: 'blob',
          });
          if (!active || !(blob instanceof Blob)) continue;

          const blobUrl = URL.createObjectURL(blob);
          createdUrls.push(blobUrl);
          setExistingReportBlobUrls((current) => ({ ...current, [path]: blobUrl }));
        } catch (error) {
          if (active) console.error('Failed to load existing patient report preview:', error);
        }
      }
    };

    loadProtectedPreviews();
    return () => {
      active = false;
      createdUrls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [existingReportPathsKey]);

  const formatFileSize = (bytes) => {
    if (!bytes && bytes !== 0) return '';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const compressImageClient = (file) => {
    return new Promise((resolve) => {
      if (!file.type.startsWith('image/')) return resolve(file);
      if (file.size < 1.5 * 1024 * 1024) return resolve(file);

      const reader = new FileReader();
      reader.onload = (e) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1920;
          let { width, height } = img;
          if (width > maxDim || height > maxDim) {
            if (width > height) {
              height = Math.round((height * maxDim) / width);
              width = maxDim;
            } else {
              width = Math.round((width * maxDim) / height);
              height = maxDim;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (blob && blob.size < file.size) {
                const compressedFile = new File([blob], file.name.replace(/\.[^/.]+$/, '.jpg'), {
                  type: 'image/jpeg',
                  lastModified: Date.now()
                });
                resolve(compressedFile);
              } else {
                resolve(file);
              }
            },
            'image/jpeg',
            0.85
          );
        };
        img.onerror = () => resolve(file);
        img.src = e.target.result;
      };
      reader.onerror = () => resolve(file);
      reader.readAsDataURL(file);
    });
  };

  const handleFiles = async (incomingFiles) => {
    if (!incomingFiles || incomingFiles.length === 0) return;

    const validNewFiles = [];
    const maxPdfSize = 10 * 1024 * 1024;   // 10 MB

    for (const rawFile of Array.from(incomingFiles)) {
      const isPdf = rawFile.type === 'application/pdf' || rawFile.name.toLowerCase().endsWith('.pdf');
      const isImg = rawFile.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(rawFile.name);

      if (!isPdf && !isImg) {
        toast.error(
          language === 'hi' 
            ? `अमान्य फ़ाइल: ${rawFile.name}। केवल PDF या इमेज (JPG, PNG, WEBP) समर्थित हैं।`
            : `Invalid file: ${rawFile.name}. Only PDF or images (JPG, PNG, WEBP) are supported.`
        );
        continue;
      }

      if (isPdf && rawFile.size > maxPdfSize) {
        toast.error(
          language === 'hi'
            ? `PDF का आकार 10 MB से अधिक नहीं हो सकता: ${rawFile.name} (${formatFileSize(rawFile.size)})`
            : `PDF size cannot exceed 10 MB: ${rawFile.name} (${formatFileSize(rawFile.size)})`
        );
        continue;
      }

      // Pre-compress oversized client images before staging
      let file = rawFile;
      if (isImg && rawFile.size > 1.5 * 1024 * 1024) {
        try {
          file = await compressImageClient(rawFile);
        } catch {
          file = rawFile;
        }
      }

      // Check duplicates in staged files
      const duplicate = stagedFiles.some(
        sf => sf.file.name === file.name && sf.file.size === file.size
      );
      if (duplicate) {
        toast(
          language === 'hi'
            ? `यह फ़ाइल पहले से चयनित है: ${file.name}`
            : `File already added: ${file.name}`,
          { icon: 'ℹ️' }
        );
        continue;
      }

      validNewFiles.push({
        id: `staged-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
        file,
        name: file.name,
        size: file.size,
        type: isPdf ? 'pdf' : 'image',
        previewUrl: isImg ? URL.createObjectURL(file) : null
      });
    }

    if (validNewFiles.length > 0) {
      setStagedFiles(prev => [...prev, ...validNewFiles]);
      toast.success(
        language === 'hi'
          ? `${validNewFiles.length} फ़ाइलें जोड़ी गईं`
          : `${validNewFiles.length} file(s) attached`
      );
    }
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled) setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleRemoveStaged = (item) => {
    if (item.previewUrl) {
      URL.revokeObjectURL(item.previewUrl);
    }
    setStagedFiles(prev => prev.filter(sf => sf.id !== item.id));
  };

  const confirmDeleteExisting = async () => {
    if (!deleteConfirmItem || !onDeleteExistingReport) return;
    setIsDeleting(true);
    try {
      await onDeleteExistingReport(deleteConfirmItem);
      setDeleteConfirmItem(null);
    } catch (err) {
      console.error('Delete report error:', err);
    } finally {
      setIsDeleting(false);
    }
  };

  const getFullUrl = (relativePath) => {
    if (!relativePath) return '';
    return existingReportBlobUrls[relativePath] || resolveProtectedFileUrl(relativePath);
  };

  const openPreview = (item, isExisting = false) => {
    let url = '';
    if (isExisting) {
      url = getFullUrl(item.path);
    } else {
      url = item.type === 'image' ? item.previewUrl : URL.createObjectURL(item.file);
    }

    const isPdf = item.type === 'pdf' || (item.name && item.name.toLowerCase().endsWith('.pdf'));

    if (isPdf) {
      window.open(url, '_blank', 'noopener,noreferrer');
      return;
    }

    setPreviewItem({
      url,
      name: item.name,
      type: item.type,
      isBlob: false
    });
  };

  const totalReportsCount = stagedFiles.length + existingReports.length;

  return (
    <div className="bg-white dark:bg-gray-800 h-full flex flex-col pt-3 pb-4">
      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-2">
        <div className="flex items-center space-x-1.5">
          <UploadCloud className="w-3.5 h-3.5 text-blue-500 stroke-2" />
          <h3 className="text-xs font-bold text-gray-800 dark:text-gray-100 tracking-wide">
            {language === 'hi' ? 'मरीज की रिपोर्ट्स' : 'Patient Reports'}
          </h3>
        </div>

        <div className="flex items-center space-x-1.5">
          {totalReportsCount > 0 && (
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-800">
              {totalReportsCount} {totalReportsCount === 1 ? 'file' : 'files'}
            </span>
          )}
          <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-full bg-gray-50 dark:bg-gray-700/50 text-gray-400 border border-gray-100 dark:border-gray-700">
            PDF &le;10MB &bull; IMG &le;5MB
          </span>
        </div>
      </div>

      <div className="h-px bg-gray-100 dark:bg-gray-700 mx-4 mb-2"></div>

      {/* Drag & Drop Upload Zone */}
      <div className="px-4">
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
          disabled={disabled}
        />

        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => !disabled && fileInputRef.current?.click()}
          className={`group relative border-2 border-dashed rounded-xl p-2.5 text-center cursor-pointer transition-all duration-200 ${
            isDragging
              ? 'border-blue-500 bg-blue-50/50 dark:bg-blue-900/20 scale-[1.01]'
              : 'border-gray-200 dark:border-gray-700 hover:border-blue-400 dark:hover:border-blue-500 bg-gray-50/50 dark:bg-gray-800/50 hover:bg-white dark:hover:bg-gray-800'
          }`}
        >
          <div className="flex items-center justify-center gap-2.5">
            <div className="w-8 h-8 shrink-0 rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center group-hover:scale-105 transition-transform">
              <UploadCloud className="w-4 h-4" />
            </div>
            <div className="text-left">
              <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">
                {language === 'hi' ? 'फ़ाइलें यहाँ खींचें या ' : 'Drag & drop reports or '}
                <span className="text-blue-600 dark:text-blue-400 underline decoration-blue-300">
                  {language === 'hi' ? 'ब्राउज़ करें' : 'Browse'}
                </span>
              </p>
              <p className="text-[10px] text-gray-400 dark:text-gray-500">
                PDF (10MB) &bull; JPG, PNG, WEBP (5MB)
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Previews / Attachments Container */}
      <div className="flex-1 px-6 pt-3 overflow-y-auto max-h-[260px] space-y-2">
        {totalReportsCount === 0 ? (
          <div className="flex flex-col items-center justify-center py-4 text-gray-300 dark:text-gray-600 text-center">
            <FileText className="w-8 h-8 stroke-1 opacity-50 mb-1" />
            <p className="text-xs font-medium italic">
              {language === 'hi' ? 'कोई रिपोर्ट संलग्न नहीं है' : 'No reports attached yet'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {/* 1. Existing Saved Reports */}
            {existingReports.map((report, idx) => (
              <div
                key={`existing-${report.id || idx}`}
                className="group relative bg-gray-50 dark:bg-gray-700/40 border border-gray-200 dark:border-gray-700 rounded-xl p-2 flex flex-col justify-between hover:shadow-md transition-all"
              >
                {/* Cross Button to Remove */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeleteConfirmItem(report);
                  }}
                  className="absolute -top-1.5 -right-1.5 z-10 w-5 h-5 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-110"
                  title={language === 'hi' ? 'हटाएं' : 'Delete'}
                >
                  <X className="w-3 h-3 stroke-[2.5]" />
                </button>

                {/* Preview Box */}
                <div
                  onClick={() => openPreview(report, true)}
                  className="cursor-pointer flex flex-col items-center text-center"
                >
                  {report.type === 'pdf' ? (
                    <div 
                      className="w-full h-16 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex flex-col items-center justify-center text-red-600 dark:text-red-400 group-hover:bg-red-100/50 transition-colors relative"
                      title={language === 'hi' ? 'क्लिक करके नए टैब में खोलें' : 'Click to open in new tab'}
                    >
                      <FileText className="w-6 h-6 mb-0.5" />
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-black tracking-wider uppercase">PDF</span>
                        <ExternalLink className="w-2.5 h-2.5 opacity-70 group-hover:opacity-100" />
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-16 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-600 relative">
                      <img
                        src={getFullUrl(report.path)}
                        alt={report.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                        <Eye className="w-4 h-4" />
                      </div>
                    </div>
                  )}

                  {/* File Name & Size */}
                  <div className="w-full mt-1.5 px-0.5 text-left flex items-center justify-between gap-1.5">
                    <div className="min-w-0 flex-1">
                      <p
                        className="text-[11px] font-semibold text-gray-800 dark:text-gray-200 truncate group-hover:text-blue-600 transition-colors"
                        title={report.name}
                      >
                        {report.name}
                      </p>
                      <div className="flex items-center justify-between text-[9px] text-gray-400 font-medium mt-0.5">
                        <span>{formatFileSize(report.size)}</span>
                        {report.percent_saved > 0 && (
                          <span className="text-emerald-600 dark:text-emerald-400 font-bold ml-1" title="Compressed on server">
                            {report.percent_saved}% saved
                          </span>
                        )}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        downloadProtectedFile(getFullUrl(report.path), report.name || 'report');
                      }}
                      className="p-1.5 rounded-lg text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 shrink-0 transition-colors"
                      title={language === 'hi' ? 'डाउनलोड करें' : `Download ${report.name || 'report'}`}
                      aria-label={`Download ${report.name || 'report'}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}

            {/* 2. Staged New Reports (Not Yet Saved) */}
            {stagedFiles.map((item) => (
              <div
                key={item.id}
                className="group relative bg-blue-50/40 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/60 rounded-xl p-2 flex flex-col justify-between hover:shadow-md transition-all"
              >
                {/* Cross Button to Remove */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveStaged(item);
                  }}
                  className="absolute -top-1.5 -right-1.5 z-10 w-5 h-5 bg-gray-600 hover:bg-red-600 text-white rounded-full flex items-center justify-center shadow-md transition-transform hover:scale-110"
                  title={language === 'hi' ? 'हटाएं' : 'Remove'}
                >
                  <X className="w-3 h-3 stroke-[2.5]" />
                </button>

                {/* Preview Box */}
                <div
                  onClick={() => openPreview(item, false)}
                  className="cursor-pointer flex flex-col items-center text-center"
                >
                  {item.type === 'pdf' ? (
                    <div 
                      className="w-full h-16 rounded-lg bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 flex flex-col items-center justify-center text-red-600 dark:text-red-400 group-hover:bg-red-100/50 transition-colors relative"
                      title={language === 'hi' ? 'क्लिक करके नए टैब में खोलें' : 'Click to open in new tab'}
                    >
                      <FileText className="w-6 h-6 mb-0.5" />
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-black tracking-wider uppercase">PDF</span>
                        <ExternalLink className="w-2.5 h-2.5 opacity-70 group-hover:opacity-100" />
                      </div>
                    </div>
                  ) : (
                    <div className="w-full h-16 rounded-lg overflow-hidden bg-gray-100 dark:bg-gray-800 border border-gray-200 dark:border-gray-600 relative">
                      <img
                        src={item.previewUrl}
                        alt={item.name}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                      />
                      <div className="absolute inset-0 bg-black/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity text-white">
                        <Eye className="w-4 h-4" />
                      </div>
                    </div>
                  )}

                  {/* File Name & Size + "New" Tag */}
                  <div className="w-full mt-1.5 px-0.5 text-left">
                    <p
                      className="text-[11px] font-semibold text-gray-800 dark:text-gray-200 truncate group-hover:text-blue-600 transition-colors"
                      title={item.name}
                    >
                      {item.name}
                    </p>
                    <div className="flex items-center justify-between mt-0.5 gap-1">
                      <span className="text-[9px] text-gray-400 font-medium">
                        {formatFileSize(item.size)}
                      </span>
                      <div className="flex items-center gap-1">
                        <span className="text-[8px] font-bold px-1.5 py-0.2 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300">
                          {language === 'hi' ? 'नया' : 'New'}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            const stagedUrl = item.type === 'image' ? item.previewUrl : URL.createObjectURL(item.file);
                            downloadProtectedFile(stagedUrl, item.name || 'report');
                          }}
                          className="p-1 rounded text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 transition-colors"
                          title={language === 'hi' ? 'डाउनलोड करें' : `Download ${item.name || 'report'}`}
                          aria-label={`Download ${item.name || 'report'}`}
                        >
                          <Download className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── IMAGE PREVIEW MODAL (Mounted in document.body via Portal) ───────── */}
      {previewItem && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 relative">
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 dark:border-gray-700">
              <div className="flex items-center space-x-2 truncate pr-4">
                <ImageIcon className="w-5 h-5 text-blue-500 flex-shrink-0" />
                <h4 className="text-sm font-bold text-gray-800 dark:text-gray-100 truncate">
                  {previewItem.name}
                </h4>
              </div>

              <div className="flex items-center space-x-2 flex-shrink-0">
                <button
                  type="button"
                  onClick={() => downloadProtectedFile(previewItem.url, previewItem.name || 'report')}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                  title={language === 'hi' ? 'डाउनलोड करें' : 'Download'}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'डाउनलोड' : 'Download'}</span>
                </button>
                <a
                  href={previewItem.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-blue-50 hover:text-blue-600 dark:hover:bg-blue-900/30 dark:hover:text-blue-400 transition-colors"
                  title={language === 'hi' ? 'नई विंडो में खोलें' : 'Open in new tab'}
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>{language === 'hi' ? 'नई विंडो में खोलें' : 'Open in Tab'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="flex-1 p-4 bg-gray-50 dark:bg-gray-900/50 overflow-auto flex items-center justify-center min-h-[350px]">
              <img
                src={previewItem.url}
                alt={previewItem.name}
                className="max-h-[600px] w-auto object-contain rounded-lg shadow-sm"
              />
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ─── PERMANENT DELETE CONFIRMATION MODAL ──────────────────────────── */}
      {deleteConfirmItem && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[99999] flex items-center justify-center bg-black/70 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-gray-800 rounded-2xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-gray-100 dark:border-gray-700 animate-in zoom-in-95 duration-200 relative">
            <div className="flex items-center space-x-3 text-red-600">
              <div className="w-10 h-10 rounded-full bg-red-50 dark:bg-red-900/30 flex items-center justify-center">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                  {language === 'hi' ? 'रिपोर्ट स्थायी रूप से हटाएं?' : 'Permanently Delete Report?'}
                </h4>
                <p className="text-xs text-gray-500 dark:text-gray-400 truncate max-w-[200px]">
                  {deleteConfirmItem.name}
                </p>
              </div>
            </div>

            <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed">
              {language === 'hi'
                ? 'यह रिपोर्ट सर्वर डिस्क और डेटाबेस दोनों से स्थायी रूप से हटा दी जाएगी।'
                : 'This will permanently delete this report file from both the server disk and database record.'}
            </p>

            <div className="flex items-center justify-end space-x-3 pt-2">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmItem(null)}
                className="px-3.5 py-1.5 text-xs font-semibold text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg transition-colors"
              >
                {language === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={confirmDeleteExisting}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors flex items-center space-x-1.5 disabled:opacity-50"
              >
                {isDeleting ? (
                  <span>{language === 'hi' ? 'हटा रहा है...' : 'Deleting...'}</span>
                ) : (
                  <span>{language === 'hi' ? 'हाँ, हटाएं' : 'Yes, Delete'}</span>
                )}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

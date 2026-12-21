import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, CreditCard, Ban, FileText, FilePlus2, Pencil, Trash2 } from 'lucide-react';
import { formatINR, formatBillDate } from '../../utils/billing.util';
import { resolveProtectedFileUrl } from '../../utils/fileUrl.util';

const getClinicAssetUrl = (assetPath) => {
  return resolveProtectedFileUrl(assetPath);
};

const STATUS_COLORS = {
  PAID: { backgroundColor: '#ecfdf5', color: '#047857', borderColor: '#a7f3d0' },
  PARTIAL: { backgroundColor: '#fffbeb', color: '#b45309', borderColor: '#fde68a' },
  PENDING: { backgroundColor: '#fff7ed', color: '#c2410c', borderColor: '#fed7aa' },
  CANCELLED: { backgroundColor: '#fff1f2', color: '#be123c', borderColor: '#fecdd3' },
};

const BillReceipt = ({
  bill,
  onClose,
  onAddPayment,
  onCancelBill,
  onAddItems,
  onEditItem,
  onRemoveItem,
  canPay = false,
  canCancel = false,
  canAddItems = false,
  canEditItems = false,
}) => {
  const [paperSize, setPaperSize] = useState('a4'); // 'a4' | 'half'
  const [headerModeSelection, setHeaderModeSelection] = useState(null); // { billId, mode }
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const [failedBillHeaderUrl, setFailedBillHeaderUrl] = useState(null);

  if (!bill) return null;

  const clinic = bill.clinic || {};
  const patient = bill.patient || {};
  const items = Array.isArray(bill.items) ? bill.items : [];
  const payments = Array.isArray(bill.payments) ? bill.payments : [];
  const isCancelled = bill.status === 'CANCELLED';
  const isRevised = Number(bill.revision_count || 0) > 0;
  const showItemActionsCol = Boolean(canEditItems && !isCancelled && (onEditItem || onRemoveItem));

  const defaultHeaderMode =
    clinic.bill_header_mode === 'without_header' ? 'without_header' : 'with_header';
  const headerMode =
    headerModeSelection?.billId === bill.id ? headerModeSelection.mode : defaultHeaderMode;

  const spacerMm =
    clinic.bill_header_height !== null &&
    clinic.bill_header_height !== undefined &&
    clinic.bill_header_height !== ''
      ? Number(clinic.bill_header_height)
      : 40;

  const logoUrl = getClinicAssetUrl(clinic.logo);
  const showLogo = Boolean(logoUrl && failedLogoUrl !== logoUrl);

  // Strictly use clinic.bill_header_image (never fall back to prescription header_image)
  const billHeaderUrl = getClinicAssetUrl(clinic.bill_header_image);
  const showBillHeaderImage = Boolean(billHeaderUrl && failedBillHeaderUrl !== billHeaderUrl);

  const clinicAddressParts = [
    clinic.address,
    clinic.city,
    clinic.state,
    clinic.pincode,
    clinic.country,
  ].filter(Boolean);

  const uniqueModes = [...new Set(payments.map((p) => p.mode).filter(Boolean))];
  const paymentModesLabel = uniqueModes.length > 0 ? uniqueModes.join(', ') : '—';

  const ageGenderParts = [];
  if (patient.age !== null && patient.age !== undefined && patient.age !== '') {
    ageGenderParts.push(`${patient.age} yrs`);
  }
  if (patient.gender) {
    ageGenderParts.push(
      String(patient.gender).charAt(0).toUpperCase() + String(patient.gender).slice(1)
    );
  }
  const ageGenderText = ageGenderParts.length > 0 ? ` (${ageGenderParts.join(', ')})` : '';

  const isHalf = paperSize === 'half';
  const statusPalette = STATUS_COLORS[bill.status] || {
    backgroundColor: '#f3f4f6',
    color: '#374151',
    borderColor: '#d1d5db',
  };

  const handlePrint = () => {
    window.print();
  };

  const setHeaderMode = (mode) => {
    setHeaderModeSelection({ billId: bill.id, mode });
  };

  const modalContent = (
    <div id="bill-print-root" onClick={onClose}>
      <style>{`
        /* Isolated fixed light palette on receipt sheet (immune to .dark overrides in index.css) */
        #bill-print-root {
          color-scheme: light !important;
          font-family: ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, Arial, sans-serif;
        }
        #bill-print-root #bill-receipt-print-sheet,
        #bill-print-root #bill-receipt-print-sheet * {
          color-scheme: light !important;
          box-sizing: border-box;
        }
        #bill-print-root #bill-receipt-print-sheet {
          position: relative;
          margin: 0 auto;
          background-color: #ffffff !important;
          color: #111827 !important;
          border: 1px solid #d1d5db;
          border-radius: 10px;
          max-width: ${isHalf ? '760px' : '820px'};
          padding: ${isHalf ? '10px 14px' : '18px 22px'};
          font-size: ${isHalf ? '9.5px' : '11px'};
          line-height: 1.3;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-sheet-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: ${isHalf ? '10px' : '12px'};
          border-bottom: 1.5px solid #111827;
          padding-bottom: ${isHalf ? '6px' : '9px'};
          margin-bottom: ${isHalf ? '6px' : '9px'};
        }
        #bill-print-root #bill-receipt-print-sheet .bill-custom-header-wrap {
          margin-bottom: ${isHalf ? '4px' : '8px'};
        }
        #bill-print-root #bill-receipt-print-sheet .bill-custom-header-img {
          width: 100%;
          height: auto;
          display: block;
          object-fit: contain;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-title-bar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding-bottom: ${isHalf ? '5px' : '7px'};
          margin-bottom: ${isHalf ? '6px' : '9px'};
          border-bottom: 1.5px solid #111827;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-clinic-wrap {
          display: flex;
          align-items: flex-start;
          gap: ${isHalf ? '10px' : '12px'};
          min-width: 0;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-clinic-logo {
          width: ${isHalf ? '38px' : '50px'};
          height: ${isHalf ? '38px' : '50px'};
          object-fit: contain;
          border-radius: 8px;
          border: 1px solid #e5e7eb;
          background-color: #ffffff !important;
          flex-shrink: 0;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-clinic-name {
          margin: 0;
          font-size: ${isHalf ? '13.5px' : '17px'};
          font-weight: 800;
          color: #111827 !important;
          text-transform: uppercase;
          letter-spacing: -0.01em;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-muted {
          color: #4b5563 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-badge-title {
          display: inline-block;
          padding: ${isHalf ? '2px 8px' : '3px 10px'};
          border-radius: 4px;
          background-color: #111827 !important;
          color: #ffffff !important;
          font-weight: 800;
          font-size: ${isHalf ? '9.5px' : '10.5px'};
          letter-spacing: 0.08em;
          text-transform: uppercase;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-info-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: ${isHalf ? '8px' : '10px'};
          border: 1px solid #d1d5db;
          border-radius: 6px;
          background-color: #f9fafb !important;
          padding: ${isHalf ? '6px 10px' : '8px 12px'};
          margin-bottom: ${isHalf ? '6px' : '9px'};
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-info-right {
          border-left: 1px solid #d1d5db;
          padding-left: ${isHalf ? '10px' : '12px'};
        }
        #bill-print-root #bill-receipt-print-sheet .bill-info-row {
          margin: 0 0 ${isHalf ? '1.5px' : '2.5px'} 0;
          color: #111827 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-info-row:last-child {
          margin-bottom: 0;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-items-table {
          width: 100%;
          border-collapse: collapse;
          border: 1px solid #d1d5db;
          color: #111827 !important;
          background-color: #ffffff !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-items-table thead th {
          background-color: #111827 !important;
          color: #ffffff !important;
          border: 1px solid #111827 !important;
          padding: ${isHalf ? '4px 6px' : '6px 8px'};
          font-size: ${isHalf ? '9px' : '10px'};
          font-weight: 700;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-items-table tbody tr {
          background-color: #ffffff !important;
          color: #111827 !important;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-items-table tbody tr:nth-child(even) {
          background-color: #f3f4f6 !important;
          color: #111827 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-items-table tbody tr:hover {
          background-color: #f3f4f6 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-items-table td {
          border: 1px solid #d1d5db !important;
          color: #111827 !important;
          padding: ${isHalf ? '3.5px 6px' : '5px 8px'};
          vertical-align: top;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-summary-grid {
          display: grid;
          grid-template-columns: 7fr 5fr;
          gap: ${isHalf ? '8px' : '10px'};
          margin-top: ${isHalf ? '6px' : '9px'};
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-card {
          border: 1px solid #d1d5db;
          border-radius: 6px;
          background-color: #f9fafb !important;
          padding: ${isHalf ? '6px 8px' : '8px 10px'};
          color: #111827 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-totals-box {
          border: 1px solid #d1d5db;
          border-radius: 6px;
          overflow: hidden;
          background-color: #ffffff !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-total-row {
          display: flex;
          justify-content: space-between;
          padding: ${isHalf ? '3.5px 8px' : '4.5px 10px'};
          border-bottom: 1px solid #e5e7eb;
          color: #111827 !important;
          background-color: #ffffff !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-total-final {
          background-color: #f3f4f6 !important;
          border-bottom: 1px solid #d1d5db;
          font-weight: 800;
          color: #111827 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-total-received {
          color: #047857 !important;
          font-weight: 700;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-total-balance {
          border-bottom: none;
          font-weight: 700;
          color: #111827 !important;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-cancelled-banner {
          margin-bottom: 12px;
          padding: 8px 12px;
          border-radius: 8px;
          background-color: #fff1f2 !important;
          border: 1px solid #fda4af;
          color: #be123c !important;
          font-weight: 800;
          text-align: center;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          font-size: 11px;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-cancelled-watermark {
          pointer-events: none;
          position: absolute;
          inset: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          z-index: 10;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-cancelled-watermark span {
          font-size: 56px;
          font-weight: 900;
          letter-spacing: 0.22em;
          color: rgba(225, 29, 72, 0.18) !important;
          border: 6px solid rgba(225, 29, 72, 0.18);
          padding: 10px 28px;
          border-radius: 14px;
          transform: rotate(-12deg);
          text-transform: uppercase;
          user-select: none;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-signatory {
          display: flex;
          align-items: flex-end;
          justify-content: space-between;
          font-size: ${isHalf ? '9.5px' : '10.5px'};
          color: #4b5563 !important;
          margin-top: ${isHalf ? '8px' : '14px'};
          padding-top: ${isHalf ? '5px' : '8px'};
          border-top: 1px dashed #d1d5db;
          break-inside: avoid;
          page-break-inside: avoid;
        }
        #bill-print-root #bill-receipt-print-sheet .bill-signatory-line {
          width: 128px;
          border-top: 1px solid #6b7280;
          padding-top: 3px;
          font-weight: 600;
          color: #111827 !important;
          text-align: right;
        }

        @media screen {
          #bill-print-root {
            position: fixed;
            inset: 0;
            z-index: 50;
            background-color: rgba(0, 0, 0, 0.55);
            backdrop-filter: blur(4px);
            display: flex;
            align-items: flex-start;
            justify-content: center;
            overflow-y: auto;
            padding: 16px;
          }
          #bill-print-root .bill-modal-shell {
            width: 100%;
            max-width: 900px;
            background-color: #ffffff;
            color: #111827;
            border-radius: 16px;
            box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.25);
            border: 1px solid #d1d5db;
            overflow: hidden;
            margin: 8px 0;
          }
          #bill-print-root .bill-toolbar {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            padding: 14px 20px;
            background-color: #f8fafc;
            border-bottom: 1px solid #e5e7eb;
            color: #111827;
          }
          #bill-print-root .bill-preview-stage {
            padding: 20px;
            background-color: #e5e7eb;
            overflow-x: auto;
          }
          #bill-print-root #bill-receipt-print-sheet {
            box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
          }
          #bill-print-root #bill-receipt-print-sheet .bill-letterhead-spacer {
            display: flex;
            align-items: center;
            justify-content: center;
            border: 1px dashed #9ca3af;
            border-radius: 8px;
            background-color: #f9fafb !important;
            margin-bottom: 12px;
            color: #6b7280 !important;
            font-size: 11px;
            font-weight: 600;
            text-align: center;
            padding: 0 12px;
          }
          @media (max-width: 640px) {
            #bill-print-root {
              padding: 8px;
            }
            #bill-print-root .bill-preview-stage {
              padding: 10px;
            }
            #bill-print-root #bill-receipt-print-sheet .bill-info-grid,
            #bill-print-root #bill-receipt-print-sheet .bill-summary-grid {
              grid-template-columns: 1fr;
            }
            #bill-print-root #bill-receipt-print-sheet .bill-info-right {
              border-left: none;
              border-top: 1px solid #d1d5db;
              padding-left: 0;
              padding-top: 8px;
            }
          }
        }

        @media print {
          @page {
            size: A4 portrait;
            margin: ${isHalf ? '8mm 10mm' : '10mm'};
          }
          html, body {
            background: #ffffff !important;
            color: #111827 !important;
            height: auto !important;
            min-height: 0 !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            color-scheme: light !important;
          }
          body > *:not(#bill-print-root) {
            display: none !important;
          }
          #bill-print-root {
            position: static !important;
            inset: auto !important;
            display: block !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: 0 !important;
            background: #ffffff !important;
          }
          #bill-print-root .no-print {
            display: none !important;
          }
          #bill-print-root .bill-modal-shell,
          #bill-print-root .bill-preview-stage {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            margin: 0 !important;
            padding: ${isHalf ? '3mm 4mm' : '2mm 3mm'} !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
          }
          #bill-print-root #bill-receipt-print-sheet {
            position: static !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: ${isHalf ? '3mm 4mm' : '2mm 3mm'} !important;
            border: none !important;
            border-radius: 0 !important;
            box-shadow: none !important;
            background: #ffffff !important;
            color: #111827 !important;
            font-size: ${isHalf ? '9.5px' : '11px'} !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #bill-print-root #bill-receipt-print-sheet .bill-letterhead-spacer {
            border: none !important;
            background-color: transparent !important;
            margin-bottom: 0 !important;
            padding: 0 !important;
            border-radius: 0 !important;
          }
          #bill-print-root #bill-receipt-print-sheet .bill-letterhead-guide-text {
            display: none !important;
          }
        }
      `}</style>

      <div className="bill-modal-shell" onClick={(e) => e.stopPropagation()}>
        {/* Screen-only Action Toolbar */}
        <div className="no-print bill-toolbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileText className="w-5 h-5" style={{ color: '#4f46e5' }} />
            <span style={{ fontWeight: 700, fontSize: '14px', color: '#111827' }}>
              Bill cum Receipt &middot; {bill.bill_number}
            </span>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            {/* Header Mode Toggle: With Header | Without Header */}
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '10px',
                border: '1px solid #d1d5db',
                backgroundColor: '#ffffff',
                padding: '2px',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <button
                type="button"
                onClick={() => setHeaderMode('with_header')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: headerMode === 'with_header' ? '#059669' : 'transparent',
                  color: headerMode === 'with_header' ? '#ffffff' : '#374151',
                  fontWeight: 600,
                }}
              >
                With Header
              </button>
              <button
                type="button"
                onClick={() => setHeaderMode('without_header')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: headerMode === 'without_header' ? '#059669' : 'transparent',
                  color: headerMode === 'without_header' ? '#ffffff' : '#374151',
                  fontWeight: 600,
                }}
              >
                Without Header
              </button>
            </div>

            {/* Paper Size Toggle: A4 | Half Page */}
            <div
              style={{
                display: 'inline-flex',
                borderRadius: '10px',
                border: '1px solid #d1d5db',
                backgroundColor: '#ffffff',
                padding: '2px',
                fontSize: '12px',
                fontWeight: 600,
              }}
            >
              <button
                type="button"
                onClick={() => setPaperSize('a4')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: paperSize === 'a4' ? '#4f46e5' : 'transparent',
                  color: paperSize === 'a4' ? '#ffffff' : '#374151',
                  fontWeight: 600,
                }}
              >
                A4
              </button>
              <button
                type="button"
                onClick={() => setPaperSize('half')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '8px',
                  border: 'none',
                  cursor: 'pointer',
                  backgroundColor: paperSize === 'half' ? '#4f46e5' : 'transparent',
                  color: paperSize === 'half' ? '#ffffff' : '#374151',
                  fontWeight: 600,
                }}
              >
                Half Page
              </button>
            </div>

            {canPay && !isCancelled && Number(bill.balance_amount) > 0 && onAddPayment && (
              <button
                type="button"
                onClick={() => onAddPayment(bill)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                  backgroundColor: '#059669',
                  color: '#ffffff',
                }}
              >
                <CreditCard className="w-3.5 h-3.5" />
                Add Payment
              </button>
            )}

            {canAddItems && !isCancelled && onAddItems && (
              <button
                type="button"
                onClick={() => onAddItems(bill)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: '1px solid #c7d2fe',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                  backgroundColor: '#eef2ff',
                  color: '#4338ca',
                }}
              >
                <FilePlus2 className="w-3.5 h-3.5" />
                Add Items
              </button>
            )}

            {canCancel && !isCancelled && onCancelBill && (
              <button
                type="button"
                onClick={() => onCancelBill(bill)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '10px',
                  border: '1px solid #fecdd3',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                  backgroundColor: '#fff1f2',
                  color: '#be123c',
                }}
              >
                <Ban className="w-3.5 h-3.5" />
                Cancel Bill
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 14px',
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 700,
                backgroundColor: '#4f46e5',
                color: '#ffffff',
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              Print
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close receipt"
              style={{
                padding: '6px',
                borderRadius: '10px',
                border: 'none',
                cursor: 'pointer',
                backgroundColor: 'transparent',
                color: '#4b5563',
              }}
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Printable Receipt Sheet */}
        <div className="bill-preview-stage">
          <div id="bill-receipt-print-sheet">
            {isCancelled && (
              <div aria-hidden="true" className="bill-cancelled-watermark">
                <span>CANCELLED</span>
              </div>
            )}

            {/* Header Block based on headerMode */}
            {headerMode === 'without_header' ? (
              <>
                <div
                  className="bill-letterhead-spacer"
                  data-testid="bill-letterhead-spacer"
                  style={{ height: `${spacerMm}mm` }}
                >
                  <span className="bill-letterhead-guide-text">
                    Pre-printed Letterhead Space ({spacerMm} mm &mdash; blank on print)
                  </span>
                </div>

                <div className="bill-title-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div className="bill-badge-title">Bill cum Receipt</div>
                    {isRevised && (
                      <span
                        data-testid="bill-revised-pill"
                        style={{
                          display: 'inline-block',
                          padding: '3px 9px',
                          borderRadius: '9999px',
                          backgroundColor: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #f59e0b',
                          fontSize: '10px',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                        }}
                      >
                        REVISED
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontWeight: 700, color: '#111827' }}>
                    #{bill.bill_number}
                  </p>
                </div>
              </>
            ) : showBillHeaderImage ? (
              <>
                <div className="bill-custom-header-wrap">
                  <img
                    src={billHeaderUrl}
                    alt={`${clinic.name || 'Clinic'} Bill Header`}
                    className="bill-custom-header-img"
                    onError={() => setFailedBillHeaderUrl(billHeaderUrl)}
                  />
                </div>
                <div className="bill-title-bar">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <div className="bill-badge-title">Bill cum Receipt</div>
                    {isRevised && (
                      <span
                        data-testid="bill-revised-pill"
                        style={{
                          display: 'inline-block',
                          padding: '3px 9px',
                          borderRadius: '9999px',
                          backgroundColor: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #f59e0b',
                          fontSize: '10px',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                        }}
                      >
                        REVISED
                      </span>
                    )}
                  </div>
                  <p style={{ margin: 0, fontWeight: 700, color: '#111827' }}>
                    #{bill.bill_number}
                  </p>
                </div>
              </>
            ) : (
              <div className="bill-sheet-header">
                <div className="bill-clinic-wrap">
                  {showLogo && (
                    <img
                      src={logoUrl}
                      alt={clinic.name || 'Clinic Logo'}
                      className="bill-clinic-logo"
                      onError={() => setFailedLogoUrl(logoUrl)}
                    />
                  )}
                  <div style={{ minWidth: 0 }}>
                    <h1 className="bill-clinic-name">{clinic.name || 'Clinic'}</h1>
                    {clinicAddressParts.length > 0 && (
                      <p className="bill-muted" style={{ margin: '2px 0 0 0' }}>
                        {clinicAddressParts.join(', ')}
                      </p>
                    )}
                    <div
                      className="bill-muted"
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '4px 16px',
                        marginTop: '4px',
                        fontSize: '11px',
                      }}
                    >
                      {clinic.phone && <span>Ph: {clinic.phone}</span>}
                      {clinic.email && <span>Email: {clinic.email}</span>}
                      {clinic.website && <span>Web: {clinic.website}</span>}
                    </div>
                  </div>
                </div>

                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div className="bill-badge-title">Bill cum Receipt</div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px', marginTop: '6px' }}>
                    {isRevised && (
                      <span
                        data-testid="bill-revised-pill"
                        style={{
                          display: 'inline-block',
                          padding: '2px 8px',
                          borderRadius: '9999px',
                          backgroundColor: '#fef3c7',
                          color: '#92400e',
                          border: '1px solid #f59e0b',
                          fontSize: '10px',
                          fontWeight: 800,
                          letterSpacing: '0.06em',
                          textTransform: 'uppercase',
                        }}
                      >
                        REVISED
                      </span>
                    )}
                    <p style={{ margin: 0, fontWeight: 700, color: '#111827' }}>
                      #{bill.bill_number}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {isCancelled && (
              <div className="bill-cancelled-banner">This Bill Has Been Cancelled</div>
            )}

            {/* Patient & Bill Information Block */}
            <div className="bill-info-grid">
              <div>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Patient Name: </span>
                  <strong style={{ color: '#111827' }}>
                    {patient.name || '—'}
                    {ageGenderText}
                  </strong>
                </p>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Mobile: </span>
                  <span style={{ fontWeight: 500 }}>{patient.phone || '—'}</span>
                </p>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Patient ID: </span>
                  <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                    {bill.patient_code || patient.patient_code || '—'}
                  </span>
                </p>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Address: </span>
                  <span>{patient.address || '—'}</span>
                </p>
              </div>

              <div className="bill-info-right">
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Bill Date: </span>
                  <span style={{ fontWeight: 500 }}>{formatBillDate(bill.created_at)}</span>
                </p>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Bill Number: </span>
                  <strong style={{ fontFamily: 'monospace' }}>{bill.bill_number}</strong>
                </p>
                <p className="bill-info-row" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Bill Status: </span>
                  <span
                    style={{
                      display: 'inline-block',
                      padding: '2px 8px',
                      borderRadius: '9999px',
                      fontSize: '10px',
                      fontWeight: 800,
                      textTransform: 'uppercase',
                      border: `1px solid ${statusPalette.borderColor}`,
                      backgroundColor: statusPalette.backgroundColor,
                      color: statusPalette.color,
                    }}
                  >
                    {bill.status}
                  </span>
                </p>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Doctor: </span>
                  <span style={{ fontWeight: 500 }}>{bill.doctor_name || '—'}</span>
                </p>
                <p className="bill-info-row">
                  <span className="bill-muted" style={{ fontWeight: 600 }}>Referred By: </span>
                  <span>{bill.referred_by || '—'}</span>
                </p>
                {isRevised && (
                  <p
                    className="bill-info-row"
                    style={{ fontSize: '11px', color: '#92400e', fontWeight: 600, marginTop: '2px' }}
                  >
                    Revised on {formatBillDate(bill.revised_at || bill.created_at)}
                  </p>
                )}
              </div>
            </div>

            {/* Items Table */}
            <div style={{ overflowX: 'auto' }}>
              <table className="bill-items-table">
                <thead>
                  <tr>
                    <th style={{ width: '40px', textAlign: 'center' }}>#</th>
                    <th style={{ textAlign: 'left' }}>Service Name</th>
                    <th style={{ width: '54px', textAlign: 'center' }}>Qty</th>
                    <th style={{ textAlign: 'right' }}>Price</th>
                    <th style={{ textAlign: 'right' }}>Discount</th>
                    <th style={{ textAlign: 'right' }}>Net Price</th>
                    {showItemActionsCol && (
                      <th className="no-print" style={{ width: '92px', textAlign: 'center' }}>
                        Actions
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, idx) => (
                    <tr key={item.id || idx}>
                      <td style={{ textAlign: 'center', color: '#4b5563' }}>{idx + 1}</td>
                      <td>
                        <span style={{ fontWeight: 600, color: '#111827' }}>{item.service_name}</span>
                        {Number(item.gst_percent) > 0 && (
                          <span style={{ marginLeft: '6px', fontSize: '10px', color: '#4b5563' }}>
                            (GST {Number(item.gst_percent)}%)
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: 'center' }}>{item.qty}</td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>
                        {formatINR(item.price)}
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace' }}>
                        {formatINR(item.discount)}
                      </td>
                      <td style={{ textAlign: 'right', fontFamily: 'monospace', fontWeight: 600 }}>
                        {formatINR(item.net_price)}
                      </td>
                      {showItemActionsCol && (
                        <td className="no-print" style={{ textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                            {onEditItem && (
                              <button
                                type="button"
                                aria-label={`Edit item ${item.service_name}`}
                                title="Edit item"
                                onClick={() => onEditItem(item, bill)}
                                style={{
                                  padding: '4px 6px',
                                  borderRadius: '6px',
                                  border: '1px solid #fcd34d',
                                  backgroundColor: '#fffbeb',
                                  color: '#b45309',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                }}
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                            {onRemoveItem && (
                              <button
                                type="button"
                                aria-label={`Remove item ${item.service_name}`}
                                title={items.length <= 1 ? 'Cannot remove last item' : 'Remove item'}
                                disabled={items.length <= 1}
                                onClick={() => onRemoveItem(item, bill)}
                                style={{
                                  padding: '4px 6px',
                                  borderRadius: '6px',
                                  border: '1px solid #fecdd3',
                                  backgroundColor: '#fff1f2',
                                  color: '#be123c',
                                  cursor: items.length <= 1 ? 'not-allowed' : 'pointer',
                                  opacity: items.length <= 1 ? 0.4 : 1,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                }}
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Bottom Summary */}
            <div className="bill-summary-grid">
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div className="bill-card">
                  <p style={{ margin: 0 }}>
                    <span className="bill-muted" style={{ fontWeight: 600 }}>Payment Mode: </span>
                    <strong style={{ color: '#111827' }}>{paymentModesLabel}</strong>
                  </p>
                  {payments.length > 0 && (
                    <div style={{ marginTop: '6px', fontSize: '11px', color: '#374151' }}>
                      {payments.map((pm, idx) => (
                        <div
                          key={pm.id || idx}
                          style={{ display: 'flex', justifyContent: 'space-between', marginTop: '2px' }}
                        >
                          <span>
                            {pm.mode}
                            {pm.reference_no ? ` (${pm.reference_no})` : ''}
                          </span>
                          <span style={{ fontFamily: 'monospace', fontWeight: 600 }}>
                            {formatINR(pm.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="bill-card">
                  <p
                    className="bill-muted"
                    style={{
                      margin: 0,
                      fontSize: '10px',
                      textTransform: 'uppercase',
                      fontWeight: 700,
                      letterSpacing: '0.05em',
                    }}
                  >
                    Amount in Words
                  </p>
                  <p style={{ margin: '2px 0 0 0', fontWeight: 700, color: '#111827' }}>
                    {bill.amount_in_words || '—'}
                  </p>
                </div>
              </div>

              <div>
                <div className="bill-totals-box">
                  <div className="bill-total-row">
                    <span className="bill-muted">Billed Amount</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 500 }}>
                      {formatINR(bill.billed_amount)}
                    </span>
                  </div>
                  <div className="bill-total-row">
                    <span className="bill-muted">Total GST</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 500 }}>
                      {formatINR(bill.gst_amount)}
                    </span>
                  </div>
                  <div className="bill-total-row">
                    <span className="bill-muted">Overall Discount</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: 500 }}>
                      {formatINR(bill.discount_amount)}
                    </span>
                  </div>
                  <div className="bill-total-row bill-total-final">
                    <span>Final Amount</span>
                    <span style={{ fontFamily: 'monospace' }}>{formatINR(bill.final_amount)}</span>
                  </div>
                  <div className="bill-total-row bill-total-received">
                    <span>Received Amount</span>
                    <span style={{ fontFamily: 'monospace' }}>
                      {formatINR(bill.received_amount)}
                    </span>
                  </div>
                  <div className="bill-total-row bill-total-balance">
                    <span>Balance Amount</span>
                    <span style={{ fontFamily: 'monospace' }}>
                      {formatINR(bill.balance_amount)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Signatory Footer */}
            <div className="bill-signatory">
              <span>Generated by: {bill.created_by_name || 'Staff'}</span>
              <div className="bill-signatory-line">Authorized Signatory</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document !== 'undefined' && document.body) {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

export default BillReceipt;

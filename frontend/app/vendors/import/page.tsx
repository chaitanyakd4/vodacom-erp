'use client';

import React, { useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  ArrowLeft,
  CheckCircle2,
  X,
  AlertTriangle,
  Plus,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import api from '../../../lib/api';

const CATEGORIES = [
  'Networking',
  'CCTV & Security',
  'Hardware / Servers',
  'Cabling & Accessories',
  'Software / Licenses',
  'General',
];

const COLUMNS = [
  { key: 'company_name', label: 'Company Name *', placeholder: 'Vendor name', width: 'min-w-[180px]' },
  { key: 'contact_person', label: 'Contact Person', placeholder: 'SPOC / Manager', width: 'min-w-[140px]' },
  { key: 'category', label: 'Category', placeholder: 'General', width: 'min-w-[160px]', isSelect: true },
  { key: 'phone', label: 'Primary Mobile', placeholder: '98xxxxxxxx', width: 'min-w-[130px]' },
  { key: 'alt_phone', label: 'Alt / Support No.', placeholder: 'Optional', width: 'min-w-[130px]' },
  { key: 'email', label: 'Primary Email', placeholder: 'support@vendor.com', width: 'min-w-[180px]' },
  { key: 'secondary_email', label: 'Secondary Email', placeholder: 'Optional', width: 'min-w-[180px]' },
  { key: 'gstin', label: 'GSTIN', placeholder: '07AAAAA...', width: 'min-w-[150px]' },
  { key: 'city_state', label: 'City / State', placeholder: 'New Delhi', width: 'min-w-[140px]' },
  { key: 'address', label: 'Full Address', placeholder: 'Office / warehouse address', width: 'min-w-[200px]' },
  { key: 'website', label: 'Website', placeholder: 'https://...', width: 'min-w-[160px]' },
  { key: 'notes', label: 'Notes', placeholder: 'RMA / account notes', width: 'min-w-[180px]' },
];

const EMPTY_ROW = {
  company_name: '',
  contact_person: '',
  category: 'General',
  phone: '',
  alt_phone: '',
  email: '',
  secondary_email: '',
  gstin: '',
  city_state: '',
  address: '',
  website: '',
  notes: '',
};

export default function ImportVendorsPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [previewData, setPreviewData] = useState<any[]>([]);
  const [detectedColumns, setDetectedColumns] = useState<string[]>([]);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [successCount, setSuccessCount] = useState(0);
  const [importSummary, setImportSummary] = useState<{ created: number; updated: number }>({ created: 0, updated: 0 });

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      setFile(e.target.files[0]);
    }
  };

  const handlePreview = async () => {
    if (!file) return;
    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const response = await api.post('/api/vendors/import/preview', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setPreviewData(response.data.rows || []);
      setDetectedColumns(response.data.detected_columns || []);
      setWarnings(response.data.warnings || []);
      setStep(2);
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      alert(typeof detail === 'string' ? detail : 'Error reading Excel file. Please upload a valid .xlsx file.');
    } finally {
      setLoading(false);
    }
  };

  const handleCellChange = (index: number, field: string, value: string) => {
    setPreviewData(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const handleAddRow = () => {
    setPreviewData(prev => [...prev, { ...EMPTY_ROW }]);
  };

  const handleDeleteRow = (index: number) => {
    setPreviewData(prev => prev.filter((_, i) => i !== index));
  };

  const handleImportAll = async () => {
    const validRows = previewData.filter(r => (r.company_name || '').trim() !== '');
    if (validRows.length === 0) {
      alert('Please ensure at least one row has a Company Name before importing.');
      return;
    }

    setLoading(true);
    try {
      const response = await api.post('/api/vendors/import/save', { vendors: validRows });
      setSuccessCount(response.data.count || validRows.length);
      setImportSummary({
        created: response.data.created ?? validRows.length,
        updated: response.data.updated ?? 0,
      });
      setStep(3);
    } catch (error: any) {
      const detail = error?.response?.data?.detail;
      alert(typeof detail === 'string' ? detail : 'Error importing vendors.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-8">
      {/* Header */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => (step === 2 ? setStep(1) : router.push('/vendors'))}
          className="p-2 rounded-xl bg-vodacom-surface border border-white/10 hover:bg-white/5 transition-colors text-white cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-white flex items-center gap-2">
            <FileSpreadsheet className="w-5 h-5 text-vodacom-green" />
            <span>Import Vendors from Excel</span>
          </h1>
          <p className="text-[11px] text-vodacom-muted mt-0.5">
            Upload a .xlsx sheet — detected columns auto-fill and every other column stays editable
          </p>
        </div>
      </div>

      {/* Step 1: Upload */}
      {step === 1 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 bg-vodacom-surface border border-white/5 rounded-2xl p-6 sm:p-8 space-y-6">
            <div className="border-2 border-dashed border-white/15 rounded-xl p-10 hover:bg-white/[0.02] transition-colors relative text-center">
              <input
                type="file"
                accept=".xlsx,.xlsm"
                onChange={handleFileChange}
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
              />
              <div className="flex flex-col items-center justify-center space-y-3">
                <div className="p-4 bg-vodacom-darker/70 rounded-full border border-white/10">
                  <Upload className="w-7 h-7 text-vodacom-blue" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-white">
                    {file ? file.name : 'Click or drag your Excel (.xlsx) file here'}
                  </p>
                  <p className="text-[11px] text-vodacom-muted mt-1">
                    Only columns present in your file will auto-fill — you can edit or complete the rest in the next step
                  </p>
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => router.push('/vendors')}
                className="px-4 py-2.5 rounded-xl border border-white/10 text-xs font-bold text-vodacom-muted hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePreview}
                disabled={!file || loading}
                className="px-6 py-2.5 rounded-xl bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer shadow-lg shadow-vodacom-green/15"
              >
                {loading ? 'Reading Sheet...' : 'Preview & Edit Rows'}
              </button>
            </div>
          </div>

          <div className="bg-vodacom-surface border border-white/5 rounded-2xl p-5 space-y-3">
            <h2 className="text-xs font-bold uppercase tracking-wider text-white">
              Auto-Detected Column Names
            </h2>
            <p className="text-[11px] text-vodacom-muted leading-relaxed">
              Your Excel header row can use any of these names (case-insensitive):
            </p>
            <ul className="space-y-1.5 text-[11px] text-slate-300">
              <li><strong className="text-white">Company:</strong> Company Name, Vendor, Supplier, Firm, Name</li>
              <li><strong className="text-white">Contact:</strong> Contact Person, Contact, Manager, SPOC</li>
              <li><strong className="text-white">Mobile:</strong> Phone, Mobile, Contact No, Primary Mobile</li>
              <li><strong className="text-white">Alt Phone:</strong> Alt Phone, Support Number, Mobile 2</li>
              <li><strong className="text-white">Email:</strong> Email, Email Address, Mail, Vendor Email</li>
              <li><strong className="text-white">2nd Email:</strong> Secondary Email, Escalation Email, Support Email</li>
              <li><strong className="text-white">Category:</strong> Category, Vendor Type, Type</li>
              <li><strong className="text-white">Other:</strong> GSTIN, City / State, Address, Website, Notes</li>
            </ul>
          </div>
        </div>
      )}

      {/* Step 2: Review & Edit All Columns */}
      {step === 2 && (
        <div className="bg-vodacom-surface border border-white/5 rounded-2xl p-4 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white">
                Review &amp; Edit Vendors ({previewData.length} rows)
              </h2>
              <p className="text-[11px] text-vodacom-muted mt-0.5">
                Auto-filled columns are highlighted in green. Any missing or other column can be edited directly below.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-vodacom-darker border border-white/10 hover:bg-white/5 text-xs font-bold text-white cursor-pointer"
              >
                <Plus size={13} /> Add Row
              </button>
              <button
                type="button"
                onClick={handleImportAll}
                disabled={loading || previewData.length === 0}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider disabled:opacity-50 cursor-pointer shadow-lg shadow-vodacom-green/15"
              >
                <CheckCircle2 size={14} />
                <span>{loading ? 'Importing...' : `Import ${previewData.length} Vendors`}</span>
              </button>
            </div>
          </div>

          {/* Detected column badges */}
          {detectedColumns.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
              <span className="text-vodacom-muted font-bold uppercase tracking-wider mr-1">Auto-filled:</span>
              {detectedColumns.map(col => (
                <span
                  key={col}
                  className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-semibold"
                >
                  ✓ {COLUMNS.find(c => c.key === col)?.label.replace(' *', '') || col}
                </span>
              ))}
            </div>
          )}

          {/* Warnings */}
          {warnings.length > 0 && (
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1">
              {warnings.map((w, idx) => (
                <div key={idx} className="text-xs text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle size={13} className="shrink-0" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}

          {/* Editable Table */}
          <div className="overflow-x-auto border border-white/10 rounded-xl">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-vodacom-darker border-b border-white/10 text-[10px] uppercase tracking-wider text-vodacom-muted">
                  <th className="px-2 py-2.5 text-center w-10">#</th>
                  {COLUMNS.map(col => {
                    const isDetected = detectedColumns.includes(col.key);
                    return (
                      <th key={col.key} className={`px-2 py-2.5 ${col.width}`}>
                        <span className={isDetected ? 'text-emerald-400 font-bold' : ''}>
                          {col.label}
                        </span>
                      </th>
                    );
                  })}
                  <th className="px-2 py-2.5 w-10 text-center">Del</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 text-xs">
                {previewData.map((row, rowIndex) => (
                  <tr key={rowIndex} className="hover:bg-white/[0.02]">
                    <td className="px-2 py-2 text-center text-[10px] text-vodacom-muted font-mono">
                      {rowIndex + 1}
                    </td>
                    {COLUMNS.map(col => (
                      <td key={col.key} className="px-1.5 py-1.5">
                        {col.isSelect ? (
                          <select
                            value={row[col.key] || 'General'}
                            onChange={e => handleCellChange(rowIndex, col.key, e.target.value)}
                            className="w-full bg-vodacom-darker border border-white/10 rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
                          >
                            {CATEGORIES.map(c => (
                              <option key={c} value={c}>{c}</option>
                            ))}
                          </select>
                        ) : (
                          <input
                            type="text"
                            placeholder={col.placeholder}
                            value={row[col.key] ?? ''}
                            onChange={e => handleCellChange(rowIndex, col.key, e.target.value)}
                            className={`w-full bg-vodacom-darker border rounded-lg px-2 py-1.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue ${
                              col.key === 'company_name' && !(row[col.key] || '').trim()
                                ? 'border-red-500/50'
                                : detectedColumns.includes(col.key)
                                ? 'border-emerald-500/30'
                                : 'border-white/10'
                            }`}
                          />
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-1.5 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(rowIndex)}
                        className="p-1 text-vodacom-muted hover:text-red-400 rounded cursor-pointer"
                        title="Remove row"
                      >
                        <X size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
                {previewData.length === 0 && (
                  <tr>
                    <td colSpan={COLUMNS.length + 2} className="px-6 py-8 text-center text-vodacom-muted text-xs">
                      No rows to import. Upload another file or click &ldquo;Add Row&rdquo;.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Step 3: Success */}
      {step === 3 && (
        <div className="bg-vodacom-surface border border-white/5 rounded-2xl p-10 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">Vendors Imported Successfully!</h2>
            <p className="text-xs text-vodacom-muted mt-1">
              <strong className="text-emerald-400">{importSummary.created}</strong> new vendor(s) added,{' '}
              <strong className="text-vodacom-blue">{importSummary.updated}</strong> existing vendor(s) updated (no duplicates created).
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => {
                setFile(null);
                setPreviewData([]);
                setDetectedColumns([]);
                setWarnings([]);
                setStep(1);
              }}
              className="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-xs font-bold text-white cursor-pointer"
            >
              Import Another File
            </button>
            <button
              type="button"
              onClick={() => router.push('/vendors')}
              className="px-6 py-2.5 rounded-xl bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
            >
              View Vendor Details
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

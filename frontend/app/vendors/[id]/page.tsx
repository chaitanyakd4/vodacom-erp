'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Building2,
  Save,
  Trash2,
  Mail,
  Phone,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import api from '../../../lib/api';
import { SendVendorEmailModal } from '../../../components/ui/SendVendorEmailModal';

const CATEGORIES = ['Networking', 'CCTV & Security', 'Hardware / Servers', 'Cabling & Accessories', 'Software / Licenses', 'General'];

const formatISTDateTime = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export default function VendorDetailPage({ params }: any) {
  const router = useRouter();
  const [vendorId, setVendorId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [showEmailModal, setShowEmailModal] = useState(false);

  const [formData, setFormData] = useState({
    company_name: '',
    contact_person: '',
    category: 'General',
    phone: '',
    alt_phone: '',
    email: '',
    secondary_email: '',
    gstin: '',
    website: '',
    city_state: '',
    address: '',
    notes: '',
  });

  useEffect(() => {
    Promise.resolve(params).then((p: any) => {
      if (p && p.id) setVendorId(p.id);
    });
  }, [params]);

  const fetchData = async () => {
    if (!vendorId) return;
    setLoading(true);
    try {
      const [vRes, logsRes] = await Promise.all([
        api.get(`/api/vendors/${vendorId}`),
        api.get(`/api/vendors/${vendorId}/emails`),
      ]);
      const v = vRes.data;
      setFormData({
        company_name: v.company_name || '',
        contact_person: v.contact_person || '',
        category: v.category || 'General',
        phone: v.phone || '',
        alt_phone: v.alt_phone || '',
        email: v.email || '',
        secondary_email: v.secondary_email || '',
        gstin: v.gstin || '',
        website: v.website || '',
        city_state: v.city_state || '',
        address: v.address || '',
        notes: v.notes || '',
      });
      setEmailLogs(Array.isArray(logsRes.data) ? logsRes.data : []);
    } catch (err) {
      console.error('Failed to load vendor:', err);
      alert('Failed to load vendor details.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [vendorId]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vendorId || !formData.company_name.trim()) return;
    setSaving(true);
    try {
      await api.put(`/api/vendors/${vendorId}`, {
        company_name: formData.company_name.trim(),
        contact_person: formData.contact_person.trim() || null,
        category: formData.category || 'General',
        phone: formData.phone.trim() || null,
        alt_phone: formData.alt_phone.trim() || null,
        email: formData.email.trim() || null,
        secondary_email: formData.secondary_email.trim() || null,
        gstin: formData.gstin.trim() || null,
        website: formData.website.trim() || null,
        city_state: formData.city_state.trim() || null,
        address: formData.address.trim() || null,
        notes: formData.notes.trim() || null,
      });
      alert('Vendor details updated successfully!');
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      alert(typeof detail === 'string' ? detail : 'Failed to update vendor.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!vendorId) return;
    if (!window.confirm(`Delete vendor "${formData.company_name}" and its email logs?`)) return;
    setDeleting(true);
    try {
      await api.delete(`/api/vendors/${vendorId}`);
      router.push('/vendors');
    } catch (err) {
      alert('Failed to delete vendor.');
      setDeleting(false);
    }
  };

  if (loading || !vendorId) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="w-8 h-8 border-2 border-vodacom-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5 pb-6">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.push('/vendors')}
          className="inline-flex items-center gap-1.5 text-xs text-vodacom-muted hover:text-white px-2.5 py-1.5 rounded-lg border border-white/5 hover:border-white/20 transition-colors cursor-pointer"
        >
          <ArrowLeft size={14} /> Vendors
        </button>

        <div className="flex items-center gap-2">
          {formData.phone && (
            <a
              href={`tel:${formData.phone}`}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-vodacom-darker border border-white/10 text-vodacom-green text-xs font-bold"
            >
              <Phone size={13} /> Call
            </a>
          )}
          <button
            type="button"
            onClick={() => setShowEmailModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-vodacom-blue hover:bg-blue-600 text-white text-xs font-bold shadow-lg shadow-vodacom-blue/20 cursor-pointer"
          >
            <Mail size={13} /> Send Email
          </button>
        </div>
      </div>

      {/* Vendor Form */}
      <div className="bg-vodacom-surface border border-white/5 p-4 sm:p-7 rounded-2xl shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/5 pb-3">
          <h1 className="text-base sm:text-lg font-bold text-white flex items-center gap-2">
            <Building2 size={18} className="text-vodacom-blue" />
            <span>{formData.company_name}</span>
          </h1>
          <button
            type="button"
            onClick={handleDelete}
            disabled={deleting}
            className="inline-flex items-center gap-1 text-[11px] text-red-400 hover:text-red-300 px-2.5 py-1 rounded-lg border border-red-500/20 hover:bg-red-500/10 cursor-pointer"
          >
            <Trash2 size={12} /> Delete
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Vendor Company Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                value={formData.company_name}
                onChange={e => setFormData({ ...formData, company_name: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Contact Person
              </label>
              <input
                type="text"
                value={formData.contact_person}
                onChange={e => setFormData({ ...formData, contact_person: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                value={formData.category}
                onChange={e => setFormData({ ...formData, category: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              >
                {CATEGORIES.map(c => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Primary Mobile / Phone
              </label>
              <input
                type="tel"
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Alternate / Support Mobile
              </label>
              <input
                type="tel"
                value={formData.alt_phone}
                onChange={e => setFormData({ ...formData, alt_phone: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Primary Email
              </label>
              <input
                type="email"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Secondary / Escalation Email
              </label>
              <input
                type="email"
                value={formData.secondary_email}
                onChange={e => setFormData({ ...formData, secondary_email: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                GSTIN
              </label>
              <input
                type="text"
                value={formData.gstin}
                onChange={e => setFormData({ ...formData, gstin: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                City / State
              </label>
              <input
                type="text"
                value={formData.city_state}
                onChange={e => setFormData({ ...formData, city_state: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Website
              </label>
              <input
                type="text"
                value={formData.website}
                onChange={e => setFormData({ ...formData, website: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Full Address
              </label>
              <textarea
                rows={2}
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Notes / Account Info
              </label>
              <textarea
                rows={2}
                value={formData.notes}
                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-lg shadow-vodacom-green/15 disabled:opacity-50 cursor-pointer"
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Update Vendor'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Email History for this Vendor */}
      <div className="bg-vodacom-surface border border-white/5 p-4 sm:p-6 rounded-2xl shadow-xl space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Mail size={15} className="text-vodacom-blue" />
            <span>Email History ({emailLogs.length})</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowEmailModal(true)}
            className="text-xs font-bold text-vodacom-blue hover:text-white cursor-pointer"
          >
            + Compose New Email
          </button>
        </div>

        {emailLogs.length === 0 ? (
          <p className="text-xs text-vodacom-muted py-4 text-center">
            No emails sent to this vendor yet.
          </p>
        ) : (
          <div className="space-y-2.5">
            {emailLogs.map((log: any) => (
              <div
                key={log.id}
                className="p-3.5 rounded-xl bg-vodacom-darker/70 border border-white/5 space-y-1.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-vodacom-blue/15 text-blue-300 border border-vodacom-blue/30">
                    {log.issue_type || 'General Query'}
                  </span>
                  <div className="flex items-center gap-2 text-[10px]">
                    {log.status === 'sent' ? (
                      <span className="inline-flex items-center gap-1 text-emerald-400 font-bold">
                        <CheckCircle2 size={11} /> Sent
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-red-400 font-bold">
                        <AlertCircle size={11} /> Failed
                      </span>
                    )}
                    <span className="text-vodacom-muted font-mono flex items-center gap-1">
                      <Clock size={10} /> {formatISTDateTime(log.sent_at)}
                    </span>
                  </div>
                </div>
                <div className="text-xs font-bold text-white">{log.subject}</div>
                <div className="text-[11px] text-vodacom-muted">
                  To: {log.recipient_email}
                  {log.cc_email ? ` | CC: ${log.cc_email}` : ''}
                </div>
                <div className="text-[11px] text-slate-300 whitespace-pre-wrap pt-1 border-t border-white/5">
                  {log.body}
                </div>
                {log.error_message && (
                  <div className="text-[10px] text-red-400">Error: {log.error_message}</div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      <SendVendorEmailModal
        isOpen={showEmailModal}
        onClose={() => setShowEmailModal(false)}
        vendor={{
          id: Number(vendorId),
          company_name: formData.company_name,
          contact_person: formData.contact_person,
          email: formData.email,
          secondary_email: formData.secondary_email,
        }}
        onSent={log => setEmailLogs(prev => [log, ...prev])}
      />
    </div>
  );
}

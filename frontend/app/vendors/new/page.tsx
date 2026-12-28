'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Building2, Save } from 'lucide-react';
import api from '../../../lib/api';

const CATEGORIES = ['Networking', 'CCTV & Security', 'Hardware / Servers', 'Cabling & Accessories', 'Software / Licenses', 'General'];

export default function NewVendorPage() {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.company_name.trim()) {
      alert('Vendor company name is required.');
      return;
    }
    setSaving(true);
    try {
      const res = await api.post('/api/vendors/', {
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
      router.push(`/vendors/${res.data.id}`);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      alert(typeof detail === 'string' ? detail : 'Failed to add vendor.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4">
      <button
        type="button"
        onClick={() => router.push('/vendors')}
        className="inline-flex items-center gap-1.5 text-xs text-vodacom-muted hover:text-white px-2.5 py-1.5 rounded-lg border border-white/5 hover:border-white/20 transition-colors cursor-pointer"
      >
        <ArrowLeft size={14} /> Back to Vendors
      </button>

      <div className="bg-vodacom-surface border border-white/5 p-5 sm:p-7 rounded-2xl shadow-2xl space-y-5">
        <div className="flex items-center gap-2 border-b border-white/5 pb-3">
          <Building2 size={20} className="text-vodacom-blue" />
          <div>
            <h1 className="text-base sm:text-lg font-bold text-white">Add New Vendor</h1>
            <p className="text-[11px] text-vodacom-muted">Save vendor contact details for quick calling and issue emails</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Vendor Company Name <span className="text-red-400">*</span>
              </label>
              <input
                type="text"
                required
                placeholder="e.g. Redington India Ltd"
                value={formData.company_name}
                onChange={e => setFormData({ ...formData, company_name: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Contact Person
              </label>
              <input
                type="text"
                placeholder="e.g. Suresh Nair"
                value={formData.contact_person}
                onChange={e => setFormData({ ...formData, contact_person: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                value={formData.category}
                onChange={e => setFormData({ ...formData, category: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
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
                placeholder="e.g. 9811122233"
                value={formData.phone}
                onChange={e => setFormData({ ...formData, phone: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Alternate / Support Mobile
              </label>
              <input
                type="tel"
                placeholder="e.g. 011-40001234"
                value={formData.alt_phone}
                onChange={e => setFormData({ ...formData, alt_phone: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Primary Email
              </label>
              <input
                type="email"
                placeholder="support@vendor.com"
                value={formData.email}
                onChange={e => setFormData({ ...formData, email: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Secondary / Escalation Email
              </label>
              <input
                type="email"
                placeholder="escalation@vendor.com"
                value={formData.secondary_email}
                onChange={e => setFormData({ ...formData, secondary_email: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                GSTIN
              </label>
              <input
                type="text"
                placeholder="e.g. 07AAACR1234A1Z5"
                value={formData.gstin}
                onChange={e => setFormData({ ...formData, gstin: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white font-mono focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                City / State
              </label>
              <input
                type="text"
                placeholder="e.g. New Delhi"
                value={formData.city_state}
                onChange={e => setFormData({ ...formData, city_state: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Website (Optional)
              </label>
              <input
                type="text"
                placeholder="https://vendor.com"
                value={formData.website}
                onChange={e => setFormData({ ...formData, website: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Full Address
              </label>
              <textarea
                rows={2}
                placeholder="Office / Warehouse address..."
                value={formData.address}
                onChange={e => setFormData({ ...formData, address: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Notes / Account Info
              </label>
              <textarea
                rows={2}
                placeholder="RMA process, warranty terms, account manager details..."
                value={formData.notes}
                onChange={e => setFormData({ ...formData, notes: e.target.value })}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => router.push('/vendors')}
              className="px-4 py-2.5 border border-white/10 hover:bg-white/5 text-vodacom-text text-xs font-bold uppercase tracking-wider rounded-xl cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-6 py-2.5 bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl shadow-lg shadow-vodacom-green/15 disabled:opacity-50 cursor-pointer"
            >
              <Save size={14} />
              <span>{saving ? 'Saving...' : 'Save Vendor'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

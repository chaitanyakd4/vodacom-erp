'use client';
import { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Building2,
  Plus,
  Search,
  Phone,
  Mail,
  MapPin,
  ChevronRight,
  Clock,
  CheckCircle2,
  AlertCircle,
  Upload,
} from 'lucide-react';
import api from '../../lib/api';
import { Table } from '../../components/ui/Table';
import { SendVendorEmailModal } from '../../components/ui/SendVendorEmailModal';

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

export default function VendorsPage() {
  const router = useRouter();
  const [vendors, setVendors] = useState<any[]>([]);
  const [emailLogs, setEmailLogs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [activeTab, setActiveTab] = useState<'directory' | 'emails'>('directory');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVendorForEmail, setSelectedVendorForEmail] = useState<any>(null);

  const fetchVendors = async () => {
    setLoading(true);
    try {
      const res = await api.get('/api/vendors/');
      setVendors(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to fetch vendors:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchEmailLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await api.get('/api/vendors/emails/all');
      setEmailLogs(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error('Failed to fetch vendor email logs:', err);
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    fetchVendors();
    fetchEmailLogs();
  }, []);

  const filteredVendors = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return vendors;
    return vendors.filter((v: any) =>
      v.company_name?.toLowerCase().includes(q) ||
      v.contact_person?.toLowerCase().includes(q) ||
      v.phone?.toLowerCase().includes(q) ||
      v.alt_phone?.toLowerCase().includes(q) ||
      v.email?.toLowerCase().includes(q) ||
      v.category?.toLowerCase().includes(q) ||
      v.gstin?.toLowerCase().includes(q) ||
      v.city_state?.toLowerCase().includes(q) ||
      v.address?.toLowerCase().includes(q)
    );
  }, [vendors, searchQuery]);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return emailLogs;
    return emailLogs.filter((l: any) =>
      l.vendor_name?.toLowerCase().includes(q) ||
      l.recipient_email?.toLowerCase().includes(q) ||
      l.subject?.toLowerCase().includes(q) ||
      l.issue_type?.toLowerCase().includes(q)
    );
  }, [emailLogs, searchQuery]);

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="w-8 h-8 border-2 border-vodacom-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-wide flex items-center gap-2">
            <Building2 size={20} className="text-vodacom-blue" />
            <span>Vendor Details</span>
          </h1>
          <p className="text-[11px] text-vodacom-muted mt-0.5 hidden sm:block">
            Vendor contacts, addresses, support numbers &amp; direct issue escalation emails
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/vendors/import"
            className="bg-vodacom-surface hover:bg-white/5 border border-white/10 text-white text-xs font-bold uppercase tracking-wider px-3 py-2.5 rounded-xl transition-all flex items-center gap-1.5"
          >
            <Upload size={14} />
            <span className="hidden sm:inline">Import Excel</span>
            <span className="sm:hidden">Import</span>
          </Link>
          <Link
            href="/vendors/new"
            className="bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2.5 rounded-xl transition-all shadow-lg shadow-vodacom-green/15 flex items-center gap-1.5"
          >
            <Plus size={14} />
            <span>Add Vendor</span>
          </Link>
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex gap-1.5 bg-vodacom-darker p-1 rounded-xl border border-white/5">
          <button
            type="button"
            onClick={() => setActiveTab('directory')}
            className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              activeTab === 'directory' ? 'bg-vodacom-blue text-white shadow' : 'text-vodacom-muted hover:text-white'
            }`}
          >
            Vendors ({vendors.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('emails');
              fetchEmailLogs();
            }}
            className={`px-3.5 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
              activeTab === 'emails' ? 'bg-vodacom-blue text-white shadow' : 'text-vodacom-muted hover:text-white'
            }`}
          >
            Email Logs ({emailLogs.length})
          </button>
        </div>

        <div className="relative w-full sm:w-80">
          <input
            type="text"
            placeholder={
              activeTab === 'directory'
                ? 'Search vendor, phone, email, category...'
                : 'Search email subject, vendor, issue...'
            }
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full bg-vodacom-darker border border-white/10 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-vodacom-muted focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
          />
          <Search className="absolute left-2.5 top-2.5 text-vodacom-muted" size={13} />
        </div>
      </div>

      {/* ── VENDORS DIRECTORY TAB ── */}
      {activeTab === 'directory' && (
        <>
          {/* Mobile Cards View */}
          <div className="md:hidden space-y-2.5">
            {filteredVendors.map((v: any) => (
              <div
                key={v.id}
                onClick={() => router.push(`/vendors/${v.id}`)}
                className="p-3.5 rounded-2xl bg-vodacom-surface border border-white/5 active:bg-white/5 transition-all cursor-pointer space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-white truncate">{v.company_name}</div>
                    <div className="text-[11px] text-vodacom-muted">
                      {v.contact_person || 'No contact person'}
                      {v.category ? ` • ${v.category}` : ''}
                    </div>
                  </div>
                  <ChevronRight size={15} className="text-vodacom-muted shrink-0 mt-0.5" />
                </div>

                {v.address && (
                  <div className="text-[11px] text-slate-400 flex items-start gap-1">
                    <MapPin size={12} className="text-amber-400 shrink-0 mt-0.5" />
                    <span className="line-clamp-2">{v.address}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 pt-2 border-t border-white/5">
                  {v.phone && (
                    <a
                      href={`tel:${v.phone}`}
                      onClick={e => e.stopPropagation()}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-vodacom-darker border border-white/10 text-vodacom-green text-xs font-semibold"
                    >
                      <Phone size={12} /> Call
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={e => {
                      e.stopPropagation();
                      setSelectedVendorForEmail(v);
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-xl bg-vodacom-blue/15 border border-vodacom-blue/30 text-blue-300 text-xs font-semibold cursor-pointer"
                  >
                    <Mail size={12} /> Send Email
                  </button>
                </div>
              </div>
            ))}

            {filteredVendors.length === 0 && (
              <div className="p-8 text-center text-vodacom-muted text-xs bg-vodacom-surface rounded-2xl border border-white/5">
                {searchQuery ? `No vendors matching "${searchQuery}".` : 'No vendors added yet. Tap "Add Vendor" to get started.'}
              </div>
            )}
          </div>

          {/* Desktop Table View */}
          <div className="hidden md:block">
            <Table
              headers={[
                'Vendor / Company',
                'Category',
                'Contact Person',
                'Mobile Numbers',
                'Email Address',
                'Address',
                'Actions',
              ]}
            >
              {filteredVendors.map((v: any) => (
                <tr
                  key={v.id}
                  onClick={() => router.push(`/vendors/${v.id}`)}
                  className="hover:bg-white/5 cursor-pointer transition-colors text-xs"
                >
                  <td className="px-4 py-3.5">
                    <div className="font-semibold text-white">{v.company_name}</div>
                    {v.gstin && <div className="text-[10px] font-mono text-vodacom-blue mt-0.5">{v.gstin}</div>}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 border border-white/10 text-slate-300">
                      {v.category || 'General'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-slate-300">{v.contact_person || '—'}</td>
                  <td className="px-4 py-3.5 font-mono text-slate-200 whitespace-nowrap">
                    {v.phone ? (
                      <a
                        href={`tel:${v.phone}`}
                        onClick={e => e.stopPropagation()}
                        className="text-vodacom-green hover:underline block"
                      >
                        {v.phone}
                      </a>
                    ) : (
                      '—'
                    )}
                    {v.alt_phone && (
                      <div className="text-[10px] text-vodacom-muted mt-0.5">{v.alt_phone}</div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-slate-300 max-w-[180px] truncate" title={v.email || ''}>
                    {v.email || '—'}
                  </td>
                  <td className="px-4 py-3.5 text-slate-400 max-w-[200px] truncate" title={v.address || ''}>
                    {v.address || v.city_state || '—'}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={e => {
                          e.stopPropagation();
                          setSelectedVendorForEmail(v);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-vodacom-blue/15 hover:bg-vodacom-blue/25 border border-vodacom-blue/30 text-blue-300 text-[11px] font-bold transition-colors cursor-pointer"
                        title="Send email to vendor"
                      >
                        <Mail size={12} /> Email
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredVendors.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-6 py-10 text-center text-vodacom-muted text-xs">
                    {searchQuery ? `No vendors matching "${searchQuery}".` : 'No vendors added yet. Click "Add Vendor" to create one.'}
                  </td>
                </tr>
              )}
            </Table>
          </div>
        </>
      )}

      {/* ── SENT EMAIL LOGS TAB ── */}
      {activeTab === 'emails' && (
        <div className="space-y-3">
          {loadingLogs ? (
            <div className="flex h-32 items-center justify-center">
              <div className="w-6 h-6 border-2 border-vodacom-blue border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filteredLogs.length === 0 ? (
            <div className="p-8 text-center text-vodacom-muted text-xs bg-vodacom-surface rounded-2xl border border-white/5">
              No vendor emails have been sent yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredLogs.map((log: any) => (
                <div
                  key={log.id}
                  onClick={() => router.push(`/vendors/${log.vendor_id}`)}
                  className="p-4 rounded-2xl bg-vodacom-surface border border-white/5 hover:border-white/15 transition-colors cursor-pointer space-y-1.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">{log.vendor_name || `Vendor #${log.vendor_id}`}</span>
                      {log.issue_type && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-vodacom-blue/15 text-blue-300 border border-vodacom-blue/30">
                          {log.issue_type}
                        </span>
                      )}
                    </div>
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
                  <div className="text-xs font-semibold text-slate-200">{log.subject}</div>
                  <div className="text-[11px] text-vodacom-muted">To: {log.recipient_email}</div>
                  <div className="text-[11px] text-slate-400 line-clamp-2">{log.body}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Email Composer Modal */}
      <SendVendorEmailModal
        isOpen={!!selectedVendorForEmail}
        onClose={() => setSelectedVendorForEmail(null)}
        vendor={selectedVendorForEmail}
        onSent={() => fetchEmailLogs()}
      />
    </div>
  );
}

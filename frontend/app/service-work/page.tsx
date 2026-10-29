'use client';
import { useEffect, useState } from 'react';
import { useServiceWork } from '../../hooks/useServiceWork';
import { useCustomers } from '../../hooks/useCustomers';
import { useProducts } from '../../hooks/useProducts';
import { Table } from '../../components/ui/Table';
import { Badge } from '../../components/ui/Badge';
import Link from 'next/link';
import {
  Wrench,
  Search,
  UserCheck,
  ShieldCheck,
  IndianRupee,
  MapPin,
  SlidersHorizontal,
  ChevronRight,
  Phone,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import api from '../../lib/api';

const formatISTTime = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const formatISTDateTime = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

export default function ServiceWorkPage() {
  const router = useRouter();
  const { serviceWork, loading: swLoading } = useServiceWork();
  const { customers, loading: custLoading } = useCustomers();
  const { products, loading: prodLoading } = useProducts();

  const [currentUser, setCurrentUser] = useState<any>(null);

  // Filter states
  const [viewMode, setViewMode] = useState<'all' | 'mine' | 'unassigned'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'in_progress' | 'resolved' | 'closed'>('all');
  const [billingFilter, setBillingFilter] = useState<'all' | 'billable' | 'under_amc' | 'warranty' | 'free_service'>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | 'low' | 'medium' | 'high' | 'critical'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showMobileFilters, setShowMobileFilters] = useState(false);

  useEffect(() => {
    api
      .get('/api/auth/me')
      .then(res => setCurrentUser(res.data))
      .catch(() => {});
  }, []);

  const loading = swLoading || custLoading || prodLoading;

  if (loading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="w-8 h-8 border-2 border-vodacom-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const myName =
    currentUser?.full_name ||
    (currentUser?.email
      ? currentUser.email.split('@')[0].replace(/[._]/g, ' ').toLowerCase()
      : '');
  const myEmail = (currentUser?.email || '').toLowerCase();

  const isMyTicket = (ticket: any) => {
    const duty = (ticket.person_on_duty || '').toLowerCase();
    const creator = (ticket.created_by_email || '').toLowerCase();
    if (myEmail && creator === myEmail) return true;
    if (myName && duty && (duty.includes(myName.toLowerCase()) || myName.toLowerCase().includes(duty))) return true;
    return false;
  };

  const customerMap = customers.reduce((acc: Record<number, string>, c: any) => {
    acc[c.id] = c.company_name;
    return acc;
  }, {});

  const customerPhoneMap = customers.reduce((acc: Record<number, string>, c: any) => {
    if (c.phone) acc[c.id] = c.phone;
    return acc;
  }, {});

  const productMap = products.reduce((acc: Record<number, string>, p: any) => {
    acc[p.id] = p.name;
    return acc;
  }, {});

  const getPriorityBadgeVariant = (priority: string) => {
    switch (priority) {
      case 'low':
        return 'default';
      case 'medium':
        return 'warning';
      case 'high':
        return 'danger';
      case 'critical':
        return 'danger';
      default:
        return 'default';
    }
  };

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'open':
        return 'default';
      case 'in_progress':
        return 'warning';
      case 'resolved':
        return 'success';
      case 'closed':
        return 'default';
      default:
        return 'default';
    }
  };

  const filteredTickets = serviceWork.filter((ticket: any) => {
    if (viewMode === 'mine' && !isMyTicket(ticket)) return false;
    if (viewMode === 'unassigned' && ticket.person_on_duty && ticket.person_on_duty.trim() !== '') return false;

    const statusMatch = statusFilter === 'all' || ticket.status === statusFilter;
    const priorityMatch = priorityFilter === 'all' || ticket.priority === priorityFilter;
    const ticketBilling = ticket.billing_type || 'billable';
    const billingMatch = billingFilter === 'all' || ticketBilling === billingFilter;

    if (!statusMatch || !priorityMatch || !billingMatch) return false;
    if (!searchQuery.trim()) return true;

    const q = searchQuery.toLowerCase().trim();
    const custName = (customerMap[ticket.customer_id] || '').toLowerCase();
    const title = (ticket.title || '').toLowerCase();
    const ticketRef = `sw-${String(ticket.id).padStart(4, '0')}`.toLowerCase();
    const dutyPerson = (ticket.person_on_duty || '').toLowerCase();
    return custName.includes(q) || title.includes(q) || ticketRef.includes(q) || dutyPerson.includes(q);
  });

  // Summary counts for Billable vs Under AMC & My Jobs
  const myTicketsCount = serviceWork.filter(isMyTicket).length;
  const underAmcCount = serviceWork.filter((t: any) => t.billing_type === 'under_amc').length;
  const billableTickets = serviceWork.filter((t: any) => (t.billing_type || 'billable') === 'billable');
  const billableTotalAmount = billableTickets.reduce(
    (sum: number, t: any) => sum + (Number(t.estimated_charge) || 0),
    0
  );

  const activeFilterCount =
    (statusFilter !== 'all' ? 1 : 0) + (billingFilter !== 'all' ? 1 : 0) + (priorityFilter !== 'all' ? 1 : 0);

  const renderBillingBadge = (ticket: any) => {
    const bType = ticket.billing_type || 'billable';
    if (bType === 'under_amc') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
          🛡️ AMC {ticket.amc_contract_number ? `• ${ticket.amc_contract_number}` : ''}
        </span>
      );
    }
    if (bType === 'warranty') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">
          🔧 WARRANTY
        </span>
      );
    }
    if (bType === 'free_service') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-500/15 text-slate-300 border border-slate-500/30">
          🤝 FREE
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/15 text-amber-400 border border-amber-500/30">
        💰 BILLABLE{Number(ticket.estimated_charge) > 0 ? ` • ₹${Number(ticket.estimated_charge).toLocaleString('en-IN')}` : ''}
      </span>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-lg sm:text-xl font-bold text-white tracking-wide">Service Work</h1>
          <p className="text-[11px] text-vodacom-muted mt-0.5 hidden sm:block">
            Engineer self-logged visits, external queries, site check-in &amp; AMC vs Billable tracking
          </p>
        </div>
        <Link
          href="/service-work/new"
          className="bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2.5 rounded-xl transition-all duration-200 shadow-lg shadow-vodacom-green/15 flex items-center gap-1.5 shrink-0"
        >
          <Wrench size={14} />
          <span>+ New Ticket</span>
        </Link>
      </div>

      {/* ── COMPACT 3-COLUMN SUMMARY STRIP (FITS SIDE-BY-SIDE ON MOBILE) ── */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <button
          type="button"
          onClick={() => setViewMode(viewMode === 'mine' ? 'all' : 'mine')}
          className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition-all cursor-pointer ${
            viewMode === 'mine'
              ? 'bg-vodacom-green/15 border-vodacom-green'
              : 'bg-vodacom-surface border-white/5 hover:border-white/15'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-vodacom-green flex items-center gap-1">
              <UserCheck size={12} className="hidden sm:inline" /> My Jobs
            </span>
            <span className="text-sm sm:text-lg font-extrabold text-white">{myTicketsCount}</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 hidden sm:block truncate">
            {currentUser ? `Logged in: ${currentUser.full_name || currentUser.email}` : 'Assigned to me'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setBillingFilter(billingFilter === 'under_amc' ? 'all' : 'under_amc')}
          className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition-all cursor-pointer ${
            billingFilter === 'under_amc'
              ? 'bg-emerald-500/15 border-emerald-500'
              : 'bg-vodacom-surface border-white/5 hover:border-white/15'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1">
              <ShieldCheck size={12} className="hidden sm:inline" /> Under AMC
            </span>
            <span className="text-sm sm:text-lg font-extrabold text-white">{underAmcCount}</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 hidden sm:block">Covered by AMC contract</p>
        </button>

        <button
          type="button"
          onClick={() => setBillingFilter(billingFilter === 'billable' ? 'all' : 'billable')}
          className={`p-3 sm:p-4 rounded-xl sm:rounded-2xl border text-left transition-all cursor-pointer ${
            billingFilter === 'billable'
              ? 'bg-amber-500/15 border-amber-500'
              : 'bg-vodacom-surface border-white/5 hover:border-white/15'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[9px] sm:text-[10px] font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1">
              <IndianRupee size={12} className="hidden sm:inline" /> Billable
            </span>
            <span className="text-sm sm:text-lg font-extrabold text-white">{billableTickets.length}</span>
          </div>
          <p className="text-[10px] text-slate-400 mt-1 hidden sm:block">
            {billableTotalAmount > 0 ? `Est. ₹${billableTotalAmount.toLocaleString('en-IN')}` : 'Chargeable visits'}
          </p>
        </button>
      </div>

      {/* ── VIEW TABS + SEARCH + MOBILE FILTER TOGGLE ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="grid grid-cols-3 sm:flex gap-1.5 bg-vodacom-darker p-1 rounded-xl border border-white/5">
          {[
            { id: 'all', label: 'All Tickets' },
            { id: 'mine', label: '👷 My Jobs' },
            { id: 'unassigned', label: '📥 Unassigned' },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setViewMode(tab.id as any)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all cursor-pointer text-center ${
                viewMode === tab.id
                  ? 'bg-vodacom-blue text-white shadow'
                  : 'text-vodacom-muted hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <input
              type="text"
              placeholder="Search client, SW-#, engineer..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl pl-8 pr-3 py-2 text-xs text-white placeholder-vodacom-muted focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
            />
            <Search className="absolute left-2.5 top-2.5 text-vodacom-muted" size={13} />
          </div>

          <button
            type="button"
            onClick={() => setShowMobileFilters(!showMobileFilters)}
            className={`lg:hidden px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
              showMobileFilters || activeFilterCount > 0
                ? 'bg-vodacom-blue/15 border-vodacom-blue text-white'
                : 'bg-vodacom-surface border-white/10 text-vodacom-muted'
            }`}
          >
            <SlidersHorizontal size={13} />
            <span>Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}</span>
          </button>
        </div>
      </div>

      {/* ── FILTER BAR (COLLAPSIBLE ON MOBILE, VISIBLE ON DESKTOP) ── */}
      <div
        className={`${
          showMobileFilters ? 'flex' : 'hidden lg:flex'
        } glass-panel border border-white/5 p-3.5 rounded-2xl flex-col lg:flex-row gap-3.5 justify-between items-start lg:items-center`}
      >
        {/* Status Filter */}
        <div className="space-y-1">
          <label className="block text-[9px] font-bold text-vodacom-muted uppercase tracking-wider">Status</label>
          <div className="flex flex-wrap gap-1">
            {(['all', 'open', 'in_progress', 'resolved', 'closed'] as const).map(option => (
              <button
                key={option}
                onClick={() => setStatusFilter(option)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-all border cursor-pointer ${
                  statusFilter === option
                    ? 'bg-vodacom-blue/15 border-vodacom-blue text-white'
                    : 'bg-white/5 border-transparent text-vodacom-muted hover:text-white'
                }`}
              >
                {option.replace('_', ' ')}
              </button>
            ))}
          </div>
        </div>

        {/* Billing Category Filter */}
        <div className="space-y-1">
          <label className="block text-[9px] font-bold text-vodacom-muted uppercase tracking-wider">
            Billing Category
          </label>
          <div className="flex flex-wrap gap-1">
            {[
              { id: 'all', label: 'All' },
              { id: 'under_amc', label: '🛡️ AMC' },
              { id: 'billable', label: '💰 Billable' },
              { id: 'warranty', label: '🔧 Warranty' },
              { id: 'free_service', label: '🤝 Free' },
            ].map(option => (
              <button
                key={option.id}
                onClick={() => setBillingFilter(option.id as any)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all border cursor-pointer ${
                  billingFilter === option.id
                    ? 'bg-vodacom-green/20 border-vodacom-green text-white'
                    : 'bg-white/5 border-transparent text-vodacom-muted hover:text-white'
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Priority Filter */}
        <div className="space-y-1">
          <label className="block text-[9px] font-bold text-vodacom-muted uppercase tracking-wider">Priority</label>
          <div className="flex flex-wrap gap-1">
            {(['all', 'low', 'medium', 'high', 'critical'] as const).map(option => (
              <button
                key={option}
                onClick={() => setPriorityFilter(option)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize transition-all border cursor-pointer ${
                  priorityFilter === option
                    ? 'bg-vodacom-blue/15 border-vodacom-blue text-white'
                    : 'bg-white/5 border-transparent text-vodacom-muted hover:text-white'
                }`}
              >
                {option}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── MOBILE CARDS VIEW (CLEAN, CLUTTER-FREE ON PHONES) ── */}
      <div className="md:hidden space-y-2.5">
        {filteredTickets.map((ticket: any) => (
          <div
            key={ticket.id}
            onClick={() => router.push(`/service-work/${ticket.id}`)}
            className="p-3.5 rounded-2xl bg-vodacom-surface border border-white/5 active:bg-white/5 transition-all cursor-pointer space-y-2"
          >
            {/* Row 1: Ticket ID + Billing Badge + Status */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-xs text-vodacom-blue">
                  SW-{ticket.id.toString().padStart(4, '0')}
                </span>
                {renderBillingBadge(ticket)}
              </div>
              <Badge variant={getStatusBadgeVariant(ticket.status)}>{ticket.status.replace('_', ' ')}</Badge>
            </div>

            {/* Row 2: Client Name & Issue Title */}
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-white truncate">
                  {customerMap[ticket.customer_id] || 'Unknown Customer'}
                </span>
                {customerPhoneMap[ticket.customer_id] && (
                  <a
                    href={`tel:${customerPhoneMap[ticket.customer_id]}`}
                    onClick={e => e.stopPropagation()}
                    className="text-vodacom-green hover:text-emerald-300 p-1 -m-1 inline-flex items-center gap-1 text-[10px] font-semibold"
                    title="Call Client"
                  >
                    <Phone size={11} /> Call
                  </a>
                )}
              </div>
              <div className="text-[11px] text-slate-300 line-clamp-1 mt-0.5">{ticket.title}</div>
            </div>

            {/* Row 3: Engineer + Check-In Status + Arrow */}
            <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
              <div className="flex items-center gap-3 text-slate-300">
                <span className="font-medium truncate max-w-[130px]">
                  👷 {ticket.person_on_duty || 'Unassigned'}
                </span>
                {ticket.reached_at ? (
                  <span className="text-emerald-400 font-semibold flex items-center gap-0.5">
                    <MapPin size={11} /> Reached ({formatISTTime(ticket.reached_at)})
                  </span>
                ) : (
                  <span className="text-amber-400/90 flex items-center gap-0.5">
                    <MapPin size={11} /> Tap to Check-In
                  </span>
                )}
              </div>
              <ChevronRight size={14} className="text-vodacom-muted" />
            </div>
          </div>
        ))}

        {filteredTickets.length === 0 && (
          <div className="p-8 text-center text-vodacom-muted text-xs bg-vodacom-surface rounded-2xl border border-white/5">
            No service work tickets found matching these filters.
          </div>
        )}
      </div>

      {/* ── DESKTOP TABLE VIEW ── */}
      <div className="hidden md:block">
        <Table
          headers={[
            'Ticket ID',
            'Client',
            'Issue / Work Title',
            'Billing / AMC',
            'Engineer on Duty',
            'Site Check-In',
            'Priority',
            'Status',
          ]}
        >
          {filteredTickets.map((ticket: any) => (
            <tr
              key={ticket.id}
              className="hover:bg-white/5 transition-colors duration-150 cursor-pointer"
              onClick={() => router.push(`/service-work/${ticket.id}`)}
            >
              <td className="px-6 py-4 font-mono font-bold text-vodacom-blue tracking-wide">
                SW-{ticket.id.toString().padStart(4, '0')}
              </td>
              <td className="px-6 py-4">
                <div className="text-slate-200 font-semibold">{customerMap[ticket.customer_id] || 'Unknown Customer'}</div>
                {ticket.product_id && (
                  <div className="text-[10px] text-vodacom-muted mt-0.5">{productMap[ticket.product_id]}</div>
                )}
              </td>
              <td className="px-6 py-4 text-white max-w-xs truncate">{ticket.title}</td>
              <td className="px-6 py-4">{renderBillingBadge(ticket)}</td>
              <td className="px-6 py-4">
                {ticket.person_on_duty ? (
                  <div>
                    <div className="text-slate-200 text-xs font-semibold">{ticket.person_on_duty}</div>
                    {ticket.technician_mobile && (
                      <a
                        href={`tel:${ticket.technician_mobile}`}
                        className="text-vodacom-green text-[10px] hover:underline flex items-center gap-0.5 mt-0.5"
                        onClick={e => e.stopPropagation()}
                      >
                        📞 {ticket.technician_mobile}
                      </a>
                    )}
                  </div>
                ) : (
                  <span className="text-amber-400 text-xs italic">Unassigned</span>
                )}
              </td>
              <td className="px-6 py-4 text-xs">
                {ticket.reached_at ? (
                  <div>
                    <div className="text-emerald-400 font-semibold flex items-center gap-1 text-[11px]">
                      <MapPin size={12} /> Reached Site
                    </div>
                    <div className="text-[10px] text-slate-300 font-mono mt-0.5">
                      {formatISTDateTime(ticket.reached_at)}
                    </div>
                  </div>
                ) : (
                  <span className="text-vodacom-muted text-[11px]">Pending Check-In</span>
                )}
                {ticket.signature_data && (
                  <div className="text-[10px] text-vodacom-blue mt-0.5">✍️ Client Signed</div>
                )}
              </td>
              <td className="px-6 py-4">
                <Badge variant={getPriorityBadgeVariant(ticket.priority)}>
                  <span className="uppercase text-[9px] font-bold">{ticket.priority}</span>
                </Badge>
              </td>
              <td className="px-6 py-4">
                <Badge variant={getStatusBadgeVariant(ticket.status)}>{ticket.status.replace('_', ' ')}</Badge>
              </td>
            </tr>
          ))}
          {filteredTickets.length === 0 && (
            <tr>
              <td colSpan={8} className="px-6 py-8 text-center text-vodacom-muted text-sm">
                No service work tickets found matching these filters.
              </td>
            </tr>
          )}
        </Table>
      </div>
    </div>
  );
}

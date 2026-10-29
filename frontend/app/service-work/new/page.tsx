'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Wrench,
  Search,
  UserCheck,
  Phone,
  ShieldCheck,
  IndianRupee,
  MapPin,
  Plus,
  Users,
  CheckCircle2,
  X,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { useCustomers } from '../../../hooks/useCustomers';
import { useProducts } from '../../../hooks/useProducts';
import api from '../../../lib/api';

export default function NewServiceWorkPage() {
  const router = useRouter();
  const { customers, loading: custLoading, refetch: refetchCustomers } = useCustomers();
  const { products, loading: prodLoading } = useProducts();

  // Ticket mode: 'self' (Engineer logging own visit) vs 'assign' (External query assigned to team)
  const [ticketMode, setTicketMode] = useState<'self' | 'assign'>('self');
  const [showEngineerEditor, setShowEngineerEditor] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [amcContracts, setAmcContracts] = useState<any[]>([]);

  // On-site check-in happens AFTER the ticket is generated and opened
  const [checkInOnSiteNow, setCheckInOnSiteNow] = useState<boolean>(false);

  // Quick Walk-in Customer modal/inline form
  const [showQuickCustomer, setShowQuickCustomer] = useState<boolean>(false);
  const [creatingCustomer, setCreatingCustomer] = useState<boolean>(false);
  const [quickCust, setQuickCust] = useState({
    company_name: '',
    contact_person: '',
    phone: '',
    address: '',
  });

  const [formData, setFormData] = useState({
    customer_id: '',
    product_id: '',
    title: '',
    person_on_duty: '',
    technician_mobile: '',
    priority: 'medium',
    status: 'open',
    billing_type: 'billable',
    amc_contract_number: '',
    estimated_charge: '',
    due_date: '',
  });

  const [productSearch, setProductSearch] = useState<string>('');
  const [customerSearch, setCustomerSearch] = useState<string>('');
  const [saving, setSaving] = useState(false);

  // Fetch logged-in user, team directory, and AMC contracts
  useEffect(() => {
    const loadContext = async () => {
      try {
        const [meRes, teamRes, amcRes] = await Promise.allSettled([
          api.get('/api/auth/me'),
          api.get('/api/auth/team'),
          api.get('/api/amc'),
        ]);

        let derivedName = '';
        let derivedPhone = '';

        if (meRes.status === 'fulfilled' && meRes.value.data) {
          const me = meRes.value.data;
          setCurrentUser(me);
          derivedName =
            me.full_name ||
            (me.email ? me.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase()) : '');
          derivedPhone = me.phone || '';
        }

        if (teamRes.status === 'fulfilled' && Array.isArray(teamRes.value.data)) {
          const team = teamRes.value.data;
          setTeamMembers(team);
          const myEntry = team.find((m: any) => m.is_current_user);
          if (myEntry) {
            if (!derivedName && myEntry.name) derivedName = myEntry.name;
            if (!derivedPhone && myEntry.phone) derivedPhone = myEntry.phone;
          }
        }

        if (amcRes.status === 'fulfilled' && Array.isArray(amcRes.value.data)) {
          setAmcContracts(amcRes.value.data);
        }

        if (derivedName || derivedPhone) {
          setFormData(prev => ({
            ...prev,
            person_on_duty: prev.person_on_duty || derivedName,
            technician_mobile: prev.technician_mobile || derivedPhone,
          }));
        }
      } catch (e) {
        console.warn('Could not load initial engineer context:', e);
      }
    };
    loadContext();
  }, []);

  // Switch between Self-Logged Visit vs External Assigned Query
  const handleModeSwitch = (mode: 'self' | 'assign') => {
    setTicketMode(mode);
    if (mode === 'self') {
      const myName =
        currentUser?.full_name ||
        (currentUser?.email
          ? currentUser.email.split('@')[0].replace(/[._]/g, ' ').replace(/\b\w/g, (c: string) => c.toUpperCase())
          : '');
      const myPhone = currentUser?.phone || teamMembers.find((m: any) => m.is_current_user)?.phone || '';
      setFormData(prev => ({
        ...prev,
        person_on_duty: myName || prev.person_on_duty,
        technician_mobile: myPhone || prev.technician_mobile,
        status: 'open',
      }));
      setCheckInOnSiteNow(false);
      setShowEngineerEditor(false);
    } else {
      setFormData(prev => ({
        ...prev,
        status: 'open',
      }));
      setCheckInOnSiteNow(false);
      setShowEngineerEditor(true);
    }
  };

  // Auto-detect active AMC when customer changes
  const selectedCustomerAmcs = amcContracts.filter(
    (a: any) => Number(a.customer_id) === Number(formData.customer_id) && a.status === 'active'
  );

  const handleCustomerChange = (customerId: string) => {
    const activeAmc = amcContracts.find(
      (a: any) => Number(a.customer_id) === Number(customerId) && a.status === 'active'
    );
    if (activeAmc) {
      setFormData(prev => ({
        ...prev,
        customer_id: customerId,
        billing_type: 'under_amc',
        amc_contract_number: activeAmc.contract_number || '',
        estimated_charge: '',
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        customer_id: customerId,
        billing_type: 'billable',
        amc_contract_number: '',
      }));
    }
  };

  // Quick-add walk-in customer handler
  const handleCreateQuickCustomer = async () => {
    if (!quickCust.company_name.trim()) {
      alert('Please enter the Client / Company Name.');
      return;
    }
    setCreatingCustomer(true);
    try {
      const res = await api.post('/api/customers/', {
        company_name: quickCust.company_name.trim(),
        contact_person: quickCust.contact_person.trim() || 'On-Site Contact',
        phone: quickCust.phone.trim() || 'N/A',
        address: quickCust.address.trim() || 'On-Site Walk-In',
      });
      const newCust = res.data;
      if (refetchCustomers) await refetchCustomers();
      setFormData(prev => ({
        ...prev,
        customer_id: String(newCust.id),
        billing_type: 'billable',
      }));
      setShowQuickCustomer(false);
      setQuickCust({ company_name: '', contact_person: '', phone: '', address: '' });
    } catch (err: any) {
      alert(err?.response?.data?.detail || 'Failed to add walk-in customer.');
    } finally {
      setCreatingCustomer(false);
    }
  };

  const filteredCustomers = customers.filter((c: any) => {
    const q = customerSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      c.company_name?.toLowerCase().includes(q) ||
      c.contact_person?.toLowerCase().includes(q) ||
      c.phone?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.gstin?.toLowerCase().includes(q)
    );
  });

  const filteredProducts = products.filter((p: any) => {
    const q = productSearch.toLowerCase().trim();
    if (!q) return true;
    return (
      p.name.toLowerCase().includes(q) ||
      (p.sku && p.sku.toLowerCase().includes(q)) ||
      (p.category && p.category.toLowerCase().includes(q))
    );
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.customer_id) {
      alert('Please select or quick-add a client customer.');
      return;
    }
    if (!formData.title.trim()) {
      alert('Please enter an issue summary title.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        customer_id: Number(formData.customer_id),
        product_id: formData.product_id ? Number(formData.product_id) : null,
        title: formData.title.trim(),
        person_on_duty: formData.person_on_duty.trim() || null,
        technician_mobile: formData.technician_mobile.trim() || null,
        priority: formData.priority,
        status: formData.status,
        billing_type: formData.billing_type,
        amc_contract_number: formData.billing_type === 'under_amc' ? formData.amc_contract_number.trim() || null : null,
        estimated_charge:
          formData.billing_type === 'billable' && formData.estimated_charge
            ? Number(formData.estimated_charge)
            : 0.0,
        due_date: formData.due_date ? formData.due_date : null,
        reached_at: null,
        reached_location: null,
        notify_engineer: false,
      };

      const res = await api.post('/api/service-work', payload);
      const newTicket = res.data;
      const ticketRef = `SW-${String(newTicket.id).padStart(4, '0')}`;

      alert(
        `✅ Service ticket ${ticketRef} generated under ${newTicket.person_on_duty || 'Engineer'}!\n\nTap "Mark Reached Site" when arriving, or use "Go to WhatsApp" to dispatch job details.`
      );
      router.push(`/service-work/${newTicket.id}`);
    } catch (err: any) {
      console.error('Failed to create ticket:', err);
      const detail = err?.response?.data?.detail;
      const msg =
        typeof detail === 'string'
          ? detail
          : Array.isArray(detail)
          ? detail.map((d: any) => d.msg).join(', ')
          : 'Failed to create service ticket.';
      alert(msg);
    } finally {
      setSaving(false);
    }
  };

  if (custLoading || prodLoading) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="w-8 h-8 border-2 border-vodacom-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto bg-vodacom-surface border border-white/5 p-4 sm:p-7 rounded-2xl shadow-2xl space-y-4 sm:space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 border-b border-white/5 pb-3">
        <div>
          <h1 className="text-base sm:text-lg font-bold text-white tracking-wide flex items-center gap-2">
            <Wrench size={18} className="text-vodacom-green" />
            <span>New Service Ticket</span>
          </h1>
          <p className="text-[11px] text-vodacom-muted mt-0.5">
            Log your own visit or assign an external query
          </p>
        </div>
        {currentUser && (
          <div className="px-2.5 py-1 rounded-lg bg-vodacom-darker border border-white/10 text-[10px] text-slate-300 flex items-center gap-1 shrink-0">
            <UserCheck size={11} className="text-vodacom-green" />
            <strong className="text-white truncate max-w-[110px]">
              {currentUser.full_name || currentUser.email?.split('@')[0]}
            </strong>
          </div>
        )}
      </div>

      {/* ── 1. COMPACT SEGMENTED MODE TOGGLE ── */}
      <div className="grid grid-cols-2 gap-1.5 bg-vodacom-darker p-1 rounded-xl border border-white/10">
        <button
          type="button"
          onClick={() => handleModeSwitch('self')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            ticketMode === 'self'
              ? 'bg-vodacom-green text-white shadow'
              : 'text-vodacom-muted hover:text-white'
          }`}
        >
          <UserCheck size={13} />
          <span>Self-Log Visit</span>
        </button>

        <button
          type="button"
          onClick={() => handleModeSwitch('assign')}
          className={`py-2 px-3 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            ticketMode === 'assign'
              ? 'bg-vodacom-blue text-white shadow'
              : 'text-vodacom-muted hover:text-white'
          }`}
        >
          <Users size={13} />
          <span>Assign to Team</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* ── 2. CLIENT & OPTIONAL PRODUCT ── */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-bold text-vodacom-muted uppercase tracking-wider">
                Client Customer <span className="text-red-400">*</span>
              </label>
              <button
                type="button"
                onClick={() => setShowQuickCustomer(!showQuickCustomer)}
                className="text-[10px] font-bold text-vodacom-green hover:underline flex items-center gap-0.5 cursor-pointer"
              >
                <Plus size={11} />
                <span>{showQuickCustomer ? 'Close' : 'Walk-In Client'}</span>
              </button>
            </div>
            <div className="relative mb-1.5">
              <input
                type="text"
                placeholder="Filter customer..."
                className="w-full bg-vodacom-darker/60 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-vodacom-muted focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
                value={customerSearch}
                onChange={e => setCustomerSearch(e.target.value)}
              />
              <Search className="absolute left-2.5 top-2 text-vodacom-muted" size={12} />
            </div>
            <select
              required
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              value={formData.customer_id}
              onChange={e => handleCustomerChange(e.target.value)}
            >
              <option value="">-- Choose Customer --</option>
              {filteredCustomers.map((c: any) => (
                <option key={c.id} value={c.id}>
                  {c.company_name} ({c.contact_person})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Product / Equipment (Optional)
            </label>
            <div className="relative mb-1.5">
              <input
                type="text"
                placeholder="Filter product..."
                className="w-full bg-vodacom-darker/60 border border-white/10 rounded-xl pl-8 pr-3 py-1.5 text-xs text-white placeholder-vodacom-muted focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
                value={productSearch}
                onChange={e => setProductSearch(e.target.value)}
              />
              <Search className="absolute left-2.5 top-2 text-vodacom-muted" size={12} />
            </div>
            <select
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              value={formData.product_id}
              onChange={e => setFormData({ ...formData, product_id: e.target.value })}
            >
              <option value="">-- None / General Service --</option>
              {filteredProducts.map((p: any) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Inline Walk-In Customer Quick Creation Box */}
        {showQuickCustomer && (
          <div className="p-3.5 rounded-xl bg-vodacom-darker border border-vodacom-green/30 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-vodacom-green uppercase tracking-wider flex items-center gap-1">
                <Plus size={12} /> New Walk-In Client
              </span>
              <button
                type="button"
                onClick={() => setShowQuickCustomer(false)}
                className="text-vodacom-muted hover:text-white"
              >
                <X size={14} />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                placeholder="Company / Client Name *"
                className="bg-vodacom-surface border border-white/10 rounded-lg p-2 text-xs text-white"
                value={quickCust.company_name}
                onChange={e => setQuickCust({ ...quickCust, company_name: e.target.value })}
              />
              <input
                type="text"
                placeholder="Contact Person"
                className="bg-vodacom-surface border border-white/10 rounded-lg p-2 text-xs text-white"
                value={quickCust.contact_person}
                onChange={e => setQuickCust({ ...quickCust, contact_person: e.target.value })}
              />
              <input
                type="tel"
                placeholder="Client Phone"
                className="bg-vodacom-surface border border-white/10 rounded-lg p-2 text-xs text-white"
                value={quickCust.phone}
                onChange={e => setQuickCust({ ...quickCust, phone: e.target.value })}
              />
              <input
                type="text"
                placeholder="Site Address"
                className="bg-vodacom-surface border border-white/10 rounded-lg p-2 text-xs text-white"
                value={quickCust.address}
                onChange={e => setQuickCust({ ...quickCust, address: e.target.value })}
              />
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={creatingCustomer}
                onClick={handleCreateQuickCustomer}
                className="px-3.5 py-1.5 bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-all cursor-pointer"
              >
                {creatingCustomer ? 'Saving...' : 'Save & Select Client'}
              </button>
            </div>
          </div>
        )}

        {/* ── 3. ISSUE SUMMARY & COMPACT TAGS ── */}
        <div>
          <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
            Issue Summary / Work Description <span className="text-red-400">*</span>
          </label>
          <input
            required
            type="text"
            className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs sm:text-[13px] text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
            placeholder="e.g. CCTV DVR repair, Routine AMC Visit, Switch failure"
            value={formData.title}
            onChange={e => setFormData({ ...formData, title: e.target.value })}
          />
          <div className="flex flex-wrap gap-1 mt-1.5">
            {['AMC Visit', 'Installation', 'Breakdown Repair', 'Network / Cable', 'Inspection'].map(tag => (
              <button
                key={tag}
                type="button"
                onClick={() =>
                  setFormData(prev => ({
                    ...prev,
                    title: prev.title ? `${prev.title} - ${tag}` : tag,
                  }))
                }
                className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer"
              >
                + {tag}
              </button>
            ))}
          </div>
        </div>

        {/* ── 4. BILLABLE VS UNDER AMC (COMPACT PILLS) ── */}
        <div className="p-3.5 rounded-xl bg-vodacom-darker/70 border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <label className="text-[10px] font-bold text-white uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck size={13} className="text-vodacom-blue" />
              <span>Billing Category</span>
            </label>
            {formData.customer_id &&
              (selectedCustomerAmcs.length > 0 ? (
                <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                  <CheckCircle2 size={10} /> Active AMC ({selectedCustomerAmcs[0].contract_number})
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-amber-400 bg-amber-500/10 border border-amber-500/30 px-2 py-0.5 rounded-full">
                  No Active AMC
                </span>
              ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { id: 'under_amc', label: '🛡️ Under AMC' },
              { id: 'billable', label: '💰 Billable' },
              { id: 'warranty', label: '🔧 Warranty' },
              { id: 'free_service', label: '🤝 Free Visit' },
            ].map(opt => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFormData({ ...formData, billing_type: opt.id })}
                className={`py-2 px-2.5 rounded-lg border text-xs font-bold text-center transition-all cursor-pointer ${
                  formData.billing_type === opt.id
                    ? opt.id === 'under_amc'
                      ? 'bg-emerald-500/15 border-emerald-500 text-white'
                      : opt.id === 'billable'
                      ? 'bg-amber-500/15 border-amber-500 text-white'
                      : 'bg-vodacom-blue/15 border-vodacom-blue text-white'
                    : 'bg-vodacom-surface/60 border-white/10 text-vodacom-muted hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {formData.billing_type === 'under_amc' && (
            <input
              type="text"
              placeholder="AMC Contract # (e.g. AMC-2026-0001)"
              className="w-full sm:w-64 bg-vodacom-surface border border-white/10 rounded-lg p-2 text-xs text-white"
              value={formData.amc_contract_number}
              onChange={e => setFormData({ ...formData, amc_contract_number: e.target.value })}
            />
          )}

          {formData.billing_type === 'billable' && (
            <div className="flex items-center gap-2">
              <IndianRupee size={13} className="text-amber-400 shrink-0" />
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Est. Visit / Service Charge ₹ (Optional)"
                className="w-full sm:w-64 bg-vodacom-surface border border-amber-500/30 rounded-lg p-2 text-xs text-white focus:outline-none focus:ring-1 focus:ring-amber-400"
                value={formData.estimated_charge}
                onChange={e => setFormData({ ...formData, estimated_charge: e.target.value })}
              />
            </div>
          )}
        </div>

        {/* ── 5. ENGINEER DETAILS (COMPACT BAR BY DEFAULT ON MOBILE, EXPANDABLE TO REASSIGN) ── */}
        <div className="p-3.5 rounded-xl bg-vodacom-darker/70 border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <UserCheck size={14} className="text-vodacom-green shrink-0" />
              <div className="truncate">
                <span className="text-[10px] font-bold text-vodacom-muted uppercase tracking-wider block">
                  Engineer on Duty
                </span>
                <span className="text-xs font-bold text-white truncate">
                  {formData.person_on_duty || 'Unassigned'}
                  {formData.technician_mobile ? ` • 📞 ${formData.technician_mobile}` : ''}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowEngineerEditor(!showEngineerEditor)}
              className="px-2.5 py-1 rounded-lg bg-vodacom-surface border border-white/10 text-[11px] font-semibold text-vodacom-blue hover:text-white flex items-center gap-1 shrink-0 cursor-pointer"
            >
              <span>{showEngineerEditor ? 'Done' : 'Change / Reassign'}</span>
              {showEngineerEditor ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            </button>
          </div>

          {showEngineerEditor && (
            <div className="pt-2 border-t border-white/10 space-y-3">
              {teamMembers.length > 0 && (
                <div>
                  <span className="block text-[10px] text-vodacom-muted uppercase tracking-wider mb-1">
                    Tap Team Member to Assign:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {teamMembers.map((member: any, idx: number) => {
                      const isSelected =
                        formData.person_on_duty.trim().toLowerCase() === (member.name || '').trim().toLowerCase();
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            setFormData(prev => ({
                              ...prev,
                              person_on_duty: member.name || '',
                              technician_mobile: member.phone || prev.technician_mobile,
                            }));
                            if (!member.is_current_user) {
                              setTicketMode('assign');
                            }
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-all cursor-pointer flex items-center gap-1 ${
                            isSelected
                              ? 'bg-vodacom-green/20 border-vodacom-green text-white'
                              : 'bg-vodacom-surface border-white/10 text-slate-300'
                          }`}
                        >
                          <span>{member.name}</span>
                          {member.is_current_user && (
                            <span className="text-[9px] bg-vodacom-green/30 text-vodacom-green px-1 rounded">You</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                    Engineer Name
                  </label>
                  <input
                    type="text"
                    className="w-full bg-vodacom-surface border border-white/10 rounded-lg p-2.5 text-xs text-white"
                    placeholder="Engineer name..."
                    value={formData.person_on_duty}
                    onChange={e => setFormData({ ...formData, person_on_duty: e.target.value })}
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1 flex items-center gap-1">
                    <Phone size={11} className="text-vodacom-green" />
                    <span>Engineer Mobile</span>
                  </label>
                  <input
                    type="tel"
                    className="w-full bg-vodacom-surface border border-white/10 rounded-lg p-2.5 text-xs text-white"
                    placeholder="e.g. 9876543210"
                    value={formData.technician_mobile}
                    onChange={e => setFormData({ ...formData, technician_mobile: e.target.value })}
                  />
                </div>
              </div>

              <p className="text-[10px] text-emerald-400/90 flex items-center gap-1">
                <CheckCircle2 size={11} className="shrink-0" />
                <span>You can dispatch this job card via WhatsApp directly to your saved contacts on the next screen.</span>
              </p>
            </div>
          )}
        </div>

        {/* ── 6. PRIORITY, STATUS & DUE DATE (COMPACT ROW) ── */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Priority
            </label>
            <select
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              value={formData.priority}
              onChange={e => setFormData({ ...formData, priority: e.target.value })}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Initial Status
            </label>
            <select
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              value={formData.status}
              onChange={e => setFormData({ ...formData, status: e.target.value })}
            >
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
            </select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Due Date (Optional)
            </label>
            <input
              type="date"
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white"
              value={formData.due_date}
              onChange={e => setFormData({ ...formData, due_date: e.target.value })}
            />
          </div>
        </div>

        <p className="text-[11px] text-amber-400/90 flex items-center gap-1.5 px-1">
          <MapPin size={12} className="shrink-0" />
          <span>After generating the ticket, tap &ldquo;Mark Reached Site&rdquo; inside the ticket upon reaching the site.</span>
        </p>

        <div className="flex justify-end gap-2.5 pt-2 text-xs font-bold uppercase tracking-wider">
          <button
            type="button"
            onClick={() => router.push('/service-work')}
            className="px-4 py-2.5 border border-white/10 hover:bg-white/5 text-vodacom-text rounded-xl transition-all"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="flex-1 sm:flex-initial px-6 py-2.5 bg-vodacom-green hover:bg-emerald-500 text-white rounded-xl transition-all shadow-lg shadow-vodacom-green/15 border-none cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Creating...' : ticketMode === 'self' ? 'Generate My Ticket' : 'Create & Assign'}
          </button>
        </div>
      </form>
    </div>
  );
}

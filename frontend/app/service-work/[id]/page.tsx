'use client';
import { useEffect, useRef, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
  ArrowLeft,
  Wrench,
  Save,
  PenLine,
  Trash2,
  CheckCircle2,
  UserCheck,
  ShieldCheck,
  X,
  Lock,
  Phone,
  MapPin,
  Navigation,
  Clock,
  ExternalLink,
  Share2,
  Pencil,
  IndianRupee,
  MessageSquare,
  Users,
} from 'lucide-react';
import api from '../../../lib/api';
import { Badge } from '../../../components/ui/Badge';
import { EditCustomerModal } from '../../../components/ui/EditCustomerModal';

// Helper functions for 100% accurate Indian Standard Time (Asia/Kolkata)
const formatISTDateTime = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return String(isoString);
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

const formatISTTime = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return String(isoString);
  return d.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
};

const toISTDateTimeLocal = (isoString?: string | null) => {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d);
  const map: Record<string, string> = {};
  for (const p of parts) map[p.type] = p.value;
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}`;
};

export default function ServiceWorkDetailPage({ params }: any) {
  const router = useRouter();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sigContainerRef = useRef<HTMLDivElement>(null);
  const [ticketId, setTicketId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    customer_id: 0,
    product_id: '',
    title: '',
    person_on_duty: '',
    technician_mobile: '',
    created_by_email: '',
    priority: 'medium',
    status: 'open',
    billing_type: 'billable',
    amc_contract_number: '',
    estimated_charge: '',
    due_date: '',
    resolution_notes: '',
    created_at: '',
    reached_at: '',
    reached_location: '',
    signature_data: '',
    signer_name: '',
    signer_designation: '',
    signed_at: '',
  });
  const [customer, setCustomer] = useState<any>(null);
  const [product, setProduct] = useState<any>(null);
  const [teamMembers, setTeamMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resolvingApi, setResolvingApi] = useState(false);
  const [markingReached, setMarkingReached] = useState(false);
  const [editingArrivalTime, setEditingArrivalTime] = useState(false);
  const [isEditCustomerOpen, setIsEditCustomerOpen] = useState(false);

  const [showSigPanel, setShowSigPanel] = useState(false);
  const [signerName, setSignerName] = useState('');
  const [signerDesig, setSignerDesig] = useState('');
  const [isDrawing, setIsDrawing] = useState(false);
  const [hasDrawn, setHasDrawn] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<'resolved' | 'closed' | null>(null);

  useEffect(() => {
    Promise.resolve(params).then((p: any) => {
      if (p && p.id) setTicketId(p.id);
    });
  }, [params]);

  const fetchData = async () => {
    if (!ticketId) return;
    setLoading(true);
    try {
      const swRes = await api.get(`/api/service-work/${ticketId}`);
      const swData = swRes.data;
      setFormData({
        customer_id: swData.customer_id,
        product_id: swData.product_id || '',
        title: swData.title,
        person_on_duty: swData.person_on_duty || '',
        technician_mobile: swData.technician_mobile || '',
        created_by_email: swData.created_by_email || '',
        priority: swData.priority,
        status: swData.status,
        billing_type: swData.billing_type || 'billable',
        amc_contract_number: swData.amc_contract_number || '',
        estimated_charge: swData.estimated_charge ? String(swData.estimated_charge) : '',
        due_date: swData.due_date || '',
        resolution_notes: swData.resolution_notes || '',
        created_at: swData.created_at || '',
        reached_at: swData.reached_at || '',
        reached_location: swData.reached_location || '',
        signature_data: swData.signature_data || '',
        signer_name: swData.signer_name || '',
        signer_designation: swData.signer_designation || '',
        signed_at: swData.signed_at || '',
      });
      const custRes = await api.get(`/api/customers/${swData.customer_id}`);
      setCustomer(custRes.data);
      if (swData.product_id) {
        const prodRes = await api.get(`/api/products/${swData.product_id}`);
        setProduct(prodRes.data);
      }
      try {
        const teamRes = await api.get('/api/auth/team');
        if (Array.isArray(teamRes.data)) setTeamMembers(teamRes.data);
      } catch {
        // ignore if team directory fails
      }
    } catch (err) {
      console.error(err);
      alert(formatApiError(err, 'Failed to load service ticket details from server.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [ticketId]);

  // Adjust signature canvas size dynamically on mobile/desktop
  useEffect(() => {
    if (showSigPanel && canvasRef.current && sigContainerRef.current) {
      const canvas = canvasRef.current;
      const container = sigContainerRef.current;
      const width = Math.min(container.clientWidth || 460, 520);
      canvas.width = width;
      canvas.height = 180;
      setHasDrawn(false);
    }
  }, [showSigPanel]);

  const getPos = (e: any, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    if (e.touches && e.touches[0]) {
      return { x: (e.touches[0].clientX - rect.left) * scaleX, y: (e.touches[0].clientY - rect.top) * scaleY };
    }
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const startDraw = useCallback((e: any) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    setIsDrawing(true);
    setHasDrawn(true);
    const pos = getPos(e.nativeEvent || e, canvas);
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
  }, []);

  const draw = useCallback(
    (e: any) => {
      if (!isDrawing) return;
      if (e.cancelable) e.preventDefault();
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.lineWidth = 2.5;
      ctx.lineCap = 'round';
      ctx.strokeStyle = '#ffffff';
      const pos = getPos(e.nativeEvent || e, canvas);
      ctx.lineTo(pos.x, pos.y);
      ctx.stroke();
    },
    [isDrawing]
  );

  const stopDraw = useCallback(() => {
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.closePath();
  }, []);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  };

  const handleStatusRequest = (newStatus: 'open' | 'in_progress' | 'resolved' | 'closed') => {
    if (formData.status === 'resolved' || formData.status === 'closed') {
      alert('This service ticket is already resolved/closed and cannot be modified.');
      return;
    }
    if ((newStatus === 'resolved' || newStatus === 'closed') && !formData.signature_data) {
      setPendingStatus(newStatus);
      setShowSigPanel(true);
    } else {
      setFormData(prev => ({ ...prev, status: newStatus }));
    }
  };

  function formatApiError(err: any, fallbackMessage: string): string {
    if (!err) return fallbackMessage;
    const data = err?.response?.data;
    if (!data) return err?.message || fallbackMessage;
    if (typeof data.detail === 'string') return data.detail;
    if (Array.isArray(data.detail)) {
      return data.detail
        .map((d: any) => {
          const field = Array.isArray(d.loc) ? d.loc.filter((x: any) => x !== 'body').join('.') : '';
          return field ? `${field}: ${d.msg}` : d.msg;
        })
        .join('\n');
    }
    if (typeof data.detail === 'object' && data.detail !== null) {
      return JSON.stringify(data.detail);
    }
    if (typeof data.message === 'string') return data.message;
    if (typeof data === 'string') return data;
    return JSON.stringify(data);
  }

  const handleMarkReachedSite = async () => {
    if (!ticketId) return;
    setMarkingReached(true);

    let lat: number | null = null;
    let lng: number | null = null;
    let locationUrl = '';
    let gpsNote = '';

    const isHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
    const isLocalhost =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');

    if (typeof window !== 'undefined' && 'geolocation' in navigator) {
      try {
        const pos: any = await new Promise((resolve, reject) => {
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 8000,
            enableHighAccuracy: true,
            maximumAge: 0,
          });
        });
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
        locationUrl = `https://maps.google.com/?q=${lat},${lng}`;
        gpsNote = `📍 GPS: ${lat!.toFixed(6)}, ${lng!.toFixed(6)}`;
      } catch (geoErr: any) {
        if (!isHttps && !isLocalhost) {
          gpsNote = 'GPS unavailable on HTTP — upgrade to HTTPS for full location tracking.';
        } else if (geoErr?.code === 1) {
          gpsNote = 'GPS permission denied — check-in recorded without location.';
        } else {
          gpsNote = 'GPS signal unavailable — check-in recorded without location.';
        }
      }
    }

    const confirmMsg = locationUrl
      ? `📍 GPS location captured.\nLat: ${lat!.toFixed(6)}, Lng: ${lng!.toFixed(6)}\n\nConfirm arrival at client site?`
      : `⚠️ GPS location not available.\n(${gpsNote})\n\nConfirm arrival at client site?\n(Timestamp will still be recorded)`;

    const confirmReached = window.confirm(confirmMsg);
    if (!confirmReached) {
      setMarkingReached(false);
      return;
    }

    try {
      const res = await api.post(`/api/service-work/${ticketId}/reach-site`, {
        location: locationUrl || null,
        latitude: lat,
        longitude: lng,
      });
      setFormData(prev => ({
        ...prev,
        reached_at: res.data.reached_at,
        reached_location: res.data.reached_location,
        status: res.data.status,
      }));

      const successMsg = locationUrl
        ? `✅ Arrival Recorded with GPS!\nTimestamp + location logged successfully.`
        : `✅ Arrival Recorded!\nTimestamp logged (${gpsNote}).`;
      alert(successMsg);
      fetchData();
    } catch (err: any) {
      console.error('Failed to mark site reached:', err);
      alert(formatApiError(err, 'Failed to record site check-in.'));
    } finally {
      setMarkingReached(false);
    }
  };

  // ── PREPARE WHATSAPP MESSAGE TEXT ──
  const getWhatsAppMessageText = () => {
    const ticketRef = `SW-${String(ticketId || '').padStart(4, '0')}`;
    const clientName = customer?.company_name || `Client #${formData.customer_id}`;
    const clientAddr = customer?.address || '';
    const mapsLink = clientAddr
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(clientAddr)}`
      : '';
    const checkinLink = typeof window !== 'undefined' ? `${window.location.origin}/service-work/${ticketId}` : '';

    const billingLabel =
      formData.billing_type === 'under_amc'
        ? `🛡️ UNDER AMC${formData.amc_contract_number ? ` (${formData.amc_contract_number})` : ''}`
        : formData.billing_type === 'warranty'
        ? '🔧 WARRANTY'
        : formData.billing_type === 'free_service'
        ? '🤝 FREE SERVICE'
        : `💰 BILLABLE${Number(formData.estimated_charge) > 0 ? ` (₹${Number(formData.estimated_charge).toLocaleString('en-IN')})` : ''}`;

    const createdAtStr = formData.created_at ? formatISTDateTime(formData.created_at) : '';
    const reachedAtStr = formData.reached_at ? formatISTDateTime(formData.reached_at) : '';

    const text = `🛠️ *Vodacom ERP — Service Work Ticket*
━━━━━━━━━━━━━━━━━━━
🎫 *Ticket:* ${ticketRef}
🏢 *Client:* ${clientName}
${customer?.contact_person ? `👤 *Contact Person:* ${customer.contact_person} (${customer.phone || ''})\n` : ''}${
      clientAddr ? `📍 *Site Address:* ${clientAddr}\n` : ''
    }📝 *Work / Issue:* ${formData.title}
⚡ *Priority:* ${formData.priority.toUpperCase()}
👨‍🔧 *Engineer:* ${formData.person_on_duty || 'Field Engineer'}
🏷️ *Category:* ${billingLabel}
━━━━━━━━━━━━━━━━━━━
${createdAtStr ? `⏰ *Ticket Generated:* ${createdAtStr} (IST)\n` : ''}${
      reachedAtStr ? `✅ *Reached Site:* ${reachedAtStr} (IST)\n` : ''
    }${formData.reached_location ? `📍 *Recorded Location:*\n${formData.reached_location}\n` : ''}━━━━━━━━━━━━━━━━━━━
${mapsLink ? `🗺️ *Navigate via Google Maps:*\n${mapsLink}\n\n` : ''}🔗 *1-Tap Site Check-In:*\n${checkinLink}
━━━━━━━━━━━━━━━━━━━
Tap link upon reaching client premises to record arrival time.`;

    return text;
  };

  // Open WhatsApp directly with the assigned technician or open contact picker
  const handleOpenWhatsAppToEngineer = () => {
    const text = getWhatsAppMessageText();
    if (formData.technician_mobile) {
      const cleanMobile = formData.technician_mobile.replace(/\D/g, '');
      const finalMobile =
        cleanMobile.startsWith('91') && cleanMobile.length > 10 ? cleanMobile : `91${cleanMobile.replace(/^0+/, '')}`;
      window.open(`https://wa.me/${finalMobile}?text=${encodeURIComponent(text)}`, '_blank');
    } else {
      // No number entered: opens WhatsApp contact selector directly
      window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
    }
  };

  // Open WhatsApp to pick ANY saved contact on mobile
  const handleShareToAnyContact = () => {
    const text = getWhatsAppMessageText();
    window.open(`https://api.whatsapp.com/send?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleSignAndResolve = async () => {
    if (!hasDrawn) {
      alert('Please draw the client signature on the pad.');
      return;
    }
    if (!signerName.trim()) {
      alert("Please enter the signer's full name.");
      return;
    }
    if (!signerDesig.trim()) {
      alert("Please enter the signer's designation.");
      return;
    }
    if (!formData.title.trim()) {
      alert('Issue Summary title is required.');
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const sig = canvas.toDataURL('image/png');

    setResolvingApi(true);
    try {
      const payload = {
        customer_id: Number(formData.customer_id),
        product_id: formData.product_id ? Number(formData.product_id) : null,
        title: formData.title.trim(),
        person_on_duty: formData.person_on_duty.trim() || null,
        technician_mobile: formData.technician_mobile.trim() || null,
        priority: formData.priority,
        status: pendingStatus!,
        billing_type: formData.billing_type || 'billable',
        amc_contract_number:
          formData.billing_type === 'under_amc' ? formData.amc_contract_number.trim() || null : null,
        estimated_charge:
          formData.billing_type === 'billable' && formData.estimated_charge
            ? Number(formData.estimated_charge)
            : 0.0,
        signature_data: sig,
        signer_name: signerName.trim(),
        signer_designation: signerDesig.trim(),
        signed_at: new Date().toISOString(),
        due_date: formData.due_date || null,
        resolution_notes: formData.resolution_notes.trim() || null,
      };

      await api.put(`/api/service-work/${ticketId}`, payload);
      alert(
        `Service ticket SW-${ticketId?.padStart(4, '0')} has been successfully marked ${pendingStatus!.toUpperCase()} and saved!`
      );
      setShowSigPanel(false);
      fetchData();
    } catch (err: any) {
      console.error('Sign & Resolve error:', err?.response?.data ?? err);
      alert(formatApiError(err, 'Failed to save ticket resolution.'));
    } finally {
      setResolvingApi(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketId) return;
    if (formData.status === 'resolved' || formData.status === 'closed') {
      alert('This service ticket is already resolved/closed and cannot be modified.');
      return;
    }
    if (!formData.title.trim()) {
      alert('Issue Summary title is required.');
      return;
    }
    if (!formData.customer_id) {
      alert('Client Customer selection is required.');
      return;
    }

    setSaving(true);
    try {
      const payload: Record<string, any> = {
        customer_id: Number(formData.customer_id),
        product_id: formData.product_id ? Number(formData.product_id) : null,
        title: formData.title.trim(),
        person_on_duty: formData.person_on_duty.trim() || null,
        technician_mobile: formData.technician_mobile.trim() || null,
        priority: formData.priority,
        status: formData.status,
        billing_type: formData.billing_type || 'billable',
        amc_contract_number:
          formData.billing_type === 'under_amc' ? formData.amc_contract_number.trim() || null : null,
        estimated_charge:
          formData.billing_type === 'billable' && formData.estimated_charge
            ? Number(formData.estimated_charge)
            : 0.0,
        due_date: formData.due_date || null,
        resolution_notes: formData.resolution_notes.trim() || null,
        reached_at: formData.reached_at || null,
        reached_location: formData.reached_location || null,
        signed_at: formData.signed_at || null,
        signature_data: formData.signature_data || null,
        signer_name: formData.signer_name.trim() || null,
        signer_designation: formData.signer_designation.trim() || null,
      };

      await api.put(`/api/service-work/${ticketId}`, payload);
      const ticketRef = `SW-${String(ticketId).padStart(4, '0')}`;
      alert(`✅ Service ticket ${ticketRef} updated successfully!`);
      router.push('/service-work');
    } catch (err: any) {
      console.error('Update ticket error:', err?.response?.data ?? err);
      alert(formatApiError(err, 'Failed to update service ticket.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading || !ticketId) {
    return (
      <div className="flex h-[50vh] items-center justify-center">
        <div className="w-8 h-8 border-2 border-vodacom-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const isResolvedOrClosed = formData.status === 'resolved' || formData.status === 'closed';
  const isSigned = !!formData.signature_data;

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6 pb-6">
      {/* ── TOP NAV BAR ── */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => router.push('/service-work')}
          className="inline-flex items-center gap-1.5 text-xs text-vodacom-muted hover:text-white px-2.5 py-1.5 rounded-lg border border-white/5 hover:border-white/20 transition-colors"
        >
          <ArrowLeft size={14} />
          <span>Tickets</span>
        </button>
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono font-bold text-white bg-vodacom-darker px-2.5 py-1 rounded-lg border border-white/10">
            SW-{ticketId.padStart(4, '0')}
          </span>
          <Badge
            variant={
              formData.status === 'resolved'
                ? 'success'
                : formData.status === 'in_progress'
                ? 'warning'
                : 'default'
            }
          >
            {formData.status.replace('_', ' ').toUpperCase()}
          </Badge>
        </div>
      </div>

      {/* ── LOCKED BANNER FOR RESOLVED OR CLOSED TICKETS ── */}
      {isResolvedOrClosed && (
        <div className="p-3.5 sm:p-4 bg-vodacom-blue/10 border border-vodacom-blue/30 rounded-2xl flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Lock size={20} className="text-vodacom-blue shrink-0" />
            <div>
              <div className="text-xs sm:text-sm font-bold text-white uppercase tracking-wide">
                Ticket Locked ({formData.status.toUpperCase()})
              </div>
              <p className="text-[11px] text-slate-300">
                Permanently locked to preserve service audit records.
              </p>
            </div>
          </div>
          <Badge variant={formData.status === 'resolved' ? 'success' : 'default'}>
            {formData.status.toUpperCase()}
          </Badge>
        </div>
      )}

      {/* ── MAIN TICKET CONTAINER ── */}
      <div className="bg-vodacom-surface border border-white/5 p-4 sm:p-7 rounded-2xl shadow-2xl space-y-4 sm:space-y-5">
        {/* Header Title */}
        <div className="flex items-center justify-between pb-3 border-b border-white/5">
          <h1 className="text-base sm:text-lg font-bold text-white tracking-wide flex items-center gap-2">
            <Wrench size={18} className="text-vodacom-green shrink-0" />
            <span>Manage Ticket</span>
          </h1>
          {formData.created_at && (
            <span className="text-[10px] text-vodacom-muted font-mono">
              Created: {formatISTDateTime(formData.created_at)}
            </span>
          )}
        </div>

        {/* ── CLIENT CUSTOMER CARD (CLEAN & ACTION-READY FOR MOBILE) ── */}
        {customer && (
          <div className="p-3.5 sm:p-4 bg-vodacom-darker/70 border border-white/5 rounded-xl space-y-2.5 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-bold text-vodacom-muted uppercase tracking-wider">
                  Client Customer
                </div>
                <div className="text-sm font-bold text-white mt-0.5">{customer.company_name}</div>
              </div>
              <button
                type="button"
                onClick={() => setIsEditCustomerOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] text-vodacom-blue hover:text-white font-medium px-2 py-1 rounded-lg bg-vodacom-blue/10 border border-vodacom-blue/20 transition-colors"
                title="Edit client details"
              >
                <Pencil size={11} /> Edit
              </button>
            </div>

            <div className="text-slate-300 text-[11px] flex flex-wrap items-center gap-x-3 gap-y-1">
              {customer.contact_person && (
                <span>
                  Contact: <strong className="text-white">{customer.contact_person}</strong>
                </span>
              )}
              {customer.phone && (
                <a
                  href={`tel:${customer.phone}`}
                  className="text-vodacom-green hover:underline font-mono font-medium flex items-center gap-1"
                >
                  <Phone size={11} /> {customer.phone}
                </a>
              )}
            </div>

            {customer.address && (
              <div className="flex items-start justify-between gap-2 pt-1 border-t border-white/5 text-[11px] text-slate-400">
                <div className="flex items-start gap-1">
                  <MapPin size={12} className="text-amber-400 shrink-0 mt-0.5" />
                  <span className="line-clamp-2">{customer.address}</span>
                </div>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(customer.address)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-vodacom-blue hover:text-blue-400 shrink-0 flex items-center gap-0.5 font-semibold text-[10px]"
                >
                  Map <ExternalLink size={9} />
                </a>
              </div>
            )}
          </div>
        )}

        {/* ── GO TO WHATSAPP ACTION BAR (CLEAN & DIRECT) ── */}
        <div className="p-3 sm:p-3.5 bg-emerald-950/25 border border-emerald-500/25 rounded-xl space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
              <MessageSquare size={13} />
              <span>WhatsApp Dispatch &amp; Contacts</span>
            </span>
            <span className="text-[10px] text-slate-400">Uses mobile contacts</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleOpenWhatsAppToEngineer}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-emerald-900/20 active:scale-[0.98]"
            >
              <Share2 size={13} />
              <span>
                {formData.technician_mobile
                  ? `Go to WhatsApp (${formData.person_on_duty || 'Engineer'})`
                  : 'Go to WhatsApp'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleShareToAnyContact}
              className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2.5 bg-vodacom-darker hover:bg-white/5 text-emerald-400 border border-emerald-500/30 rounded-xl text-xs font-semibold transition-all active:scale-[0.98]"
            >
              <Users size={13} />
              <span>Share with Any Saved Contact</span>
            </button>
          </div>
        </div>

        {/* ── SITE ARRIVAL & CHECK-IN TRACKER (CLICKABLE AFTER TICKET GENERATION) ── */}
        <div
          className={`p-3.5 sm:p-4 rounded-xl border space-y-3 transition-colors ${
            formData.reached_at
              ? 'bg-emerald-950/15 border-emerald-500/25'
              : 'bg-amber-950/20 border-amber-500/30'
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5">
              <MapPin
                size={14}
                className={formData.reached_at ? 'text-emerald-400' : 'text-amber-400'}
              />
              <span className={formData.reached_at ? 'text-emerald-400' : 'text-amber-300'}>
                Site Arrival &amp; Check-In
              </span>
            </div>
            {formData.reached_at ? (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                ✓ Checked In
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-500/30">
                Pending Check-In
              </span>
            )}
          </div>

          {/* Timestamps */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-vodacom-darker/60 p-2.5 rounded-lg border border-white/5">
            <div className="text-slate-300 flex items-center gap-1.5">
              <Clock size={12} className="text-vodacom-blue shrink-0" />
              <span>Ticket Created:</span>
              <strong className="text-white font-mono text-[11px]">
                {formData.created_at ? formatISTDateTime(formData.created_at) : 'Just now'}
              </strong>
            </div>

            {formData.reached_at ? (
              <div className="text-emerald-400 font-semibold flex items-center gap-1.5">
                <CheckCircle2 size={12} className="text-emerald-400 shrink-0" />
                <span>Reached Site:</span>
                <strong className="text-white font-mono text-[11px]">
                  {formatISTDateTime(formData.reached_at)}
                </strong>
              </div>
            ) : (
              <div className="text-amber-400/90 text-[11px] flex items-center gap-1">
                <span>Not arrived yet</span>
              </div>
            )}
          </div>

          {/* Location link & manual time editor toggle */}
          {formData.reached_at && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              {formData.reached_location ? (
                <a
                  href={formData.reached_location}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-vodacom-blue hover:underline"
                >
                  <Navigation size={11} /> View GPS Location <ExternalLink size={9} />
                </a>
              ) : (
                <span className="text-slate-400 text-[10px]">Logged without GPS</span>
              )}
              {!isResolvedOrClosed && (
                <button
                  type="button"
                  onClick={() => setEditingArrivalTime(!editingArrivalTime)}
                  className="text-amber-400 hover:underline text-[11px]"
                >
                  {editingArrivalTime ? 'Hide Time Editor' : 'Adjust Arrival Time'}
                </button>
              )}
            </div>
          )}

          {/* Big Thumb-friendly Check-In Button */}
          {!isResolvedOrClosed && (
            <button
              type="button"
              onClick={handleMarkReachedSite}
              disabled={markingReached}
              className={`w-full py-3 px-4 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-md active:scale-[0.99] disabled:opacity-50 cursor-pointer ${
                formData.reached_at
                  ? 'bg-vodacom-surface hover:bg-white/10 text-amber-300 border border-amber-500/40'
                  : 'bg-amber-500 hover:bg-amber-400 text-black shadow-amber-500/20 font-black'
              }`}
            >
              <MapPin size={15} />
              <span>
                {markingReached
                  ? 'Recording Check-In...'
                  : formData.reached_at
                  ? 'Update Check-In Time & GPS'
                  : 'Mark Reached Site (Check-In)'}
              </span>
            </button>
          )}

          {/* Manual Arrival Time Editor */}
          {editingArrivalTime && !isResolvedOrClosed && (
            <div className="pt-2 border-t border-white/10 space-y-1.5">
              <label className="text-[10px] font-bold text-vodacom-muted uppercase tracking-wider block">
                Adjust Arrival Date &amp; Time:
              </label>
              <input
                type="datetime-local"
                className="w-full bg-vodacom-surface border border-white/15 rounded-lg px-3 py-2 text-xs text-white"
                value={toISTDateTimeLocal(formData.reached_at)}
                onChange={e => {
                  const val = e.target.value;
                  setFormData(prev => ({
                    ...prev,
                    reached_at: val ? `${val}:00+05:30` : '',
                  }));
                }}
              />
              <span className="text-[10px] text-vodacom-muted block">
                (Tap &ldquo;Update Ticket&rdquo; at bottom to save manual changes)
              </span>
            </div>
          )}
        </div>

        {/* ── FORM FIELDS ── */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Issue Summary */}
          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Issue Summary <span className="text-red-400">*</span>
            </label>
            <input
              required
              disabled={isResolvedOrClosed}
              type="text"
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 sm:p-3 text-xs sm:text-sm text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue disabled:opacity-60"
              value={formData.title}
              onChange={e => setFormData({ ...formData, title: e.target.value })}
            />
          </div>

          {/* ── BILLING CATEGORY (2x2 GRID ON MOBILE) ── */}
          <div className="p-3 sm:p-3.5 rounded-xl bg-vodacom-darker/70 border border-white/10 space-y-2.5">
            <label className="block text-[10px] font-bold text-white uppercase tracking-wider flex items-center gap-1">
              <ShieldCheck size={12} className="text-vodacom-blue" />
              <span>Billing Category</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5 sm:gap-2">
              {[
                { id: 'under_amc', label: '🛡️ AMC' },
                { id: 'billable', label: '💰 Billable' },
                { id: 'warranty', label: '🔧 Warranty' },
                { id: 'free_service', label: '🤝 Free' },
              ].map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={isResolvedOrClosed}
                  onClick={() => setFormData({ ...formData, billing_type: opt.id })}
                  className={`py-2 px-2 rounded-xl border text-xs font-bold transition-all disabled:opacity-60 ${
                    formData.billing_type === opt.id
                      ? opt.id === 'under_amc'
                        ? 'bg-emerald-500/20 border-emerald-500 text-white'
                        : opt.id === 'billable'
                        ? 'bg-amber-500/20 border-amber-500 text-white'
                        : 'bg-vodacom-blue/20 border-vodacom-blue text-white'
                      : 'bg-vodacom-surface/60 border-white/10 text-vodacom-muted hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {formData.billing_type === 'under_amc' && (
              <div>
                <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                  AMC Contract Reference
                </label>
                <input
                  type="text"
                  disabled={isResolvedOrClosed}
                  placeholder="e.g. AMC-2026-0001"
                  className="w-full bg-vodacom-surface border border-white/10 rounded-xl p-2 text-xs text-white"
                  value={formData.amc_contract_number}
                  onChange={e =>
                    setFormData({ ...formData, amc_contract_number: e.target.value })
                  }
                />
              </div>
            )}

            {formData.billing_type === 'billable' && (
              <div>
                <label className="block text-[10px] font-bold text-amber-400 uppercase tracking-wider mb-1 flex items-center gap-1">
                  <IndianRupee size={11} /> Estimated Charge (₹)
                </label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={isResolvedOrClosed}
                  placeholder="e.g. 500"
                  className="w-full bg-vodacom-surface border border-amber-500/30 rounded-xl p-2 text-xs text-white"
                  value={formData.estimated_charge}
                  onChange={e =>
                    setFormData({ ...formData, estimated_charge: e.target.value })
                  }
                />
              </div>
            )}
          </div>

          {/* ── ENGINEER ASSIGNMENT & REASSIGNMENT ── */}
          <div className="p-3 sm:p-3.5 rounded-xl bg-vodacom-darker/70 border border-white/10 space-y-2.5">
            <div className="flex items-center justify-between">
              <label className="text-[10px] font-bold text-white uppercase tracking-wider flex items-center gap-1">
                <UserCheck size={12} className="text-vodacom-green" /> Engineer on Duty
              </label>
              <span className="text-[10px] text-vodacom-muted">Reassignable</span>
            </div>

            {!isResolvedOrClosed && teamMembers.length > 0 && (
              <div className="flex flex-wrap gap-1">
                {teamMembers.map((member: any, idx: number) => {
                  const isSelected =
                    formData.person_on_duty.trim().toLowerCase() ===
                    (member.name || '').trim().toLowerCase();
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() =>
                        setFormData(prev => ({
                          ...prev,
                          person_on_duty: member.name || '',
                          technician_mobile: member.phone || prev.technician_mobile,
                        }))
                      }
                      className={`px-2 py-1 rounded-lg text-[10px] font-semibold border transition-all ${
                        isSelected
                          ? 'bg-vodacom-green/20 border-vodacom-green text-white'
                          : 'bg-vodacom-surface border-white/10 text-slate-300'
                      }`}
                    >
                      <span>{member.name}</span>
                      {member.is_current_user && (
                        <span className="ml-1 text-[8px] bg-vodacom-green/30 text-vodacom-green px-1 rounded">
                          You
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                  Name
                </label>
                <input
                  type="text"
                  disabled={isResolvedOrClosed}
                  className="w-full bg-vodacom-surface border border-white/10 rounded-xl p-2.5 text-xs text-white disabled:opacity-60"
                  placeholder="Engineer assigned"
                  value={formData.person_on_duty}
                  onChange={e => setFormData({ ...formData, person_on_duty: e.target.value })}
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1 flex items-center gap-1">
                  <Phone size={10} className="text-vodacom-green" /> Mobile (WhatsApp)
                </label>
                <input
                  type="tel"
                  disabled={isResolvedOrClosed}
                  className="w-full bg-vodacom-surface border border-white/10 rounded-xl p-2.5 text-xs text-white disabled:opacity-60 font-mono"
                  placeholder="e.g. 9876543210"
                  value={formData.technician_mobile}
                  onChange={e =>
                    setFormData({ ...formData, technician_mobile: e.target.value })
                  }
                />
              </div>
            </div>
          </div>

          {/* ── PRIORITY & DUE DATE ── */}
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                Priority
              </label>
              <select
                disabled={isResolvedOrClosed}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white disabled:opacity-60"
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
                Due Date
              </label>
              <input
                type="date"
                disabled={isResolvedOrClosed}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white disabled:opacity-60"
                value={formData.due_date}
                onChange={e => setFormData({ ...formData, due_date: e.target.value })}
              >
              </input>
            </div>
          </div>

          {/* ── TICKET LIFECYCLE (2x2 GRID ON MOBILE) ── */}
          <div className="pt-2 pb-2 border-b border-white/5 space-y-2">
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider">
              Ticket Lifecycle
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
              <button
                type="button"
                disabled={isResolvedOrClosed}
                onClick={() => handleStatusRequest('open')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                  formData.status === 'open'
                    ? 'bg-white/15 text-white border border-white/30'
                    : 'bg-vodacom-darker border border-white/10 text-vodacom-muted'
                }`}
              >
                Open
              </button>
              <button
                type="button"
                disabled={isResolvedOrClosed}
                onClick={() => handleStatusRequest('in_progress')}
                className={`py-2 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                  formData.status === 'in_progress'
                    ? 'bg-amber-500/25 text-amber-300 border border-amber-500/40'
                    : 'bg-vodacom-darker border border-white/10 text-vodacom-muted'
                }`}
              >
                In Progress
              </button>
              <button
                type="button"
                disabled={isResolvedOrClosed}
                onClick={() => handleStatusRequest('resolved')}
                className={`flex items-center justify-center gap-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                  formData.status === 'resolved'
                    ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                    : 'bg-vodacom-darker border border-emerald-500/20 text-emerald-400'
                }`}
              >
                <ShieldCheck size={12} /> Resolve
              </button>
              <button
                type="button"
                disabled={isResolvedOrClosed}
                onClick={() => handleStatusRequest('closed')}
                className={`flex items-center justify-center gap-1 py-2 px-3 rounded-lg text-xs font-semibold transition-colors disabled:opacity-50 ${
                  formData.status === 'closed'
                    ? 'bg-white/20 text-white'
                    : 'bg-vodacom-darker border border-white/10 text-vodacom-muted'
                }`}
              >
                <ShieldCheck size={12} /> Close
              </button>
            </div>
            {!isSigned && !isResolvedOrClosed && (
              <p className="text-[10px] text-amber-400/80 flex items-center gap-1 pt-0.5">
                <PenLine size={10} /> Resolving or closing requires a client digital signature
              </p>
            )}
          </div>

          {/* ── RESOLUTION NOTES ── */}
          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Resolution Notes
            </label>
            <textarea
              rows={3}
              disabled={isResolvedOrClosed}
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue disabled:opacity-60"
              placeholder="Document the technical fix provided to the client..."
              value={formData.resolution_notes}
              onChange={e => setFormData({ ...formData, resolution_notes: e.target.value })}
            />
          </div>

          {/* ── CLIENT DIGITAL SIGNATURE (IF VERIFIED) ── */}
          {isSigned && (
            <div className="bg-emerald-950/20 border border-emerald-500/25 rounded-2xl p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={14} className="text-emerald-400" />
                <span className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                  Client Signature Verified
                </span>
              </div>
              <div className="bg-vodacom-darker/60 rounded-xl p-2 flex justify-center border border-white/5">
                <img
                  src={formData.signature_data}
                  alt="Client Signature"
                  className="max-h-24 object-contain"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-[9px] text-vodacom-muted uppercase tracking-wider">
                    Signer Name
                  </div>
                  <div className="text-white font-semibold text-xs">{formData.signer_name}</div>
                </div>
                <div>
                  <div className="text-[9px] text-vodacom-muted uppercase tracking-wider">
                    Designation
                  </div>
                  <div className="text-white font-semibold text-xs">
                    {formData.signer_designation}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── ACTION BUTTONS ── */}
          <div className="flex items-center justify-end gap-2 pt-2 text-xs font-bold uppercase tracking-wider">
            <button
              type="button"
              onClick={() => router.push('/service-work')}
              className="px-4 py-2.5 border border-white/10 hover:bg-white/5 text-vodacom-text rounded-xl transition-all"
            >
              {isResolvedOrClosed ? 'Back' : 'Cancel'}
            </button>
            {!isResolvedOrClosed && (
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-initial px-6 py-2.5 bg-vodacom-green hover:bg-emerald-500 text-white rounded-xl transition-all shadow-lg shadow-vodacom-green/15 flex items-center justify-center gap-1.5 border-none cursor-pointer disabled:opacity-50"
              >
                <Save size={14} />
                <span>{saving ? 'Saving...' : 'Update Ticket'}</span>
              </button>
            )}
          </div>
        </form>
      </div>

      {/* ── CLIENT DIGITAL SIGNATURE MODAL (RESPONSIVE FOR MOBILE) ── */}
      {showSigPanel && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
        >
          <div className="bg-vodacom-surface border border-white/10 rounded-2xl shadow-2xl w-full max-w-lg p-4 sm:p-6 space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PenLine size={18} className="text-vodacom-blue" />
                <h2 className="text-sm sm:text-base font-bold text-white tracking-wide">
                  Client Digital Signature
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowSigPanel(false);
                  setPendingStatus(null);
                }}
                className="text-vodacom-muted hover:text-white p-1 rounded-lg"
              >
                <X size={18} />
              </button>
            </div>

            <p className="text-xs text-vodacom-muted leading-relaxed">
              Client must sign on the pad below to confirm satisfactory resolution.
            </p>

            <div className="space-y-1.5" ref={sigContainerRef}>
              <div className="flex justify-between items-center">
                <label className="text-[10px] font-bold text-vodacom-muted uppercase tracking-wider">
                  Signature Pad (Touch to draw)
                </label>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="flex items-center gap-1 text-[10px] text-vodacom-muted hover:text-red-400"
                >
                  <Trash2 size={10} /> Clear
                </button>
              </div>
              <div
                className="relative border-2 border-dashed rounded-xl overflow-hidden w-full touch-none"
                style={{
                  borderColor: hasDrawn ? 'rgba(16,185,129,0.5)' : 'rgba(255,255,255,0.15)',
                  background: 'rgba(0,0,0,0.5)',
                }}
              >
                <canvas
                  ref={canvasRef}
                  className="w-full touch-none cursor-crosshair block"
                  onMouseDown={startDraw}
                  onMouseMove={draw}
                  onMouseUp={stopDraw}
                  onMouseLeave={stopDraw}
                  onTouchStart={startDraw}
                  onTouchMove={draw}
                  onTouchEnd={stopDraw}
                />
                {!hasDrawn && (
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="text-vodacom-muted/40 text-xs sm:text-sm font-medium select-none">
                      ✍ Sign here with finger or stylus
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                  Signer Full Name <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. Rajesh Kumar"
                  className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
                  value={signerName}
                  onChange={e => setSignerName(e.target.value)}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                  Designation <span className="text-red-400">*</span>
                </label>
                <input
                  type="text"
                  placeholder="e.g. IT Manager"
                  className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs sm:text-sm text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
                  value={signerDesig}
                  onChange={e => setSignerDesig(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowSigPanel(false);
                  setPendingStatus(null);
                }}
                className="px-4 py-2 border border-white/10 hover:bg-white/5 text-vodacom-muted text-xs font-bold rounded-xl"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSignAndResolve}
                disabled={!hasDrawn || !signerName.trim() || !signerDesig.trim() || resolvingApi}
                className="flex items-center gap-1.5 px-4 sm:px-5 py-2.5 bg-vodacom-green hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold rounded-xl shadow-lg shadow-vodacom-green/20"
              >
                <CheckCircle2 size={14} />
                <span>
                  {resolvingApi
                    ? 'Saving...'
                    : `Confirm & Save ${pendingStatus === 'resolved' ? 'Resolution' : 'Closure'}`}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── CLIENT QUICK EDIT MODAL ── */}
      {customer && (
        <EditCustomerModal
          isOpen={isEditCustomerOpen}
          onClose={() => setIsEditCustomerOpen(false)}
          customer={customer}
          onSuccess={updatedCustomer => {
            setCustomer(updatedCustomer);
          }}
        />
      )}
    </div>
  );
}

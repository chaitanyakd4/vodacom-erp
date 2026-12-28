'use client';
import { useEffect, useState } from 'react';
import { Mail, Send, X, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../../lib/api';

interface VendorInfo {
  id: number;
  company_name: string;
  contact_person?: string | null;
  email?: string | null;
  secondary_email?: string | null;
}

interface SendVendorEmailModalProps {
  isOpen: boolean;
  onClose: () => void;
  vendor: VendorInfo | null;
  onSent?: (log: any) => void;
}

const ISSUE_TEMPLATES: Record<string, { subject: string; body: string }> = {
  'Hardware Fault / RMA': {
    subject: 'Hardware Fault / RMA Request',
    body: 'We are experiencing a hardware issue with a product supplied by your team and would like to initiate an RMA / support request.\n\nProduct / Model:\nSerial Number:\nIssue Description:\n\nKindly share the next steps and expected turnaround time at the earliest.',
  },
  'Delayed Delivery': {
    subject: 'Follow-up on Delayed Delivery',
    body: 'We are following up regarding a pending delivery that has exceeded the committed schedule.\n\nPO / Reference No.:\nItem Details:\nExpected Date:\n\nPlease provide an updated dispatch status and tracking details.',
  },
  'Billing / Invoice Issue': {
    subject: 'Query Regarding Invoice / Billing',
    body: 'We noticed a discrepancy regarding billing/invoicing and request your clarification.\n\nInvoice No.:\nAmount / Discrepancy Details:\n\nKindly review and share the corrected statement.',
  },
  'Urgent Escalation': {
    subject: 'URGENT: Issue Escalation Requiring Immediate Attention',
    body: 'We are escalating an urgent technical/service issue affecting client operations.\n\nIssue Summary:\nImpact:\n\nPlease arrange for immediate support from your senior technical team and contact us right away.',
  },
  'General Query': {
    subject: 'Support / Vendor Enquiry from Vodacom Technologies',
    body: 'We are reaching out regarding the following enquiry:\n\nDetails:\n\nLooking forward to your prompt response.',
  },
};

export function SendVendorEmailModal({ isOpen, onClose, vendor, onSent }: SendVendorEmailModalProps) {
  const [recipientEmail, setRecipientEmail] = useState('');
  const [ccEmail, setCcEmail] = useState('');
  const [issueType, setIssueType] = useState('Hardware Fault / RMA');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen && vendor) {
      setRecipientEmail(vendor.email || vendor.secondary_email || '');
      setCcEmail(vendor.email && vendor.secondary_email ? vendor.secondary_email : '');
      const initialType = 'Hardware Fault / RMA';
      setIssueType(initialType);
      setSubject(`${ISSUE_TEMPLATES[initialType].subject} - ${vendor.company_name}`);
      setBody(ISSUE_TEMPLATES[initialType].body);
      setError(null);
      setSuccessMsg(null);
    }
  }, [isOpen, vendor]);

  if (!isOpen || !vendor) return null;

  const applyTemplate = (type: string) => {
    setIssueType(type);
    const tpl = ISSUE_TEMPLATES[type];
    if (tpl) {
      setSubject(`${tpl.subject} - ${vendor.company_name}`);
      setBody(tpl.body);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!recipientEmail.trim() || !recipientEmail.includes('@')) {
      setError('Please enter a valid recipient email address.');
      return;
    }
    if (!subject.trim()) {
      setError('Please enter an email subject.');
      return;
    }
    if (!body.trim()) {
      setError('Please enter a message body.');
      return;
    }

    setSending(true);
    try {
      const res = await api.post(`/api/vendors/${vendor.id}/send-email`, {
        recipient_email: recipientEmail.trim(),
        cc_email: ccEmail.trim() || null,
        issue_type: issueType,
        subject: subject.trim(),
        body: body.trim(),
      });
      setSuccessMsg(res.data?.message || `Email sent to ${recipientEmail.trim()}`);
      if (onSent && res.data?.log) onSent(res.data.log);
      setTimeout(() => {
        onClose();
      }, 900);
    } catch (err: any) {
      const detail = err?.response?.data?.detail;
      setError(typeof detail === 'string' ? detail : 'Failed to send email to vendor.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(6px)' }}
    >
      <div className="bg-vodacom-surface border border-white/10 rounded-2xl shadow-2xl w-full max-w-xl p-4 sm:p-6 space-y-4 my-auto">
        <div className="flex items-start justify-between gap-3 border-b border-white/5 pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-vodacom-blue/20 border border-vodacom-blue/30 flex items-center justify-center shrink-0">
              <Mail size={16} className="text-vodacom-blue" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold text-white leading-tight">
                Email Vendor: {vendor.company_name}
              </h2>
              <p className="text-[11px] text-vodacom-muted mt-0.5">
                Report a problem, RMA, delay, or query directly via email
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-vodacom-muted hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>

        {/* Issue type quick templates */}
        <div className="space-y-1.5">
          <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider">
            Issue Category (Quick Templates)
          </label>
          <div className="flex flex-wrap gap-1.5">
            {Object.keys(ISSUE_TEMPLATES).map(type => (
              <button
                key={type}
                type="button"
                onClick={() => applyTemplate(type)}
                className={`px-2.5 py-1 rounded-lg text-[10px] font-semibold border transition-all cursor-pointer ${
                  issueType === type
                    ? 'bg-vodacom-blue/20 border-vodacom-blue text-white'
                    : 'bg-vodacom-darker border-white/10 text-vodacom-muted hover:text-white'
                }`}
              >
                {type}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                To Email <span className="text-red-400">*</span>
              </label>
              <input
                type="email"
                required
                placeholder="vendor@company.com"
                value={recipientEmail}
                onChange={e => setRecipientEmail(e.target.value)}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
                CC (Optional)
              </label>
              <input
                type="text"
                placeholder="support@company.com"
                value={ccEmail}
                onChange={e => setCcEmail(e.target.value)}
                className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
              />
            </div>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Subject <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={e => setSubject(e.target.value)}
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-vodacom-muted uppercase tracking-wider mb-1">
              Message <span className="text-red-400">*</span>
            </label>
            <textarea
              rows={6}
              required
              value={body}
              onChange={e => setBody(e.target.value)}
              className="w-full bg-vodacom-darker border border-white/10 rounded-xl p-2.5 text-xs text-white leading-relaxed focus:outline-none focus:ring-1 focus:ring-vodacom-blue"
            />
          </div>

          {error && (
            <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs flex items-start gap-2">
              <AlertCircle size={14} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 size={14} className="shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 border border-white/10 hover:bg-white/5 text-vodacom-muted text-xs font-bold rounded-xl transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-vodacom-green hover:bg-emerald-500 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-lg shadow-vodacom-green/15 disabled:opacity-50 cursor-pointer"
            >
              <Send size={13} />
              <span>{sending ? 'Sending...' : 'Send Email'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

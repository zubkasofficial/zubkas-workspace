import { CircleCheck as CheckCircle2, MessageCircle, Printer, Send } from 'lucide-react';
import type { Invoice } from '@/types';
import { Modal } from '@/components/Modal';
import { formatCurrency, formatCurrencyDetailed, getInvoiceBalance, getInvoiceTotal, getInvoiceSubtotal, todayISO } from '@/utils/calculations';
import { useWorkspace } from '@/context/WorkspaceContext';
import { useToast } from '@/context/ToastContext';
import { useSettings } from '@/context/SettingsContext';
import { downloadPdfFromElement } from '@/utils/printDocument';
import { sharePdfDocument } from '@/utils/share';

interface InvoicePreviewModalProps { invoice: Invoice | null; onClose: () => void; onLogPayment: () => void; }
export function InvoicePreviewModal({ invoice, onClose, onLogPayment }: InvoicePreviewModalProps) {
  const { db, logPayment } = useWorkspace();
  const { showToast } = useToast();
  const { settings, defaultPaymentAccount } = useSettings();
  const profile = settings.profile;
  const taxName = settings.tax.name || 'Tax';
  const taxRate = settings.tax.rate || 18;
  if (!invoice) return null;
  const client = db.clients.find((item) => item.id === invoice.clientId);
  const isPackage = invoice.pricingMode === 'package';
  const subtotal = getInvoiceSubtotal(invoice);
  const dVal = Number(invoice.discountValue ?? 0) || 0;
  const discountAmount = invoice.discountUnit === 'flat' ? Math.min(dVal, subtotal) : subtotal * dVal / 100;
  const taxableAmount = Math.max(subtotal - discountAmount, 0);
  const effTaxRate = invoice.taxEnabled === false ? 0 : (invoice.taxRate ?? taxRate);
  const taxAmount = taxableAmount * effTaxRate / 100;
  const cgst = taxAmount / 2;
  const sgst = taxAmount / 2;
  const total = getInvoiceTotal(invoice);
  const isGst = (profile.taxLabel || taxName).toUpperCase() === 'GST';
  const companyTaxId = profile.taxNumber || profile.gstin;
  const clientTaxId = client?.taxNumber || client?.gstin;
  let showBankDetails = invoice.showBankDetails;
  let showUpiDetails = invoice.showUpiDetails;
  if ((showBankDetails === undefined || showUpiDetails === undefined) && invoice.referenceId) {
    const linkedQuote = db.quotations.find((q) => q.id === invoice.referenceId);
    if (showBankDetails === undefined) showBankDetails = linkedQuote?.showBankDetails;
    if (showUpiDetails === undefined) showUpiDetails = linkedQuote?.showUpiDetails;
  }
  const taxEnabled = invoice.taxEnabled !== false;
  const markPaid = () => {
    const balance = getInvoiceBalance(invoice);
    if (balance > 0) {
      const result = logPayment(invoice.id, { amount: balance, method: 'Bank Transfer', date: todayISO(), reference: invoice.invoiceNumber });
      if (result?.projectCreated) showToast('Project automatically created for this invoice!');
    }
    onClose();
    showToast('Invoice marked as paid and records synchronized');
  };
  const shareMessage = `Hello ${client?.name ?? 'Customer'},
Please find your invoice *${invoice.invoiceNumber}* from *Zubkas Technology Private Limited*.
Amount Due: ${formatCurrency(getInvoiceBalance(invoice))}
Due Date: ${new Date(invoice.dueDate).toLocaleDateString('en-IN')}
Status: ${invoice.status}
Thank you!`;
  return (
    <Modal open={Boolean(invoice)} onClose={onClose} title={`Invoice Preview · ${invoice.invoiceNumber}`} size="lg">
      <div id="printable-invoice-content" className="space-y-6">
        <div className="flex items-start justify-between border-b border-slate-200 pb-5 dark:border-slate-700">
          <div>
            <div className="flex items-center gap-2">
              <img src={profile.logo || '/zubkas_icon_hd_new.png'} crossOrigin="anonymous" alt="Company Logo" className="h-10 w-auto max-w-[160px] shrink-0 object-contain" />
              <div><h3 className="font-bold text-slate-900 dark:text-white">{profile.name}</h3><p className="text-xs text-slate-500">{profile.address}</p><p className="text-xs text-slate-500">{profile.email} · {profile.phone}</p></div>
            </div>
          </div>
          <div className="text-right"><p className="text-xl font-bold text-slate-900 dark:text-white">{taxEnabled ? 'TAX INVOICE' : 'INVOICE'}</p><p className="text-sm text-slate-500">{invoice.invoiceNumber}</p>{taxEnabled && <p className="text-xs text-slate-400">{profile.taxLabel || taxName}: {companyTaxId || '—'}</p>}</div>
        </div>
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div><p className="mb-1 text-xs font-semibold uppercase tracking-wider text-slate-400">Bill To</p><p className="font-semibold text-slate-800 dark:text-slate-200">{client?.name}</p><p className="text-slate-500">{client?.address}</p>{taxEnabled && <p className="text-slate-500">{profile.taxLabel || taxName}: {clientTaxId || '—'}</p>}</div>
          <div className="text-right"><p><span className="text-slate-500">Issue date: </span><span className="font-medium text-slate-800 dark:text-slate-200">{new Date(invoice.date).toLocaleDateString('en-IN')}</span></p><p><span className="text-slate-500">Due date: </span><span className="font-medium text-slate-800 dark:text-slate-200">{new Date(invoice.dueDate).toLocaleDateString('en-IN')}</span></p></div>
        </div>

        <div className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700">
          {isPackage ? (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800"><tr><th className="px-3 py-2">#</th><th className="px-3 py-2">Scope of Work / Deliverables</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {invoice.items.map((item, index) => <tr key={item.id}><td className="px-3 py-3 text-slate-400">{index + 1}</td><td className="px-3 py-3 text-slate-700 dark:text-slate-300">{item.description}</td></tr>)}
                <tr className="bg-slate-50 dark:bg-slate-800"><td className="px-3 py-3 text-right font-semibold text-slate-600 dark:text-slate-300" colSpan={2}>Total Package Amount: {formatCurrency(subtotal)}</td></tr>
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500 dark:bg-slate-800"><tr><th className="px-3 py-2">Description</th><th className="px-3 py-2">HSN/SAC</th><th className="px-3 py-2 text-right">Qty</th><th className="px-3 py-2 text-right">Rate</th><th className="px-3 py-2 text-right">Amount</th></tr></thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">{invoice.items.map((item) => <tr key={item.id}><td className="px-3 py-3 text-slate-700 dark:text-slate-300">{item.description}</td><td className="px-3 py-3 text-slate-500">{item.hsnSac}</td><td className="px-3 py-3 text-right text-slate-500">{item.quantity}</td><td className="px-3 py-3 text-right text-slate-500">{formatCurrencyDetailed(item.rate)}</td><td className="px-3 py-3 text-right font-medium text-slate-800 dark:text-slate-200">{formatCurrencyDetailed(item.quantity * item.rate)}</td></tr>)}</tbody>
            </table>
          )}
        </div>

        <div className="flex justify-end">
          <div className="w-64 space-y-2 text-sm">
            <div className="flex justify-between text-slate-500"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
            {discountAmount > 0 && <div className="flex justify-between text-slate-500"><span>Discount</span><span>-{formatCurrency(discountAmount)}</span></div>}
            {taxEnabled && (isGst ? <><div className="flex justify-between text-slate-500"><span>CGST ({effTaxRate / 2}%)</span><span>{formatCurrency(cgst)}</span></div><div className="flex justify-between text-slate-500"><span>SGST ({effTaxRate / 2}%)</span><span>{formatCurrency(sgst)}</span></div></> : <div className="flex justify-between text-slate-500"><span>{profile.taxLabel || taxName} ({effTaxRate}%)</span><span>{formatCurrency(taxAmount)}</span></div>)}
            <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900 dark:border-slate-700 dark:text-white"><span>Total</span><span>{formatCurrency(total)}</span></div>
            <div className="flex justify-between text-amber-600"><span>Balance Due</span><span className="font-bold">{formatCurrency(getInvoiceBalance(invoice))}</span></div>
          </div>
        </div>

        {(() => {
          const bank = showBankDetails !== false;
          const upi = showUpiDetails !== false;
          if (!bank && !upi) return null;
          return (
            <div className="rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800">
              <p className="font-semibold text-slate-700 dark:text-slate-200">Bank Details</p>
              {defaultPaymentAccount ? (
                <div className="mt-1 space-y-0.5 text-slate-500">
                  {bank && <p>{defaultPaymentAccount.bankName} · A/C {defaultPaymentAccount.accountNumber} · IFSC {defaultPaymentAccount.ifsc}</p>}
                  {upi && defaultPaymentAccount.upiId && <p>UPI: {defaultPaymentAccount.upiId}</p>}
                </div>
              ) : <p className="mt-1 text-slate-400">No bank account configured</p>}
            </div>
          );
        })()}

        {invoice.notes && <div className="rounded-lg bg-amber-50 p-4 text-sm dark:bg-amber-900/20"><p className="font-semibold text-slate-700 dark:text-slate-200">Notes</p><p className="mt-1 text-slate-600 dark:text-slate-300">{invoice.notes}</p></div>}

        {(() => {
          let effectiveTerms = (invoice.terms && invoice.terms.length > 0) ? invoice.terms : null;
          if (!effectiveTerms && invoice.referenceId) {
            const linkedQuote = db.quotations.find((q) => q.id === invoice.referenceId);
            if (linkedQuote?.terms && linkedQuote.terms.length > 0) effectiveTerms = linkedQuote.terms;
          }
          if (!effectiveTerms) effectiveTerms = settings.terms;
          if (!effectiveTerms || effectiveTerms.length === 0) return null;
          return <div className="rounded-lg bg-slate-50 p-4 text-sm dark:bg-slate-800"><p className="font-semibold text-slate-700 dark:text-slate-200">Terms &amp; Conditions</p><ol className="mt-2 space-y-1 text-xs text-slate-500">{effectiveTerms.map((term, i) => <li key={i} className="flex gap-1.5"><span className="font-semibold text-slate-400">{i + 1}.</span><span>{term}</span></li>)}</ol></div>;
        })()}

        <div className="mt-8 pt-4 pb-12 text-center" style={{ pageBreakInside: 'avoid', breakInside: 'avoid' }}><p className="text-xs font-semibold text-slate-700 dark:text-slate-300">Authorized Signatory: {profile.name}</p><p className="mt-1 block text-[11px] text-slate-400">This is a computer-generated document.</p><div style={{ height: '24px', width: '100%' }} /></div>
      </div>
      <div className="no-print flex flex-wrap justify-end gap-3 pt-4">
        <button onClick={() => sharePdfDocument({ elementId: 'printable-invoice-content', docNumber: invoice.invoiceNumber, docType: 'Invoice', clientName: client?.name ?? 'Customer', message: shareMessage, phone: client?.phone, target: 'whatsapp', showToast })} className="flex items-center gap-2 rounded-lg bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1ebe5d]">
          <MessageCircle className="h-4 w-4" /> WhatsApp
        </button>
        <button onClick={() => sharePdfDocument({ elementId: 'printable-invoice-content', docNumber: invoice.invoiceNumber, docType: 'Invoice', clientName: client?.name ?? 'Customer', message: shareMessage, target: 'telegram', showToast })} className="flex items-center gap-2 rounded-lg bg-[#0088cc] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0077b3]">
          <Send className="h-4 w-4" /> Telegram
        </button>
        <button onClick={() => downloadPdfFromElement('printable-invoice-content', invoice.invoiceNumber.replace(/\//g, '-'))} className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"><Printer className="h-4 w-4" /> Download PDF</button>
        {getInvoiceBalance(invoice) > 0 && <button onClick={onLogPayment} className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700">Log Payment</button>}
        <button onClick={markPaid} className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"><CheckCircle2 className="h-4 w-4" /> Mark as Paid</button>
      </div>
    </Modal>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { quoteRequest } from "@/services/quotes";
import QuoteEditor from "./quote-editor";
import { QuoteError, QuoteStatus, quoteCompactPrimaryClass, quoteCompactSecondaryClass, quoteSecondaryClass } from "./quote-ui";

export default function QuoteDetail({ id, editing = false }) {
  const router = useRouter();
  const [quote, setQuote] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [duplicating, setDuplicating] = useState(false);
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [duplicateError, setDuplicateError] = useState(null);
  const [sending, setSending] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    quoteRequest(`quotes/${id}`, { signal: controller.signal }).then(response => {
      if (!controller.signal.aborted) { setQuote(response.data); setError(null); }
    }).catch(failure => { if (!controller.signal.aborted) setError(failure); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id, retry]);

  async function send() {
    if (sending) return;
    setSending(true);
    setError(null);
    try {
      const response = await quoteRequest(`quotes/${id}/status`, { method: "POST", body: { status: "sent" } });
      setQuote(response.data);
    } catch (failure) { setError(failure); }
    finally { setSending(false); }
  }

  async function duplicate() {
    if (duplicating) return;
    setDuplicating(true);
    setDuplicateError(null);
    try {
      const response = await quoteRequest(`quotes/${id}/duplicate`, { method: "POST" });
      setConfirmDuplicate(false);
      router.push(`/dashboard/quotes/${response.data.id}/edit`);
    } catch (failure) { setDuplicateError(failure); }
    finally { setDuplicating(false); }
  }

  if (loading) return <p role="status" className="py-10 text-center text-sm text-slate-500">Chargement du devis…</p>;
  if (!quote) return <div className="space-y-4"><QuoteError error={error} /><button type="button" onClick={() => { setLoading(true); setRetry(value => value + 1); }} className={quoteSecondaryClass}>Réessayer</button><Link href="/dashboard/quotes" className="ml-3 text-sm text-slate-600 underline">Retour aux devis</Link></div>;
  if (editing && quote.status === "draft") return <QuoteEditor key={`${quote.id}-${quote.updated_at}`} initialQuote={quote} />;

  return (
    <div className="space-y-6">
      <QuoteError error={error} />
      {editing && <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800">Ce devis est verrouillé. Dupliquez-le pour créer un nouveau brouillon.</p>}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-slate-500">Devis</p>
          <h2 className="mt-1 text-md font-semibold flex gap-1 justify-center"><span>{quote.quote_number}</span> <span className="border font-black rounded-full"><QuoteStatus status={quote.status} /></span></h2>
        </div>
      <div className="flex flex-wrap gap-2">
        {quote.status === "draft" && <Link href={`/dashboard/quotes/${id}/edit`} className={quoteCompactPrimaryClass}><Pencil className="size-3.5" aria-hidden="true" />Modifier</Link>}
        <Dialog open={confirmDuplicate} onOpenChange={open => { if (!duplicating) { setConfirmDuplicate(open); setDuplicateError(null); } }}>
          <DialogTrigger asChild><button type="button" disabled={duplicating} className={quoteCompactSecondaryClass}><Copy className="size-3.5" aria-hidden="true" />Dupliquer</button></DialogTrigger>
          <DialogContent showCloseButton={!duplicating} className="sm:max-w-sm">
            <DialogHeader>
              <DialogTitle>Dupliquer ce devis ?</DialogTitle>
              <DialogDescription>Un nouveau brouillon sera créé à partir du devis {quote.quote_number}. Vous pourrez ensuite le modifier.</DialogDescription>
            </DialogHeader>
            <QuoteError error={duplicateError} />
            <DialogFooter>
              <button type="button" disabled={duplicating} onClick={() => setConfirmDuplicate(false)} className={quoteCompactSecondaryClass}>Annuler</button>
              <button type="button" disabled={duplicating} onClick={duplicate} className={quoteCompactPrimaryClass}>{duplicating ? "Duplication…" : "Confirmer la duplication"}</button>
            </DialogFooter>
          </DialogContent>
        </Dialog></div></div>
      <QuoteEditor key={`${quote.id}-${quote.updated_at}-${quote.status}`} initialQuote={quote} readOnly />
      <Link href="/dashboard/quotes" className={quoteSecondaryClass}>Retour aux devis</Link>
    </div>
  );
}

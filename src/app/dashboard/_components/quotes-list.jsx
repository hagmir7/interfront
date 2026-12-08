"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FileText, Plus, Search } from "lucide-react";
import { quoteRequest } from "@/services/quotes";
import { quoteDate, quoteMoney, quoteStatuses } from "@/lib/quotes.mjs";
import { QuoteError, QuoteStatus, quoteButtonClass, quoteInputClass, quoteSecondaryClass } from "./quote-ui";

export default function QuotesList() {
  const [filters, setFilters] = useState({ search: "", status: "", page: 1 });
  const [search, setSearch] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ ...filters, page: String(filters.page), per_page: "15" });
    quoteRequest(`quotes?${query}`, { signal: controller.signal }).then(data => {
      if (!controller.signal.aborted) { setResult(data); setError(null); }
    }).catch(failure => {
      if (!controller.signal.aborted) setError(failure);
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, retry]);

  function changeFilters(next) {
    setLoading(true);
    setResult(null);
    setError(null);
    setFilters(next);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-500">Vos devis et leurs montants enregistrés.</p>
        <Link href="/dashboard/quotes/new" className={quoteButtonClass}><Plus className="size-4" aria-hidden="true" />Nouveau devis</Link>
      </div>
      <form onSubmit={event => { event.preventDefault(); changeFilters({ ...filters, search: search.trim(), page: 1 }); }} className="flex flex-col items-end gap-3 sm:flex-row">
        <label className="w-full flex-1 text-sm font-medium">Numéro du devis<input type="search" maxLength={255} value={search} onChange={event => setSearch(event.target.value)} placeholder="Rechercher un devis" className={quoteInputClass} /></label>
        <label className="w-full text-sm font-medium sm:w-44">Statut<select value={filters.status} onChange={event => changeFilters({ ...filters, status: event.target.value, page: 1 })} className={quoteInputClass}><option value="">Tous les statuts</option>{Object.entries(quoteStatuses).map(([key, status]) => <option key={key} value={key}>{status.label}</option>)}</select></label>
        <button type="submit" className={quoteSecondaryClass}><Search className="size-4" aria-hidden="true" />Rechercher</button>
      </form>
      <QuoteError error={error} />
      {error && <button type="button" onClick={() => { setLoading(true); setError(null); setRetry(value => value + 1); }} className={quoteSecondaryClass}>Réessayer</button>}
      {loading ? <p role="status" className="py-10 text-center text-sm text-slate-500">Chargement des devis…</p> : !error && !result?.data?.length ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-5 py-14 text-center"><FileText className="mx-auto mb-4 size-9 text-slate-300" aria-hidden="true" /><h2 className="font-semibold">{filters.search || filters.status ? "Aucun devis ne correspond à votre recherche" : "Votre premier devis commence ici"}</h2><p className="mt-2 text-sm text-slate-500">Ajoutez des articles, précisez leurs dimensions et enregistrez votre devis.</p></div>
      ) : !error && (
        <>
          <div className="relative overflow-x-auto rounded-xl border border-slate-200"><table className="min-w-full text-left text-sm"><caption className="sr-only">Liste de vos devis</caption><thead className="bg-slate-50 text-slate-500"><tr>{["Numéro", "Date", "Valable jusqu’au", "Statut", "Total TTC", ""].map((title, index) => <th key={index} scope="col" className="whitespace-nowrap px-4 py-3 font-medium">{title || <span className="sr-only">Actions</span>}</th>)}</tr></thead><tbody className="divide-y divide-slate-100">{result.data.map(quote => <tr key={quote.id}><td className="whitespace-nowrap px-4 py-4 font-semibold"><Link href={`/dashboard/quotes/${quote.id}`} className="text-red-700 hover:underline">{quote.quote_number}</Link></td><td className="whitespace-nowrap px-4 py-4">{quoteDate(quote.quote_date)}</td><td className="whitespace-nowrap px-4 py-4">{quoteDate(quote.valid_until)}</td><td className="px-4 py-4"><QuoteStatus status={quote.status} /></td><td className="whitespace-nowrap px-4 py-4 font-medium">{quoteMoney(quote.total_incl_tax)}</td><td className="px-4 py-4"><Link href={`/dashboard/quotes/${quote.id}`} className="font-medium text-slate-600 underline underline-offset-4" aria-label={`Consulter ${quote.quote_number}`}>Consulter</Link></td></tr>)}</tbody></table></div>
          <div className="flex flex-wrap items-center justify-between gap-3 text-sm"><p className="text-slate-500">Page {result.meta?.current_page || filters.page} sur {result.meta?.last_page || 1}</p><div className="flex gap-2"><button type="button" disabled={filters.page <= 1} onClick={() => changeFilters({ ...filters, page: filters.page - 1 })} className={quoteSecondaryClass}>Précédent</button><button type="button" disabled={filters.page >= (result.meta?.last_page || 1)} onClick={() => changeFilters({ ...filters, page: filters.page + 1 })} className={quoteSecondaryClass}>Suivant</button></div></div>
        </>
      )}
    </div>
  );
}

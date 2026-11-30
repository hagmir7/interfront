"use client";

import { useEffect, useRef, useState } from "react";
import { Search } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { quoteRequest } from "@/services/quotes";
import { quoteArticleDimensions, quoteMoney } from "@/lib/quotes.mjs";
import { QuoteError, quoteCompactInputClass, quoteCompactPrimaryClass, quoteCompactSecondaryClass } from "./quote-ui";

export default function QuoteArticleDialog({ replacing = false, maxSelection = 100, onSelect, onClose, onCloseAutoFocus }) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [selected, setSelected] = useState([]);
  const [pagination, setPagination] = useState(null);
  const [searchedQuery, setSearchedQuery] = useState("");
  const request = useRef(null);
  const resultsContainer = useRef(null);
  const limit = replacing ? 1 : maxSelection;

  useEffect(() => () => request.current?.abort(), []);

  function toggleArticle(article) {
    setSelected(current => {
      if (replacing) return [article];
      if (current.some(item => String(item.id) === String(article.id))) return current.filter(item => String(item.id) !== String(article.id));
      return current.length >= limit ? current : [...current, article];
    });
  }

  async function search(page = 1, term = query.trim()) {
    if (!term) return;
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    setResults(null);
    setPagination(null);
    setError(null);
    if (resultsContainer.current) resultsContainer.current.scrollTop = 0;
    try {
      const response = await quoteRequest(`articles?${new URLSearchParams({ search: term, per_page: "300", page: String(page) })}`, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setResults(response.data);
        setPagination(response.meta);
        setSearchedQuery(term);
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure);
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="flex max-h-[85svh] flex-col gap-4 overflow-hidden bg-white p-4 sm:max-w-3xl sm:p-5">
        <DialogHeader className="pr-6">
          <DialogTitle className="text-base">{replacing ? "Remplacer l’article" : "Ajouter des articles"}</DialogTitle>
          <DialogDescription className="text-sm">{replacing ? "Sélectionnez l’article de remplacement." : "Cochez les articles à ajouter. Votre sélection est conservée entre les recherches."}</DialogDescription>
        </DialogHeader>

        <div role="search" className="shrink-0 space-y-2">
          <label className="block text-sm font-medium" htmlFor="quote-article-search">Article</label>
          <div className="flex gap-2">
          <input
            id="quote-article-search"
            type="search"
            maxLength={255}
            value={query}
            onChange={event => setQuery(event.target.value)}
            onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); event.stopPropagation(); search(); } }}
            placeholder="Référence ou désignation"
            className={`${quoteCompactInputClass} min-w-0 flex-1`}
          />
          <button type="button" onClick={() => search()} disabled={loading || !query.trim()} className={quoteCompactPrimaryClass}>
            <Search className="size-4" aria-hidden="true" />Rechercher
          </button>
          </div>
        </div>

        <QuoteError error={error} />
        <div ref={resultsContainer} aria-busy={loading} className="min-h-40 min-w-0 overflow-y-auto rounded-lg border border-slate-200">
          {loading ? <p role="status" className="px-4 py-12 text-center text-sm text-slate-500">Recherche en cours…</p> : results?.length ? (
            <ul className="divide-y divide-slate-100">
              {results.map(article => {
                const checked = selected.some(item => String(item.id) === String(article.id));
                const disabled = !replacing && !checked && selected.length >= limit;
                const designation = article.designation || article.name || article.reference;
                return (
                  <li key={article.id}>
                    <label className={`flex w-full items-center gap-3 px-3 py-2.5 ${disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-red-50"} ${checked ? "bg-red-50/70" : ""}`}>
                      <input type={replacing ? "radio" : "checkbox"} name={replacing ? "quote-replacement-article" : undefined} checked={checked} disabled={disabled} onChange={() => toggleArticle(article)} aria-label={`Sélectionner ${article.reference} — ${designation}`} className="size-4 shrink-0 accent-red-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600" />
                      <span className="min-w-0 flex-1">
                        <span className="flex min-w-0 items-baseline gap-2" title={`${article.reference} — ${designation}`}><span className="shrink-0 text-sm font-medium text-slate-500">{article.reference}</span><span className="truncate text-sm font-semibold">{designation}</span></span>
                        <span className="mt-1 flex items-center justify-between gap-3 text-xs text-slate-500 sm:hidden"><span>{quoteArticleDimensions(article)}</span><span>{quoteMoney(article.price)} HT</span></span>
                      </span>
                      <span className="hidden shrink-0 whitespace-nowrap text-sm text-slate-500 sm:block" aria-label={`Hauteur × largeur : ${quoteArticleDimensions(article)}`}>{quoteArticleDimensions(article)}</span>
                      <span className="hidden w-28 shrink-0 text-right text-sm font-medium sm:block">{quoteMoney(article.price)} <span className="text-xs text-slate-500">HT</span></span>
                    </label>
                  </li>
                );
              })}
            </ul>
          ) : <p className="px-4 py-12 text-center text-sm text-slate-500">{results ? "Aucun article trouvé. Essayez une autre référence." : "Recherchez un article pour afficher les résultats."}</p>}
        </div>
        {pagination && <nav aria-label="Pagination des articles" className="flex shrink-0 flex-wrap items-center justify-between gap-2 text-sm">
          <p role="status" className="text-slate-500">{pagination.from != null ? `${pagination.from}–${pagination.to}${pagination.total != null ? ` sur ${pagination.total}` : ""}` : "0 article"} · 300 par page</p>
          <div className="flex items-center gap-2"><button type="button" disabled={loading || pagination.current_page <= 1} onClick={() => search(pagination.current_page - 1, searchedQuery)} className={quoteCompactSecondaryClass}>Précédent</button><span className="whitespace-nowrap text-slate-500">{pagination.current_page} / {pagination.last_page}</span><button type="button" disabled={loading || pagination.current_page >= pagination.last_page} onClick={() => search(pagination.current_page + 1, searchedQuery)} className={quoteCompactSecondaryClass}>Suivant</button></div>
        </nav>}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <p role="status" className="text-sm text-slate-500">{selected.length} sélectionné{selected.length > 1 ? "s" : ""} / {limit}</p>
          <div className="flex gap-2"><button type="button" onClick={onClose} className={quoteCompactSecondaryClass}>Annuler</button><button type="button" disabled={!selected.length || selected.length > limit} onClick={() => onSelect(selected)} className={quoteCompactPrimaryClass}>{replacing ? "Remplacer" : `Ajouter${selected.length ? ` (${selected.length})` : ""}`}</button></div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

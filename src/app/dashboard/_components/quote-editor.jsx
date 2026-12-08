"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { PackagePlus, Plus, Trash2 } from "lucide-react";
import { quoteRequest } from "@/services/quotes";
import { buildQuotePayload, editorLineFromSnapshot, quoteDimensions, quoteMoney, quoteToday } from "@/lib/quotes.mjs";
import QuoteArticleDialog from "./quote-article-dialog";
import { QuoteEditorTotals, QuoteError, quoteCompactInputClass, quoteCompactPrimaryClass, quoteCompactSecondaryClass } from "./quote-ui";

export default function QuoteEditor({ initialQuote = null, readOnly = false }) {
  const router = useRouter();
  const form = useRef(null);
  const errorId = useId();
  const [savedQuote, setSavedQuote] = useState(initialQuote);
  const [date, setDate] = useState(initialQuote?.quote_date?.slice(0, 10) || quoteToday);
  const [validUntil, setValidUntil] = useState(initialQuote?.valid_until?.slice(0, 10) || "");
  const [notes, setNotes] = useState(initialQuote?.notes || "");
  const [lines, setLines] = useState(() => initialQuote ? initialQuote.lines.map((line, index) => ({ ...editorLineFromSnapshot(line), key: `line-${index}` })) : []);
  const nextKey = useRef(initialQuote?.lines?.length || 0);
  const selectionTrigger = useRef(null);
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!error) return;
    const target = form.current?.querySelector('[aria-invalid="true"]') || document.getElementById(errorId);
    target?.focus();
  }, [error, errorId]);

  function fieldErrorProps(key) {
    const messages = error?.errors?.[key];
    return {
      "aria-invalid": Boolean(messages),
      "aria-describedby": messages ? (Array.isArray(messages) ? messages : [messages]).map((_, index) => `${errorId}-${key}-${index}`).join(" ") : undefined,
    };
  }

  function changeLine(key, changes) {
    setLines(current => current.map(line => line.key === key ? { ...line, ...changes } : line));
  }

  function openArticleDialog(event, key = null) {
    if (readOnly) return;
    selectionTrigger.current = event.currentTarget;
    setSelection({ key });
  }

  function selectArticles(articles) {
    if (!articles.length) return;
    setSuccess(null);
    setError(null);
    if (selection?.key) {
      changeLine(selection.key, { article: articles[0], tariffId: "", dimensions: {}, saved: null });
    } else {
      if (lines.length + articles.length > 100) return;
      const additions = articles.map(article => ({ key: `line-${nextKey.current++}`, article, tariffId: "", quantity: "1", dimensions: {} }));
      setLines(current => current.length + additions.length > 100 ? current : [...current, ...additions]);
    }
    setSelection(null);
  }

  async function save(event) {
    event.preventDefault();
    const sending = event.nativeEvent.submitter?.value === "send";
    if (saving || readOnly) return;
    setError(null);
    setSuccess(null);
    setSaving(true);
    try {
      const body = buildQuotePayload({ date, validUntil, notes, lines });
      const response = await quoteRequest(savedQuote ? `quotes/${savedQuote.id}` : "quotes", { method: savedQuote ? "PUT" : "POST", body });
      const updated = response?.data;
      if (!Number.isSafeInteger(Number(updated?.id)) || Number(updated.id) < 1 || !Array.isArray(updated.lines)) throw new Error("La réponse du service des devis est invalide.");
      setSavedQuote(updated);
      setDate(updated.quote_date?.slice(0, 10) || date);
      setValidUntil(updated.valid_until?.slice(0, 10) || "");
      setNotes(updated.notes || "");
      setLines(updated.lines.map((line, index) => ({ ...editorLineFromSnapshot(line), key: lines[index]?.key || `line-${nextKey.current++}` })));
      setSuccess("Devis enregistré. Vous pouvez continuer à le modifier.");
      if (sending) {
        await quoteRequest(`quotes/${updated.id}/status`, { method: "POST", body: { status: "sent" } });
        router.replace(`/dashboard/quotes/${updated.id}`, { scroll: false });
      } else if (!savedQuote) router.replace(`/dashboard/quotes/${updated.id}/edit`, { scroll: false });
    } catch (failure) { setError(failure); }
    finally { setSaving(false); }
  }

  return (
    <>
      <form ref={form} onSubmit={save} onChange={() => { setSuccess(null); setError(null); }} className="space-y-4">
        {/* Keep Enter in a field as a save action, even with the send button above it. */}
        <button type="submit" hidden tabIndex={-1} aria-hidden="true" disabled={readOnly || saving || !lines.length} />
        <QuoteError error={error} id={errorId} />
        {success && <p role="status" className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-800">{success}</p>}
        <fieldset disabled={readOnly || saving} aria-label={readOnly ? "Détail du devis en lecture seule" : "Modifier le devis"} className="min-w-0 space-y-5">
          <div className="flex flex-col gap-4 rounded-lg bg-slate-50 p-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 text-sm font-medium">Notes <span className="font-normal text-slate-500">(facultatif)</span><textarea {...fieldErrorProps("notes")} rows={2} maxLength={10000} value={notes} onChange={event => setNotes(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100" placeholder="Précisions sur votre projet…" /></label>
            <label className="text-sm font-medium sm:w-40">Date du devis<input {...fieldErrorProps("quote_date")} type="date" required value={date} onChange={event => setDate(event.target.value)} className={`${quoteCompactInputClass} mt-1`} /></label>
            <label className="text-sm font-medium sm:w-40">Valable jusqu’au<input {...fieldErrorProps("valid_until")} type="date" min={date} value={validUntil} onChange={event => setValidUntil(event.target.value)} className={`${quoteCompactInputClass} mt-1`} /></label>
          </div>

          <section aria-labelledby="quote-articles-heading" className="min-w-0 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 id="quote-articles-heading" className="text-base font-semibold">Articles du devis <span className="ml-1 text-xs font-normal text-slate-500">{lines.length} / 100</span></h2>
              <div className="flex flex-wrap gap-2">
                <button type="button" disabled={lines.length >= 100} onClick={openArticleDialog} className={quoteCompactPrimaryClass}><Plus className="size-4" aria-hidden="true" />Ajouter un article</button>
                <button type="submit" name="action" value="send" disabled={saving || !lines.length} className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-green-600 px-3 text-sm font-semibold text-white hover:bg-green-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-green-600 disabled:cursor-not-allowed disabled:opacity-50">{saving ? "Enregistrement…" : "Confirmer et envoyer"}</button>
              </div>
            </div>

            {lines.length ? (
              <div className="relative overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[920px] table-fixed text-left text-sm">
                  <caption className="sr-only">Articles du devis. Dimensions en millimètres et prix unitaires hors taxes.</caption>
                  <colgroup><col className="w-[220px]" /><col className="w-40" /><col className="w-20" />{quoteDimensions.map(([key]) => <col key={key} className="w-[76px]" />)}<col className="w-28" /><col className="w-10" /></colgroup>
                  <thead className="bg-slate-50 text-slate-500"><tr><th scope="col" className="px-3 py-2 font-medium">Article</th><th scope="col" className="px-2 py-2 font-medium">Tarif</th><th scope="col" className="px-2 py-2 font-medium">Quantité</th>{quoteDimensions.map(([key, label]) => <th key={key} scope="col" className="px-2 py-2 font-medium">{label}</th>)}<th scope="col" className="px-2 py-2 text-right font-medium">Prix HT</th><th scope="col" className="px-1 py-2"><span className="sr-only">Actions</span></th></tr></thead>
                  <tbody className="divide-y divide-slate-100">
                    {lines.map((line, index) => {
                      const tariffs = (line.article?.tariffs || []).filter(tariff => tariff.reference === line.article.reference);
                      const selectedTariff = tariffs.find(tariff => String(tariff.id) === line.tariffId);
                      const price = line.saved ? line.article.price : selectedTariff?.price ?? line.article?.price;
                      const name = line.article?.designation || line.article?.name || line.article?.reference;
                      return (
                        <tr key={line.key} className="align-middle">
                          <td className="px-3 py-1.5"><button type="button" onClick={event => openArticleDialog(event, line.key)} title={name} {...fieldErrorProps(`lines.${index}.article_id`)} aria-label={`Remplacer l’article ${index + 1} : ${name}`} className="block w-full rounded text-left hover:text-red-700 focus-visible:outline-2 focus-visible:outline-red-600"><span className="block truncate text-sm font-medium">{name}</span><span className="mt-0.5 block truncate text-xs text-slate-500">{line.article?.reference}</span></button></td>
                          <td className="px-2 py-1.5">{line.saved || !tariffs.length ? <span className="block truncate text-sm text-slate-500" title={selectedTariff?.designation || "Prix de l’article"}>{selectedTariff?.designation || selectedTariff?.title || (line.tariffId ? "Tarif enregistré" : "Prix article")}</span> : <select {...fieldErrorProps(`lines.${index}.tariff_id`)} value={line.tariffId} onChange={event => changeLine(line.key, { tariffId: event.target.value })} aria-label={`Tarif de l’article ${index + 1}`} className={quoteCompactInputClass}><option value="">Prix article</option>{tariffs.map(tariff => <option key={tariff.id} value={tariff.id}>{tariff.designation || tariff.title || tariff.reference} — {quoteMoney(tariff.price)}</option>)}</select>}</td>
                          <td className="px-2 py-1.5"><input type="number" inputMode="decimal" min="0.001" max="999999999.999" step="0.001" required value={line.quantity} onChange={event => changeLine(line.key, { quantity: event.target.value })} aria-label={`Quantité de l’article ${index + 1}`} {...fieldErrorProps(`lines.${index}.quantity`)} className={quoteCompactInputClass} /></td>
                          {quoteDimensions.map(([key, label]) => <td key={key} className="px-2 py-1.5"><input type="number" inputMode="decimal" min="0" max="99999999.99" step="0.01" value={Object.hasOwn(line.dimensions, key) ? line.dimensions[key] : line.article?.[key] ?? ""} onChange={event => changeLine(line.key, { dimensions: { ...line.dimensions, [key]: event.target.value } })} aria-label={`${label} en mm de l’article ${index + 1}`} {...fieldErrorProps(`lines.${index}.${key}`)} className={quoteCompactInputClass} /></td>)}
                          <td className="whitespace-nowrap px-2 py-1.5 text-right text-sm font-medium" title={line.saved ? "Prix unitaire enregistré" : "Prix unitaire indicatif"}>{quoteMoney(price)}</td>
                          <td className="px-1 py-1.5"><button type="button" onClick={() => { setLines(current => current.filter(item => item.key !== line.key)); setSuccess(null); setError(null); }} className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 focus-visible:outline-2 focus-visible:outline-red-600" aria-label={`Supprimer l’article ${index + 1}`}><Trash2 className="size-4" aria-hidden="true" /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : <div className="rounded-lg border border-dashed border-slate-200 px-4 py-8 text-center"><PackagePlus className="mx-auto mb-2 size-6 text-slate-300" aria-hidden="true" /><p className="text-sm text-slate-500">Ajoutez votre premier article pour commencer le devis.</p></div>}
            <p className="text-xs leading-relaxed text-slate-500">{readOnly ? "Dimensions en mm. Devis en lecture seule." : "Dimensions en mm. Effacez une dimension pour la laisser vide. Cliquez sur un article pour le remplacer au prix actuel."}</p>
            <QuoteEditorTotals lines={lines} savedQuote={savedQuote} />
          </section>
          {!readOnly && <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4"><Link href={savedQuote ? `/dashboard/quotes/${savedQuote.id}` : "/dashboard/quotes"} className={quoteCompactSecondaryClass}>Annuler</Link><button type="submit" disabled={saving || !lines.length} className={quoteCompactPrimaryClass}>{saving ? "Enregistrement…" : savedQuote ? "Enregistrer les modifications" : "Enregistrer le devis"}</button></div>}
        </fieldset>
      </form>
      {!readOnly && selection && <QuoteArticleDialog replacing={selection.key != null} maxSelection={100 - lines.length} onSelect={selectArticles} onClose={() => setSelection(null)} onCloseAutoFocus={event => { event.preventDefault(); selectionTrigger.current?.focus(); }} />}
    </>
  );
}

import { quoteDimensions, quoteEditorTotals, quoteMoney, quoteStatuses } from "@/lib/quotes.mjs";

export const quoteInputClass = "mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500 aria-invalid:ring-red-100 disabled:bg-slate-50";
export const quoteButtonClass = "inline-flex items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-50";
export const quoteSecondaryClass = "inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50";

export const quoteCompactInputClass = "h-8 w-full rounded-lg border border-slate-300 bg-white px-2 text-sm text-slate-900 focus:border-red-500 focus:outline-none focus:ring-2 focus:ring-red-100 aria-invalid:border-red-500 aria-invalid:ring-red-100 disabled:bg-slate-50";
export const quoteCompactPrimaryClass = "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:cursor-not-allowed disabled:opacity-50";
export const quoteCompactSecondaryClass = "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600 disabled:opacity-50";

export function QuoteStatus({ status }) {
  const info = quoteStatuses[status] || { label: "Statut indisponible", className: "bg-slate-100 text-slate-700" };
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-medium ${info.className}`}>{info.label}</span>;
}

export function QuoteError({ error, id }) {
  if (!error) return null;
  const fields = { quantity: "Quantité", article_id: "Article", tariff_id: "Tarif", quote_date: "Date", valid_until: "Validité", notes: "Notes", lines: "Articles", ...Object.fromEntries(quoteDimensions) };
  return (
    <div id={id} tabIndex={id ? -1 : undefined} role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 focus:outline-none focus:ring-2 focus:ring-red-200">
      <p className="font-medium">{error.message}</p>
      {!!Object.keys(error.errors || {}).length && <ul className="mt-2 list-disc space-y-1 pl-5">{Object.entries(error.errors).flatMap(([key, messages]) => (Array.isArray(messages) ? messages : [messages]).map((message, index) => <li id={id ? `${id}-${key}-${index}` : undefined} key={`${key}-${index}`}>{key.startsWith("lines.") ? `Article ${Number(key.split(".")[1]) + 1} — ` : ""}{fields[key.split(".").at(-1)] || "Information"} : {String(message)}</li>))}</ul>}
    </div>
  );
}

export function QuoteTotals({ quote, compact = false }) {
  return (
    <dl className={`ml-auto w-full max-w-sm bg-slate-50 border text-sm ${compact ? "space-y-2 rounded-lg p-3" : "space-y-3 rounded-xl p-5"}`}>
      <div className="flex justify-between gap-4"><dt className="text-slate-500">Total HT</dt><dd className="font-medium">{quoteMoney(quote.total_excl_tax)}</dd></div>
      <div className="flex justify-between gap-4"><dt className="text-slate-500">TVA</dt><dd className="font-medium">{quoteMoney(quote.total_tax)}</dd></div>
      <div className="flex justify-between gap-4 border-t border-slate-200 pt-3 text-base font-semibold"><dt>Total TTC</dt><dd>{quoteMoney(quote.total_incl_tax)}</dd></div>
    </dl>
  );
}

export function QuoteEditorTotals({ lines, savedQuote }) {
  const { quote, estimated, missing, defaultRates } = quoteEditorTotals(lines, savedQuote);
  return (
    <section aria-label="Totaux du devis" className="ml-auto w-full max-w-sm space-y-1">
      <QuoteTotals quote={quote} compact />
      {missing ? <p className="text-xs text-slate-500">Complétez les articles et les quantités pour calculer les totaux.</p> : defaultRates ? <p className="text-xs leading-relaxed text-slate-500">Les remises des nouveaux articles seront appliquées à l’enregistrement.</p> : null}
    </section>
  );
}

export const quoteStatuses = {
  draft: { label: "Brouillon", className: "bg-slate-100 text-slate-700" },
  sent: { label: "Envoyé", className: "bg-blue-50 text-blue-700" },
  accepted: { label: "Accepté", className: "bg-green-50 text-green-700" },
  rejected: { label: "Refusé", className: "bg-red-50 text-red-700" },
  expired: { label: "Expiré", className: "bg-amber-50 text-amber-800" },
};

export const quoteDimensions = [
  ["height", "Hauteur"], ["width", "Largeur"], ["depth", "Profondeur"], ["thickness", "Épaisseur"],
];

export function quoteToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Africa/Casablanca" }).format(new Date());
}

export function quoteMoney(value) {
  if (value == null || value === "" || !Number.isFinite(Number(value))) return "—";
  return new Intl.NumberFormat("fr-MA", { style: "currency", currency: "MAD" }).format(Number(value));
}

export function quoteArticleDimensions(article) {
  const format = value => value == null || value === "" || !Number.isFinite(Number(value))
    ? "—"
    : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 }).format(Number(value));
  return `${format(article.height)} × ${format(article.width)} mm`;
}

export function quoteDate(value) {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("fr-FR", { timeZone: "Africa/Casablanca" });
}

export class QuoteValidationError extends Error {
  constructor(message, errors = {}) {
    super(message);
    this.errors = errors;
  }
}

function decimal(value, places, maximum, minimum = 0) {
  const text = String(value ?? "").trim().replace(/^\./, "0.");
  return new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`).test(text) && Number(text) >= minimum && Number(text) <= maximum;
}

function validDate(value) {
  const date = new Date(`${value}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function editorLineFromSnapshot(line) {
  return {
    article: { id: line.article_id, reference: line.reference, designation: line.designation, price: line.unit_price,
      tariffs: line.tariff_id == null ? [] : [{ id: line.tariff_id, reference: line.tariff_reference, designation: line.tariff_designation, price: line.unit_price }] },
    tariffId: line.tariff_id == null ? "" : String(line.tariff_id),
    quantity: String(line.quantity),
    dimensions: Object.fromEntries(quoteDimensions.map(([key]) => [key, line[key] ?? ""])),
    saved: { id: line.id, article_id: line.article_id, tariff_id: line.tariff_id ?? null, discount_percent: line.discount_percent, tax_rate: line.tax_rate },
  };
}

function scaledDecimal(value, places) {
  if (value == null || value === "") return null;
  const text = String(value).trim().replace(/^\./, "0.");
  if (!new RegExp(`^\\d+(?:\\.\\d{1,${places}})?$`).test(text)) return null;
  const [whole, fraction = ""] = text.split(".");
  return BigInt(whole) * 10n ** BigInt(places) + BigInt(fraction.padEnd(places, "0"));
}

function moneyFromCents(value) {
  return `${value / 100n}.${String(value % 100n).padStart(2, "0")}`;
}

export function quoteEditorTotals(lines, savedQuote = null) {
  const unchanged = savedQuote && lines.length === savedQuote.lines?.length && lines.every((line, index) => {
    const saved = savedQuote.lines[index];
    const quantity = scaledDecimal(line.quantity, 3);
    return line.saved && Number(line.saved.id) === Number(saved.id)
      && Number(line.article?.id) === Number(saved.article_id)
      && (line.tariffId === "" || line.tariffId == null ? null : Number(line.tariffId)) === (saved.tariff_id == null ? null : Number(saved.tariff_id))
      && quantity != null && quantity === scaledDecimal(saved.quantity, 3);
  });
  if (unchanged) return { quote: savedQuote, estimated: false, missing: false, defaultRates: false };

  let total = 0n;
  let tax = 0n;
  let defaultRates = false;
  for (const line of lines) {
    const tariff = line.article?.tariffs?.find(item => String(item.id) === String(line.tariffId));
    const price = scaledDecimal(line.saved ? line.article?.price : tariff?.price ?? line.article?.price, 2);
    const quantity = scaledDecimal(line.quantity, 3);
    const discount = scaledDecimal(line.saved ? line.saved.discount_percent : "0", 2);
    const rate = scaledDecimal(line.saved ? line.saved.tax_rate : "20", 2);
    if (price == null || quantity == null || quantity <= 0n || discount == null || discount > 10000n || rate == null || rate > 10000n) {
      return { quote: { total_excl_tax: null, total_tax: null, total_incl_tax: null }, estimated: true, missing: true, defaultRates };
    }
    // Decimal arithmetic and half-up rounding match the documented line formula.
    const amount = (quantity * price * (10000n - discount) + 5000000n) / 10000000n;
    const lineTax = (amount * rate + 5000n) / 10000n;
    total += amount;
    tax += lineTax;
    if (!line.saved) defaultRates = true;
  }
  return {
    quote: { total_excl_tax: moneyFromCents(total), total_tax: moneyFromCents(tax), total_incl_tax: moneyFromCents(total + tax) },
    estimated: lines.length > 0, missing: false, defaultRates,
  };
}

export function buildQuotePayload({ date, validUntil, notes, lines }) {
  const errors = {};
  if (!validDate(date)) errors.quote_date = ["Choisissez une date valide."];
  if (validUntil && (!validDate(validUntil) || validUntil < date)) errors.valid_until = ["La validité doit être postérieure ou égale à la date du devis."];
  if (String(notes ?? "").length > 10000) errors.notes = ["Les notes sont limitées à 10 000 caractères."];
  if (!Array.isArray(lines) || lines.length < 1 || lines.length > 100) errors.lines = ["Ajoutez entre 1 et 100 articles."];
  const payloadLines = (Array.isArray(lines) ? lines : []).map((line, index) => {
    if (!Number.isSafeInteger(Number(line.article?.id)) || Number(line.article?.id) < 1) errors[`lines.${index}.article_id`] = ["Sélectionnez un article."];
    if (!decimal(line.quantity, 3, 999999999.999, 0.001)) errors[`lines.${index}.quantity`] = ["La quantité doit être positive, avec au maximum 3 décimales."];
    const tariffId = line.tariffId === "" || line.tariffId == null ? null : Number(line.tariffId);
    if (tariffId != null && !line.article?.tariffs?.some(tariff => Number(tariff.id) === tariffId && tariff.reference === line.article.reference)) errors[`lines.${index}.tariff_id`] = ["Choisissez un tarif correspondant à cet article."];
    const result = { article_id: Number(line.article?.id), tariff_id: tariffId, quantity: String(line.quantity) };
    for (const [key, label] of quoteDimensions) {
      if (!Object.hasOwn(line.dimensions || {}, key)) continue;
      const value = line.dimensions[key];
      if (value !== "" && value != null && !decimal(value, 2, 99999999.99)) errors[`lines.${index}.${key}`] = [`${label} : indiquez une valeur positive ou nulle avec au maximum 2 décimales.`];
      result[key] = value === "" || value == null ? null : String(value);
    }
    if (line.saved && Number(line.saved.article_id) === result.article_id && (line.saved.tariff_id == null ? null : Number(line.saved.tariff_id)) === tariffId) {
      result.id = line.saved.id;
      result.discount_percent = line.saved.discount_percent;
      result.tax_rate = line.saved.tax_rate;
    }
    return result;
  });
  if (Object.keys(errors).length) throw new QuoteValidationError("Vérifiez les informations du devis.", errors);
  return { quote_date: date, valid_until: validUntil || null, notes: notes?.trim() || null, lines: payloadLines };
}

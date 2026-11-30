// Server-side gateway. Never import this module into a client component.
import { buildQuotePayload, quoteDimensions, quoteStatuses, quoteToday, QuoteValidationError } from "./quotes.mjs";

export class QuoteApiError extends Error {
  constructor(status, message, errors = {}) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}

export function isSameOriginQuoteRequest(origin, requestUrl, host) {
  try {
    const source = new URL(origin);
    const target = new URL(requestUrl);
    // Next.js can canonicalize the URL hostname; Host retains the browser target.
    return source.origin === origin && source.protocol === target.protocol && source.host === (host || target.host);
  } catch { return false; }
}

function positiveId(value) {
  return /^\d+$/.test(String(value)) && Number.isSafeInteger(Number(value)) && Number(value) > 0;
}

function pick(value, keys) {
  return Object.fromEntries(keys.filter(key => Object.hasOwn(value, key)).map(key => [key, value[key]]));
}

const quoteFields = ["id", "quote_number", "client_id", "quote_date", "valid_until", "status", "total_excl_tax", "total_tax", "total_incl_tax", "notes", "created_at", "updated_at"];
const lineFields = ["id", "line_number", "article_id", "tariff_id", "reference", "designation", "tariff_reference", "tariff_designation", "quantity", "unit_price", "discount_percent", "tax_rate", "line_total", ...quoteDimensions.map(([key]) => key)];

export function sanitizeQuoteInput(body, userId, existing = null) {
  if (!body || typeof body !== "object" || Array.isArray(body) || !Array.isArray(body.lines) || body.lines.length < 1 || body.lines.length > 100) throw new QuoteApiError(422, "Ajoutez entre 1 et 100 articles.", { lines: ["Le devis doit contenir entre 1 et 100 articles."] });
  if (body.notes != null && typeof body.notes !== "string") throw new QuoteApiError(422, "Les notes doivent être du texte.");
  if (Object.hasOwn(body, "quote_date") && typeof body.quote_date !== "string") throw new QuoteApiError(422, "Choisissez une date valide.");
  if (body.valid_until != null && typeof body.valid_until !== "string") throw new QuoteApiError(422, "Choisissez une date de validité valide.");
  const lines = body.lines.map((line, index) => {
    if (!line || typeof line !== "object" || !positiveId(line.article_id) || (line.tariff_id != null && !positiveId(line.tariff_id))) throw new QuoteApiError(422, "Sélectionnez un article et un tarif valides.", { [`lines.${index}.article_id`]: ["Article ou tarif invalide."] });
    const tariffId = line.tariff_id == null ? null : Number(line.tariff_id);
    let saved;
    if (line.id != null) {
      const original = positiveId(line.id) && existing?.lines?.find(item => Number(item.id) === Number(line.id));
      if (!original || Number(original.article_id) !== Number(line.article_id) || (original.tariff_id == null ? null : Number(original.tariff_id)) !== tariffId) throw new QuoteApiError(422, "Cette ligne ne correspond pas au devis.", { [`lines.${index}.id`]: ["Resélectionnez l’article pour remplacer cette ligne."] });
      saved = pick(original, ["id", "article_id", "tariff_id", "discount_percent", "tax_rate"]);
    }
    return {
      article: { id: line.article_id, reference: "", tariffs: tariffId == null ? [] : [{ id: tariffId, reference: "" }] },
      tariffId: tariffId ?? "", quantity: line.quantity, dimensions: pick(line, quoteDimensions.map(([key]) => key)), saved,
    };
  });
  try {
    const payload = buildQuotePayload({
      date: body.quote_date ?? existing?.quote_date?.slice(0, 10) ?? quoteToday(),
      validUntil: Object.hasOwn(body, "valid_until") ? body.valid_until : existing?.valid_until?.slice(0, 10),
      notes: Object.hasOwn(body, "notes") ? body.notes : existing?.notes, lines,
    });
    return { ...payload, client_id: Number(userId) };
  } catch (error) {
    if (error instanceof QuoteValidationError) throw new QuoteApiError(422, error.message, error.errors);
    throw error;
  }
}

export function createQuoteGateway({ userId, requestApi }) {
  async function request(method, path, query, body) {
    if (!positiveId(userId)) throw new QuoteApiError(401, "Reconnectez-vous pour accéder à vos devis.");
    try {
      return await requestApi(`v1/${path}${query ? `?${query}` : ""}`, {
        method, cache: "no-store", redirect: "error", credentials: "omit", signal: AbortSignal.timeout(15000),
        headers: { Accept: "application/json", ...(body ? { "Content-Type": "application/json" } : {}) },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    } catch (error) {
      const messages = { 401: "Reconnectez-vous pour accéder à vos devis.", 403: "Ce service n’est pas encore accessible à votre compte.", 404: "Ce devis ou cet article est introuvable.", 409: "Le devis a changé. Rechargez-le avant de réessayer.", 422: "Vérifiez les informations du devis.", 429: "Trop de demandes. Patientez avant de réessayer." };
      throw new QuoteApiError(messages[error.status] ? error.status : 502, messages[error.status] || "Le service des devis ne répond pas. Veuillez réessayer.", error.status === 422 && error.errors && typeof error.errors === "object" ? error.errors : {});
    }
  }

  function ownQuote(quote) {
    if (!quote || !positiveId(quote.id) || Number(quote.client_id) !== Number(userId) || (quote.client?.id != null && Number(quote.client.id) !== Number(userId))) throw new QuoteApiError(404, "Ce devis est introuvable.");
    return quote;
  }

  function quoteResource(quote, requireLines = false) {
    ownQuote(quote);
    if (requireLines && !Array.isArray(quote.lines)) throw new QuoteApiError(502, "Le détail du devis est incomplet. Veuillez réessayer.");
    const result = pick(quote, quoteFields);
    if (Array.isArray(quote.lines)) result.lines = quote.lines.map(line => pick(line, lineFields));
    return result;
  }

  function articleResource(article) {
    if (!article || !positiveId(article.id)) throw new QuoteApiError(502, "La réponse du catalogue est invalide.");
    return { ...pick(article, ["id", "reference", "designation", "name", "price", ...quoteDimensions.map(([key]) => key)]),
      tariffs: (Array.isArray(article.tariffs) ? article.tariffs : []).filter(tariff => tariff.reference === article.reference).map(tariff => pick(tariff, ["id", "reference", "title", "designation", "price"])) };
  }

  async function searchArticles(search, page) {
    const perPage = 300;
    const start = (page - 1) * perPage;
    if (!Number.isSafeInteger(start)) throw new QuoteApiError(422, "La page demandée est invalide.");
    // Assemble a 300-item UI page without requiring the backend to accept more
    // than 100 items per request. Honor a smaller backend page size if returned.
    async function load(upstreamPage) {
      const response = await request("GET", "articles", new URLSearchParams({ search, per_page: "100", page: String(upstreamPage) }));
      if (!Array.isArray(response.data)) throw new QuoteApiError(502, "La réponse du catalogue est invalide.");
      return response;
    }
    let upstreamPage = Math.floor(start / 100) + 1;
    let response = await load(upstreamPage);
    const upstreamSize = Number(response.meta?.per_page) || 100;
    if (!Number.isSafeInteger(upstreamSize) || upstreamSize < 1 || upstreamSize > 300) throw new QuoteApiError(502, "La pagination du catalogue est invalide.");
    const firstPage = Math.floor(start / upstreamSize) + 1;
    if (firstPage !== upstreamPage) { upstreamPage = firstPage; response = await load(upstreamPage); }
    const offset = start % upstreamSize;
    const rawTotal = response.meta?.total;
    const total = rawTotal != null && Number.isSafeInteger(Number(rawTotal)) && Number(rawTotal) >= 0 ? Number(rawTotal) : null;
    function hasNext(batch, batchPage) {
      if (total != null) return batchPage * upstreamSize < total;
      if (positiveId(batch.meta?.last_page)) return batchPage < Number(batch.meta.last_page);
      if (batch.links && Object.hasOwn(batch.links, "next")) return Boolean(batch.links.next);
      return batch.data.length === upstreamSize;
    }
    let more = hasNext(response, upstreamPage);
    const combined = [...response.data];
    while (combined.length < offset + perPage && more && response.data.length) {
      response = await load(++upstreamPage);
      combined.push(...response.data);
      more = hasNext(response, upstreamPage);
    }
    const data = combined.slice(offset, offset + perPage).map(articleResource);
    return {
      data,
      meta: { current_page: page, per_page: perPage,
        last_page: total != null ? Math.max(1, Math.ceil(total / perPage)) : more ? page + 1 : page,
        total, from: data.length ? start + 1 : null, to: data.length ? start + data.length : null },
    };
  }

  return {
    async handle({ method, path, query = new URLSearchParams(), body }) {
      if (!/^(quotes|articles)(\/\d+)?(\/(duplicate|status))?$/.test(path)) throw new QuoteApiError(404, "Ressource introuvable.");
      const parts = path.split("/");
      const [resource, id, action] = parts;
      if (id != null && !positiveId(id)) throw new QuoteApiError(404, "Ressource introuvable.");
      if (action === "status" && (resource !== "quotes" || method !== "POST" || body?.status !== "sent")) throw new QuoteApiError(404, "Ressource introuvable.");
      if (resource === "articles") {
        if (method !== "GET" || action) throw new QuoteApiError(405, "Opération non disponible.");
        if (id) return { status: 200, body: { data: articleResource((await request("GET", `articles/${id}`)).data) } };
        const search = (query.get("search") || "").trim().slice(0, 255);
        const page = query.get("page") || "1";
        if (!positiveId(page)) throw new QuoteApiError(422, "La page demandée est invalide.");
        if (!search) return { status: 200, body: { data: [], meta: { current_page: 1, last_page: 1, per_page: 300, total: 0, from: null, to: null } } };
        return { status: 200, body: await searchArticles(search, Number(page)) };
      }
      if (method === "GET" && !id) {
        const parameters = new URLSearchParams({ client_id: String(userId), per_page: "15" });
        const page = query.get("page") || "1";
        if (!positiveId(page)) throw new QuoteApiError(422, "La page demandée est invalide.");
        parameters.set("page", page);
        const status = query.get("status");
        if (status && !Object.hasOwn(quoteStatuses, status)) throw new QuoteApiError(422, "Le statut demandé est invalide.");
        if (status) parameters.set("status", status);
        if (query.get("search")) parameters.set("search", query.get("search").slice(0, 255));
        const result = await request("GET", "quotes", parameters);
        if (!Array.isArray(result.data)) throw new QuoteApiError(502, "La réponse du service des devis est invalide.");
        return { status: 200, body: { data: result.data.map(item => quoteResource(item)), meta: pick(result.meta || {}, ["current_page", "last_page", "per_page", "total"]) } };
      }
      if (method === "POST" && !id) {
        const payload = sanitizeQuoteInput(body, userId);
        return { status: 201, body: { data: quoteResource((await request("POST", "quotes", null, payload)).data, true) } };
      }
      if (id) {
        const quote = ownQuote((await request("GET", `quotes/${id}`)).data);
        if (method === "GET" && !action) return { status: 200, body: { data: quoteResource(quote, true) } };
        if (method === "POST" && action === "status") {
          if (quote.status !== "draft") throw new QuoteApiError(422, "Seul un brouillon peut être marqué comme envoyé.");
          if (!Array.isArray(quote.lines) || !quote.lines.length) throw new QuoteApiError(422, "Ajoutez au moins un article avant d’envoyer le devis.");
          return { status: 200, body: { data: quoteResource((await request("POST", `quotes/${id}/status`, null, { status: "sent" })).data, true) } };
        }
        if (method === "PUT" && !action) {
          if (quote.status !== "draft") throw new QuoteApiError(403, "Seuls les brouillons peuvent être modifiés.");
          const payload = sanitizeQuoteInput(body, userId, quote);
          return { status: 200, body: { data: quoteResource((await request("PUT", `quotes/${id}`, null, payload)).data, true) } };
        }
        if (method === "POST" && action === "duplicate") return { status: 201, body: { data: quoteResource((await request("POST", `quotes/${id}/duplicate`)).data, true) } };
      }
      throw new QuoteApiError(405, "Opération non disponible.");
    },
  };
}

import { cookies } from "next/headers";
import { getServerUser } from "@/services/auth.server";
import { apiServer } from "@/lib/api-server";
import { createQuoteGateway, isSameOriginQuoteRequest, QuoteApiError } from "@/lib/quotes-server.mjs";

export const dynamic = "force-dynamic";

async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return undefined;
  const chunks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > 262144) { await reader.cancel(); throw new QuoteApiError(413, "Le devis contient trop de données."); }
    chunks.push(Buffer.from(value));
  }
  if (!size) return undefined;
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new QuoteApiError(400, "Le contenu du devis est invalide."); }
}

async function handle(request, context) {
  try {
    if (request.method !== "GET" && !isSameOriginQuoteRequest(request.headers.get("origin"), request.url, request.headers.get("host"))) throw new QuoteApiError(403, "Cette demande n’est pas autorisée.");
    const token = (await cookies()).get("access_token")?.value;
    if (!token) throw new QuoteApiError(401, "Reconnectez-vous pour accéder à vos devis.");
    const user = await getServerUser();
    if (!user) throw new QuoteApiError(401, "Reconnectez-vous pour accéder à vos devis.");
    const { path } = await context.params;
    const gateway = createQuoteGateway({ userId: user.id, requestApi: apiServer });
    const result = await gateway.handle({ method: request.method, path: path.join("/"), query: new URL(request.url).searchParams,
      body: request.method === "GET" ? undefined : await readBody(request) });
    return Response.json(result.body, { status: result.status, headers: { "Cache-Control": "private, no-store" } });
  } catch (error) {
    const known = error instanceof QuoteApiError;
    return Response.json({ message: known ? error.message : "Le service des devis est momentanément indisponible.", errors: known ? error.errors : {} }, { status: known ? error.status : 500, headers: { "Cache-Control": "private, no-store" } });
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;

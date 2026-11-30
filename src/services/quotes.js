import { api } from "@/lib/api";

export async function quoteRequest(path, { method = "GET", body, signal } = {}) {
  try {
    // Use the shared browser client. The same-origin route enforces ownership;
    // its server requests use apiServer's existing backend URL and session.
    const response = await api.request({
      url: `/api/client-quotes/${path}`, baseURL: "", method, signal, data: body,
      headers: { "X-API-KEY": undefined },
    });
    return response.status === 204 ? null : response.data;
  } catch (failure) {
    if (failure.code === "ERR_CANCELED") throw failure;
    const error = new Error(failure.response?.data?.message || "Le service des devis est momentanément indisponible.");
    error.status = failure.response?.status;
    error.errors = failure.response?.data?.errors || {};
    throw error;
  }
}

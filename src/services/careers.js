import { api } from "@/lib/api";

export function sendCareerApplication(apiOrigin, body, { signal } = {}) {
  const base = apiOrigin?.trim().replace(/\/+$/, "");
  return api.post("careers/applications", body, {
    ...(base ? { baseURL: base.endsWith("/api") ? `${base}/` : `${base}/api/` } : {}),
    signal,
    withCredentials: false,
    headers: {
      Accept: "application/json",
      // Let the browser generate the multipart boundary for FormData.
      "Content-Type": false,
      "X-API-KEY": false,
      Authorization: false,
    },
    // Keep Laravel validation/throttle responses available to the form.
    validateStatus: () => true,
  });
}

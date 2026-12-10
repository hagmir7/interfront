const CATALOGUE_URL = "https://app.intercocina.com/storage/catalogue/Catalogue-INTERCOCINA-2026-2027-v1.pdf";

export async function GET() {
  try {
    const response = await fetch(CATALOGUE_URL, {
      signal: AbortSignal.timeout(120000),
      cache: "no-store",
    });

    if (!response.ok || !response.headers.get("content-type")?.includes("application/pdf")) {
      throw new Error("Catalogue unavailable");
    }

    return new Response(response.body, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="Catalogue-INTERCOCINA-2026-2027-v1.pdf"',
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return Response.json({ message: "Le catalogue est momentanément indisponible." }, { status: 502 });
  }
}

import { notFound } from "next/navigation";
import QuoteDetail from "../../_components/quote-detail";
import ClientSection from "../../_components/client-section";
import { requireDashboardUser } from "../../_lib/session";

export const metadata = { title: "Mon devis | Espace client" };

export default async function QuotePage({ params }) {
  const user = await requireDashboardUser();
  const { id } = await params;
  if (!/^\d+$/.test(id) || !Number.isSafeInteger(Number(id)) || Number(id) < 1) notFound();
  const name = user.full_name || [user.first_name, user.last_name].filter(Boolean).join(" ") || user.name || "Mon compte";
  return (
    <ClientSection title="Mon devis" description="Consultez le détail et les montants enregistrés de votre devis.">
      <QuoteDetail key={id} id={id} clientName={name} />
    </ClientSection>
  );
}

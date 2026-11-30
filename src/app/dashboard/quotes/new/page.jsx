import QuoteEditor from "../../_components/quote-editor";
import ClientSection from "../../_components/client-section";
import { requireDashboardUser } from "../../_lib/session";

export const metadata = { title: "Nouveau devis | Espace client" };

export default async function NewQuotePage() {
  const user = await requireDashboardUser();
  const name = user.full_name || [user.first_name, user.last_name].filter(Boolean).join(" ") || user.name || "Mon compte";
  return (
    <ClientSection title="Nouveau devis" description="Choisissez vos articles et précisez les quantités et dimensions de votre projet.">
      <QuoteEditor clientName={name} />
    </ClientSection>
  );
}

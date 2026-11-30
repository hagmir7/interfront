import QuotesList from "../_components/quotes-list";
import ClientSection from "../_components/client-section";
import { requireDashboardUser } from "../_lib/session";

export const metadata = { title: "Mes devis | Espace client" };

export default async function QuotesPage() {
  await requireDashboardUser();
  return (
    <ClientSection title="Mes devis" description="Créez vos devis et retrouvez les articles et les montants de vos projets.">
      <QuotesList />
    </ClientSection>
  );
}

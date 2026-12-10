import Image from "next/image";
import CatalogueDownload from "./catalogue-download";

export const metadata = {
  title: "Catalogue 2026–2027 | Intercocina",
  description: "Téléchargez le catalogue Intercocina 2026–2027 et trouvez l’inspiration pour votre prochain aménagement.",
  alternates: { canonical: "/catalogue" },
};

export default function CataloguePage() {
  return (
    <div className="bg-[#f7f5f2] text-neutral-900">
      <section className="mx-auto grid max-w-6xl items-center gap-10 px-6 py-10 sm:px-10 sm:py-16 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.2em] text-red-600">Le catalogue Intercocina</p>
          <h1 className="text-4xl font-semibold leading-tight tracking-tight sm:text-5xl lg:text-6xl">Votre prochain projet commence ici.</h1>
          <p className="mt-6 max-w-lg text-lg leading-relaxed text-neutral-600">Découvrez notre univers et faites le plein d’inspiration pour aménager un intérieur qui vous ressemble.</p>
          <div className="mb-8 mt-6 flex items-center gap-3 text-sm font-medium">
            <span className="rounded-full border border-neutral-300 px-4 py-2">Édition 2026–2027</span>
            <span className="text-neutral-500">Catalogue PDF gratuit</span>
          </div>
          <CatalogueDownload />
        </div>

        <div className="relative overflow-hidden rounded-2xl bg-neutral-200 shadow-xl">
          <Image src="/imgs/cuisin-image.jpg" alt="Une cuisine Intercocina pour inspirer votre aménagement" width={900} height={1100} sizes="(min-width: 1024px) 50vw, 100vw" className="aspect-[4/3] w-full object-cover lg:aspect-[4/5]" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-7 text-white sm:p-10">
            <p className="text-sm uppercase tracking-[0.2em]">Inspiration & aménagement</p>
            <p className="mt-2 text-3xl font-semibold">Collection 2026–2027</p>
          </div>
        </div>
      </section>
    </div>
  );
}

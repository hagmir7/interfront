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
      <section className="mx-auto grid max-w-6xl items-center gap-7 px-4 py-8 sm:gap-10 sm:px-10 sm:py-16 lg:grid-cols-2 lg:gap-16">
        <div className="min-w-0 text-center sm:text-left">
          <p className="mb-4 text-xs font-semibold uppercase tracking-[0.15em] text-red-600 sm:mb-5 sm:text-sm sm:tracking-[0.2em]">Le catalogue Intercocina</p>
          <h1 className="mx-auto max-w-[18ch] text-[2rem] font-semibold leading-[1.15] tracking-tight text-balance sm:mx-0 sm:max-w-none sm:text-5xl lg:text-6xl">Votre prochain projet commence ici.</h1>
          <p className="mx-auto mt-4 max-w-lg text-base leading-relaxed text-pretty text-neutral-600 sm:mx-0 sm:mt-6 sm:text-lg">Découvrez notre univers et faites le plein d’inspiration pour aménager un intérieur qui vous ressemble.</p>
          <div className="mb-6 mt-5 flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-xs font-medium sm:mb-8 sm:mt-6 sm:justify-start sm:text-sm">
            <span className="shrink-0 rounded-full border border-neutral-300 px-3 py-2 sm:px-4">Édition 2026–2027</span>
            <span className="text-neutral-500">Catalogue PDF gratuit</span>
          </div>
          <CatalogueDownload />
        </div>

        <div className="relative min-w-0 overflow-hidden rounded-xl bg-neutral-200 shadow-lg sm:rounded-2xl sm:shadow-xl">
          <Image src="/imgs/cuisin-image.jpg" alt="Une cuisine Intercocina pour inspirer votre aménagement" width={900} height={1100} sizes="(min-width: 1152px) 504px, (min-width: 1024px) calc((100vw - 144px) / 2), (min-width: 640px) calc(100vw - 80px), calc(100vw - 32px)" className="aspect-[8/5] w-full object-cover sm:aspect-[4/3] lg:aspect-[4/5]" priority />
          <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 text-white sm:p-10">
            <p className="text-[10px] uppercase tracking-[0.15em] sm:text-sm sm:tracking-[0.2em]">Inspiration & aménagement</p>
            <p className="mt-2 text-xl font-semibold sm:text-3xl">Collection 2026–2027</p>
          </div>
        </div>
      </section>
    </div>
  );
}

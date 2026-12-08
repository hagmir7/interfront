'use client'
import React, { useEffect, useRef, useState } from "react";
import CLink from "./CLink";
import { Mail, ShoppingCart } from "lucide-react";
import Image from "next/image";

const VIMEO_ID = "1193628406";

const SectionVideo = () => {
  const heroRef = useRef(null);
  const videoWrapRef = useRef(null);
  const [videoReady, setVideoReady] = useState(false);
  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);

  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    const items = el.querySelectorAll('[data-animate]');
    items.forEach((item, i) => {
      setTimeout(() => item.classList.add('anim-in'), 50 + i * 80);
    });
  }, []);

  // Only load the Vimeo player once the hero is near the viewport
  useEffect(() => {
    const node = videoWrapRef.current;
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setShouldLoadVideo(true);
          observer.disconnect();
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      <style>{`
        [data-animate] {
          opacity: 0;
          transform: translateY(24px);
          transition: opacity 0.4s ease, transform 0.4s ease;
        }
        [data-animate].anim-in {
          opacity: 1;
          transform: translateY(0);
        }
        .vimeo-bg {
          position: absolute;
          inset: 0;
          overflow: hidden;
          pointer-events: none;
        }
        .vimeo-bg iframe {
          position: absolute;
          top: 50%;
          left: 50%;
          width: 100vw;
          height: 56.25vw;
          min-height: 100vh;
          min-width: 177.78vh;
          transform: translate(-50%, -50%);
          border: 0;
        }
        .vimeo-bg.ready {
          opacity: 1;
        }
      `}</style>

      <section
        ref={heroRef}
        className="relative min-h-[70vh] flex items-center justify-center overflow-hidden bg-gray-950 text-white"
      >
        <div ref={videoWrapRef} className={`vimeo-bg${videoReady ? ' ready' : ''}`}>
          {shouldLoadVideo && (
            <iframe
              src={`https://player.vimeo.com/video/${VIMEO_ID}?background=1&autoplay=1&loop=1&muted=1&quality=auto`}
              allow="autoplay; fullscreen"
              title="Hero background video"
              onLoad={() => setVideoReady(true)}
            />
          )}
        </div>

        <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/55 to-black/80" />

        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background: 'radial-gradient(ellipse at center, transparent 40%, rgba(180,0,0,0.18) 100%)',
          }}
        />

        <div
          data-animate
          className="absolute right-8 top-8 z-20 hidden md:block opacity-80 hover:opacity-100 transition-opacity"
        >
          <Image src="/icons/B2B.svg" width={90} height={90} alt="B2B" />
        </div>

        <div className="relative z-10 container mx-auto px-6 py-24 flex flex-col items-start text-left gap-8">
          <div data-animate />

          <h1 data-animate className="text-3xl md:text-5xl lg:text-6xl font-black leading-[1.08] max-w-4xl">
            <span className="text-[#c8c8ca] tracking-widest" style={{ fontFamily: 'DOCK11-Heavy, sans-serif' }}>INTER</span>
            <span className="text-[#ec2228] tracking-widest" style={{ fontFamily: 'DOCK11-Heavy, sans-serif' }}>COCINA</span>
            <br />
            <span className="text-2xl md:text-3xl lg:text-4xl font-semibold text-white/90 tracking-normal leading-snug">
              Leader de la fabrication de meubles
              <br className="hidden sm:block" /> de cuisine au Maroc.
            </span>
          </h1>

          <div data-animate className="flex items-center gap-4 w-full max-w-xs" aria-hidden="true">
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-red-500/60 to-transparent" />
            <div className="w-1.5 h-1.5 rounded-full bg-red-500" />
            <div className="flex-1 h-px bg-gradient-to-r from-transparent via-red-500/60 to-transparent" />
          </div>

          <p data-animate className="text-white/75 text-base md:text-lg max-w-xl leading-relaxed font-light">
            De la cuisine aux placards, des salles de bain au parquet, nous concevons des solutions d&apos;aménagement haut de gamme, entièrement sur mesure.
          </p>

          <div data-animate className="flex sm:flex-row items-start gap-2 sm:gap-4 pt-2">
            <CLink
              href="/shop"
              className="group relative overflow-hidden bg-red-600 hover:bg-red-500 rounded-xl px-4 py-2.5 sm:px-8 sm:py-4 min-h-11 flex items-center gap-2 sm:gap-3 text-sm sm:text-base font-semibold text-white shadow-[0_4px_32px_rgba(236,34,40,0.4)] transition-all duration-300 hover:shadow-[0_4px_48px_rgba(236,34,40,0.6)] hover:-translate-y-0.5"
            >
              <ShoppingCart size={19} className="size-4 sm:size-[19px] transition-transform duration-300 group-hover:scale-110" aria-hidden="true" />
              <span className="tracking-wide">Voir les produits</span>
            </CLink>

            <CLink
              href="/contact"
              className="group bg-white/10 hover:bg-white/20 border border-white/25 backdrop-blur-md rounded-xl px-4 py-2.5 sm:px-8 sm:py-4 min-h-11 flex items-center gap-2 sm:gap-3 text-sm sm:text-base font-semibold text-white transition-all duration-300 hover:-translate-y-0.5"
            >
              <Mail size={19} className="size-4 sm:size-[19px] transition-transform duration-300 group-hover:scale-110" aria-hidden="true" />
              <span className="tracking-wide">Nous contacter</span>
            </CLink>
          </div>
        </div>

        <div
          className="absolute bottom-0 left-0 right-0 h-[100px] pointer-events-none"
          style={{
            backgroundImage: "url('/imgs/bg-inter1.png')",
            backgroundSize: '100px',
            backgroundRepeat: 'repeat',
            backgroundPosition: 'top',
            opacity: '22%',
            bottom: '-40px',
            maskRepeat: 'no-repeat',
            maskSize: 'cover',
          }}
        />
      </section>
    </>
  );
};

export default SectionVideo;
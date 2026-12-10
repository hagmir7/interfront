"use client";

import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";

const STORAGE_KEY = "intercocina:catalogue:2026-2027-v1:downloaded";
const DOWNLOAD_URL = "/catalogue/telecharger";
const FILE_NAME = "Catalogue-INTERCOCINA-2026-2027-v1.pdf";

export default function CatalogueDownload() {
  const [status, setStatus] = useState("idle");
  const downloading = useRef(false);

  async function download() {
    if (downloading.current) return;
    downloading.current = true;
    setStatus("loading");

    try {
      const response = await fetch(DOWNLOAD_URL);
      if (!response.ok) throw new Error("Catalogue unavailable");
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = FILE_NAME;
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Leave time for the browser to consume the object URL.
      window.setTimeout(() => URL.revokeObjectURL(url), 60000);
      try {
        localStorage.setItem(STORAGE_KEY, "1");
      } catch {
        // Manual downloads still work when browser storage is unavailable.
      }
      setStatus("started");
    } catch {
      setStatus("error");
    } finally {
      downloading.current = false;
    }
  }

  useEffect(() => {
    // Deferring also prevents duplicate requests during Strict Mode's effect replay.
    const timer = window.setTimeout(() => {
      try {
        if (localStorage.getItem(STORAGE_KEY)) {
          setStatus("returning");
          return;
        }
      } catch {
        // Without persistent storage, require a click to avoid repeat auto-downloads.
        return;
      }
      void download();
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const messages = {
    idle: "Lors de votre première visite, le téléchargement démarre automatiquement.",
    loading: "Préparation de votre catalogue… Merci de patienter.",
    started: "Le téléchargement a été lancé. S’il ne démarre pas, cliquez à nouveau sur le bouton.",
    returning: "Vous avez déjà demandé ce catalogue. Vous pouvez le télécharger à nouveau à tout moment.",
    error: "Le téléchargement n’a pas pu démarrer. Veuillez réessayer dans quelques instants.",
  };

  return (
    <div>
      <a
        href={DOWNLOAD_URL}
        download={FILE_NAME}
        aria-disabled={status === "loading"}
        onClick={(event) => {
          event.preventDefault();
          void download();
        }}
        className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-red-600 px-4 py-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-red-600 aria-disabled:cursor-wait aria-disabled:opacity-70 sm:min-h-12 sm:w-auto sm:gap-3 sm:rounded-lg sm:px-6 sm:text-base"
      >
        <Download size={20} className="shrink-0" aria-hidden="true" />
        {status === "loading" ? "Préparation du catalogue…" : "Télécharger le catalogue"}
      </a>
      <p role="status" aria-live="polite" className="mx-auto mt-3 min-h-12 max-w-md text-xs leading-relaxed text-pretty text-neutral-600 sm:mx-0 sm:mt-4 sm:text-sm">{messages[status]}</p>
    </div>
  );
}

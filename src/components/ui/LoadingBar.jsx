"use client";

import { useEffect, Suspense } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import NProgress from "nprogress";

export function LoadingBar() {
  const pathname = usePathname();

  return (
    <Suspense fallback={null}>
      <LoadingBarWithParams pathname={pathname} />
    </Suspense>
  );
}

function LoadingBarWithParams({ pathname }) {
  const searchParams = useSearchParams();

  useEffect(() => {
    NProgress.configure({
      showSpinner: true,
      minimum: 0.1,
      easing: "ease",
      speed: 300,
      trickleSpeed: 100,
    });

    const handleAnchorClick = (e) => {
      const target = e.target.closest?.("a");
      if (
        !target ||
        target.hasAttribute("download") ||
        (target.target && target.target !== "_self") ||
        e.button !== 0 ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey
      ) {
        return;
      }
      if (target && target.getAttribute("href")?.startsWith("/")) {
        const href = target.getAttribute("href");
        const destination = new URL(href, window.location.href);
        const current = new URL(window.location.href);
        if (
          destination.origin !== current.origin ||
          (destination.pathname === current.pathname && destination.search === current.search)
        ) {
          return;
        }

        NProgress.start();
      }
    };

    document.addEventListener("click", handleAnchorClick);
    return () => {
      document.removeEventListener("click", handleAnchorClick);
      NProgress.done();
    };
  }, [pathname, searchParams]);

  useEffect(() => {
    NProgress.done();
  }, [pathname, searchParams]);

  return null;
}

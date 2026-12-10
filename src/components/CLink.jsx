"use client";

import Link from "next/link";
import NProgress from "nprogress";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, useCallback } from "react";

export default function CLink({ href, children, ...props }) {
  const pathname = usePathname();

  return (
    <Suspense fallback={<Link href={href} {...props}>{children}</Link>}>
      <CLinkWithParams href={href} pathname={pathname} {...props}>
        {children}
      </CLinkWithParams>
    </Suspense>
  );
}

function CLinkWithParams({ href, pathname, children, ...props }) {
  const { onClick } = props;
  const searchParams = useSearchParams();
  const currentUrl = searchParams ? `${pathname}?${searchParams}` : pathname;

  const handleClick = useCallback(
    (e) => {
      onClick?.(e);
      if (
        e.defaultPrevented ||
        e.currentTarget.hasAttribute("download") ||
        (e.currentTarget.target && e.currentTarget.target !== "_self") ||
        e.button !== 0 ||
        e.metaKey || e.ctrlKey || e.shiftKey || e.altKey
      ) {
        return;
      }
      if (href === pathname || href === currentUrl) {
        return;
      }
      if (typeof href === "string" && href.startsWith("/")) {
        NProgress.start();
      }
    },
    [href, pathname, currentUrl, onClick]
  );

  return (
    <Link href={href} {...props} onClick={handleClick}>
      {children}
    </Link>
  );
}

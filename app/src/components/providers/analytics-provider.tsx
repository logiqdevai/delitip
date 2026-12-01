"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import Script from "next/script";
import { environments } from "@/config/environments";
import { AnalyticsEvents } from "@/config/constants/analytics-events";
import { Routes } from "@/routes/routes";
import {
  identifyUser,
  initPosthog,
  resetAnalytics,
  trackEvent,
} from "@/lib/analytics/analytics";
import { useAuthStore } from "@/stores/auth.store";

const { gaMeasurementId, gtmId, metaPixelId } = environments;

// Loads GA4 + PostHog and ties both to the signed-in user. Pageviews are
// automatic: GA4 enhanced measurement and PostHog both follow history changes.
// Each tool is a no-op until its env var is set.
export function AnalyticsProvider() {
  // The pixel snippet sends the first PageView itself; this covers the
  // client-side route changes that follow.
  const pathname = usePathname();
  const lastPathname = useRef(pathname);
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    window.fbq?.("track", "PageView");
  }, [pathname]);

  useEffect(() => {
    initPosthog();

    const syncUser = (user: { id: string; role?: string } | null) => {
      if (user) identifyUser(user.id, { role: user.role });
      else resetAnalytics();
    };

    syncUser(useAuthStore.getState().user);
    let previousId = useAuthStore.getState().user?.id;
    return useAuthStore.subscribe((state) => {
      if (state.user?.id === previousId) return;
      previousId = state.user?.id;
      syncUser(state.user);
    });
  }, []);

  // Marketing CTAs all link to sign-up; one delegated listener covers them.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest("a");
      // Links may carry utm_* params, so compare the path only.
      const path = link?.getAttribute("href")?.split("?")[0];
      if (!link || path !== Routes.landing.getStarted) return;
      trackEvent(AnalyticsEvents.ctaClicked, {
        cta: "get_started",
        label: link.textContent?.trim().slice(0, 60),
        page: window.location.pathname,
      });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return (
    <>
      {gtmId && (
        <>
          <Script id="gtm-init" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];window.dataLayer.push({'gtm.start':new Date().getTime(),event:'gtm.js'});`}
          </Script>
          <Script
            src={`https://www.googletagmanager.com/gtm.js?id=${gtmId}`}
            strategy="lazyOnload"
          />
        </>
      )}
      {gaMeasurementId && <GaScripts />}
      {metaPixelId && (
        <>
          <Script id="meta-pixel" strategy="afterInteractive">
            {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];var l=function(){t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)};b.readyState==='complete'?setTimeout(l,0):f.addEventListener('load',function(){setTimeout(l,0)})}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${metaPixelId}');fbq('track','PageView');`}
          </Script>
          <noscript>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              height="1"
              width="1"
              style={{ display: "none" }}
              alt=""
              src={`https://www.facebook.com/tr?id=${metaPixelId}&ev=PageView&noscript=1`}
            />
          </noscript>
        </>
      )}
    </>
  );
}

function GaScripts() {
  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`}
        strategy="lazyOnload"
      />
      <Script id="ga-init" strategy="afterInteractive">
        {`window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer.push(arguments)};gtag('js',new Date());gtag('config','${gaMeasurementId}');`}
      </Script>
    </>
  );
}

import posthog from "posthog-js";
import { environments } from "@/config/environments";
import type { AnalyticsEvent } from "@/config/constants/analytics-events";

type EventProperties = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let posthogReady = false;

export const initPosthog = () => {
  if (posthogReady || typeof window === "undefined") return;
  if (!environments.posthogKey) return;
  posthog.init(environments.posthogKey, {
    api_host: environments.posthogHost,
    // "history_change" makes PostHog capture SPA route changes as pageviews.
    defaults: "2025-05-24",
    person_profiles: "identified_only",
  });
  posthogReady = true;
};

// Sends to Google through gtag when the direct GA4 script is loaded; with GTM
// only, there is no gtag, so the event goes onto the dataLayer for GTM triggers
// (custom-event trigger named after the event; params are dataLayer variables).
const sendGoogleEvent = (name: string, properties?: EventProperties) => {
  if (window.gtag) window.gtag("event", name, properties);
  else if (environments.gtmId) window.dataLayer?.push({ event: name, ...properties });
};

export const trackEvent = (
  event: AnalyticsEvent,
  properties?: EventProperties,
) => {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer ?? [];
  if (posthogReady) posthog.capture(event, properties);
  sendGoogleEvent(event, properties);
  // GA4 recommended ecommerce events, so its monetization reports and
  // checkout funnel work without custom setup. Sent in addition to the
  // custom event; PostHog only gets the custom one.
  const gaStandardEvent = GA_STANDARD_EVENTS[event];
  if (gaStandardEvent) sendGoogleEvent(gaStandardEvent, properties);
};

const GA_STANDARD_EVENTS: Partial<Record<AnalyticsEvent, string>> = {
  tip_checkout_started: "begin_checkout",
  tip_completed: "purchase",
};

export const identifyUser = (
  userId: string,
  properties?: EventProperties,
) => {
  if (typeof window === "undefined") return;
  if (posthogReady) posthog.identify(userId, properties);
  if (window.gtag) window.gtag("set", "user_id", userId);
  else if (environments.gtmId) window.dataLayer?.push({ user_id: userId });
};

export const resetAnalytics = () => {
  if (typeof window === "undefined") return;
  if (posthogReady) posthog.reset();
  if (window.gtag) window.gtag("set", "user_id", null);
  else if (environments.gtmId) window.dataLayer?.push({ user_id: null });
};

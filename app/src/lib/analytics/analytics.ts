import posthog from "posthog-js";
import { environments } from "@/config/environments";
import {
  AnalyticsEvents,
  type AnalyticsEvent,
} from "@/config/constants/analytics-events";

type EventProperties = Record<string, string | number | boolean | undefined>;

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
    fbq?: (...args: unknown[]) => void;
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

// How each event reaches the providers. Anything not listed is "browser": only
// the browser SDKs (PostHog, GA4/GTM, Meta pixel) get it, as before.
//  - "browser-capi": browser SDKs as usual, plus a copy to the API's tracking
//    endpoint, which forwards it to Meta's Conversions API with the same
//    event_id (Meta deduplicates the pixel + server pair).
//  - "server": the API sends it to every provider once the backend has
//    verified it (e.g. a confirmed payment). The browser only fires the Meta
//    pixel, with the same event_id, so Meta can deduplicate; PostHog and
//    Google are NOT also sent from here, which would double count.
// Keep in sync with ANALYTICS_EVENT_ROUTES in the API
// (api/src/integrations/analytics/constants/analytics-events.constants.ts).
type EventDelivery = "browser" | "browser-capi" | "server";

const EVENT_DELIVERY: Partial<Record<AnalyticsEvent, EventDelivery>> = {
  [AnalyticsEvents.signUpCompleted]: "browser-capi",
  [AnalyticsEvents.contactFormSubmitted]: "browser-capi",
  [AnalyticsEvents.tipCheckoutStarted]: "browser-capi",
  [AnalyticsEvents.tipCompleted]: "server",
};

// Optional identity for Meta advanced matching. Raw values are hashed by the
// API before they leave our servers, never in the browser or in logs.
type TrackUser = { email?: string; phone?: string };

// The API derives the server event's id as `<event>_<transaction_id>`; the
// pixel must use the same one for the pair to deduplicate.
const buildEventId = (event: AnalyticsEvent, properties?: EventProperties) => {
  if (EVENT_DELIVERY[event] === "server" && properties?.transaction_id) {
    return `${event}_${properties.transaction_id}`;
  }
  return crypto.randomUUID();
};

export const trackEvent = (
  event: AnalyticsEvent,
  properties?: EventProperties,
  user?: TrackUser,
) => {
  if (typeof window === "undefined") return;
  window.dataLayer = window.dataLayer ?? [];
  const delivery = EVENT_DELIVERY[event] ?? "browser";
  const eventId = buildEventId(event, properties);

  sendMetaPixelEvent(event, properties, eventId);
  if (delivery === "server") return;

  if (posthogReady) posthog.capture(event, properties);
  sendGoogleEvent(event, properties);
  // GA4 recommended ecommerce events, so its monetization reports and
  // checkout funnel work without custom setup. Sent in addition to the
  // custom event; PostHog only gets the custom one.
  const gaStandardEvent = GA_STANDARD_EVENTS[event];
  if (gaStandardEvent) sendGoogleEvent(gaStandardEvent, properties);

  if (delivery === "browser-capi") {
    void sendToTrackingApi(event, eventId, properties, user);
  }
};

// Meta standard events, so ad optimization has real conversions beyond
// PageView. The custom event (same name as Google/PostHog) always goes too.
const META_STANDARD_EVENTS: Partial<Record<AnalyticsEvent, string>> = {
  [AnalyticsEvents.signUpCompleted]: "CompleteRegistration",
  [AnalyticsEvents.contactFormSubmitted]: "Lead",
  [AnalyticsEvents.tipCheckoutStarted]: "InitiateCheckout",
  [AnalyticsEvents.tipCompleted]: "Purchase",
};

const sendMetaPixelEvent = (
  event: AnalyticsEvent,
  properties: EventProperties | undefined,
  eventId: string,
) => {
  if (!window.fbq) return;
  window.fbq("trackCustom", event, properties, { eventID: eventId });
  const standardEvent = META_STANDARD_EVENTS[event];
  if (!standardEvent) return;
  const { value, currency } = properties ?? {};
  const hasValue = typeof value === "number" && typeof currency === "string";
  window.fbq(
    "track",
    standardEvent,
    hasValue ? { value, currency: currency.toUpperCase() } : undefined,
    { eventID: eventId },
  );
};

const readCookie = (name: string) =>
  document.cookie
    .split("; ")
    .find((row) => row.startsWith(`${name}=`))
    ?.slice(name.length + 1);

// _ga looks like "GA1.1.123456789.1700000000"; the client id is the last two parts.
const readGaClientId = () => readCookie("_ga")?.split(".").slice(2).join(".") || undefined;

// Browser ids the API needs to attribute a server-side conversion to this
// visitor (Meta CAPI, GA4, PostHog). The API adds IP and user agent itself.
export type TrackingContext = {
  fbp?: string;
  fbc?: string;
  ga_client_id?: string;
  posthog_distinct_id?: string;
  source_url?: string;
};

export const getTrackingContext = (): TrackingContext => {
  if (typeof window === "undefined") return {};
  return {
    fbp: readCookie("_fbp"),
    fbc: readCookie("_fbc"),
    ga_client_id: readGaClientId(),
    posthog_distinct_id: posthogReady ? posthog.get_distinct_id() : undefined,
    source_url: window.location.href,
  };
};

const sendToTrackingApi = async (
  event: AnalyticsEvent,
  eventId: string,
  properties?: EventProperties,
  user?: TrackUser,
) => {
  if (!environments.metaPixelId) return;
  const { value, currency, ...rest } = properties ?? {};
  const context = getTrackingContext();
  try {
    await fetch(`${environments.apiUrl}/tracking/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // Survives the page navigating away right after the event.
      keepalive: true,
      body: JSON.stringify({
        event_name: event,
        event_id: eventId,
        event_source_url: context.source_url,
        fbp: context.fbp,
        fbc: context.fbc,
        ga_client_id: context.ga_client_id,
        email: user?.email,
        phone: user?.phone,
        value: typeof value === "number" ? value : undefined,
        currency: typeof currency === "string" ? currency : undefined,
        properties: rest,
      }),
    });
  } catch {
    // Analytics must never break the app.
  }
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

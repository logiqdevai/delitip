import { AnalyticsProviderName } from '../interfaces/analytics.interface';

// Mirrors the front-end catalog (app/src/config/constants/analytics-events.ts).
// Only events that reach the API are listed; everything else stays in the
// browser SDKs.
export const AnalyticsEventNames = {
  signUpCompleted: 'sign_up',
  contactFormSubmitted: 'contact_form_submitted',
  tipCheckoutStarted: 'tip_checkout_started',
  tipCompleted: 'tip_completed',
} as const;

export type AnalyticsEventName =
  (typeof AnalyticsEventNames)[keyof typeof AnalyticsEventNames];

// Where an event originates, which decides who is allowed to send it.
//  - 'server':  produced by the API from trusted state (e.g. a verified payment
//               webhook). Fans out to every listed provider; the browser only
//               fires the Meta pixel with the same event_id for deduplication.
//               The public tracking endpoint REJECTS these, so a visitor can
//               never forge a Purchase.
//  - 'browser': reported by the browser through the tracking endpoint. Only
//               mirrored to the listed providers (Meta CAPI), because the
//               browser's own SDKs already deliver it to Google/PostHog.
export type AnalyticsEventOrigin = 'server' | 'browser';

export interface AnalyticsEventRoute {
  origin: AnalyticsEventOrigin;
  providers: AnalyticsProviderName[];
}

export const ANALYTICS_EVENT_ROUTES: Record<AnalyticsEventName, AnalyticsEventRoute> = {
  [AnalyticsEventNames.signUpCompleted]: { origin: 'browser', providers: ['meta'] },
  [AnalyticsEventNames.contactFormSubmitted]: { origin: 'browser', providers: ['meta'] },
  [AnalyticsEventNames.tipCheckoutStarted]: { origin: 'browser', providers: ['meta'] },
  [AnalyticsEventNames.tipCompleted]: { origin: 'server', providers: ['meta', 'ga4', 'posthog'] },
};

export const BROWSER_ANALYTICS_EVENT_NAMES = (
  Object.keys(ANALYTICS_EVENT_ROUTES) as AnalyticsEventName[]
).filter((name) => ANALYTICS_EVENT_ROUTES[name].origin === 'browser');

// Provider-specific "standard" event names, so each tool's own reports
// (Meta ad optimisation, GA4 monetisation) work without custom setup. The
// custom event is always sent as well.
export const META_STANDARD_EVENTS: Partial<Record<AnalyticsEventName, string>> = {
  [AnalyticsEventNames.signUpCompleted]: 'CompleteRegistration',
  [AnalyticsEventNames.contactFormSubmitted]: 'Lead',
  [AnalyticsEventNames.tipCheckoutStarted]: 'InitiateCheckout',
  [AnalyticsEventNames.tipCompleted]: 'Purchase',
};

export const GA4_STANDARD_EVENTS: Partial<Record<AnalyticsEventName, string>> = {
  [AnalyticsEventNames.tipCheckoutStarted]: 'begin_checkout',
  [AnalyticsEventNames.tipCompleted]: 'purchase',
};

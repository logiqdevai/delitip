export type AnalyticsProviderName = 'meta' | 'ga4' | 'posthog';

export type AnalyticsPropertyValue = string | number | boolean | undefined;

// Identity and request context for one event. Everything is optional: each
// provider uses what it understands and ignores the rest.
export interface AnalyticsUserData {
  /** Raw values — hashed by the provider that needs it, never stored. */
  email?: string;
  phone?: string;
  /** Our own signed-in user id. */
  userId?: string;
  ip?: string;
  userAgent?: string;
  /** Meta browser id (_fbp cookie) and click id (_fbc cookie). */
  fbp?: string;
  fbc?: string;
  /** GA4 client id, taken from the _ga cookie. */
  gaClientId?: string;
  posthogDistinctId?: string;
}

export interface AnalyticsEvent {
  /** snake_case name from analytics-events.constants.ts. */
  name: string;
  /**
   * Shared with the browser pixel so Meta (and PostHog's $insert_id) can
   * deduplicate a browser + server pair of the same event.
   */
  eventId: string;
  occurredAt?: Date;
  sourceUrl?: string;
  user?: AnalyticsUserData;
  /** Major currency units (e.g. 20.5), matching the browser events. */
  value?: number;
  /** ISO 4217, any case. */
  currency?: string;
  properties?: Record<string, AnalyticsPropertyValue>;
}

// One implementation per destination. Add a provider = add a class that
// implements this and register it in analytics.module.ts; nothing else changes.
export interface AnalyticsProvider {
  readonly name: AnalyticsProviderName;
  isEnabled(): boolean;
  /** Must throw on a failed delivery; the dispatcher isolates and logs it. */
  send(event: AnalyticsEvent): Promise<void>;
}

export interface AnalyticsDispatchResult {
  provider: AnalyticsProviderName;
  ok: boolean;
  error?: string;
}

import { Injectable } from '@nestjs/common';
import { AnalyticsConfig } from '../analytics.config';
import { AnalyticsEvent, AnalyticsProvider } from '../interfaces/analytics.interface';
import { GA4_STANDARD_EVENTS, AnalyticsEventName } from '../constants/analytics-events.constants';

const REQUEST_TIMEOUT_MS = 5000;

// GA4 Measurement Protocol. Needs a client_id: the browser's _ga id when we
// have it, otherwise a synthetic one derived from the event so the hit is
// still accepted (it then shows up as its own user).
@Injectable()
export class Ga4Provider implements AnalyticsProvider {
  readonly name = 'ga4' as const;

  constructor(private readonly config: AnalyticsConfig) {}

  isEnabled(): boolean {
    return !!this.config.ga4MeasurementId && !!this.config.ga4ApiSecret;
  }

  async send(event: AnalyticsEvent): Promise<void> {
    const standardName = GA4_STANDARD_EVENTS[event.name as AnalyticsEventName];
    const names = standardName ? [event.name, standardName] : [event.name];

    const params = {
      ...event.properties,
      ...(event.value !== undefined &&
        event.currency && { value: event.value, currency: event.currency.toUpperCase() }),
      // GA4 deduplicates purchases on transaction_id.
      transaction_id: event.eventId,
      engagement_time_msec: 1,
    };

    const url =
      'https://www.google-analytics.com/mp/collect' +
      `?measurement_id=${encodeURIComponent(this.config.ga4MeasurementId!)}` +
      `&api_secret=${encodeURIComponent(this.config.ga4ApiSecret!)}`;

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: event.user?.gaClientId ?? `server.${event.eventId}`,
        ...(event.user?.userId && { user_id: event.user.userId }),
        timestamp_micros: (event.occurredAt ?? new Date()).getTime() * 1000,
        events: names.map((name) => ({ name, params })),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    // The Measurement Protocol answers 2xx even for malformed events; only
    // transport-level failures surface here.
    if (!response.ok) {
      throw new Error(`GA4 MP ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
  }
}

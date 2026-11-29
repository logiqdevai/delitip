import { Injectable } from '@nestjs/common';
import { AnalyticsConfig } from '../analytics.config';
import { AnalyticsEvent, AnalyticsProvider } from '../interfaces/analytics.interface';

const REQUEST_TIMEOUT_MS = 5000;

// PostHog capture API over HTTP (no SDK needed for plain event capture).
@Injectable()
export class PosthogProvider implements AnalyticsProvider {
  readonly name = 'posthog' as const;

  constructor(private readonly config: AnalyticsConfig) {}

  isEnabled(): boolean {
    return !!this.config.posthogApiKey;
  }

  async send(event: AnalyticsEvent): Promise<void> {
    const distinctId = event.user?.userId ?? event.user?.posthogDistinctId;

    const response = await fetch(`${this.config.posthogHost}/capture/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        api_key: this.config.posthogApiKey,
        event: event.name,
        distinct_id: distinctId ?? `anonymous:${event.eventId}`,
        timestamp: (event.occurredAt ?? new Date()).toISOString(),
        properties: {
          ...event.properties,
          ...(event.value !== undefined && { value: event.value }),
          ...(event.currency && { currency: event.currency.toUpperCase() }),
          // PostHog drops a repeated $insert_id, so a retried send is safe.
          $insert_id: event.eventId,
          $current_url: event.sourceUrl,
          // No known person: record the event without minting a profile.
          ...(!distinctId && { $process_person_profile: false }),
        },
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      throw new Error(`PostHog ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
  }
}

import { Injectable } from '@nestjs/common';
import { AnalyticsConfig } from '../analytics.config';
import { AnalyticsEvent, AnalyticsProvider } from '../interfaces/analytics.interface';
import { META_STANDARD_EVENTS, AnalyticsEventName } from '../constants/analytics-events.constants';
import { hashEmail, hashExternalId, hashPhone } from '../utils/analytics-hash.utils';

const REQUEST_TIMEOUT_MS = 5000;

// Meta Conversions API. Sends the custom event and, when one is mapped, the
// matching Meta standard event, both carrying the browser's event_id so Meta
// deduplicates them against the pixel.
@Injectable()
export class MetaCapiProvider implements AnalyticsProvider {
  readonly name = 'meta' as const;

  constructor(private readonly config: AnalyticsConfig) {}

  isEnabled(): boolean {
    return !!this.config.metaPixelId && !!this.config.metaAccessToken;
  }

  async send(event: AnalyticsEvent): Promise<void> {
    const standardName = META_STANDARD_EVENTS[event.name as AnalyticsEventName];
    const names = standardName ? [event.name, standardName] : [event.name];

    const body = {
      data: names.map((name) => this.buildEvent(event, name, name === standardName)),
      ...(this.config.metaTestEventCode && { test_event_code: this.config.metaTestEventCode }),
      access_token: this.config.metaAccessToken,
    };

    const response = await fetch(
      `https://graph.facebook.com/${this.config.metaGraphApiVersion}/${this.config.metaPixelId}/events`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );

    if (!response.ok) {
      throw new Error(`Meta CAPI ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
  }

  buildEvent(event: AnalyticsEvent, eventName: string, isStandard: boolean) {
    const user = event.user ?? {};
    const hasValue = event.value !== undefined && !!event.currency;

    const userData = {
      em: this.wrap(hashEmail(user.email)),
      ph: this.wrap(hashPhone(user.phone)),
      external_id: this.wrap(hashExternalId(user.userId)),
      // Never hashed.
      client_ip_address: user.ip,
      client_user_agent: user.userAgent,
      fbp: user.fbp,
      fbc: user.fbc,
    };

    return {
      event_name: eventName,
      event_time: Math.floor((event.occurredAt ?? new Date()).getTime() / 1000),
      event_id: event.eventId,
      event_source_url: event.sourceUrl,
      action_source: 'website',
      user_data: this.stripEmpty(userData),
      custom_data: this.stripEmpty({
        // Standard events only take Meta's documented fields; the custom
        // event keeps our own properties.
        ...(isStandard ? {} : event.properties),
        ...(hasValue && { value: event.value, currency: event.currency!.toUpperCase() }),
      }),
    };
  }

  private wrap(value?: string) {
    return value ? [value] : undefined;
  }

  private stripEmpty<T extends Record<string, unknown>>(obj: T): Partial<T> {
    return Object.fromEntries(
      Object.entries(obj).filter(([, v]) => v !== undefined && v !== ''),
    ) as Partial<T>;
  }
}

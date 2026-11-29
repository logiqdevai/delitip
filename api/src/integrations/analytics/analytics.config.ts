import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class AnalyticsConfig {
  constructor(private readonly config: ConfigService) {}

  get metaPixelId() {
    return this.config.get<string>('META_PIXEL_ID');
  }
  get metaAccessToken() {
    return this.config.get<string>('META_CAPI_ACCESS_TOKEN');
  }
  get metaTestEventCode() {
    return this.config.get<string>('META_TEST_EVENT_CODE') || undefined;
  }
  get metaGraphApiVersion() {
    return this.config.get<string>('META_GRAPH_API_VERSION') || 'v23.0';
  }
  get ga4MeasurementId() {
    return this.config.get<string>('GA4_MEASUREMENT_ID');
  }
  get ga4ApiSecret() {
    return this.config.get<string>('GA4_API_SECRET');
  }
  get posthogApiKey() {
    return this.config.get<string>('POSTHOG_API_KEY');
  }
  get posthogHost() {
    return (this.config.get<string>('POSTHOG_HOST') || 'https://eu.i.posthog.com').replace(/\/$/, '');
  }
}

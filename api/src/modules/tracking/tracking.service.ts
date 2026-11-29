import { Injectable } from '@nestjs/common';
import { AnalyticsDispatcherService } from '@/integrations/analytics/services/analytics-dispatcher.service';
import { AnalyticsPropertyValue } from '@/integrations/analytics/interfaces/analytics.interface';
import { TrackEventDto } from './dto/track-event.dto';

export interface TrackingRequestContext {
  ip?: string;
  userAgent?: string;
}

const MAX_PROPERTIES = 20;
const MAX_STRING_LENGTH = 200;

@Injectable()
export class TrackingService {
  constructor(private readonly dispatcher: AnalyticsDispatcherService) {}

  // The event name was already restricted to browser-origin events by the DTO,
  // so server-authoritative events (e.g. tip_completed) cannot be forged here.
  track(dto: TrackEventDto, context: TrackingRequestContext): void {
    this.dispatcher.track({
      name: dto.event_name,
      eventId: dto.event_id,
      sourceUrl: dto.event_source_url,
      value: dto.value,
      currency: dto.currency,
      properties: this.sanitizeProperties(dto.properties),
      user: {
        email: dto.email,
        phone: dto.phone,
        fbp: dto.fbp,
        fbc: dto.fbc,
        gaClientId: dto.ga_client_id,
        // Real client address: `trust proxy` is set in main.ts.
        ip: context.ip,
        userAgent: context.userAgent,
      },
    });
  }

  // Properties come from an untrusted client: keep primitives only, cap size.
  private sanitizeProperties(
    properties?: Record<string, unknown>,
  ): Record<string, AnalyticsPropertyValue> | undefined {
    if (!properties) return undefined;
    const clean: Record<string, AnalyticsPropertyValue> = {};
    for (const [key, value] of Object.entries(properties).slice(0, MAX_PROPERTIES)) {
      if (typeof value === 'string') clean[key] = value.slice(0, MAX_STRING_LENGTH);
      else if (typeof value === 'number' || typeof value === 'boolean') clean[key] = value;
    }
    return clean;
  }
}

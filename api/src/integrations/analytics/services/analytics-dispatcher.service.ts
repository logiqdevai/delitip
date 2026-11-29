import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  AnalyticsDispatchResult,
  AnalyticsEvent,
  AnalyticsProvider,
} from '../interfaces/analytics.interface';
import {
  ANALYTICS_EVENT_ROUTES,
  AnalyticsEventName,
} from '../constants/analytics-events.constants';

export const ANALYTICS_PROVIDERS = Symbol('ANALYTICS_PROVIDERS');

// The single entry point for server-side analytics. Callers describe WHAT
// happened; the route table decides WHERE it goes and each provider decides
// HOW. A failing provider never affects the caller or the other providers.
@Injectable()
export class AnalyticsDispatcherService {
  private readonly logger = new Logger(AnalyticsDispatcherService.name);

  constructor(@Inject(ANALYTICS_PROVIDERS) private readonly providers: AnalyticsProvider[]) {}

  /** Fire-and-forget; safe to call from any request or webhook path. */
  track(event: AnalyticsEvent): void {
    setImmediate(async () => {
      try {
        await this.dispatch(event);
      } catch (error) {
        this.logger.error(`Analytics dispatch crashed for ${event.name}: ${(error as Error).message}`);
      }
    });
  }

  /** Awaitable variant, used by tests and diagnostics. */
  async dispatch(event: AnalyticsEvent): Promise<AnalyticsDispatchResult[]> {
    const route = ANALYTICS_EVENT_ROUTES[event.name as AnalyticsEventName];
    if (!route) {
      this.logger.warn(`No analytics route for event "${event.name}"; dropped`);
      return [];
    }

    const targets = this.providers.filter(
      (provider) => route.providers.includes(provider.name) && provider.isEnabled(),
    );

    const settled = await Promise.allSettled(targets.map((provider) => provider.send(event)));

    return settled.map((outcome, index) => {
      const provider = targets[index].name;
      if (outcome.status === 'fulfilled') return { provider, ok: true };
      const error = (outcome.reason as Error)?.message ?? String(outcome.reason);
      this.logger.warn(`${provider} failed for ${event.name} (${event.eventId}): ${error}`);
      return { provider, ok: false, error };
    });
  }
}

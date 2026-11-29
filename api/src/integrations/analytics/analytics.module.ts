import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AnalyticsConfig } from './analytics.config';
import { Ga4Provider } from './providers/ga4.provider';
import { MetaCapiProvider } from './providers/meta-capi.provider';
import { PosthogProvider } from './providers/posthog.provider';
import {
  ANALYTICS_PROVIDERS,
  AnalyticsDispatcherService,
} from './services/analytics-dispatcher.service';

@Module({
  imports: [ConfigModule],
  providers: [
    AnalyticsConfig,
    MetaCapiProvider,
    Ga4Provider,
    PosthogProvider,
    {
      // To add a destination: implement AnalyticsProvider and list it here.
      provide: ANALYTICS_PROVIDERS,
      useFactory: (meta: MetaCapiProvider, ga4: Ga4Provider, posthog: PosthogProvider) => [
        meta,
        ga4,
        posthog,
      ],
      inject: [MetaCapiProvider, Ga4Provider, PosthogProvider],
    },
    AnalyticsDispatcherService,
  ],
  exports: [AnalyticsDispatcherService],
})
export class AnalyticsIntegrationModule {}

import { createHash } from 'crypto';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { hashEmail, hashPhone } from './utils/analytics-hash.utils';
import { buildTrackingContext, parseTrackingContext } from './utils/tracking-context.utils';
import { MetaCapiProvider } from './providers/meta-capi.provider';
import { AnalyticsDispatcherService } from './services/analytics-dispatcher.service';
import { AnalyticsEvent, AnalyticsProvider } from './interfaces/analytics.interface';
import { TrackEventDto } from '@/modules/tracking/dto/track-event.dto';

const sha = (v: string) => createHash('sha256').update(v).digest('hex');

describe('analytics hashing', () => {
  it('trims and lowercases email before hashing', () => {
    expect(hashEmail('  Jane@Example.COM ')).toBe(sha('jane@example.com'));
  });

  it('keeps digits only for phone', () => {
    expect(hashPhone('+30 691-234 5678')).toBe(sha('306912345678'));
  });

  it('returns undefined for empty input', () => {
    expect(hashEmail('  ')).toBeUndefined();
    expect(hashPhone(undefined)).toBeUndefined();
  });
});

describe('MetaCapiProvider.buildEvent', () => {
  const config: any = { metaPixelId: '1', metaAccessToken: 't', metaGraphApiVersion: 'v23.0' };
  const provider = new MetaCapiProvider(config);
  const event: AnalyticsEvent = {
    name: 'tip_completed',
    eventId: 'tip_completed_abc',
    occurredAt: new Date('2026-01-01T00:00:10Z'),
    sourceUrl: 'https://delitip.com/q/1',
    value: 5,
    currency: 'eur',
    properties: { store_id: 's1' },
    user: {
      email: 'A@b.com',
      ip: '1.2.3.4',
      userAgent: 'UA',
      fbp: 'fb.1.2.3',
      fbc: 'fb.1.2.4',
    },
  };

  it('hashes email, leaves ip/ua/fbp/fbc raw, and sets dedup fields', () => {
    const built = provider.buildEvent(event, 'Purchase', true);
    expect(built.event_id).toBe('tip_completed_abc');
    expect(built.event_time).toBe(Math.floor(new Date('2026-01-01T00:00:10Z').getTime() / 1000));
    expect(built.action_source).toBe('website');
    expect(built.user_data.em).toEqual([sha('a@b.com')]);
    expect(built.user_data).toMatchObject({
      client_ip_address: '1.2.3.4',
      client_user_agent: 'UA',
      fbp: 'fb.1.2.3',
      fbc: 'fb.1.2.4',
    });
    expect(built.custom_data).toEqual({ value: 5, currency: 'EUR' });
  });

  it('keeps custom properties only on the custom event', () => {
    expect(provider.buildEvent(event, 'tip_completed', false).custom_data).toMatchObject({
      store_id: 's1',
    });
  });

  it('is disabled until pixel id and token are both set', () => {
    expect(new MetaCapiProvider({ metaPixelId: '1' } as any).isEnabled()).toBe(false);
    expect(provider.isEnabled()).toBe(true);
  });
});

describe('AnalyticsDispatcherService', () => {
  const make = (name: AnalyticsProvider['name'], send: jest.Mock, enabled = true): AnalyticsProvider => ({
    name,
    isEnabled: () => enabled,
    send,
  });
  const event: AnalyticsEvent = { name: 'tip_completed', eventId: 'e1' };

  it('sends a server event to every enabled provider on its route', async () => {
    const meta = jest.fn().mockResolvedValue(undefined);
    const ga4 = jest.fn().mockResolvedValue(undefined);
    const posthog = jest.fn().mockResolvedValue(undefined);
    const dispatcher = new AnalyticsDispatcherService([
      make('meta', meta),
      make('ga4', ga4),
      make('posthog', posthog, false),
    ]);

    const results = await dispatcher.dispatch(event);

    expect(meta).toHaveBeenCalledWith(event);
    expect(ga4).toHaveBeenCalledWith(event);
    expect(posthog).not.toHaveBeenCalled();
    expect(results.map((r) => r.provider)).toEqual(['meta', 'ga4']);
  });

  it('only mirrors browser events to Meta', async () => {
    const meta = jest.fn().mockResolvedValue(undefined);
    const ga4 = jest.fn().mockResolvedValue(undefined);
    const dispatcher = new AnalyticsDispatcherService([make('meta', meta), make('ga4', ga4)]);

    await dispatcher.dispatch({ name: 'sign_up', eventId: 'e2' });

    expect(meta).toHaveBeenCalledTimes(1);
    expect(ga4).not.toHaveBeenCalled();
  });

  it('isolates a failing provider from the others', async () => {
    const meta = jest.fn().mockRejectedValue(new Error('boom'));
    const ga4 = jest.fn().mockResolvedValue(undefined);
    const dispatcher = new AnalyticsDispatcherService([make('meta', meta), make('ga4', ga4)]);

    const results = await dispatcher.dispatch(event);

    expect(ga4).toHaveBeenCalled();
    expect(results).toEqual([
      { provider: 'meta', ok: false, error: 'boom' },
      { provider: 'ga4', ok: true },
    ]);
  });

  it('drops events that have no route', async () => {
    const meta = jest.fn();
    const dispatcher = new AnalyticsDispatcherService([make('meta', meta)]);
    expect(await dispatcher.dispatch({ name: 'unknown_event', eventId: 'e3' })).toEqual([]);
    expect(meta).not.toHaveBeenCalled();
  });
});

describe('TrackEventDto', () => {
  const check = (body: object) =>
    validate(plainToInstance(TrackEventDto, body), { whitelist: true });

  it('accepts a browser-origin event', async () => {
    expect(await check({ event_name: 'tip_checkout_started', event_id: 'abcdef12-1' })).toHaveLength(0);
  });

  it('rejects server-authoritative events so a visitor cannot forge a Purchase', async () => {
    expect(await check({ event_name: 'tip_completed', event_id: 'abcdef12-1' })).not.toHaveLength(0);
  });

  it('rejects malformed event ids', async () => {
    expect(await check({ event_name: 'sign_up', event_id: 'short' })).not.toHaveLength(0);
  });
});

describe('tracking context', () => {
  it('lets server-observed ip/user agent override client-supplied ones', () => {
    const ctx = buildTrackingContext(
      { fbp: 'fb.1.2.3', ip: '6.6.6.6', user_agent: 'spoofed' },
      { ip: '1.2.3.4', userAgent: 'real' },
    );
    expect(ctx).toEqual({ fbp: 'fb.1.2.3', ip: '1.2.3.4', user_agent: 'real' });
  });

  it('keeps only known string keys when reading stored JSON', () => {
    expect(parseTrackingContext({ fbp: 'x', evil: 'y', ip: 5, fbc: '' })).toEqual({ fbp: 'x' });
    expect(parseTrackingContext(null)).toEqual({});
    expect(parseTrackingContext(['a'])).toEqual({});
  });
});

import { AnalyticsUserData } from '../interfaces/analytics.interface';

// Browser + request context captured when a conversion starts, persisted (e.g.
// on a Tip) so the server can attach it to the conversion event later, when
// the request that confirms it (a payment webhook) has none of it.
// Snake_case because it is stored as JSON and also arrives that way from the app.
// A type alias (not an interface) so it is assignable to Prisma's JSON input.
export type TrackingContext = {
  ip?: string;
  user_agent?: string;
  fbp?: string;
  fbc?: string;
  ga_client_id?: string;
  posthog_distinct_id?: string;
  source_url?: string;
};

const TRACKING_CONTEXT_KEYS: (keyof TrackingContext)[] = [
  'ip',
  'user_agent',
  'fbp',
  'fbc',
  'ga_client_id',
  'posthog_distinct_id',
  'source_url',
];

const MAX_VALUE_LENGTH = 2048;

// Whitelists known keys and string values: this JSON originates from an
// untrusted client, and is read back from the database as `unknown`.
export const parseTrackingContext = (value: unknown): TrackingContext => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const context: TrackingContext = {};
  for (const key of TRACKING_CONTEXT_KEYS) {
    const entry = source[key];
    if (typeof entry === 'string' && entry) context[key] = entry.slice(0, MAX_VALUE_LENGTH);
  }
  return context;
};

// Server-observed values (ip, user agent) always win over client-supplied ones.
export const buildTrackingContext = (
  clientSupplied: unknown,
  observed: { ip?: string; userAgent?: string },
): TrackingContext =>
  parseTrackingContext({
    ...parseTrackingContext(clientSupplied),
    ip: observed.ip,
    user_agent: observed.userAgent,
  });

export const trackingContextToUserData = (context: TrackingContext): AnalyticsUserData => ({
  ip: context.ip,
  userAgent: context.user_agent,
  fbp: context.fbp,
  fbc: context.fbc,
  gaClientId: context.ga_client_id,
  posthogDistinctId: context.posthog_distinct_id,
});

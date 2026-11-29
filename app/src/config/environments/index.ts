// Vercel can't store an empty env var, so "null"/"undefined"/"false" (any case)
// are accepted as "not set" for optional integrations.
const optionalEnv = (value: string | undefined, fallback = "") => {
  const trimmed = value?.trim();
  if (trimmed === undefined) return fallback;
  return ["", "null", "undefined", "false", "off"].includes(trimmed.toLowerCase())
    ? ""
    : trimmed;
};

export const environments = {
  apiUrl: process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3000/api",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3001",
  googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "",
  gaMeasurementId: optionalEnv(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID),
  gtmId: optionalEnv(process.env.NEXT_PUBLIC_GTM_ID, "GTM-MV3R3FGJ"),
  metaPixelId: optionalEnv(process.env.NEXT_PUBLIC_META_PIXEL_ID, "29652510514361698"),
  posthogKey: process.env.NEXT_PUBLIC_POSTHOG_KEY ?? "",
  posthogHost:
    process.env.NEXT_PUBLIC_POSTHOG_HOST ?? "https://eu.i.posthog.com",
} as const;

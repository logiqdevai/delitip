const UTM_STORAGE_KEY = "delitip-utm";
const UTM_KEY_PATTERN = /^utm_[a-z0-9_]{1,40}$/i;

export type UtmParams = Record<string, string>;

// Every utm_* parameter of a query string, in the order it appeared.
export const extractUtmParams = (search: string): UtmParams => {
  const params: UtmParams = {};
  new URLSearchParams(search).forEach((value, key) => {
    if (UTM_KEY_PATTERN.test(key) && value) params[key.toLowerCase()] = value;
  });
  return params;
};

// Adds the utm_* parameters to a path so they survive the hop to sign-up.
export const withUtmParams = (path: string, utm: UtmParams): string => {
  const entries = Object.entries(utm);
  if (!entries.length) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}${new URLSearchParams(entries).toString()}`;
};

// Keeps the utm_* params of the current URL for the rest of this browser
// session, so they are still there if the visitor reaches sign-up by another
// route (e.g. via sign-in and back). Fresh params in the URL win.
export const rememberUtmParams = (search: string): UtmParams => {
  const fromUrl = extractUtmParams(search);
  try {
    if (Object.keys(fromUrl).length) {
      window.sessionStorage.setItem(UTM_STORAGE_KEY, JSON.stringify(fromUrl));
      return fromUrl;
    }
    const stored = window.sessionStorage.getItem(UTM_STORAGE_KEY);
    return stored ? (JSON.parse(stored) as UtmParams) : {};
  } catch {
    return fromUrl;
  }
};

export const readUtmParams = (): UtmParams =>
  typeof window === "undefined" ? {} : rememberUtmParams(window.location.search);

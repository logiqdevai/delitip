import en from "../../../../messages/dashboard/access.en.json";
import el from "../../../../messages/dashboard/access.el.json";
import { tr } from "@/lib/i18n-runtime";

// The text printed on a QR stand (headline, caption, "Scan / Tip / Review")
// normally follows the app language. This lets the template editor produce a
// stand in a language other than the one the dashboard is shown in, so the
// copy for each supported language is looked up directly instead of going
// through the current-locale-only `tr()`.

export const TEMPLATE_LOCALES = ["en", "el"] as const;
export type TemplateLocale = (typeof TEMPLATE_LOCALES)[number];

const TEMPLATE_COPY: Record<TemplateLocale, unknown> = {
  en: en.templateEditor,
  el: el.templateEditor,
};

export const toTemplateLocale = (value: string): TemplateLocale =>
  (TEMPLATE_LOCALES as readonly string[]).includes(value)
    ? (value as TemplateLocale)
    : "en";

/**
 * Template copy by key under `dashboard.access.templateEditor`, e.g.
 * `content.scan` or `samples.forestFrame.headline`. With no `locale` it uses
 * the app's current language; with one it uses that language's messages.
 */
export const templateCopy = (key: string, locale?: TemplateLocale): string => {
  const appLanguage = () => tr(`dashboard.access.templateEditor.${key}`);
  if (!locale) return appLanguage();

  let node: unknown = TEMPLATE_COPY[locale];
  for (const part of key.split(".")) {
    if (node === null || typeof node !== "object" || !(part in node)) {
      return appLanguage();
    }
    node = (node as Record<string, unknown>)[part];
  }
  // Message files escape a literal apostrophe as '' (ICU); these strings are
  // read raw here, so undo that.
  return typeof node === "string" ? node.replace(/''/g, "'") : appLanguage();
};

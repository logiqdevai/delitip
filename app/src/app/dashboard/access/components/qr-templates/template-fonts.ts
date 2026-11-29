import { Cinzel, Dancing_Script, Lora } from "next/font/google";
import type { TemplateFontFamily } from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";

// Typefaces for the printable card templates only - the rest of the app stays
// on Plus Jakarta Sans (see app/layout.tsx). next/font self-hosts them, so they
// rasterize reliably via html-to-image with no runtime fetch.

/** Engraved, Roman-inscription capitals - store names and small caps labels. */
const templateDisplay = Cinzel({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--qr-template-display",
  display: "swap",
});

/** A warm book serif for headlines. */
const templateSerif = Lora({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  style: ["normal", "italic"],
  variable: "--qr-template-serif",
  display: "swap",
});

/** Hand-lettered accents ("Grazie!"). */
const templateScript = Dancing_Script({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--qr-template-script",
  display: "swap",
});

export const templateFontVariables = [
  templateDisplay.variable,
  templateSerif.variable,
  templateScript.variable,
].join(" ");

export const TEMPLATE_FONT_STACKS: Record<TemplateFontFamily, string> = {
  sans: "var(--font-sans)",
  serif: "var(--qr-template-serif), Georgia, serif",
  display: "var(--qr-template-display), Georgia, serif",
  script: "var(--qr-template-script), cursive",
};

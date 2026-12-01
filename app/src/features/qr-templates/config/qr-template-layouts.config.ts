import {
  templateCopy,
  type TemplateLocale,
} from "@/features/qr-templates/config/qr-template-copy";
import {
  QrTemplateIds,
  type QrTemplateId,
} from "@/features/qr-templates/interfaces/qr-templates.interfaces";
import {
  TemplateDecorationVariants,
  TemplateFrameShapes,
  TemplateIconNames,
  type TemplateBandElement,
  type TemplateCanvasConfig,
  type TemplateDecorationElement,
  type TemplateElement,
  type TemplateFontFamily,
  type TemplateFontWeight,
  type TemplateFrameElement,
  type TemplateIconElement,
  type TemplateIconRowElement,
  type TemplateQrElement,
  type TemplateStructuralShape,
  type TemplateTextElement,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";
import type { Store } from "@/features/stores/interfaces/stores.interfaces";

// Every template is a faithful, flat (print-ready) re-creation of one of the
// photographed stands in public/qr-templates/. Colors and copy are the
// sample's own; only the store name (and its initial) come from the store.
//
// This file is only ever consulted to seed a first-time default. Once a store
// saves a customization, the saved elements are a frozen, literal snapshot
// (see use-qr-template-customization.ts).
//
// Design canvas: 300 x 450 (4x6in) - see template-canvas.tsx.

export const TEMPLATE_DESIGN_WIDTH = 300;

/** Text content resolved at seed time. */
type TextSource =
  | { role: "storeName" }
  | { role: "monogram" }
  /** A sample-copy key under dashboard.access.templateEditor.samples. */
  | { copy: string };

interface TextSpec
  extends Omit<TemplateTextElement, "kind" | "content" | "fontFamily" | "fontWeight" | "align" | "letterSpacing" | "uppercase"> {
  source: TextSource;
  fontFamily?: TemplateFontFamily;
  fontWeight?: TemplateFontWeight;
  align?: TemplateTextElement["align"];
  letterSpacing?: number;
  uppercase?: boolean;
  /** Shrink the font at seed time so a long store name stays on one line. */
  fitOneLine?: boolean;
}

type LayoutSpec =
  | ({ kind: "text" } & TextSpec)
  | TemplateIconElement
  | TemplateQrElement
  | (Omit<TemplateIconRowElement, "labels" | "variant"> & { variant?: "scan-tip-review" })
  | TemplateBandElement
  | TemplateFrameElement
  | TemplateDecorationElement;

interface TemplateDefinition {
  backgroundColor: string;
  structural: TemplateStructuralShape;
  layout: LayoutSpec[];
}

// --- small builders --------------------------------------------------------

const FULL = { x: 20, width: 260 };

function text(spec: Omit<TextSpec, "x" | "width"> & Partial<Pick<TextSpec, "x" | "width">>): LayoutSpec {
  return { kind: "text", ...FULL, ...spec };
}

function storeName(
  y: number,
  color: string,
  fontSize: number,
  extra: Partial<TextSpec> = {},
): LayoutSpec {
  return text({
    id: "storeName",
    source: { role: "storeName" },
    y,
    height: Math.round(fontSize * 1.3),
    fontFamily: "display",
    fontSize,
    fontWeight: 500,
    letterSpacing: Math.round(fontSize * 0.12 * 10) / 10,
    uppercase: true,
    lineHeight: 1.2,
    fitOneLine: true,
    color,
    ...extra,
  });
}


function copy(
  id: string,
  key: string,
  y: number,
  height: number,
  color: string,
  extra: Partial<TextSpec> = {},
): LayoutSpec {
  return text({
    id,
    source: { copy: key },
    y,
    height,
    fontFamily: "sans",
    fontSize: 12.5,
    fontWeight: 500,
    lineHeight: 1.4,
    color,
    ...extra,
  });
}

function headline(
  key: string,
  y: number,
  height: number,
  color: string,
  fontSize: number,
  extra: Partial<TextSpec> = {},
): LayoutSpec {
  return copy("headline", key, y, height, color, {
    fontFamily: "serif",
    fontSize,
    fontWeight: 500,
    lineHeight: 1.22,
    ...extra,
  });
}

function icon(
  iconName: TemplateIconElement["icon"],
  y: number,
  size: number,
  color: string,
  width = size,
): TemplateIconElement {
  return {
    kind: "icon",
    id: "brandMark",
    icon: iconName,
    x: (TEMPLATE_DESIGN_WIDTH - width) / 2,
    y,
    width,
    height: size,
    color,
    useLogo: false,
  };
}

function qr(y: number, size: number, borderColor?: string): TemplateQrElement {
  return {
    kind: "qr",
    id: "qr",
    x: (TEMPLATE_DESIGN_WIDTH - size) / 2,
    y,
    width: size,
    height: size,
    // The DelyTip "D" badge is intentionally never shown on printed stands.
    showBadge: false,
    borderColor,
  };
}

function iconRow(
  y: number,
  width: number,
  color: string,
  labelFontSize = 8,
): LayoutSpec {
  return {
    kind: "iconRow",
    id: "scanTipReview",
    x: (TEMPLATE_DESIGN_WIDTH - width) / 2,
    y,
    width,
    height: 46,
    color,
    labelFontSize,
  };
}

function frame(
  inset: number,
  color: string,
  shape: TemplateFrameElement["shape"],
  radius: number,
  extra: Partial<TemplateFrameElement> = {},
): TemplateFrameElement {
  return {
    kind: "frame",
    id: "frame",
    shape,
    x: inset,
    y: inset,
    width: TEMPLATE_DESIGN_WIDTH - inset * 2,
    height: 450 - inset * 2,
    color,
    strokeWidth: 1,
    radius,
    ...extra,
  };
}

function band(y: number, color: string): TemplateBandElement {
  return {
    kind: "band",
    id: "footerBand",
    x: 0,
    y,
    width: TEMPLATE_DESIGN_WIDTH,
    height: 450 - y,
    color,
  };
}

// --- the twelve templates ---------------------------------------------------

const GOLD = "#c9a862";

const TEMPLATES: Record<QrTemplateId, TemplateDefinition> = {
  [QrTemplateIds.FOREST_FRAME]: {
    backgroundColor: "#173a2b",
    structural: {},
    layout: [
      frame(12, "#b39558", TemplateFrameShapes.RECT, 0),
      icon(TemplateIconNames.SPRIG, 32, 32, "#c9a862"),
      storeName(74, "#d6b979", 30),
      headline("forestFrame.headline", 139, 58, "#f2e7cf", 23),
      copy("body", "forestFrame.body", 209, 37, "#eee3cb", { fontSize: 13 }),
      qr(268, 116),
      copy("caption", "forestFrame.caption", 400, 18, "#e6d3a3", { fontSize: 13 }),
    ],
  },

  [QrTemplateIds.OLIVE_TENT]: {
    backgroundColor: "#f4f1ea",
    structural: {},
    layout: [
      {
        kind: "decoration",
        id: "branchTop",
        variant: TemplateDecorationVariants.OLIVE_BRANCH,
        x: 0,
        y: 0,
        width: 74,
        height: 72,
        color: "#6f8150",
        secondaryColor: "#a7b88a",
      },
      {
        kind: "decoration",
        id: "branchBottom",
        variant: TemplateDecorationVariants.OLIVE_BRANCH,
        x: 196,
        y: 340,
        width: 104,
        height: 110,
        color: "#6f8150",
        secondaryColor: "#a7b88a",
        flipX: true,
        flipY: true,
      },
      icon(TemplateIconNames.OLIVE_BRANCH, 30, 36, "#3d4a28", 46),
      storeName(76, "#2e2e2b", 23, { fontWeight: 400, letterSpacing: 2.6 }),
      headline("oliveTent.headline", 130, 60, "#262624", 24),
      copy("body", "oliveTent.body", 202, 38, "#383835", { fontSize: 13.5 }),
      qr(262, 124, "#b8b5ac"),
      copy("caption", "oliveTent.caption", 402, 18, "#2e2e2b", { fontSize: 13.5 }),
    ],
  },

  [QrTemplateIds.MIDNIGHT_BAR]: {
    backgroundColor: "#121417",
    structural: { cornerRadius: 18 },
    layout: [
      frame(12, "#b8965a", TemplateFrameShapes.NOTCHED, 10),
      icon(TemplateIconNames.COCKTAIL_SEAL, 36, 38, "#c9a862"),
      storeName(84, "#d9b76f", 30, { letterSpacing: 4.5 }),
      headline("midnightBar.headline", 148, 57, "#f5f0e6", 23),
      copy("body", "midnightBar.body", 216, 19, "#efe9dc", { fontSize: 13.5 }),
      qr(256, 124),
      copy("caption", "midnightBar.caption", 396, 18, "#efe9dc", { fontSize: 13 }),
    ],
  },

  [QrTemplateIds.IVORY_HOTEL]: {
    backgroundColor: "#f3efe7",
    structural: { topCornerRadius: 46 },
    layout: [
      text({
        id: "monogram",
        source: { role: "monogram" },
        y: 36,
        height: 54,
        fontFamily: "display",
        fontSize: 46,
        fontWeight: 400,
        align: "center",
        letterSpacing: 0,
        uppercase: true,
        lineHeight: 1.15,
        color: "#8a7356",
      }),
      storeName(92, "#3b3631", 21, { fontWeight: 400, letterSpacing: 5 }),
      headline("ivoryHotel.headline", 146, 74, "#2d2a26", 19, { lineHeight: 1.3, x: 34, width: 232 }),
      qr(242, 118, "#8f8a80"),
      copy("caption", "ivoryHotel.caption", 376, 38, "#2f2c28", { fontSize: 13.5 }),
    ],
  },

  [QrTemplateIds.TRATTORIA]: {
    backgroundColor: "#f4ebd9",
    structural: {},
    layout: [
      frame(12, "#bb9d6b", TemplateFrameShapes.RECT, 2),
      icon(TemplateIconNames.FACADE, 30, 40, "#a87f47"),
      storeName(78, "#3a2f24", 25, { letterSpacing: 3 }),
      copy("script", "trattoria.script", 126, 42, "#3a2f24", {
        fontFamily: "script",
        fontSize: 30,
        fontWeight: 600,
        lineHeight: 1.3,
      }),
      copy("body", "trattoria.body", 172, 36, "#3a2f24", { fontSize: 13 }),
      qr(226, 126, "#b9ae9c"),
      iconRow(374, 220, "#5b4d3f", 9),
    ],
  },

  [QrTemplateIds.TERRACOTTA]: {
    backgroundColor: "#1c1c1e",
    structural: { cornerRadius: 6 },
    layout: [
      icon(TemplateIconNames.CHEF_HAT, 24, 34, "#d47c56"),
      storeName(68, "#d67f59", 27, { letterSpacing: 3 }),
      headline("terracotta.headline", 127, 58, "#f6f0e7", 24, { lineHeight: 1.2 }),
      copy("tagline", "terracotta.tagline", 195, 39, "#e2875f", { fontSize: 14 }),
      qr(256, 116),
      band(396, "#b9664b"),
      copy("cta", "terracotta.cta", 412, 22, "#2c1a12", { fontSize: 15 }),
    ],
  },

  [QrTemplateIds.GARDEN_ARCH]: {
    backgroundColor: "#f2efe5",
    structural: { topCornerRadius: 50 },
    layout: [
      frame(10, "#7f8f6b", TemplateFrameShapes.RECT, 42, { height: 480 }),
      icon(TemplateIconNames.LOTUS_LEAF, 30, 34, "#6f8459"),
      storeName(74, "#46553b", 20, { fontWeight: 400, letterSpacing: 3 }),
      headline("gardenArch.headline", 122, 52, "#2b2b26", 21),
      copy("body", "gardenArch.body", 184, 35, "#3a3a35", { fontSize: 12.5 }),
      qr(237, 104, "#9b9a8f"),
      iconRow(355, 200, "#4b4b45", 8),
      band(414, "#8ea277"),
    ],
  },

  [QrTemplateIds.EMERALD_ARCH]: {
    backgroundColor: "#173a2b",
    structural: { archHeight: 112 },
    layout: [
      frame(9, "#c4a25d", TemplateFrameShapes.ARCH, 0, { archHeight: 104 }),
      icon(TemplateIconNames.LAUREL, 53, 28, GOLD, 52),
      storeName(91, "#e0c07a", 27, { letterSpacing: 3 }),
      copy("headline", "emeraldArch.headline", 148, 20, "#ffffff", { fontSize: 13.5, fontWeight: 600 }),
      copy("body", "emeraldArch.body", 180, 37, "#ece6d6", { fontSize: 13 }),
      qr(237, 126),
      copy("caption", "emeraldArch.caption", 379, 18, "#f1e7cf", { fontSize: 13.5 }),
    ],
  },

  [QrTemplateIds.NAUTICAL]: {
    backgroundColor: "#fbfbfc",
    structural: {},
    layout: [
      frame(10, "#22304f", TemplateFrameShapes.RECT, 0, { height: 402 }),
      icon(TemplateIconNames.ANCHOR, 27, 36, "#1f2c4c"),
      storeName(73, "#1f2c4c", 22, { letterSpacing: 3 }),
      headline("nautical.headline", 122, 26, "#1d2843", 20),
      copy("body", "nautical.body", 158, 37, "#2d3550", { fontSize: 13 }),
      qr(213, 110, "#9aa0ab"),
      copy("caption", "nautical.caption", 337, 18, "#1d2843", { fontSize: 12.5 }),
      {
        kind: "decoration",
        id: "waves",
        variant: TemplateDecorationVariants.WAVES,
        x: 10,
        y: 374,
        width: 280,
        height: 30,
        color: "#22304f",
      },
      band(410, "#1d2a4b"),
    ],
  },

  [QrTemplateIds.THANK_YOU]: {
    backgroundColor: "#f4ecdf",
    structural: { cornerRadius: 16 },
    layout: [
      frame(12, "#b99a62", TemplateFrameShapes.RECT, 10, { strokeWidth: 1.2 }),
      copy("headline", "thankYou.headline", 43, 38, "#a8874f", {
        fontFamily: "display",
        fontSize: 29,
        fontWeight: 400,
        letterSpacing: 3,
        uppercase: true,
        lineHeight: 1.2,
      }),
      copy("body", "thankYou.body", 93, 40, "#4b4136", { fontSize: 14 }),
      iconRow(155, 210, "#8a6d45", 8.5),
      qr(225, 132, "#cfc4b1"),
      storeName(387, "#a8874f", 15, { fontWeight: 500, letterSpacing: 3 }),
    ],
  },

  [QrTemplateIds.MONARCH]: {
    backgroundColor: "#0f0f10",
    structural: { cornerRadius: 8 },
    layout: [
      frame(12, "#c7a359", TemplateFrameShapes.NOTCHED, 12),
      icon(TemplateIconNames.CROWN, 48, 32, "#d6b062"),
      storeName(90, "#dcb868", 27, { letterSpacing: 3 }),
      headline("monarch.headline", 149, 52, "#e3c072", 21),
      copy("body", "monarch.body", 213, 37, "#f0e4c6", { fontSize: 13 }),
      qr(274, 128),
    ],
  },

  [QrTemplateIds.SALON_ARCH]: {
    backgroundColor: "#f4f2ee",
    structural: { archHeight: 132 },
    layout: [
      icon(TemplateIconNames.SCISSORS, 31, 30, "#2d2d2d"),
      storeName(72, "#2b2b2b", 20, { fontWeight: 400, letterSpacing: 3.5 }),
      headline("salonArch.headline", 120, 50, "#2b2b2b", 20),
      copy("body", "salonArch.body", 180, 35, "#45423d", { fontSize: 12.5 }),
      qr(232, 108, "#a3a19c"),
      iconRow(356, 200, "#4a4a46", 8),
      band(412, "#2f4b36"),
    ],
  },
};

// --- seeding ----------------------------------------------------------------

const AVERAGE_CHAR_WIDTH_EM: Record<TemplateFontFamily, number> = {
  display: 0.78,
  serif: 0.55,
  sans: 0.6,
  script: 0.45,
};

function estimateTextWidth(
  value: string,
  fontSize: number,
  letterSpacing: number,
  family: TemplateFontFamily,
): number {
  return value.length * (fontSize * AVERAGE_CHAR_WIDTH_EM[family] + letterSpacing);
}


function resolveSource(
  source: TextSource,
  store: Store,
  locale?: TemplateLocale,
): string {
  if ("copy" in source) {
    return templateCopy(`samples.${source.copy}`, locale);
  }
  switch (source.role) {
    case "storeName":
      return store.name;
    case "monogram":
      return store.name.trim().charAt(0);
  }
}

function buildText(
  spec: { kind: "text" } & TextSpec,
  store: Store,
  locale?: TemplateLocale,
): TemplateTextElement {
  const { source, fitOneLine, kind, ...rest } = spec;
  const content = resolveSource(source, store, locale);
  const element: TemplateTextElement = {
    ...rest,
    kind,
    content,
    fontFamily: rest.fontFamily ?? "sans",
    fontWeight: rest.fontWeight ?? 500,
    align: rest.align ?? "center",
    letterSpacing: rest.letterSpacing ?? 0,
    uppercase: rest.uppercase ?? false,
  };

  if (fitOneLine) {
    const width = estimateTextWidth(
      content,
      element.fontSize,
      element.letterSpacing,
      element.fontFamily,
    );
    if (width > element.width) {
      const ratio = element.width / width;
      element.fontSize = Math.max(11, Math.floor(element.fontSize * ratio * 2) / 2);
      element.letterSpacing = Math.round(element.letterSpacing * ratio * 10) / 10;
      element.height = Math.round(element.fontSize * 1.3);
    }
  }
  return element;
}


function defaultIconRowLabels(locale?: TemplateLocale): string[] {
  return [
    templateCopy("content.scan", locale),
    templateCopy("content.tip", locale),
    templateCopy("content.review", locale),
  ];
}

export function getTemplateStructuralShape(
  templateId: QrTemplateId,
): TemplateStructuralShape {
  return TEMPLATES[templateId]?.structural ?? {};
}

export function buildDefaultCanvas(templateId: QrTemplateId): TemplateCanvasConfig {
  return { backgroundColor: TEMPLATES[templateId].backgroundColor };
}

/** `locale` picks the language of the printed copy; omitted, it follows the app language. */
export function buildDefaultElements(
  templateId: QrTemplateId,
  store: Store,
  locale?: TemplateLocale,
): TemplateElement[] {
  return TEMPLATES[templateId].layout.flatMap((spec): TemplateElement[] => {
    switch (spec.kind) {
      case "text":
        return [buildText(spec, store, locale)];
      case "iconRow":
        return [
          {
            ...spec,
            variant: "scan-tip-review",
            labels: defaultIconRowLabels(locale),
          },
        ];
      default:
        return [spec];
    }
  });
}

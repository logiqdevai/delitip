export type TemplateFontFamily = "sans" | "serif" | "display" | "script";
export type TemplateTextAlign = "left" | "center" | "right";
export type TemplateFontWeight = 400 | 500 | 600 | 700 | 800;

export const TemplateIconNames = {
  SPRIG: "sprig",
  OLIVE_BRANCH: "olive-branch",
  COCKTAIL_SEAL: "cocktail-seal",
  FACADE: "facade",
  CHEF_HAT: "chef-hat",
  LOTUS_LEAF: "lotus-leaf",
  LAUREL: "laurel",
  ANCHOR: "anchor",
  CROWN: "crown",
  SCISSORS: "scissors",
  COFFEE: "coffee",
  WINE: "wine",
  UTENSILS: "utensils",
  BED: "bed",
  SPARKLES: "sparkles",
  STAR: "star",
} as const;
export type TemplateIconName =
  (typeof TemplateIconNames)[keyof typeof TemplateIconNames];

export const TemplateDecorationVariants = {
  /** A leafy olive branch, drawn growing from the box's top-left corner. */
  OLIVE_BRANCH: "olive-branch",
  /** A tall, slender vine of paired leaves, drawn bottom-to-top. */
  VINE: "vine",
  /** Stacked nautical wave lines that tile across the box's width. */
  WAVES: "waves",
} as const;
export type TemplateDecorationVariant =
  (typeof TemplateDecorationVariants)[keyof typeof TemplateDecorationVariants];

export const TemplateFrameShapes = {
  RECT: "rect",
  /** Concave (inward-scalloped) corners - an engraved, art-deco frame. */
  NOTCHED: "notched",
  /** Rounded-arch top, square or rounded bottom. */
  ARCH: "arch",
} as const;
export type TemplateFrameShape =
  (typeof TemplateFrameShapes)[keyof typeof TemplateFrameShapes];

interface TemplateElementBase {
  /** Stable per-template slug, e.g. "storeName", "headline" - not user-facing. */
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TemplateTextElement extends TemplateElementBase {
  kind: "text";
  content: string;
  fontFamily: TemplateFontFamily;
  fontSize: number;
  fontWeight: TemplateFontWeight;
  color: string;
  align: TemplateTextAlign;
  letterSpacing: number;
  uppercase: boolean;
  italic?: boolean;
  /** Unitless CSS line-height multiplier (defaults to 1.25). */
  lineHeight?: number;
  /** Caps the number of visible lines (CSS line-clamp), like the old line-clamp-N classes. */
  lineClamp?: number;
}

export interface TemplateImageElement extends TemplateElementBase {
  kind: "image";
  /** Only the store logo is bindable in v1 - not a user-uploadable arbitrary image. */
  binding: "logo";
  shape: "circle" | "square";
  /** White backing plate behind a real logo image (logos vary in shape/transparency). */
  backdrop: boolean;
  /** Color used for the industry-icon fallback when the store has no logo. */
  iconColor: string;
}

/** A line-art emblem above the store name. Can be swapped for the store's own logo. */
export interface TemplateIconElement extends TemplateElementBase {
  kind: "icon";
  icon: TemplateIconName;
  color: string;
  /** Show the store's uploaded logo instead of the line-art icon (when it has one). */
  useLogo: boolean;
}

export interface TemplateQrElement extends TemplateElementBase {
  kind: "qr";
  /** The small decorative "D" badge overlaid on the QR's center. */
  showBadge: boolean;
  /** Hairline border around the white QR plate. */
  borderColor?: string;
}

export interface TemplateIconRowElement extends TemplateElementBase {
  kind: "iconRow";
  variant: "scan-tip-review";
  color: string;
  labelFontSize: number;
  /** The three captions under the icons (scan / tip / review). */
  labels?: string[];
}

export interface TemplateBandElement extends TemplateElementBase {
  kind: "band";
  color: string;
  borderRadius?: {
    topLeft: number;
    topRight: number;
    bottomLeft: number;
    bottomRight: number;
  };
}

export interface TemplateFrameElement extends TemplateElementBase {
  kind: "frame";
  shape: TemplateFrameShape;
  color: string;
  strokeWidth: number;
  /** Corner radius (rect), notch size (notched) or bottom-corner radius (arch). */
  radius: number;
  /** Height of the arched top (arch only). */
  archHeight?: number;
}

export interface TemplateDecorationElement extends TemplateElementBase {
  kind: "decoration";
  variant: TemplateDecorationVariant;
  color: string;
  /** Lighter second tone (leaf highlights). */
  secondaryColor?: string;
  flipX?: boolean;
  flipY?: boolean;
}

export type TemplateElement =
  | TemplateTextElement
  | TemplateImageElement
  | TemplateIconElement
  | TemplateQrElement
  | TemplateIconRowElement
  | TemplateBandElement
  | TemplateFrameElement
  | TemplateDecorationElement;

// NOT `Partial<TemplateElement>` - `keyof` a union only yields the keys
// common to every member, so `Partial<TemplateElement>` would silently drop
// kind-specific fields like `content` or `fontSize`. This distributes
// Partial over each member instead, so a patch can carry any single kind's
// fields (e.g. `{ content: "..." }`) and still type-check.
export type TemplateElementPatch =
  | Partial<TemplateTextElement>
  | Partial<TemplateImageElement>
  | Partial<TemplateIconElement>
  | Partial<TemplateQrElement>
  | Partial<TemplateIconRowElement>
  | Partial<TemplateBandElement>
  | Partial<TemplateFrameElement>
  | Partial<TemplateDecorationElement>;

export interface TemplateCanvasConfig {
  backgroundColor: string;
}

/** The die-cut outline of the printed card itself. */
export interface TemplateStructuralShape {
  /** Radius of all four corners. */
  cornerRadius?: number;
  /** Overrides the top two corners (soft-top cards). */
  topCornerRadius?: number;
  /** Arched top: the arch's vertical height (its width is always the full card). */
  archHeight?: number;
}

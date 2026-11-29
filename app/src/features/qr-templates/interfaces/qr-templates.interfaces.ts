import type { Store } from "@/features/stores/interfaces/stores.interfaces";

export const QrTemplateIds = {
  FOREST_FRAME: "forest-frame",
  OLIVE_TENT: "olive-tent",
  MIDNIGHT_BAR: "midnight-bar",
  IVORY_HOTEL: "ivory-hotel",
  TRATTORIA: "trattoria",
  TERRACOTTA: "terracotta",
  GARDEN_ARCH: "garden-arch",
  EMERALD_ARCH: "emerald-arch",
  NAUTICAL: "nautical",
  THANK_YOU: "thank-you",
  MONARCH: "monarch",
  SALON_ARCH: "salon-arch",
} as const;
export type QrTemplateId = (typeof QrTemplateIds)[keyof typeof QrTemplateIds];

export interface QrTemplateMeta {
  id: QrTemplateId;
  /** Photographed mockup of the printed stand, shown in the template gallery. */
  thumbnailSrc: string;
  /** Export raster dimensions (4x6in @300dpi). */
  widthPx: number;
  heightPx: number;
}

export interface QrTemplateRenderProps {
  store: Store;
  qrLabel: string;
  /** `blob:` object URL — never point templates directly at a remote QR/logo URL, see qr-tip-url.utils.ts. */
  qrObjectUrl: string;
  logoObjectUrl?: string | null;
}

import {
  QrTemplateIds,
  type QrTemplateId,
  type QrTemplateMeta,
} from "@/features/qr-templates/interfaces/qr-templates.interfaces";

// Add a new entry here (+ a matching layout in qr-template-layouts.config.ts,
// a thumbnail in public/qr-templates/ and the id in the API's
// QR_TEMPLATE_IDS) to make another template available in the gallery.
const ORDER: QrTemplateId[] = [
  QrTemplateIds.FOREST_FRAME,
  QrTemplateIds.OLIVE_TENT,
  QrTemplateIds.MIDNIGHT_BAR,
  QrTemplateIds.IVORY_HOTEL,
  QrTemplateIds.TRATTORIA,
  QrTemplateIds.TERRACOTTA,
  QrTemplateIds.GARDEN_ARCH,
  QrTemplateIds.EMERALD_ARCH,
  QrTemplateIds.NAUTICAL,
  QrTemplateIds.THANK_YOU,
  QrTemplateIds.MONARCH,
  QrTemplateIds.SALON_ARCH,
];

export const QR_TEMPLATES: QrTemplateMeta[] = ORDER.map((id) => ({
  id,
  thumbnailSrc: `/qr-templates/${id}.webp`,
  widthPx: 1200,
  heightPx: 1800,
}));

// Mirrors the frontend's QR_TEMPLATE_IDS (app/src/features/qr-templates/interfaces/qr-templates.interfaces.ts).
// Not a DB enum on purpose — the template registry is frontend-owned, so adding
// a template there and here needs no migration, just keeping this list in sync.
export const QR_TEMPLATE_IDS = [
    'forest-frame',
    'olive-tent',
    'midnight-bar',
    'ivory-hotel',
    'trattoria',
    'terracotta',
    'garden-arch',
    'emerald-arch',
    'nautical',
    'thank-you',
    'monarch',
    'salon-arch',
] as const;
export type QrTemplateId = (typeof QR_TEMPLATE_IDS)[number];

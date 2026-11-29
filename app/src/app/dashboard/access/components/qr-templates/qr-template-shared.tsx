import { useTranslations } from "next-intl";
import {
  ReviewArt,
  ScanArt,
  TipArt,
} from "@/app/dashboard/access/components/qr-templates/template-artwork";
import {
  BedDouble,
  Coffee,
  Dumbbell,
  Martini,
  Scissors,
  ShoppingBag,
  Sparkles,
  SprayCan,
  Store as StoreIcon,
  Truck,
  UtensilsCrossed,
  type LucideIcon,
} from "lucide-react";
import type {
  Store,
  StoreIndustry,
} from "@/features/stores/interfaces/stores.interfaces";
import { cn } from "@/lib/utils";

// Shared building blocks reused across template layouts.
// Add a new industry icon here, not per-template, so every template stays in sync.

export const INDUSTRY_ICONS: Record<StoreIndustry, LucideIcon> = {
  RESTAURANT: UtensilsCrossed,
  CAFE: Coffee,
  BAR: Martini,
  HOTEL: BedDouble,
  SALON: Scissors,
  SPA: Sparkles,
  RETAIL: ShoppingBag,
  BARBERSHOP: Scissors,
  FITNESS: Dumbbell,
  FOOD_TRUCK: Truck,
  CLEANING: SprayCan,
  OTHER: StoreIcon,
};

interface TemplateBrandMarkProps {
  store: Store;
  logoObjectUrl?: string | null;
  color: string;
  shape?: "circle" | "square";
  backdrop?: boolean;
  size?: number;
}

/** A real logo gets a white backing plate (logos vary in shape/transparency); the industry-icon fallback is drawn plain, matching the reference cards' line-art marks. */
export function TemplateBrandMark({
  store,
  logoObjectUrl,
  color,
  shape = "circle",
  backdrop = true,
  size = 44,
}: TemplateBrandMarkProps) {
  const roundedClass = shape === "circle" ? "rounded-full" : "rounded-lg";
  if (logoObjectUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className={cn(
          "flex items-center justify-center overflow-hidden",
          roundedClass,
          backdrop && "bg-white shadow-sm",
        )}
      >
        <img src={logoObjectUrl} alt="" className="size-full object-cover" />
      </div>
    );
  }
  const Icon = INDUSTRY_ICONS[store.industry] ?? StoreIcon;
  return (
    <div
      style={{ width: size, height: size }}
      className="flex items-center justify-center"
    >
      <Icon
        style={{ color, width: size * 0.64, height: size * 0.64 }}
        strokeWidth={1.75}
      />
    </div>
  );
}

interface TemplateQrBlockProps {
  qrObjectUrl: string;
  qrLabel: string;
  size?: number;
  borderColor?: string;
}

/** The QR on a white rounded plate (keeps contrast on dark cards). Never badged - printed stands carry no DelyTip mark. */
export function TemplateQrBlock({
  qrObjectUrl,
  qrLabel,
  size = 132,
  borderColor,
}: TemplateQrBlockProps) {
  const t = useTranslations("dashboard.access.templateEditor.content");
  return (
    <div
      style={{
        width: size,
        height: size,
        padding: Math.round(size * 0.07),
        borderRadius: Math.round(size * 0.075),
        border: borderColor ? `1px solid ${borderColor}` : undefined,
      }}
      className="flex items-center justify-center bg-white"
    >
      <img
        src={qrObjectUrl}
        alt={t("qrAlt", { label: qrLabel })}
        className="size-full object-contain"
      />
    </div>
  );
}

const ROW_ART = [ScanArt, TipArt, ReviewArt];

export function ScanTipReviewRow({
  color,
  labelFontSize = 9,
  labels,
}: {
  color: string;
  labelFontSize?: number;
  labels: string[];
}) {
  const iconSize = Math.round(labelFontSize * 2.8);
  return (
    <div
      className="grid size-full grid-cols-3 items-start"
      style={{ color }}
    >
      {ROW_ART.map((Art, index) => (
        <span
          key={index}
          style={{ fontSize: labelFontSize, gap: labelFontSize * 0.55 }}
          className="flex flex-col items-center font-semibold tracking-[0.08em] uppercase"
        >
          <span style={{ width: iconSize, height: iconSize }}>
            <Art />
          </span>
          <span className="leading-none whitespace-nowrap">{labels[index] ?? ""}</span>
        </span>
      ))}
    </div>
  );
}

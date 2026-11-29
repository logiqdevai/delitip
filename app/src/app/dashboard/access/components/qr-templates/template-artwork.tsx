import type { FC, ReactNode } from "react";
import {
  Anchor,
  BedDouble,
  ChefHat,
  Coffee,
  Crown,
  Scissors,
  Sparkles,
  Star,
  UtensilsCrossed,
  Wine,
  type LucideIcon,
} from "lucide-react";
import type {
  TemplateDecorationVariant,
  TemplateFrameShape,
  TemplateIconName,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";

// Pure-SVG artwork for the printable templates. Everything draws in
// `currentColor` (or explicit props) and scales to its box, so it rasterizes
// crisply via html-to-image at print resolution.

// --- emblem icons -------------------------------------------------------------

/** A single pointed leaf, 20 units long along +x, centered on its base. */
const LEAF_PATH = "M0 0 C5 -5.2 14 -5.2 20 0 C14 5.2 5 5.2 0 0 Z";

function CustomIcon({ children }: { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 48 48"
      width="100%"
      height="100%"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const SprigIcon: FC = () => (
  <CustomIcon>
    <path d="M24 7 C30 13 30 22 24 29 C18 22 18 13 24 7 Z" />
    <path d="M24 12 V28" strokeWidth={1.1} />
    <path d="M22.5 30 C15 30 9.5 25 8.5 17.5 C16 17.5 21.5 22.5 22.5 30 Z" />
    <path d="M25.5 30 C33 30 38.5 25 39.5 17.5 C32 17.5 26.5 22.5 25.5 30 Z" />
    <path d="M16 35 C20 32.5 28 32.5 32 35" />
  </CustomIcon>
);

const OliveBranchIcon: FC = () => (
  <CustomIcon>
    <path d="M6 32 C16 30 28 24 42 12" />
    {[
      { x: 14, y: 30.5, r: -110 },
      { x: 20, y: 28, r: -60 },
      { x: 26, y: 24.5, r: -115 },
      { x: 31, y: 21, r: -55 },
      { x: 36, y: 16.5, r: -100 },
    ].map((leaf) => (
      <path
        key={`${leaf.x}-${leaf.y}`}
        d={LEAF_PATH}
        fill="currentColor"
        stroke="none"
        transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.r}) scale(0.55)`}
      />
    ))}
    <ellipse cx="18" cy="36" rx="3.2" ry="4" fill="currentColor" stroke="none" />
    <ellipse cx="25.5" cy="32.5" rx="3.2" ry="4" fill="currentColor" stroke="none" />
    <path d="M18 32 L19 30 M25.5 28.5 L25 26.5" strokeWidth={1.1} />
  </CustomIcon>
);

const CocktailSealIcon: FC = () => (
  <CustomIcon>
    <circle cx="24" cy="24" r="19" strokeWidth={1.3} />
    <path d="M24 11 V37" strokeWidth={1.1} />
    <path d="M24 15 C27 17 27 21 24 23 C21 21 21 17 24 15 Z" />
    <path d="M24 23 C29 22.5 31 26 30 29 C27 28.5 25 26.5 24 23 Z" />
    <path d="M24 23 C19 22.5 17 26 18 29 C21 28.5 23 26.5 24 23 Z" />
  </CustomIcon>
);

const FacadeIcon: FC = () => (
  <CustomIcon>
    <path d="M6 17 L24 7 L42 17 Z" />
    <path d="M6 20 H42" />
    <path d="M8 41 V20 M40 41 V20" />
    <path d="M14 41 V30 A4 4 0 0 1 22 30 V41" />
    <path d="M26 41 V30 A4 4 0 0 1 34 30 V41" />
    <path d="M12 24 H36" strokeWidth={1.1} />
    <path d="M4 41 H44" />
  </CustomIcon>
);

const LotusLeafIcon: FC = () => (
  <CustomIcon>
    <path d="M24 6 C32 13 32 25 24 33 C16 25 16 13 24 6 Z" />
    <path d="M24 11 V36" strokeWidth={1.1} />
    <path d="M24 17 L28 13.5 M24 22 L29 18 M24 27 L28.5 23.5 M24 17 L20 13.5 M24 22 L19 18 M24 27 L19.5 23.5" strokeWidth={1} />
    <path d="M21 33 C13 34 7.5 29 6.5 22 C13 21.5 18.5 25 21 33 Z" />
    <path d="M27 33 C35 34 40.5 29 41.5 22 C35 21.5 29.5 25 27 33 Z" />
    <path d="M24 36 V42" />
  </CustomIcon>
);

const LaurelIcon: FC = () => (
  <svg viewBox="0 0 64 36" width="100%" height="100%" aria-hidden>
    <path
      d="M6 28 C20 25 38 18 58 8"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
    />
    {[
      { x: 14, y: 26, r: -125 },
      { x: 17, y: 25.5, r: 35 },
      { x: 25, y: 22.5, r: -120 },
      { x: 28, y: 22, r: 30 },
      { x: 36, y: 18.5, r: -115 },
      { x: 39, y: 17, r: 25 },
      { x: 47, y: 13, r: -110 },
      { x: 49.5, y: 12, r: 20 },
    ].map((leaf) => (
      <path
        key={`${leaf.x}-${leaf.y}`}
        d={LEAF_PATH}
        fill="currentColor"
        transform={`translate(${leaf.x} ${leaf.y}) rotate(${leaf.r}) scale(0.62)`}
      />
    ))}
    <path d={LEAF_PATH} fill="currentColor" transform="translate(58 8) rotate(-25) scale(0.42)" />
  </svg>
);

function lucide(Icon: LucideIcon): FC {
  const Wrapped: FC = () => (
    <Icon width="100%" height="100%" strokeWidth={1.4} aria-hidden />
  );
  return Wrapped;
}

const TEMPLATE_ICONS: Record<TemplateIconName, FC> = {
  sprig: SprigIcon,
  "olive-branch": OliveBranchIcon,
  "cocktail-seal": CocktailSealIcon,
  facade: FacadeIcon,
  "chef-hat": lucide(ChefHat),
  "lotus-leaf": LotusLeafIcon,
  laurel: LaurelIcon,
  anchor: lucide(Anchor),
  crown: lucide(Crown),
  scissors: lucide(Scissors),
  coffee: lucide(Coffee),
  wine: lucide(Wine),
  utensils: lucide(UtensilsCrossed),
  bed: lucide(BedDouble),
  sparkles: lucide(Sparkles),
  star: lucide(Star),
};

export function TemplateIconArt({
  icon,
  color,
}: {
  icon: TemplateIconName;
  color: string;
}) {
  const Icon = TEMPLATE_ICONS[icon] ?? SprigIcon;
  return (
    <div className="size-full" style={{ color }}>
      <Icon />
    </div>
  );
}

// --- scan / tip / review row icons --------------------------------------------------

export const ScanArt: FC = () => (
  <CustomIcon>
    <path d="M8 17 V10 A2 2 0 0 1 10 8 H17 M31 8 H38 A2 2 0 0 1 40 10 V17 M40 31 V38 A2 2 0 0 1 38 40 H31 M17 40 H10 A2 2 0 0 1 8 38 V31" strokeWidth={2.4} />
    <rect x="15" y="15" width="18" height="18" rx="2" strokeWidth={2.2} />
    <path d="M12 24 H36" strokeWidth={2.2} />
  </CustomIcon>
);

export const TipArt: FC = () => (
  <CustomIcon>
    <path d="M17 16 V13 A7 7 0 0 1 31 13 V16" strokeWidth={2.4} />
    <path d="M10 18 H38 L35.5 39 A3 3 0 0 1 32.5 41.5 H15.5 A3 3 0 0 1 12.5 39 Z" strokeWidth={2.4} />
    <circle cx="24" cy="29" r="4.5" strokeWidth={2.2} />
  </CustomIcon>
);

export const ReviewArt: FC = () => (
  <CustomIcon>
    <path d="M9 12 L17 8 L24 12 L31 8 L39 12 V38 A3 3 0 0 1 36 41 H12 A3 3 0 0 1 9 38 Z" strokeWidth={2.4} />
    <path d="M16 25 L22 31 L33 19" strokeWidth={2.6} />
  </CustomIcon>
);

// --- frames -------------------------------------------------------------------

function framePath(
  shape: TemplateFrameShape,
  w: number,
  h: number,
  inset: number,
  radius: number,
  archHeight: number,
): string {
  const l = inset;
  const t = inset;
  const r = w - inset;
  const b = h - inset;

  if (shape === "notched") {
    const n = Math.min(radius, (r - l) / 2, (b - t) / 2);
    return [
      `M${l + n} ${t}`,
      `H${r - n}`,
      `A${n} ${n} 0 0 0 ${r} ${t + n}`,
      `V${b - n}`,
      `A${n} ${n} 0 0 0 ${r - n} ${b}`,
      `H${l + n}`,
      `A${n} ${n} 0 0 0 ${l} ${b - n}`,
      `V${t + n}`,
      `A${n} ${n} 0 0 0 ${l + n} ${t}`,
      "Z",
    ].join(" ");
  }

  if (shape === "arch") {
    const a = Math.min(archHeight, b - t);
    const rb = Math.min(radius, (r - l) / 2);
    const rx = (r - l) / 2;
    const bottom =
      rb > 0
        ? `V${b - rb} A${rb} ${rb} 0 0 1 ${r - rb} ${b} H${l + rb} A${rb} ${rb} 0 0 1 ${l} ${b - rb}`
        : `V${b} H${l}`;
    return `M${l} ${t + a} A${rx} ${a} 0 0 1 ${r} ${t + a} ${bottom} Z`;
  }

  const c = Math.min(radius, (r - l) / 2, (b - t) / 2);
  if (c <= 0) return `M${l} ${t} H${r} V${b} H${l} Z`;
  return [
    `M${l + c} ${t}`,
    `H${r - c}`,
    `A${c} ${c} 0 0 1 ${r} ${t + c}`,
    `V${b - c}`,
    `A${c} ${c} 0 0 1 ${r - c} ${b}`,
    `H${l + c}`,
    `A${c} ${c} 0 0 1 ${l} ${b - c}`,
    `V${t + c}`,
    `A${c} ${c} 0 0 1 ${l + c} ${t}`,
    "Z",
  ].join(" ");
}

export function TemplateFrameArt({
  shape,
  width,
  height,
  color,
  strokeWidth,
  radius,
  archHeight = 0,
}: {
  shape: TemplateFrameShape;
  width: number;
  height: number;
  color: string;
  strokeWidth: number;
  radius: number;
  archHeight?: number;
}) {
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="block overflow-visible"
      aria-hidden
    >
      <path
        d={framePath(shape, width, height, strokeWidth / 2, radius, archHeight)}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </svg>
  );
}

// --- decorations --------------------------------------------------------------------

interface LeafPlacement {
  x: number;
  y: number;
  angle: number;
  scale: number;
  light: boolean;
}

/** Point + tangent angle on a quadratic Bezier at t. */
function onQuad(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  t: number,
): { x: number; y: number; angle: number } {
  const mt = 1 - t;
  const x = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0];
  const y = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1];
  const dx = 2 * mt * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0]);
  const dy = 2 * mt * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1]);
  return { x, y, angle: (Math.atan2(dy, dx) * 180) / Math.PI };
}

function leavesAlong(
  p0: [number, number],
  p1: [number, number],
  p2: [number, number],
  count: number,
  spread: number,
  baseScale: number,
): LeafPlacement[] {
  const leaves: LeafPlacement[] = [];
  for (let i = 0; i < count; i += 1) {
    const t = 0.08 + (i / (count - 1)) * 0.88;
    const point = onQuad(p0, p1, p2, t);
    const side = i % 2 === 0 ? 1 : -1;
    leaves.push({
      x: point.x,
      y: point.y,
      angle: point.angle + side * spread,
      // Leaves taper toward the tip of the branch.
      scale: baseScale * (1.15 - t * 0.45),
      light: i % 3 === 1,
    });
  }
  return leaves;
}

const OLIVE_STEM: [[number, number], [number, number], [number, number]] = [
  [-4, -2],
  [30, 52],
  [96, 88],
];
const OLIVE_LEAVES = leavesAlong(...OLIVE_STEM, 13, 48, 1.05);

const VINE_STEM: [[number, number], [number, number], [number, number]] = [
  [50, 200],
  [30, 100],
  [55, 0],
];
const VINE_LEAVES = leavesAlong(...VINE_STEM, 16, 55, 1.3);

function LeafCluster({
  leaves,
  color,
  secondaryColor,
}: {
  leaves: LeafPlacement[];
  color: string;
  secondaryColor: string;
}) {
  return (
    <>
      {leaves.map((leaf, index) => (
        <path
          key={index}
          d={LEAF_PATH}
          fill={leaf.light ? secondaryColor : color}
          fillOpacity={leaf.light ? 0.9 : 0.85}
          transform={`translate(${leaf.x.toFixed(2)} ${leaf.y.toFixed(2)}) rotate(${leaf.angle.toFixed(1)}) scale(${leaf.scale.toFixed(3)})`}
        />
      ))}
    </>
  );
}

function Waves({
  width,
  height,
  color,
}: {
  width: number;
  height: number;
  color: string;
}) {
  const rows = 4;
  const wavelength = 14;
  const amplitude = 2.2;
  const gap = height / rows;
  const paths = Array.from({ length: rows }, (_, row) => {
    const y = gap * row + gap / 2;
    let d = `M0 ${y}`;
    for (let x = 0; x < width; x += wavelength) {
      d += ` q${wavelength / 4} ${-amplitude} ${wavelength / 2} 0 t${wavelength / 2} 0`;
    }
    return d;
  });
  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className="block"
      aria-hidden
    >
      {paths.map((d, index) => (
        <path key={index} d={d} fill="none" stroke={color} strokeWidth={1} />
      ))}
    </svg>
  );
}

export function TemplateDecorationArt({
  variant,
  width,
  height,
  color,
  secondaryColor,
  flipX,
  flipY,
}: {
  variant: TemplateDecorationVariant;
  width: number;
  height: number;
  color: string;
  secondaryColor?: string;
  flipX?: boolean;
  flipY?: boolean;
}) {
  const transform =
    flipX || flipY ? `scale(${flipX ? -1 : 1}, ${flipY ? -1 : 1})` : undefined;

  if (variant === "waves") {
    return (
      <div style={{ transform }}>
        <Waves width={width} height={height} color={color} />
      </div>
    );
  }

  const isVine = variant === "vine";
  const stem = isVine ? VINE_STEM : OLIVE_STEM;
  return (
    <svg
      width={width}
      height={height}
      viewBox={isVine ? "0 0 100 200" : "0 0 100 100"}
      preserveAspectRatio="none"
      style={{ transform }}
      className="block overflow-visible"
      aria-hidden
    >
      <path
        d={`M${stem[0].join(" ")} Q${stem[1].join(" ")} ${stem[2].join(" ")}`}
        fill="none"
        stroke={color}
        strokeWidth={1.1}
        strokeLinecap="round"
      />
      <LeafCluster
        leaves={isVine ? VINE_LEAVES : OLIVE_LEAVES}
        color={color}
        secondaryColor={secondaryColor ?? color}
      />
    </svg>
  );
}

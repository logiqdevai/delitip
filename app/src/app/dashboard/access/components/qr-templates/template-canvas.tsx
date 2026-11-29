import { forwardRef, type CSSProperties } from "react";
import { templateFontVariables } from "@/app/dashboard/access/components/qr-templates/template-fonts";
import { TemplateElementRenderer } from "@/app/dashboard/access/components/qr-templates/template-element-renderer";
import type {
  TemplateCanvasConfig,
  TemplateElement,
  TemplateStructuralShape,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";
import type { Store } from "@/features/stores/interfaces/stores.interfaces";
import { cn } from "@/lib/utils";

export const TEMPLATE_CANVAS_WIDTH = 300;
export const TEMPLATE_CANVAS_HEIGHT = 450;

export interface TemplateCanvasProps {
  elements: TemplateElement[];
  canvas: TemplateCanvasConfig;
  structural: TemplateStructuralShape;
  store: Store;
  qrLabel: string;
  qrObjectUrl: string;
  logoObjectUrl?: string | null;
  className?: string;
}

/** The card's die-cut outline (rounded, soft-top or arched), as CSS radii. */
export function structuralRadii(shape: TemplateStructuralShape): CSSProperties {
  const corner = shape.cornerRadius ?? 0;
  if (shape.archHeight) {
    const top = `${TEMPLATE_CANVAS_WIDTH / 2}px ${shape.archHeight}px`;
    return {
      borderTopLeftRadius: top,
      borderTopRightRadius: top,
      borderBottomLeftRadius: corner,
      borderBottomRightRadius: corner,
    };
  }
  const top = shape.topCornerRadius ?? corner;
  return {
    borderTopLeftRadius: top,
    borderTopRightRadius: top,
    borderBottomLeftRadius: corner,
    borderBottomRightRadius: corner,
  };
}

// The single rendering engine for the editor canvas, the gallery previews and
// the PDF export (via downloadTemplatePdf, which rasterizes exactly this
// node). Editor chrome (selection outlines, drag/resize handles) must render
// as a SIBLING of this component, never nested inside it, so exports stay
// free of editor UI.
export const TemplateCanvas = forwardRef<HTMLDivElement, TemplateCanvasProps>(
  (
    {
      elements,
      canvas,
      structural,
      store,
      qrLabel,
      qrObjectUrl,
      logoObjectUrl,
      className,
    },
    ref,
  ) => (
    <div
      ref={ref}
      style={{
        width: TEMPLATE_CANVAS_WIDTH,
        height: TEMPLATE_CANVAS_HEIGHT,
        backgroundColor: canvas.backgroundColor,
        ...structuralRadii(structural),
      }}
      className={cn("relative overflow-hidden", templateFontVariables, className)}
    >
      {elements.map((element) => (
        <TemplateElementRenderer
          key={element.id}
          element={element}
          store={store}
          qrLabel={qrLabel}
          qrObjectUrl={qrObjectUrl}
          logoObjectUrl={logoObjectUrl}
        />
      ))}
    </div>
  ),
);
TemplateCanvas.displayName = "TemplateCanvas";

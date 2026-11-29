import type { CSSProperties, FC } from "react";
import {
  ScanTipReviewRow,
  TemplateBrandMark,
  TemplateQrBlock,
} from "@/app/dashboard/access/components/qr-templates/qr-template-shared";
import {
  TemplateDecorationArt,
  TemplateFrameArt,
  TemplateIconArt,
} from "@/app/dashboard/access/components/qr-templates/template-artwork";
import { TEMPLATE_FONT_STACKS } from "@/app/dashboard/access/components/qr-templates/template-fonts";
import type { TemplateElement } from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";
import type { Store } from "@/features/stores/interfaces/stores.interfaces";
import { tr } from "@/lib/i18n-runtime";

interface TemplateElementRendererProps {
  element: TemplateElement;
  store: Store;
  qrLabel: string;
  qrObjectUrl: string;
  logoObjectUrl?: string | null;
}

function positionStyle(element: TemplateElement): CSSProperties {
  return {
    position: "absolute",
    left: element.x,
    top: element.y,
    width: element.width,
    height: element.height,
  };
}

export const TemplateElementRenderer: FC<TemplateElementRendererProps> = ({
  element,
  store,
  qrLabel,
  qrObjectUrl,
  logoObjectUrl,
}) => {
  switch (element.kind) {
    case "text":
      return (
        <div
          style={{
            ...positionStyle(element),
            color: element.color,
            fontFamily:
              TEMPLATE_FONT_STACKS[element.fontFamily] ?? TEMPLATE_FONT_STACKS.sans,
            fontSize: element.fontSize,
            fontWeight: element.fontWeight,
            fontStyle: element.italic ? "italic" : undefined,
            textAlign: element.align,
            letterSpacing: element.letterSpacing,
            textTransform: element.uppercase ? "uppercase" : undefined,
            lineHeight: element.lineHeight ?? 1.25,
            whiteSpace: "pre-line",
            overflowWrap: "break-word",
            ...(element.lineClamp
              ? {
                  display: "-webkit-box",
                  WebkitLineClamp: element.lineClamp,
                  WebkitBoxOrient: "vertical",
                  overflow: "hidden",
                }
              : {}),
          }}
        >
          {element.content}
        </div>
      );

    case "image":
      return (
        <div style={positionStyle(element)}>
          <TemplateBrandMark
            store={store}
            logoObjectUrl={logoObjectUrl}
            color={element.iconColor}
            shape={element.shape}
            backdrop={element.backdrop}
            size={element.width}
          />
        </div>
      );

    case "icon":
      return (
        <div style={positionStyle(element)}>
          {element.useLogo && logoObjectUrl ? (
            <img src={logoObjectUrl} alt="" className="size-full object-contain" />
          ) : (
            <TemplateIconArt icon={element.icon} color={element.color} />
          )}
        </div>
      );

    case "qr":
      return (
        <div style={positionStyle(element)}>
          <TemplateQrBlock
            qrObjectUrl={qrObjectUrl}
            qrLabel={qrLabel}
            size={element.width}
            borderColor={element.borderColor}
          />
        </div>
      );

    case "iconRow":
      return (
        <div style={positionStyle(element)}>
          <ScanTipReviewRow
            color={element.color}
            labelFontSize={element.labelFontSize}
            labels={
              element.labels ?? [
                tr("dashboard.access.templateEditor.content.scan"),
                tr("dashboard.access.templateEditor.content.tip"),
                tr("dashboard.access.templateEditor.content.review"),
              ]
            }
          />
        </div>
      );

    case "band":
      return (
        <div
          style={{
            ...positionStyle(element),
            backgroundColor: element.color,
            borderTopLeftRadius: element.borderRadius?.topLeft,
            borderTopRightRadius: element.borderRadius?.topRight,
            borderBottomLeftRadius: element.borderRadius?.bottomLeft,
            borderBottomRightRadius: element.borderRadius?.bottomRight,
          }}
        />
      );

    case "frame":
      return (
        <div style={{ ...positionStyle(element), pointerEvents: "none" }}>
          <TemplateFrameArt
            shape={element.shape}
            width={element.width}
            height={element.height}
            color={element.color}
            strokeWidth={element.strokeWidth}
            radius={element.radius}
            archHeight={element.archHeight}
          />
        </div>
      );

    case "decoration":
      return (
        <div style={{ ...positionStyle(element), pointerEvents: "none" }}>
          <TemplateDecorationArt
            variant={element.variant}
            width={element.width}
            height={element.height}
            color={element.color}
            secondaryColor={element.secondaryColor}
            flipX={element.flipX}
            flipY={element.flipY}
          />
        </div>
      );
  }
};

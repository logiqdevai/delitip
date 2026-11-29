"use client";

import type { FC, ReactNode } from "react";
import { useTranslations } from "next-intl";
import { AlignCenter, AlignLeft, AlignRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ColorPicker } from "@/components/ui/color-picker";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberPicker } from "@/components/ui/number-picker";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { TemplateIconArt } from "@/app/dashboard/access/components/qr-templates/template-artwork";
import { useTemplateEditor } from "@/app/dashboard/access/components/qr-templates/template-editor/template-editor-provider";
import { TemplateFontFamilyFormOptions } from "@/config/constants/dropdowns/qr-templates/template-font-family-form.options";
import { TemplateIconFormOptions } from "@/config/constants/dropdowns/qr-templates/template-icon-form.options";
import type {
  TemplateElement,
  TemplateElementPatch,
  TemplateFontFamily,
  TemplateFontWeight,
  TemplateTextAlign,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";
import { tr } from "@/lib/i18n-runtime";
import { cn } from "@/lib/utils";

const FONT_WEIGHT_OPTIONS: TemplateFontWeight[] = [400, 500, 600, 700, 800];

const ALIGN_OPTIONS: {
  value: TemplateTextAlign;
  icon: typeof AlignLeft;
  labelKey: string;
}[] = [
  { value: "left", icon: AlignLeft, labelKey: "alignLeft" },
  { value: "center", icon: AlignCenter, labelKey: "alignCenter" },
  { value: "right", icon: AlignRight, labelKey: "alignRight" },
];

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  );
}

function ToggleRow({
  id,
  label,
  checked,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <Label htmlFor={id}>{label}</Label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(value) => onChange(value === true)}
      />
    </div>
  );
}

function GeometryFields() {
  const t = useTranslations("dashboard.access.templateEditor.inspector");
  const { selectedElement, updateElement } = useTemplateEditor();
  if (!selectedElement) return null;
  const el = selectedElement;

  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label={t("x")}>
        <NumberPicker
          size="sm"
          value={Math.round(el.x)}
          min={-500}
          max={800}
          onChange={(x) => updateElement(el.id, { x })}
        />
      </Field>
      <Field label={t("y")}>
        <NumberPicker
          size="sm"
          value={Math.round(el.y)}
          min={-500}
          max={800}
          onChange={(y) => updateElement(el.id, { y })}
        />
      </Field>
      <Field label={t("width")}>
        <NumberPicker
          size="sm"
          value={Math.round(el.width)}
          min={1}
          max={800}
          onChange={(width) => updateElement(el.id, { width })}
        />
      </Field>
      <Field label={t("height")}>
        <NumberPicker
          size="sm"
          value={Math.round(el.height)}
          min={1}
          max={800}
          onChange={(height) => updateElement(el.id, { height })}
        />
      </Field>
    </div>
  );
}

/** The default value of one color field on the selected element, for the picker's "Reset". */
function useDefaultColor(
  el: TemplateElement,
  key: "color" | "secondaryColor" | "borderColor",
): string | undefined {
  const { defaultElements } = useTemplateEditor();
  const match = defaultElements.find((item) => item.id === el.id) as
    | Record<string, unknown>
    | undefined;
  const value = match?.[key];
  return typeof value === "string" ? value : undefined;
}

function ColorField({
  el,
  field = "color",
  label,
  value,
  update,
}: {
  el: TemplateElement;
  field?: "color" | "secondaryColor" | "borderColor";
  label: string;
  value: string;
  update: (patch: TemplateElementPatch) => void;
}) {
  const defaultValue = useDefaultColor(el, field);
  return (
    <ColorPicker
      label={label}
      value={value}
      defaultValue={defaultValue}
      onChange={(color) => update({ [field]: color } as TemplateElementPatch)}
    />
  );
}

export const TemplateInspectorPanel: FC = () => {
  const t = useTranslations("dashboard.access.templateEditor.inspector");
  const {
    selectedElement,
    canvas,
    updateCanvas,
    updateElement,
    defaultCanvas,
    logoObjectUrl,
  } = useTemplateEditor();

  if (!selectedElement) {
    return (
      <div className="space-y-4 p-4">
        <h3 className="text-sm font-bold text-ink-charcoal">{t("background")}</h3>
        <ColorPicker
          label={t("cardBackground")}
          value={canvas.backgroundColor}
          defaultValue={defaultCanvas.backgroundColor}
          onChange={(backgroundColor) => updateCanvas({ backgroundColor })}
        />
        <p className="text-xs text-zinc-400">{t("selectHint")}</p>
      </div>
    );
  }

  const el = selectedElement;
  const update = (patch: TemplateElementPatch) => updateElement(el.id, patch);

  return (
    <div className="space-y-5 p-4">
      {el.kind === "text" ? (
        <>
          <Field label={t("text")}>
            <Textarea
              rows={3}
              value={el.content}
              onChange={(event) => update({ content: event.target.value })}
            />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("font")}>
              <Select
                value={el.fontFamily}
                onValueChange={(value) =>
                  update({ fontFamily: value as TemplateFontFamily })
                }
              >
                <SelectTrigger size="sm" className="w-full" aria-label={t("font")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {TemplateFontFamilyFormOptions.map((option) => (
                    <SelectItem key={option.id} value={option.id}>
                      {tr(option.labelKey)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label={t("weight")}>
              <Select
                value={String(el.fontWeight)}
                onValueChange={(value) =>
                  update({ fontWeight: Number(value) as TemplateFontWeight })
                }
              >
                <SelectTrigger size="sm" className="w-full" aria-label={t("weight")}>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {FONT_WEIGHT_OPTIONS.map((weight) => (
                    <SelectItem key={weight} value={String(weight)}>
                      {t(`fontWeights.${weight}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("size")}>
              <NumberPicker
                size="sm"
                value={el.fontSize}
                min={8}
                max={96}
                step={0.5}
                onChange={(fontSize) => update({ fontSize })}
              />
            </Field>
            <Field label={t("letterSpacing")}>
              <NumberPicker
                size="sm"
                value={el.letterSpacing}
                min={-2}
                max={20}
                step={0.5}
                onChange={(letterSpacing) => update({ letterSpacing })}
              />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("lineHeight")}>
              <NumberPicker
                size="sm"
                value={el.lineHeight ?? 1.25}
                min={0.8}
                max={3}
                step={0.05}
                onChange={(lineHeight) => update({ lineHeight })}
              />
            </Field>
            <Field label={t("align")}>
              <div className="flex gap-1">
                {ALIGN_OPTIONS.map(({ value, icon: Icon, labelKey }) => (
                  <Button
                    key={value}
                    type="button"
                    size="icon-sm"
                    variant={el.align === value ? "secondary" : "outline"}
                    aria-label={t(labelKey)}
                    onClick={() => update({ align: value })}
                  >
                    <Icon className="size-3.5" />
                  </Button>
                ))}
              </div>
            </Field>
          </div>
          <ColorField el={el} label={t("color")} value={el.color} update={update} />
          <ToggleRow
            id="uppercase-switch"
            label={t("uppercase")}
            checked={el.uppercase}
            onChange={(uppercase) => update({ uppercase })}
          />
          <ToggleRow
            id="italic-switch"
            label={t("italic")}
            checked={el.italic ?? false}
            onChange={(italic) => update({ italic })}
          />
        </>
      ) : null}

      {el.kind === "icon" ? (
        <>
          <Field label={t("emblem")}>
            <div className="grid grid-cols-4 gap-1.5">
              {TemplateIconFormOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  title={tr(option.labelKey)}
                  aria-label={tr(option.labelKey)}
                  aria-pressed={el.icon === option.id}
                  disabled={el.useLogo && !!logoObjectUrl}
                  onClick={() => update({ icon: option.id })}
                  className={cn(
                    "flex aspect-square items-center justify-center rounded-lg border p-2 transition-colors disabled:opacity-40",
                    el.icon === option.id
                      ? "border-brand-600 bg-brand-50"
                      : "border-zinc-200 hover:bg-zinc-50",
                  )}
                >
                  <TemplateIconArt icon={option.id} color="#27272a" />
                </button>
              ))}
            </div>
          </Field>
          <ColorField el={el} label={t("color")} value={el.color} update={update} />
          <ToggleRow
            id="use-logo-switch"
            label={t("useLogo")}
            checked={el.useLogo}
            disabled={!logoObjectUrl}
            onChange={(useLogo) => update({ useLogo })}
          />
          {!logoObjectUrl ? (
            <p className="text-xs text-zinc-400">{t("useLogoHint")}</p>
          ) : null}
        </>
      ) : null}

      {el.kind === "qr" ? (
        <>
          <ToggleRow
            id="qr-border-switch"
            label={t("qrBorder")}
            checked={!!el.borderColor}
            onChange={(on) => update({ borderColor: on ? "#a3a3a3" : undefined })}
          />
          {el.borderColor ? (
            <ColorField
              el={el}
              field="borderColor"
              label={t("color")}
              value={el.borderColor}
              update={update}
            />
          ) : null}
        </>
      ) : null}

      {el.kind === "iconRow" ? (
        <>
          <Field label={t("labels")}>
            <div className="space-y-1.5">
              {[0, 1, 2].map((index) => (
                <Input
                  key={index}
                  value={el.labels?.[index] ?? ""}
                  maxLength={40}
                  onChange={(event) => {
                    const labels = [...(el.labels ?? ["", "", ""])];
                    labels[index] = event.target.value;
                    update({ labels });
                  }}
                />
              ))}
            </div>
          </Field>
          <ColorField el={el} label={t("color")} value={el.color} update={update} />
          <Field label={t("labelSize")}>
            <NumberPicker
              size="sm"
              value={el.labelFontSize}
              min={6}
              max={20}
              step={0.5}
              onChange={(labelFontSize) => update({ labelFontSize })}
            />
          </Field>
        </>
      ) : null}

      {el.kind === "band" ? (
        <ColorField el={el} label={t("color")} value={el.color} update={update} />
      ) : null}

      {el.kind === "frame" ? (
        <>
          <ColorField el={el} label={t("color")} value={el.color} update={update} />
          <div className="grid grid-cols-2 gap-3">
            <Field label={t("strokeWidth")}>
              <NumberPicker
                size="sm"
                value={el.strokeWidth}
                min={0.5}
                max={8}
                step={0.5}
                onChange={(strokeWidth) => update({ strokeWidth })}
              />
            </Field>
            <Field label={t("cornerRadius")}>
              <NumberPicker
                size="sm"
                value={el.radius}
                min={0}
                max={60}
                onChange={(radius) => update({ radius })}
              />
            </Field>
          </div>
        </>
      ) : null}

      {el.kind === "decoration" ? (
        <>
          <ColorField el={el} label={t("color")} value={el.color} update={update} />
          {el.secondaryColor ? (
            <ColorField
              el={el}
              field="secondaryColor"
              label={t("accentColor")}
              value={el.secondaryColor}
              update={update}
            />
          ) : null}
          <ToggleRow
            id="flip-x-switch"
            label={t("flipX")}
            checked={el.flipX ?? false}
            onChange={(flipX) => update({ flipX })}
          />
          <ToggleRow
            id="flip-y-switch"
            label={t("flipY")}
            checked={el.flipY ?? false}
            onChange={(flipY) => update({ flipY })}
          />
        </>
      ) : null}

      <div className="border-t border-zinc-100 pt-4">
        <p className="mb-2 text-xs font-semibold text-zinc-500">
          {t("positionSize")}
        </p>
        <GeometryFields />
      </div>
    </div>
  );
};

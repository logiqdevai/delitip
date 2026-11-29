import type { TemplateFontFamily } from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";

export const TemplateFontFamilyFormOptions: {
  id: TemplateFontFamily;
  labelKey: string;
}[] = [
  { id: "display", labelKey: "dashboard.access.templateEditor.inspector.display" },
  { id: "serif", labelKey: "dashboard.access.templateEditor.inspector.serif" },
  { id: "sans", labelKey: "dashboard.access.templateEditor.inspector.sans" },
  { id: "script", labelKey: "dashboard.access.templateEditor.inspector.script" },
];

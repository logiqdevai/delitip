import {
  TemplateIconNames,
  type TemplateIconName,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";

export const TemplateIconFormOptions: {
  id: TemplateIconName;
  labelKey: string;
}[] = Object.values(TemplateIconNames).map((id) => ({
  id,
  labelKey: `dashboard.access.templateEditor.icons.${id}`,
}));

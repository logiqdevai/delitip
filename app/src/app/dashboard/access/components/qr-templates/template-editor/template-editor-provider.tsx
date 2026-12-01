"use client";

import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type FC,
  type ReactNode,
} from "react";
import { useLocale } from "next-intl";
import {
  buildDefaultCanvas,
  buildDefaultElements,
  getTemplateStructuralShape,
} from "@/features/qr-templates/config/qr-template-layouts.config";
import {
  toTemplateLocale,
  type TemplateLocale,
} from "@/features/qr-templates/config/qr-template-copy";
import { QR_TEMPLATES } from "@/features/qr-templates/config/qr-templates.config";
import { useQrTemplateAssets } from "@/features/qr-templates/hooks/use-qr-template-assets";
import {
  useQrTemplateCustomization,
  useResetQrTemplateCustomization,
  useSaveQrTemplateCustomization,
} from "@/features/qr-templates/hooks/use-qr-template-customization";
import type {
  TemplateCanvasConfig,
  TemplateElement,
  TemplateElementPatch,
  TemplateStructuralShape,
} from "@/features/qr-templates/interfaces/qr-template-elements.interfaces";
import type { QrTemplateId } from "@/features/qr-templates/interfaces/qr-templates.interfaces";
import type { Store } from "@/features/stores/interfaces/stores.interfaces";

export type TemplateEditorView = "gallery" | "editor";

const sameLabels = (a: string[] | undefined, b: string[] | undefined) =>
  !!a && !!b && a.length === b.length && a.every((label, i) => label === b[i]);

/**
 * Which language a saved design's printed copy is in, so the selector shows
 * the truth instead of the app language. Scores each language by how many
 * text elements still hold its built-in copy; a tie keeps `fallback`.
 */
function detectContentLocale(
  elements: TemplateElement[],
  templateId: QrTemplateId,
  store: Store,
  fallback: TemplateLocale,
): TemplateLocale {
  const score = (locale: TemplateLocale) => {
    const defaults = buildDefaultElements(templateId, store, locale);
    return elements.filter((element) =>
      defaults.some(
        (d) =>
          d.kind === "text" &&
          element.kind === "text" &&
          d.id === element.id &&
          d.content === element.content,
      ),
    ).length;
  };
  const en = score("en");
  const el = score("el");
  if (en === el) return fallback;
  return en > el ? "en" : "el";
}

interface TemplateEditorContextValue {
  store: Store;
  qrLabel: string;
  /** Language of the printed copy (headline, caption, Scan/Tip/Review). Independent of the app language. */
  contentLocale: TemplateLocale;
  /** Switches the language, translating only text that still holds the built-in copy; edited text is kept. */
  setContentLocale: (locale: TemplateLocale) => void;
  view: TemplateEditorView;
  /** Opens a template from the gallery in the editor. */
  openTemplate: (id: QrTemplateId) => void;
  /** Leaves the editor for the gallery (callers gate unsaved changes). */
  backToGallery: () => void;
  templateId: QrTemplateId;
  elements: TemplateElement[];
  canvas: TemplateCanvasConfig;
  /** This store's actual default colors/content for the current template - used as the "Reset" target for individual color/text fields, as opposed to resetToDefault() which discards the whole saved customization. */
  defaultElements: TemplateElement[];
  defaultCanvas: TemplateCanvasConfig;
  structural: TemplateStructuralShape;
  selectedElementId: string | null;
  selectedElement: TemplateElement | null;
  selectElement: (id: string | null) => void;
  updateElement: (id: string, patch: TemplateElementPatch) => void;
  updateCanvas: (patch: Partial<TemplateCanvasConfig>) => void;
  isDirty: boolean;
  isReady: boolean;
  isLoading: boolean;
  isSaving: boolean;
  isResetting: boolean;
  save: () => Promise<void>;
  resetToDefault: () => Promise<void>;
  qrObjectUrl: string | null;
  logoObjectUrl: string | null;
  assetsError: string | null;
}

const TemplateEditorContext = createContext<TemplateEditorContextValue | null>(
  null,
);

export function useTemplateEditor(): TemplateEditorContextValue {
  const ctx = useContext(TemplateEditorContext);
  if (!ctx) {
    throw new Error(
      "useTemplateEditor must be used within a TemplateEditorProvider",
    );
  }
  return ctx;
}

interface TemplateEditorProviderProps {
  store: Store;
  qrLabel: string;
  tipUrl: string;
  open: boolean;
  children: ReactNode;
}

export const TemplateEditorProvider: FC<TemplateEditorProviderProps> = ({
  store,
  qrLabel,
  tipUrl,
  open,
  children,
}) => {
  const appLocale = toTemplateLocale(useLocale());
  const [contentLocale, setContentLocaleState] =
    useState<TemplateLocale>(appLocale);
  const [view, setView] = useState<TemplateEditorView>("gallery");
  const [templateId, setTemplateId] = useState<QrTemplateId>(QR_TEMPLATES[0].id);
  const [elements, setElements] = useState<TemplateElement[]>([]);
  const [canvas, setCanvas] = useState<TemplateCanvasConfig>(() =>
    buildDefaultCanvas(QR_TEMPLATES[0].id),
  );
  const [selectedElementId, setSelectedElementId] = useState<string | null>(
    null,
  );
  const [isDirty, setIsDirty] = useState(false);
  const [loadedTemplateId, setLoadedTemplateId] = useState<QrTemplateId | null>(
    null,
  );

  const inEditor = open && view === "editor";
  const query = useQrTemplateCustomization(store.id, templateId, inEditor);
  const saveMutation = useSaveQrTemplateCustomization(store.id, templateId);
  const resetMutation = useResetQrTemplateCustomization(store.id, templateId);
  const {
    qrObjectUrl,
    logoObjectUrl,
    error: assetsError,
  } = useQrTemplateAssets(open ? tipUrl : null, store.logo_document?.url);

  // Seed local editable state once per opened template - from a saved
  // customization if one exists, else the built-in defaults. Deliberately NOT
  // re-run on every query refetch (e.g. window refocus), so it never clobbers
  // in-progress, unsaved edits.
  useEffect(() => {
    if (!inEditor) return;
    if (query.isPending) return;
    if (loadedTemplateId === templateId) return;

    const saved = query.data;
    if (saved) {
      setContentLocaleState(
        detectContentLocale(saved.elements, templateId, store, appLocale),
      );
    }
    setElements(
      saved ? saved.elements : buildDefaultElements(templateId, store, contentLocale),
    );
    setCanvas(saved ? saved.canvas : buildDefaultCanvas(templateId));
    setSelectedElementId(null);
    setIsDirty(false);
    setLoadedTemplateId(templateId);
  }, [
    inEditor,
    templateId,
    query.data,
    query.isPending,
    loadedTemplateId,
    store,
    appLocale,
    contentLocale,
  ]);

  const openTemplate = (id: QrTemplateId) => {
    setTemplateId(id);
    setLoadedTemplateId(null);
    setView("editor");
  };

  const backToGallery = () => {
    setView("gallery");
    setLoadedTemplateId(null);
    setSelectedElementId(null);
    setIsDirty(false);
  };

  const selectElement = (id: string | null) => setSelectedElementId(id);

  const updateElement = (id: string, patch: TemplateElementPatch) => {
    setElements((prev) =>
      prev.map((element) =>
        element.id === id
          ? ({ ...element, ...patch } as TemplateElement)
          : element,
      ),
    );
    setIsDirty(true);
  };

  const updateCanvas = (patch: Partial<TemplateCanvasConfig>) => {
    setCanvas((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const save = async () => {
    await saveMutation.mutateAsync({ canvas, elements });
    setIsDirty(false);
  };

  const resetToDefault = async () => {
    await resetMutation.mutateAsync();
    setElements(buildDefaultElements(templateId, store, contentLocale));
    setCanvas(buildDefaultCanvas(templateId));
    setSelectedElementId(null);
    setIsDirty(false);
  };

  const selectedElement = useMemo(
    () => elements.find((element) => element.id === selectedElementId) ?? null,
    [elements, selectedElementId],
  );

  const setContentLocale = (next: TemplateLocale) => {
    if (next === contentLocale) return;
    setContentLocaleState(next);
    if (view !== "editor" || loadedTemplateId !== templateId) return;

    // Translate only what still holds the built-in copy of the old language.
    const from = buildDefaultElements(templateId, store, contentLocale);
    const to = buildDefaultElements(templateId, store, next);
    const translated = elements.map((element): TemplateElement => {
      const before = from.find((d) => d.id === element.id);
      const after = to.find((d) => d.id === element.id);
      if (
        element.kind === "text" &&
        before?.kind === "text" &&
        after?.kind === "text" &&
        element.content === before.content
      ) {
        return { ...element, content: after.content };
      }
      if (
        element.kind === "iconRow" &&
        before?.kind === "iconRow" &&
        after?.kind === "iconRow" &&
        sameLabels(element.labels ?? before.labels, before.labels)
      ) {
        return { ...element, labels: after.labels };
      }
      return element;
    });
    if (translated.some((element, i) => element !== elements[i])) {
      setElements(translated);
      setIsDirty(true);
    }
  };

  const defaultElements = useMemo(
    () => buildDefaultElements(templateId, store, contentLocale),
    [templateId, store, contentLocale],
  );
  const defaultCanvas = useMemo(() => buildDefaultCanvas(templateId), [templateId]);

  const value: TemplateEditorContextValue = {
    store,
    qrLabel,
    contentLocale,
    setContentLocale,
    view,
    openTemplate,
    backToGallery,
    templateId,
    elements,
    canvas,
    defaultElements,
    defaultCanvas,
    structural: getTemplateStructuralShape(templateId),
    selectedElementId,
    selectedElement,
    selectElement,
    updateElement,
    updateCanvas,
    isDirty,
    isReady: loadedTemplateId === templateId,
    isLoading: query.isPending,
    isSaving: saveMutation.isPending,
    isResetting: resetMutation.isPending,
    save,
    resetToDefault,
    qrObjectUrl,
    logoObjectUrl,
    assetsError,
  };

  return (
    <TemplateEditorContext.Provider value={value}>
      {children}
    </TemplateEditorContext.Provider>
  );
};

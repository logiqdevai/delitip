import { z } from 'zod';

const HexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a 6-digit hex color');
// Loosely bounded on purpose: a drag/resize in progress can legitimately push
// an element slightly negative or past the 300x450 design canvas mid-edit.
const Coordinate = z.number().min(-2000).max(2000);
// Hairline rules are under 1px tall.
const Dimension = z.number().min(0.25).max(2000);

const TemplateElementBaseSchema = z.object({
    id: z.string().min(1).max(100),
    x: Coordinate,
    y: Coordinate,
    width: Dimension,
    height: Dimension,
});

export const TemplateTextElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('text'),
    content: z.string().max(500),
    fontFamily: z.enum(['sans', 'serif', 'display', 'script']),
    fontSize: z.number().min(8).max(96),
    fontWeight: z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)]),
    color: HexColor,
    align: z.enum(['left', 'center', 'right']),
    letterSpacing: z.number().min(-2).max(20),
    uppercase: z.boolean(),
    italic: z.boolean().optional(),
    lineHeight: z.number().min(0.5).max(4).optional(),
    lineClamp: z.number().min(1).max(10).optional(),
});

export const TemplateImageElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('image'),
    binding: z.literal('logo'),
    shape: z.enum(['circle', 'square']),
    backdrop: z.boolean(),
    iconColor: HexColor,
});

export const TemplateIconElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('icon'),
    icon: z.enum([
        'sprig',
        'olive-branch',
        'cocktail-seal',
        'facade',
        'chef-hat',
        'lotus-leaf',
        'laurel',
        'anchor',
        'crown',
        'scissors',
        'coffee',
        'wine',
        'utensils',
        'bed',
        'sparkles',
        'star',
    ]),
    color: HexColor,
    useLogo: z.boolean(),
});

export const TemplateQrElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('qr'),
    showBadge: z.boolean(),
    borderColor: HexColor.optional(),
});

export const TemplateIconRowElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('iconRow'),
    variant: z.literal('scan-tip-review'),
    color: HexColor,
    labelFontSize: z.number().min(6).max(32),
    labels: z.array(z.string().max(40)).max(3).optional(),
});

export const TemplateBandElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('band'),
    color: HexColor,
    borderRadius: z
        .object({
            topLeft: z.number().min(0).max(200),
            topRight: z.number().min(0).max(200),
            bottomLeft: z.number().min(0).max(200),
            bottomRight: z.number().min(0).max(200),
        })
        .optional(),
});

export const TemplateFrameElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('frame'),
    shape: z.enum(['rect', 'notched', 'arch']),
    color: HexColor,
    strokeWidth: z.number().min(0.25).max(12),
    radius: z.number().min(0).max(200),
    archHeight: z.number().min(0).max(450).optional(),
});

export const TemplateDecorationElementSchema = TemplateElementBaseSchema.extend({
    kind: z.literal('decoration'),
    variant: z.enum(['olive-branch', 'vine', 'waves']),
    color: HexColor,
    secondaryColor: HexColor.optional(),
    flipX: z.boolean().optional(),
    flipY: z.boolean().optional(),
});

export const TemplateElementSchema = z.discriminatedUnion('kind', [
    TemplateTextElementSchema,
    TemplateImageElementSchema,
    TemplateIconElementSchema,
    TemplateQrElementSchema,
    TemplateIconRowElementSchema,
    TemplateBandElementSchema,
    TemplateFrameElementSchema,
    TemplateDecorationElementSchema,
]);

export const TemplateCanvasConfigSchema = z.object({
    backgroundColor: HexColor,
});

export const UpsertQrTemplateCustomizationSchema = z.object({
    canvas: TemplateCanvasConfigSchema,
    elements: z.array(TemplateElementSchema).min(1).max(40),
});

export type TemplateElementType = z.infer<typeof TemplateElementSchema>;
export type TemplateCanvasConfigType = z.infer<typeof TemplateCanvasConfigSchema>;
export type UpsertQrTemplateCustomizationType = z.infer<typeof UpsertQrTemplateCustomizationSchema>;

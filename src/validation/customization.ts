import { z } from "zod"
import {
  projectFieldKeys,
  configurable,
  projectChoiceKeys,
  customFieldTargets,
  customFieldTypes,
} from "../domain/entities/customization"
import { uuidSchema } from "./schemas"

export const customFieldValuesSchema = z.record(
  uuidSchema,
  z.union([z.string(), z.number().finite(), z.boolean()]),
)
export const customFieldDefinitionSchema = z
  .object({
    id: uuidSchema,
    entity: z.enum(customFieldTargets),
    name: z.string().trim().min(1, "Veldnaam is verplicht."),
    type: z.enum(customFieldTypes),
    description: z.string(),
    required: z.boolean(),
    showInDetail: z.boolean(),
    availableInPortfolio: z.boolean(),
    options: z.array(z.string().trim().min(1)),
    order: z.number().int().nonnegative(),
    archived: z.boolean(),
  })
  .strict()
export const portfolioViewSchema = z
  .object({
    id: uuidSchema,
    name: z.string().trim().min(1, "Naam van de weergave is verplicht."),
    columns: z.array(z.string()).min(1),
    filters: z
      .object({
        search: z.string().optional(),
        scope: z.enum(["open", "closed", "all"]).optional(),
        chapterId: z.string().optional(),
        clusterId: z.string().optional(),
        status: z.string().optional(),
        phase: z.string().optional(),
        site: z.string().optional(),
        location: z.string().optional(),
        department: z.string().optional(),
        coordinatorActorId: z.string().optional(),
      })
      .strict()
      .transform((values) =>
        Object.fromEntries(
          Object.entries(values).filter(
            (entry): entry is [string, string] => entry[1] !== undefined,
          ),
        ),
      ),
    customFilters: z.record(uuidSchema, z.string()),
    sortBy: z.string(),
    sortDirection: z.enum(["asc", "desc"]),
    grouping: z.enum(["hierarchy", "none"]),
  })
  .strict()
const projectFieldKey = z.enum(projectFieldKeys)
export const projectFieldLayoutSchema = z
  .object({
    order: z.array(z.union([projectFieldKey, uuidSchema])),
    rules: z.array(
      z
        .object({
          key: projectFieldKey,
          showInDetail: z.boolean(),
          required: z.boolean(),
          availableInPortfolio: z.boolean(),
          strict: z.boolean(),
        })
        .strict()
        .refine(
          (r) =>
            (!r.required || r.showInDetail) &&
            (!r.strict || projectChoiceKeys.some((k) => k === r.key)),
        ),
    ),
  })
  .strict()
  .refine(
    (v) =>
      new Set(v.order).size === v.order.length &&
      new Set(v.rules.map((r) => r.key)).size === v.rules.length,
  )

const journalLabel = z
  .string()
  .trim()
  .min(1)
  .max(28)
  .regex(/^[^\r\n]+$/)
export const journalLabelsSchema = z
  .object({
    update: journalLabel,
    action: journalLabel,
    decision_request: journalLabel,
    decision: journalLabel,
  })
  .strict()
  .refine((labels) => {
    const names = [
      ...Object.values(labels),
      "Document",
      "Topics",
      "Alle soorten",
    ].map((label) => label.toLocaleLowerCase("nl"))
    return new Set(names).size === names.length
  })

export const customizationSchema = z
  .object({
    journalLabels: journalLabelsSchema.optional(),
    projectFields: projectFieldLayoutSchema.optional(),
    inactiveFields: z
      .array(
        z
          .object({
            entity: z.enum([
              "projects",
              "actors",
              "topics",
              "actions",
              "meetings",
            ]),
            key: z.string(),
            mode: z.enum(["archived", "removed"]),
          })
          .strict()
          .refine((f) => configurable(f.entity, f.key)),
      )
      .refine(
        (list) =>
          new Set(list.map((f) => f.entity + "." + f.key)).size === list.length,
      )
      .optional(),
    fields: z.array(customFieldDefinitionSchema),
    portfolioViews: z.array(portfolioViewSchema),
    selectedPortfolioViewId: uuidSchema.optional(),
  })
  .strict()

export const workspaceDetailsSchema = z
  .object({
    name: z.string().trim().max(100),
    organization: z.string().trim().max(120),
    description: z.string().trim().max(500),
    filePrefix: z
      .string()
      .trim()
      .max(80)
      .refine(
        (v) => !v || /^[\p{L}\p{M}\p{N} _-]+$/u.test(v),
        "Gebruik letters, cijfers, spaties, - of _. Laat de extensie weg.",
      ),
  })
  .passthrough()

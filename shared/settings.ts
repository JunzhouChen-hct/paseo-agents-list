import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";
import { agentIdPlaceholder } from "./insertion";

export { agentIdPlaceholder };

export const pluginName = "Agents list";
export const settingsScreenId = "agents-list-settings";

export const promptSettings = defineSettings({
  id: "prompt",
  scope: "host",
  version: 1,
  schema: z.object({
    insertionMode: z.enum(["prompt", "id"]).default("id"),
    insertionPrefix: z.string().default(""),
    prompt: z.string().default(`请用 Paseo 工具读取 Agent ${agentIdPlaceholder} 的历史消息，概括它在做什么和目前的进展。`),
  }),
});

export const sessionDisplaySettings = defineSettings({
  id: "session-display",
  scope: "host",
  version: 1,
  schema: z.object({
    showArchived: z.boolean().default(false),
    allWorkspaces: z.boolean().default(false),
  }),
});

const pickerFiltersSchema = z.object({
  projectId: z.string().nullable(),
  workspaceId: z.string().nullable(),
  search: z.string(),
});

export type PickerFilters = z.infer<typeof pickerFiltersSchema>;

export const pickerFilterSettings = defineSettings({
  id: "picker-filters",
  scope: "host",
  version: 1,
  schema: z.object({ last: pickerFiltersSchema.nullable().default(null) }),
});

import { defineSettings } from "@getpaseo/plugin";
import { z } from "zod";

export const pluginName = "Agents list";
export const settingsScreenId = "prompt";
export const agentIdPlaceholder = "{agentId}";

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
  }),
});

import type { PluginButtonRegistration, PluginClientContext } from "@getpaseo/plugin/client";
import { AgentPicker, DraftAgentPicker } from "./client/agent-picker";
import { PromptSettings } from "./client/prompt-settings";
import { pluginName, settingsScreenId } from "./shared/settings";

const DIRECTORY_RETRY_MS = 5_000;
const DIRECTORY_RETRY_MAX_MS = 60_000;

export default function contribute(client: PluginClientContext) {
  const removeSettings = client.addSettingsScreen({
    id: settingsScreenId,
    title: "会话设置",
    icon: "MessageSquareText",
    Component: PromptSettings,
  });
  const removeDraftPicker = client.addComposerItem({
    id: "agents-list",
    Component: DraftAgentPicker,
  });
  const pills = new Map<string, { workspaceId: string; button: PluginButtonRegistration }>();
  const lifetime = new AbortController();
  let releaseObservation: (() => void) | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let retryDelay = DIRECTORY_RETRY_MS;
  let disposed = false;

  function removePill(agentId: string) {
    pills.get(agentId)?.button.remove();
    pills.delete(agentId);
  }

  function setPlacement(agent: { id: string; workspaceId?: string; archivedAt?: string | null }) {
    if (disposed) return;
    const { id, workspaceId, archivedAt } = agent;
    if (!workspaceId || archivedAt) {
      removePill(id);
      return;
    }
    if (pills.get(id)?.workspaceId === workspaceId) return;
    removePill(id);

    const button = client.addComposerPill({
      id: "agents-list",
      agentId: id,
      workspaceId,
      button: {
        title: pluginName,
        label: pluginName,
        icon: "MessagesSquare",
        behavior: { kind: "popover", Content: AgentPicker },
      },
    });
    pills.set(id, { workspaceId, button });
  }

  function scheduleRetry() {
    if (disposed || retry !== undefined) return;
    retry = setTimeout(() => {
      retry = undefined;
      releaseObservation?.();
      releaseObservation = undefined;
      void observe();
    }, retryDelay);
    retryDelay = Math.min(retryDelay * 2, DIRECTORY_RETRY_MAX_MS);
  }

  async function observe() {
    try {
      const { subscription } = await client.paseo.agents.list({
        scope: "active",
        includeBackground: true,
        sync: {},
        subscribe: {},
        signal: lifetime.signal,
      });
      if (disposed) {
        await subscription.release();
        return;
      }
      releaseObservation = () => { void subscription.release().catch(() => undefined); };
      retryDelay = DIRECTORY_RETRY_MS;
      subscription.subscribe({
        snapshot({ entries }) {
          if (disposed) return;
          const agentIds = new Set(entries.map(({ agent }) => agent.id));
          for (const id of pills.keys()) {
            if (!agentIds.has(id)) removePill(id);
          }
          for (const { agent } of entries) setPlacement(agent);
        },
        update(message) {
          if (disposed || message.type !== "agent_update") return;
          const update = message.payload;
          if (update.kind === "remove") removePill(update.agentId);
          else setPlacement(update.agent);
        },
        error: scheduleRetry,
      });
    } catch {
      scheduleRetry();
    }
  }

  void observe();
  return () => {
    disposed = true;
    lifetime.abort();
    if (retry !== undefined) clearTimeout(retry);
    releaseObservation?.();
    for (const id of pills.keys()) removePill(id);
    removeDraftPicker();
    removeSettings();
  };
}

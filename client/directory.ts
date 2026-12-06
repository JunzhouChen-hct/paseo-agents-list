import type { PluginClientContext } from "@getpaseo/plugin/client";

type AgentActions = PluginClientContext["paseo"]["agents"];
type AgentEntry = Awaited<ReturnType<AgentActions["list"]>>["entries"][number];
const REQUEST_PAGE_SIZE = 200;
const MAX_PAGES = 20;

export async function listSessions(
  agents: AgentActions,
  includeArchived: boolean,
  signal: AbortSignal,
): Promise<AgentEntry[]> {
  const entries = new Map<string, AgentEntry>();
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await agents.list({
      filter: { includeArchived, includeBackground: true },
      // 分页使用固定的创建时间，避免运行中的会话跨页移动。
      sort: [{ key: "created_at", direction: "desc" }],
      page: { limit: REQUEST_PAGE_SIZE, cursor },
      signal,
    });
    for (const entry of result.entries) entries.set(entry.agent.id, entry);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }

  return [...entries.values()].sort((a, b) => b.agent.updatedAt.localeCompare(a.agent.updatedAt));
}

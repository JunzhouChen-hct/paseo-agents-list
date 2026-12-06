import type { PluginClientContext } from "@getpaseo/plugin/client";

type AgentActions = PluginClientContext["paseo"]["agents"];
type AgentEntry = Awaited<ReturnType<AgentActions["list"]>>["entries"][number];
const REQUEST_PAGE_SIZE = 200;

export async function listSessions(
  agents: AgentActions,
  includeArchived: boolean,
  signal: AbortSignal,
): Promise<AgentEntry[]> {
  const entries = new Map<string, AgentEntry>();
  let cursor: string | undefined;

  do {
    const page = await agents.list({
      filter: { includeArchived, includeBackground: true },
      // 分页使用固定的创建时间，避免运行中的会话跨页移动。
      sort: [{ key: "created_at", direction: "desc" }],
      page: { limit: REQUEST_PAGE_SIZE, cursor },
      signal,
    });
    for (const entry of page.entries) entries.set(entry.agent.id, entry);
    cursor = page.pageInfo.nextCursor ?? undefined;
  } while (cursor);

  return [...entries.values()].sort((a, b) => b.agent.updatedAt.localeCompare(a.agent.updatedAt));
}

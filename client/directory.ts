import type { PluginClientContext } from "@getpaseo/plugin/client";

type AgentActions = PluginClientContext["paseo"]["agents"];
type AgentEntry = Awaited<ReturnType<AgentActions["list"]>>["entries"][number];
type WorkspaceActions = PluginClientContext["paseo"]["workspaces"];
type WorkspaceEntry = Awaited<ReturnType<WorkspaceActions["list"]>>["entries"][number];
const REQUEST_PAGE_SIZE = 200;
const MAX_PAGES = 20;

export type PickerOption = {
  id: string;
  label: string;
  count: number;
  path?: string;
  projectId?: string;
};
type CurrentWorkspace = Omit<PickerOption, "count"> & { projectName?: string };

export function sessionScopes(entries: readonly AgentEntry[], catalog: readonly WorkspaceEntry[], current?: CurrentWorkspace) {
  const projects = new Map<string, PickerOption>();
  const workspaces = new Map<string, PickerOption>();
  for (const workspace of catalog) {
    if (!projects.has(workspace.projectId)) {
      projects.set(workspace.projectId, {
        id: workspace.projectId,
        label: workspace.projectCustomName || workspace.projectDisplayName,
        path: workspace.projectRootPath,
        count: 0,
      });
    }
    workspaces.set(workspace.id, {
      id: workspace.id,
      label: workspace.title || workspace.name,
      projectId: workspace.projectId,
      count: 0,
    });
  }
  for (const { agent, project } of entries) {
    if (project && !projects.has(project.projectKey)) {
      projects.set(project.projectKey, {
        id: project.projectKey,
        label: project.projectName,
        path: project.checkout?.isGit ? project.checkout.mainRepoRoot ?? undefined : undefined,
        count: 0,
      });
    }
    if (!agent.workspaceId) continue;
    const workspace = workspaces.get(agent.workspaceId);
    if (!workspace || (!workspace.projectId && project)) {
      workspaces.set(agent.workspaceId, {
        id: agent.workspaceId,
        label: project?.workspaceName || agent.workspaceId,
        projectId: project?.projectKey,
        count: 0,
      });
    }
  }
  if (current) {
    const existing = workspaces.get(current.id);
    if (!existing || current.projectId) {
      const projectId = existing?.projectId ?? current.projectId;
      workspaces.set(current.id, { id: current.id, label: current.label, projectId, count: 0 });
      if (projectId && current.projectName && !projects.has(projectId)) {
        projects.set(projectId, { id: projectId, label: current.projectName, path: current.path, count: 0 });
      }
    }
  }
  for (const { agent, project } of entries) {
    const workspace = agent.workspaceId ? workspaces.get(agent.workspaceId) : undefined;
    if (workspace) workspace.count += 1;
    const projectId = workspace?.projectId ?? project?.projectKey;
    const projectOption = projectId ? projects.get(projectId) : undefined;
    if (projectOption) projectOption.count += 1;
  }
  return {
    projects: [...projects.values()].sort((a, b) => a.label.localeCompare(b.label)),
    workspaces,
  };
}

export async function listWorkspaces(workspaces: WorkspaceActions, signal: AbortSignal): Promise<WorkspaceEntry[]> {
  const entries = new Map<string, WorkspaceEntry>();
  let cursor: string | undefined;

  for (let page = 0; page < MAX_PAGES; page++) {
    const result = await workspaces.list({ page: { limit: REQUEST_PAGE_SIZE, cursor } });
    if (signal.aborted) throw new Error("工作区目录读取已取消");
    for (const entry of result.entries) entries.set(entry.id, entry);
    cursor = result.pageInfo.nextCursor ?? undefined;
    if (!cursor) break;
  }

  return [...entries.values()];
}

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

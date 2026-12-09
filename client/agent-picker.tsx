import {
  useComposer, useComposers, usePaseo, useSettings, useWorkspace,
  type PluginButtonContentProps, type PluginComposer, type PluginComposerFocusOptions,
  type PluginComposerItemProps, type PluginHostProps,
} from "@getpaseo/plugin/client";
import { Action, Icon, Modal, ScrollView, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { pluginName, promptSettings, sessionDisplaySettings } from "../shared/settings";
import { appendToPrompt, buildPrompt, formatAgentId } from "../shared/insertion";
import { listSessions, listWorkspaces, sessionScopes } from "./directory";
import { usePickerFilterSettings } from "./picker-filter-settings";
import {
  ActivePickerFilters, PickerFilterArea, PickerFilterOptions,
  type ActivePickerFilter, type PickerFilter, type PickerMenu,
} from "./picker-filters";
import { getWebWorkspaceId } from "./web";

const DISPLAY_PAGE_SIZE = 30;
const COMPACT_PANEL_HEIGHT_RATIO = 0.6;
type AgentPopoverProps = Extract<PluginButtonContentProps, { context: "agent" }> & { hostScroll: boolean };
type AgentPickerProps = Pick<PluginHostProps, "theme" | "layout" | "host"> & {
  agentId?: string;
  workspaceId?: string;
  composer: PluginComposer | undefined;
  hostScroll?: boolean;
  close(): void;
};
type Session = Awaited<ReturnType<typeof listSessions>>[number];

export function AgentPicker(props: PluginButtonContentProps & { hostScroll: boolean }) {
  return props.context === "agent" ? <AgentPopover {...props} /> : null;
}

function AgentPopover(props: AgentPopoverProps) {
  const [composer] = useComposers({ agentId: props.agentId });
  const { height } = useWindowDimensions();
  const hostScroll = props.layout.compact && props.hostScroll;
  const panelHeight = Math.round(height * COMPACT_PANEL_HEIGHT_RATIO);
  const size = props.layout.compact
    ? { minHeight: panelHeight, height: hostScroll ? undefined : panelHeight }
    : styles.desktop;

  return (
    <View style={[styles.popover, size]}>
      <AgentPickerBody key={props.agentId} {...props} composer={composer} hostScroll={hostScroll} />
    </View>
  );
}

export function DraftAgentPicker({ theme, host, layout }: PluginComposerItemProps) {
  const composer = useComposer();
  const [picker, setPicker] = useState<{ workspaceId?: string } | null>(null);
  if (composer.context !== "draft") return null;

  const close = () => setPicker(null);
  return (
    <>
      <Action
        title={pluginName}
        icon="MessagesSquare"
        onPress={() => setPicker({ workspaceId: getWebWorkspaceId(host.id) })}
      />
      {picker && (
        <AgentPickerModal theme={theme} layout={layout} host={host} composer={composer} workspaceId={picker.workspaceId} close={close} />
      )}
    </>
  );
}

function AgentPickerModal(props: AgentPickerProps) {
  return (
    <Modal title={pluginName} open onOpenChange={props.close}>
      <Modal.Content scrollable={false} contentContainerStyle={props.layout.compact ? styles.compactModalContent : undefined}>
        <AgentPickerBody {...props} />
      </Modal.Content>
    </Modal>
  );
}

function workspaceLabel({ agent, project }: Session) {
  if (!agent.workspaceId) return "未分配工作区";
  const name = project?.workspaceName || agent.workspaceId;
  return project?.projectName && project.projectName !== name ? `${project.projectName} / ${name}` : name;
}

function AgentPickerBody({ agentId, workspaceId, theme, layout, host, composer, close, hostScroll = false }: AgentPickerProps) {
  const paseo = usePaseo();
  const settings = useSettings(promptSettings);
  const display = useSettings(sessionDisplaySettings);
  const toast = useToast();
  const current = useWorkspace(workspaceId ?? "", (workspace) => ({
    label: workspace.title || workspace.name,
    projectId: workspace.projectId,
    projectName: workspace.projectDisplayName,
    path: workspace.projectRootPath,
  }));
  const allWorkspaces = display.status === "ready" && display.values.allWorkspaces;
  const { filters, update: updateFilters, saved: filterSettings } = usePickerFilterSettings(host.id, allWorkspaces ? null : workspaceId ?? null);
  const { projectId: selectedProjectId, workspaceId: selectedWorkspaceId, search } = filters;
  const [menu, setMenu] = useState<PickerMenu | null>(null);
  const [visibleCount, setVisibleCount] = useState(DISPLAY_PAGE_SIZE);
  const [hoveredAgentId, setHoveredAgentId] = useState<string | null>(null);
  const { height } = useWindowDimensions();
  const fill = layout.compact && !hostScroll;
  const Results = hostScroll ? View : ScrollView;
  const menuHeight = layout.compact ? undefined : Math.min(menu === "active" ? 192 : 272, Math.floor(height * 0.48));
  const { colors } = theme;
  const showArchived = display.status === "ready" && display.values.showArchived;

  const sessions = useQuery({
    queryKey: ["agents-list", "sessions", host.id, showArchived],
    queryFn: ({ signal }) => listSessions(paseo.agents, showArchived, signal),
    enabled: display.status !== "loading",
    staleTime: 30_000,
  });
  const catalog = useQuery({
    queryKey: ["agents-list", "workspace-directory", host.id],
    queryFn: ({ signal }) => listWorkspaces(paseo.workspaces, signal),
    enabled: menu !== null || !!selectedProjectId || (!!selectedWorkspaceId && selectedWorkspaceId !== workspaceId),
    staleTime: 30_000,
  });
  const scopes = useMemo(() => sessionScopes(
    sessions.data ?? [],
    catalog.data ?? [],
    workspaceId ? { id: workspaceId, label: "当前工作区", ...current } : undefined,
  ), [sessions.data, catalog.data, workspaceId, current]);
  const workspaceOptions = useMemo(() => [...scopes.workspaces.values()]
    .filter((workspace) => !selectedProjectId || workspace.projectId === selectedProjectId)
    .sort((a, b) => a.label.localeCompare(b.label)), [scopes, selectedProjectId]);
  const selectedWorkspace = selectedWorkspaceId ? scopes.workspaces.get(selectedWorkspaceId) : undefined;
  const selectedProject = scopes.projects.find(({ id }) => id === selectedProjectId);
  const projectName = selectedProject?.label || selectedProjectId || undefined;
  const workspaceName = selectedWorkspace?.label || selectedWorkspaceId || undefined;
  const workspaceProject = scopes.projects.find(({ id }) => id === selectedWorkspace?.projectId)?.label;
  const activeFilters: ActivePickerFilter[] = [];
  if (search.trim()) activeFilters.push({ kind: "search", label: search.trim() });
  if (projectName) activeFilters.push({ kind: "project", label: projectName });
  if (workspaceName) {
    const label = workspaceProject && workspaceProject !== workspaceName ? `${workspaceProject} / ${workspaceName}` : workspaceName;
    activeFilters.push({ kind: "workspace", label });
  }

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (sessions.data ?? []).filter((entry) => {
      const { agent, project } = entry;
      const workspace = agent.workspaceId ? scopes.workspaces.get(agent.workspaceId) : undefined;
      return (!selectedWorkspaceId || agent.workspaceId === selectedWorkspaceId)
        && (!selectedProjectId || (workspace?.projectId ?? project?.projectKey) === selectedProjectId)
        && (!query || [agent.title, agent.id, workspaceLabel(entry), workspace?.label]
          .some((value) => value?.trim().toLowerCase().includes(query)));
    });
  }, [search, sessions.data, scopes, selectedProjectId, selectedWorkspaceId]);

  const groups = new Map<string | undefined, { label: string; entries: Session[] }>();
  for (const entry of filtered.slice(0, visibleCount)) {
    const id = entry.agent.workspaceId;
    const group = groups.get(id);
    if (group) group.entries.push(entry);
    else groups.set(id, { label: workspaceLabel(entry), entries: [entry] });
  }

  function selectScope(id: string | null) {
    if (menu === "project") {
      updateFilters({
        projectId: id,
        workspaceId: id && selectedWorkspace?.projectId !== id ? null : selectedWorkspaceId,
      });
    } else if (id && id === workspaceId && selectedProjectId) {
      updateFilters({ projectId: scopes.workspaces.get(id)?.projectId ?? null, workspaceId: id });
    } else {
      updateFilters({ workspaceId: id });
    }
    setVisibleCount(DISPLAY_PAGE_SIZE);
    setMenu(null);
  }

  function clearFilters(kind?: PickerFilter) {
    updateFilters({
      search: !kind || kind === "search" ? "" : search,
      projectId: !kind || kind === "project" ? null : selectedProjectId,
      workspaceId: !kind || kind === "workspace" ? null : selectedWorkspaceId,
    });
    setVisibleCount(DISPLAY_PAGE_SIZE);
    if (!kind || activeFilters.length === 1) setMenu(null);
  }

  function insertAgent(targetId: string) {
    if (!composer || settings.status !== "ready") return;
    let focusOptions: PluginComposerFocusOptions | undefined;
    if (settings.values.insertionMode === "id") {
      composer.insertText(formatAgentId(settings.values.insertionPrefix, targetId));
    } else {
      const text = buildPrompt(settings.values.prompt, targetId);
      const prompt = appendToPrompt(composer.prompt, text);
      composer.setPrompt(prompt);
      focusOptions = { selection: { start: prompt.length, end: prompt.length } };
    }
    close();
    void composer.focus(focusOptions).catch(() => {
      toast.show("已填入草稿，请点击输入框继续编辑。");
    });
  }

  if (filterSettings.isPending || (filterSettings.data === null && display.status === "loading")) {
    return <Text style={{ color: colors.foregroundMuted }}>正在读取上次筛选…</Text>;
  }
  if (filterSettings.isError) {
    return (
      <Pressable accessibilityRole="button" onPress={() => { void filterSettings.refetch(); }}>
        <Text style={{ color: colors.statusDanger }}>筛选读取失败，点击重试</Text>
      </Pressable>
    );
  }

  return (
    <View style={[styles.picker, fill && styles.compactFill]}>
      <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface1 }]}>
        <Icon name="Search" size={15} color={colors.foregroundMuted} />
        <TextInput
          accessibilityLabel="搜索 Paseo 会话"
          placeholder="搜索会话"
          placeholderTextColor={colors.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={search}
          onFocus={() => setMenu(null)}
          onChangeText={(value) => {
            updateFilters({ search: value });
            setVisibleCount(DISPLAY_PAGE_SIZE);
          }}
          style={[styles.searchInput, layout.compact && styles.compactSearchInput, { color: colors.foreground }]}
        />
      </View>
      <PickerFilterArea
        project={projectName}
        workspace={workspaceName}
        activeCount={activeFilters.length}
        menu={menu}
        compact={layout.compact}
        fill={fill}
        colors={colors}
        onClear={() => clearFilters()}
        onMenuChange={setMenu}
        menuHeight={menuHeight}
        menuContent={menu === "active" ? (
          <ActivePickerFilters
            filters={activeFilters}
            height={menuHeight}
            hostScroll={hostScroll}
            colors={colors}
            onRemove={clearFilters}
            onClear={() => clearFilters()}
          />
        ) : menu && (
          <PickerFilterOptions
            key={menu}
            menu={menu}
            options={menu === "project" ? scopes.projects : workspaceOptions}
            projects={scopes.projects}
            selectedId={menu === "project" ? selectedProjectId : selectedWorkspaceId}
            currentWorkspaceId={workspaceId}
            projectScoped={selectedProjectId !== null}
            compact={layout.compact}
            height={menuHeight}
            hostScroll={hostScroll}
            colors={colors}
            loading={catalog.isFetching || sessions.isPending}
            onRetry={catalog.isError ? () => { void catalog.refetch(); } : undefined}
            onSelect={selectScope}
          />
        )}
      >
        <Results
          accessibilityElementsHidden={menu !== null}
          importantForAccessibility={menu ? "no-hide-descendants" : "auto"}
          style={fill ? styles.compactFill : hostScroll ? undefined : styles.results}
          {...(!hostScroll && { scrollEnabled: menu === null, keyboardShouldPersistTaps: "handled" as const })}
        >
          <View style={styles.sessionList}>
            {settings.status === "loading" && <Text style={{ color: colors.foregroundMuted }}>正在读取会话引用设置…</Text>}
            {(settings.status === "error" || settings.status === "invalid") && (
              <Pressable accessibilityRole="button" onPress={() => { void settings.reload(); }}>
                <Text style={{ color: colors.statusDanger }}>会话引用设置读取失败，点击重试</Text>
              </Pressable>
            )}
            {!composer && <Text style={{ color: colors.foregroundMuted }}>当前输入框暂不可用</Text>}
            {sessions.isPending && <Text style={{ color: colors.foregroundMuted }}>正在读取会话…</Text>}
            {sessions.isError && (
              <Pressable accessibilityRole="button" onPress={() => { void sessions.refetch(); }}>
                <Text style={{ color: colors.statusDanger }}>会话读取失败，点击重试</Text>
              </Pressable>
            )}
            {sessions.isSuccess && filtered.length === 0 && (
              <Text style={{ color: colors.foregroundMuted }}>{search.trim() ? "没有匹配的会话" : "没有可选会话"}</Text>
            )}
            {[...groups].map(([id, group]) => (
              <View key={id ?? "unassigned"}>
                {!selectedWorkspaceId && <Text style={[styles.group, { color: colors.foregroundMuted }]}>{group.label}</Text>}
                {group.entries.map(({ agent }, index) => {
                  const title = agent.title?.trim() || "未命名会话";
                  const tags = [
                    agent.id === agentId && "当前会话",
                    agent.archivedAt && "已归档",
                    agent.background && "后台",
                  ].filter(Boolean).join(" · ");
                  return (
                    <Pressable
                      key={agent.id}
                      accessibilityRole="button"
                      accessibilityLabel={`插入 ${title}，Agent ID ${agent.id}`}
                      disabled={!composer || settings.status !== "ready"}
                      onPress={() => insertAgent(agent.id)}
                      onHoverIn={() => setHoveredAgentId(agent.id)}
                      onHoverOut={() => setHoveredAgentId((id) => id === agent.id ? null : id)}
                      style={({ pressed }) => [
                        styles.row,
                        index > 0 && [styles.rowDivider, { borderTopColor: colors.border }],
                        (pressed || hoveredAgentId === agent.id) && { backgroundColor: colors.surface2 },
                      ]}
                    >
                      <View style={styles.titleRow}>
                        <Text numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>{title}</Text>
                        {tags && <Text numberOfLines={1} style={[styles.detail, { color: colors.foregroundMuted }]}>{tags}</Text>}
                      </View>
                      <Text numberOfLines={1} style={[styles.detail, { color: colors.foregroundMuted }]}>{agent.id}</Text>
                    </Pressable>
                  );
                })}
              </View>
            ))}
            {filtered.length > visibleCount && (
              <Pressable
                accessibilityRole="button"
                style={styles.row}
                onPress={() => setVisibleCount((count) => count + DISPLAY_PAGE_SIZE)}
              >
                <Text style={{ color: colors.accent }}>显示更多会话（{filtered.length - visibleCount}）</Text>
              </Pressable>
            )}
          </View>
        </Results>
      </PickerFilterArea>
    </View>
  );
}

const styles = StyleSheet.create({
  picker: { gap: 8, minHeight: 0, flexShrink: 1 },
  compactFill: { flex: 1, minHeight: 0 },
  compactModalContent: { padding: 12 },
  popover: { padding: 12, minHeight: 0, flexShrink: 1 },
  desktop: { width: 420, maxWidth: "100%" },
  search: {
    flexDirection: "row", alignItems: "center", gap: 8,
    paddingHorizontal: 10, borderWidth: 1, borderRadius: 7,
  },
  searchInput: { flex: 1, minWidth: 0, minHeight: 36, fontSize: 13 },
  compactSearchInput: { minHeight: 44 },
  results: { flexGrow: 0, flexShrink: 1 },
  sessionList: { gap: 8 },
  group: { fontSize: 12, fontWeight: "600", paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 },
  row: { minHeight: 50, justifyContent: "center", gap: 4, paddingHorizontal: 8, paddingVertical: 8, borderRadius: 6 },
  rowDivider: { borderTopWidth: StyleSheet.hairlineWidth },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { flex: 1, minWidth: 0, fontSize: 14, fontWeight: "500" },
  detail: { fontSize: 11 },
});

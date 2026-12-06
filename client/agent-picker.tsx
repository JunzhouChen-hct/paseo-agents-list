import {
  useComposers, usePaseo, useSettings, type PluginButtonContentProps, type PluginComposerFocusOptions,
} from "@getpaseo/plugin/client";
import { Icon, TextInput, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Switch, Text, View } from "react-native";
import { promptSettings, sessionDisplaySettings } from "../shared/settings";
import { appendToPrompt, buildPrompt, formatAgentId } from "../shared/insertion";
import { listSessions } from "./directory";

const DISPLAY_PAGE_SIZE = 30;
type AgentPickerProps = Extract<PluginButtonContentProps, { context: "agent" }>;
type Session = Awaited<ReturnType<typeof listSessions>>[number];

export function AgentPicker(props: PluginButtonContentProps) {
  return props.context === "agent" ? <AgentPickerBody {...props} /> : null;
}

function workspaceLabel({ agent, project }: Session) {
  if (!agent.workspaceId) return "未分配工作区";
  const name = project?.workspaceName || agent.workspaceId;
  return project?.projectName && project.projectName !== name ? `${project.projectName} / ${name}` : name;
}

function AgentPickerBody({ agentId, workspaceId, theme, layout, close }: AgentPickerProps) {
  const paseo = usePaseo();
  const [composer] = useComposers({ agentId });
  const settings = useSettings(promptSettings);
  const display = useSettings(sessionDisplaySettings);
  const toast = useToast();
  const [allWorkspaces, setAllWorkspaces] = useState(
    () => (display.status === "ready" ? display.values.allWorkspaces : false),
  );
  useEffect(() => {
    if (display.status === "ready") setAllWorkspaces(display.values.allWorkspaces);
  }, [display.status, display.status === "ready" ? display.values.allWorkspaces : undefined]);
  const [search, setSearch] = useState("");
  const [visibleCount, setVisibleCount] = useState(DISPLAY_PAGE_SIZE);
  const { colors } = theme;
  const showArchived = display.status === "ready" && display.values.showArchived;

  const sessions = useQuery({
    queryKey: ["agents-list", "sessions", showArchived],
    queryFn: ({ signal }) => listSessions(paseo.agents, showArchived, signal),
    enabled: display.status !== "loading",
    staleTime: 30_000,
  });
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (sessions.data ?? []).filter((entry) => {
      const { agent } = entry;
      return (allWorkspaces || agent.workspaceId === workspaceId)
        && (!query || [agent.title, agent.id, workspaceLabel(entry)]
          .some((value) => value?.trim().toLowerCase().includes(query)));
    });
  }, [allWorkspaces, search, sessions.data, workspaceId]);

  const groups = new Map<string | undefined, { label: string; entries: Session[] }>();
  for (const entry of filtered.slice(0, visibleCount)) {
    const id = entry.agent.workspaceId;
    const group = groups.get(id);
    if (group) group.entries.push(entry);
    else groups.set(id, { label: workspaceLabel(entry), entries: [entry] });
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

  return (
    <View style={[styles.picker, !layout.compact && styles.desktop]}>
      <View style={styles.scope}>
        <Text style={{ color: allWorkspaces ? colors.foregroundMuted : colors.foreground }}>当前工作区</Text>
        <Switch
          accessibilityLabel="显示所有工作区"
          value={allWorkspaces}
          onValueChange={(value) => {
            setAllWorkspaces(value);
            setVisibleCount(DISPLAY_PAGE_SIZE);
            if (display.status === "ready") {
              void display.save({ ...display.values, allWorkspaces: value }, display.revision);
            }
          }}
          trackColor={{ false: colors.border, true: colors.accent }}
        />
        <Text style={{ color: allWorkspaces ? colors.foreground : colors.foregroundMuted }}>所有工作区</Text>
      </View>
      <View style={[styles.search, { borderColor: colors.border, backgroundColor: colors.surface1 }]}>
        <Icon name="Search" size={15} color={colors.foregroundMuted} />
        <TextInput
          accessibilityLabel="搜索 Paseo 会话"
          placeholder="搜索标题、Agent ID 或工作区"
          placeholderTextColor={colors.foregroundMuted}
          autoCapitalize="none"
          autoCorrect={false}
          value={search}
          onChangeText={(value) => {
            setSearch(value);
            setVisibleCount(DISPLAY_PAGE_SIZE);
          }}
          style={[styles.searchInput, layout.compact && styles.compactSearchInput, { color: colors.foreground }]}
        />
      </View>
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
          {allWorkspaces && <Text style={[styles.group, { color: colors.foregroundMuted }]}>{group.label}</Text>}
          {group.entries.map(({ agent }) => {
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
                style={({ pressed }) => [styles.row, { backgroundColor: pressed ? colors.surface2 : colors.surface0 }]}
              >
                <View style={styles.titleRow}>
                  <Text numberOfLines={1} style={[styles.title, { color: colors.foreground }]}>{title}</Text>
                  {tags && <Text style={[styles.detail, { color: colors.foregroundMuted }]}>{tags}</Text>}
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
  );
}

const styles = StyleSheet.create({
  picker: { gap: 8 },
  desktop: { width: 356, maxWidth: "100%" },
  scope: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 10 },
  search: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 9, borderWidth: 1, borderRadius: 7 },
  searchInput: { flex: 1, minWidth: 0, minHeight: 36, fontSize: 13 },
  compactSearchInput: { minHeight: 44 },
  group: { fontSize: 12, fontWeight: "600", paddingHorizontal: 8, paddingTop: 6, paddingBottom: 4 },
  row: { minHeight: 44, justifyContent: "center", paddingHorizontal: 8, paddingVertical: 5, borderRadius: 6 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { flex: 1, fontSize: 13, fontWeight: "500" },
  detail: { fontSize: 11 },
});

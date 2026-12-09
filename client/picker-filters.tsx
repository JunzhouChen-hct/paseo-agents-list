import type { PluginHostProps, PluginIcon } from "@getpaseo/plugin/client";
import { Icon, ScrollView, TextInput } from "@getpaseo/plugin/client/ui";
import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type LayoutRectangle } from "react-native";
import type { PickerOption } from "./directory";

type Colors = PluginHostProps["theme"]["colors"];
export type PickerFilter = "project" | "workspace" | "search";
export type PickerMenu = Exclude<PickerFilter, "search"> | "active";
export type ActivePickerFilter = { kind: PickerFilter; label: string };
const FILTER_MENU_WIDTH = 320;
const FILTER_MENU_RADIUS = 10;
const FILTER_MENU_SHADOW_DARK = "0px 2px 4px rgba(0, 0, 0, 0.3), 0px 12px 32px rgba(0, 0, 0, 0.5)";
const FILTER_MENU_SHADOW_LIGHT = "0px 2px 4px rgba(17, 17, 26, 0.04), 0px 10px 28px rgba(17, 17, 26, 0.1)";
const filterDisplay = {
  project: { title: "项目", icon: "FolderKanban" },
  workspace: { title: "工作区", icon: "FolderGit2" },
  search: { title: "搜索", icon: "Search" },
  active: { title: "当前筛选", icon: "ListFilter" },
} as const;

function isDark(color: string): boolean {
  const hex = /^#([0-9a-f]{6})/i.exec(color.trim())?.[1];
  if (!hex) return false;
  const channel = (at: number) => Number.parseInt(hex.slice(at, at + 2), 16);
  return (0.299 * channel(0) + 0.587 * channel(2) + 0.114 * channel(4)) / 255 < 0.5;
}

export function PickerFilterArea({
  project, workspace, activeCount, menu, compact, fill, colors, onClear, onMenuChange, menuHeight, menuContent, children,
}: {
  project?: string;
  workspace?: string;
  activeCount: number;
  menu: PickerMenu | null;
  compact: boolean;
  fill: boolean;
  colors: Colors;
  onClear(): void;
  onMenuChange(menu: PickerMenu | null): void;
  menuHeight?: number;
  menuContent?: ReactNode;
  children: ReactNode;
}) {
  const row = useRef<View>(null);
  const [hovered, setHovered] = useState<{ id: PickerMenu; bounds?: LayoutRectangle } | null>(null);
  const [rowWidth, setRowWidth] = useState(0);
  const [anchors, setAnchors] = useState({ project: 0, workspace: 0, active: 0 });
  const filters = [
    { id: "project", value: project, label: undefined },
    { id: "workspace", value: workspace, label: undefined },
    ...(activeCount ? [{ id: "active" as const, value: `${activeCount} 项`, label: String(activeCount) }] : []),
  ] as const;
  const hint = menu === null ? filters.find(({ id }) => id === hovered?.id) : undefined;
  const hintTitle = hint && filterDisplay[hint.id].title;
  const hintAnchor = hint && hovered?.bounds;
  const hintAlignment = hintAnchor && (hintAnchor.x + hintAnchor.width / 2 <= rowWidth / 2
    ? { left: hintAnchor.x, maxWidth: rowWidth - hintAnchor.x }
    : { right: Math.max(0, rowWidth - hintAnchor.x - hintAnchor.width), maxWidth: hintAnchor.x + hintAnchor.width });

  function hoverButton(id: PickerMenu, button: View | null) {
    const hover = { id };
    setHovered(hover);
    if (button && row.current) {
      button.measureLayout(row.current, (x, y, width, height) => {
        setHovered((current) => current === hover ? { id, bounds: { x, y, width, height } } : current);
      });
    }
  }

  return (
    <View style={[styles.filterArea, fill && styles.compactFill]}>
      <View
        ref={row}
        collapsable={false}
        onLayout={({ nativeEvent }) => setRowWidth(nativeEvent.layout.width)}
        style={[styles.filterRow, hintAnchor && styles.overlayRow]}
      >
        {filters.map(({ id, value, label }) => (
          <PickerFilterButton
            key={id}
            title={filterDisplay[id].title}
            value={value}
            label={label}
            icon={filterDisplay[id].icon}
            open={menu === id}
            hovered={hovered?.id === id}
            compact={compact}
            colors={colors}
            onPress={() => onMenuChange(menu === id ? null : id)}
            onHoverIn={(button) => hoverButton(id, button)}
            onHoverOut={() => setHovered((current) => current?.id === id ? null : current)}
            onLayout={({ nativeEvent }) => {
              const { x } = nativeEvent.layout;
              setAnchors((current) => current[id] === x ? current : { ...current, [id]: x });
            }}
          />
        ))}
        {activeCount > 0 && <ClearFiltersButton compact={compact} colors={colors} onPress={onClear} />}
        {hint && hintAnchor && rowWidth > 0 && (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.hint,
              hintAlignment,
              { top: hintAnchor.y + hintAnchor.height, backgroundColor: colors.surface1, borderColor: colors.border },
            ]}
          >
            <Text numberOfLines={2} style={[styles.hintText, { color: colors.foreground }]}>
              {hint.value ? `${hintTitle} · ${hint.value}` : `按${hintTitle}筛选`}
            </Text>
          </View>
        )}
      </View>
      <View style={[styles.resultArea, fill && styles.compactFill, !compact && menu && { minHeight: menuHeight }]}>
        {compact && menu ? menuContent : children}
        {!compact && menu && (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="关闭筛选菜单"
              onPress={() => onMenuChange(null)}
              style={StyleSheet.absoluteFillObject}
            />
            <View
              style={[
                styles.dropdownAnchor,
                {
                  left: Math.min(anchors[menu], Math.max(0, rowWidth - FILTER_MENU_WIDTH)),
                  backgroundColor: colors.surface1,
                  boxShadow: isDark(colors.surface0) ? FILTER_MENU_SHADOW_DARK : FILTER_MENU_SHADOW_LIGHT,
                },
              ]}
            >
              {menuContent}
            </View>
          </>
        )}
      </View>
    </View>
  );
}

function PickerFilterButton({
  title, value, label, icon, open, hovered, compact, colors, onPress, onHoverIn, onHoverOut, onLayout,
}: {
  title: string;
  value?: string;
  label?: string;
  icon: PluginIcon;
  open: boolean;
  hovered: boolean;
  compact: boolean;
  colors: Colors;
  onPress(): void;
  onHoverIn(button: View | null): void;
  onHoverOut(): void;
  onLayout(event: LayoutChangeEvent): void;
}) {
  const button = useRef<View>(null);
  const selected = Boolean(value);
  return (
    <Pressable
      ref={button}
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}，${value}` : title}
      accessibilityState={{ expanded: open, selected }}
      onPress={onPress}
      onHoverIn={() => onHoverIn(button.current)}
      onHoverOut={onHoverOut}
      onLayout={onLayout}
      style={[
        styles.button,
        compact && styles.compactButton,
        {
          borderColor: colors.border,
          backgroundColor: hovered ? colors.surface2 : colors.surface0,
        },
      ]}
    >
      <Icon icon={icon} size={14} color={colors.foregroundMuted} />
      <Text numberOfLines={1} style={[styles.buttonText, { color: colors.foreground }]}>
        {label ?? (selected ? `${title} · 1` : title)}
      </Text>
      <Icon name={open ? "ChevronUp" : "ChevronDown"} size={12} color={colors.foregroundMuted} />
    </Pressable>
  );
}

function ClearFiltersButton({ compact, colors, onPress }: { compact: boolean; colors: Colors; onPress(): void }) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="清除筛选"
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.button,
        compact && styles.compactButton,
        { borderColor: colors.border, backgroundColor: hovered ? colors.surface2 : colors.surface0 },
      ]}
    >
      <Text style={[styles.buttonText, { color: colors.foregroundMuted }]}>清除筛选</Text>
    </Pressable>
  );
}

export function ActivePickerFilters({
  filters, height, hostScroll, colors, onRemove, onClear,
}: {
  filters: readonly ActivePickerFilter[];
  height?: number;
  hostScroll: boolean;
  colors: Colors;
  onRemove(kind: PickerFilter): void;
  onClear(): void;
}) {
  const fill = height === undefined && !hostScroll;
  return (
    <View style={[styles.dropdown, fill && styles.compactFill, { maxHeight: height, backgroundColor: colors.surface1, borderColor: colors.border }]}>
      <FilterChoices fill={fill} hostScroll={hostScroll}>
        {filters.map(({ kind, label }) => (
          <PickerOptionRow
            key={kind}
            label={label}
            actionLabel={`移除${filterDisplay[kind].title}筛选，${label}`}
            icon={filterDisplay[kind].icon}
            selected
            colors={colors}
            onPress={() => onRemove(kind)}
          />
        ))}
        <View style={[styles.menuGroup, { borderTopColor: colors.border }]}>
          <PickerOptionRow label="清除筛选" icon="X" selected={false} colors={colors} onPress={onClear} />
        </View>
      </FilterChoices>
    </View>
  );
}

export function PickerFilterOptions({
  menu, options, projects, selectedId, currentWorkspaceId, projectScoped, compact, height, hostScroll, colors, loading, onRetry, onSelect,
}: {
  menu: Exclude<PickerMenu, "active">;
  options: readonly PickerOption[];
  projects: readonly PickerOption[];
  selectedId: string | null;
  currentWorkspaceId?: string;
  projectScoped: boolean;
  compact: boolean;
  height?: number;
  hostScroll: boolean;
  colors: Colors;
  loading: boolean;
  onRetry?: () => void;
  onSelect(id: string | null): void;
}) {
  const [search, setSearch] = useState("");
  const [searchFocused, setSearchFocused] = useState(false);
  const fill = compact && !hostScroll;
  const query = search.trim().toLowerCase();
  const projectNames = new Map(projects.map(({ id, label }) => [id, label]));
  const groups = new Map<string | undefined, { title?: string; options: PickerOption[] }>();
  for (const option of options) {
    const groupId = menu === "workspace" ? option.projectId : undefined;
    const projectName = groupId ? projectNames.get(groupId) : undefined;
    if (query && ![option.label, option.path, projectName].some((value) => value?.toLowerCase().includes(query))) continue;
    const group = groups.get(groupId);
    if (group) group.options.push(option);
    else groups.set(groupId, {
      title: menu === "workspace" ? projectName ?? "未分配项目" : undefined,
      options: [option],
    });
  }
  const sections = [...groups].sort(([, a], [, b]) => (a.title ?? "").localeCompare(b.title ?? ""));
  const searchLabel = menu === "project" ? "搜索项目" : "搜索工作区";
  const allLabel = menu === "project" ? "所有项目" : projectScoped ? "项目内所有工作区" : "所有工作区";

  return (
    <View style={[styles.dropdown, fill && styles.compactFill, { maxHeight: height, backgroundColor: colors.surface1, borderColor: colors.border }]}>
      <View style={[styles.menuSearch, { borderBottomColor: searchFocused ? colors.foregroundMuted : colors.border }]}>
        <Icon name="Search" size={15} color={colors.foregroundMuted} />
        <TextInput
          accessibilityLabel={searchLabel}
          placeholder={searchLabel}
          placeholderTextColor={colors.foregroundMuted}
          value={search}
          onChangeText={setSearch}
          onFocus={() => setSearchFocused(true)}
          onBlur={() => setSearchFocused(false)}
          autoFocus={!compact}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.menuSearchInput, { color: colors.foreground }]}
        />
      </View>
      <FilterChoices fill={fill} hostScroll={hostScroll}>
        {!query && menu === "workspace" && currentWorkspaceId && (
          <PickerOptionRow
            label="当前工作区"
            icon="Crosshair"
            selected={selectedId === currentWorkspaceId}
            colors={colors}
            onPress={() => onSelect(currentWorkspaceId)}
          />
        )}
        {!query && (
          <PickerOptionRow
            label={allLabel}
            selected={selectedId === null}
            colors={colors}
            onPress={() => onSelect(null)}
          />
        )}
        {sections.map(([id, group]) => (
          <View key={id ?? ""} style={group.title && [styles.menuGroup, { borderTopColor: colors.border }]}>
            {group.title && (
              <View style={styles.groupHeading}>
                <ProjectMark label={group.title} colors={colors} />
                <Text numberOfLines={1} style={[styles.groupTitle, { color: colors.foregroundMuted }]}>{group.title}</Text>
              </View>
            )}
            {group.options.map((option) => (
              <PickerOptionRow
                key={option.id}
                label={option.label}
                projectName={group.title}
                path={option.path}
                count={option.count}
                icon={menu === "workspace" ? "FolderGit2" : undefined}
                selected={option.id === selectedId}
                colors={colors}
                onPress={() => onSelect(option.id)}
              />
            ))}
          </View>
        ))}
        {sections.length === 0 && (
          <Text style={[styles.status, { color: colors.foregroundMuted }]}>
            {loading ? "正在读取筛选项…" : "没有匹配的筛选项"}
          </Text>
        )}
        {onRetry && (
          <Pressable accessibilityRole="button" onPress={onRetry}>
            <Text style={[styles.status, { color: colors.accent }]}>目录读取失败，点击重试</Text>
          </Pressable>
        )}
      </FilterChoices>
    </View>
  );
}

function FilterChoices({ fill, hostScroll, children }: { fill: boolean; hostScroll: boolean; children: ReactNode }) {
  if (hostScroll) return <View style={styles.choices}>{children}</View>;
  return (
    <ScrollView style={fill ? styles.compactFill : styles.menuOptions} contentContainerStyle={styles.choices} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  );
}

function ProjectMark({ label, colors }: { label: string; colors: Colors }) {
  return (
    <View style={[styles.projectMark, { backgroundColor: colors.surface2 }]}>
      <Text style={[styles.markText, { color: colors.accent }]}>{[...label.trim()][0]?.toUpperCase() || "·"}</Text>
    </View>
  );
}

function PickerOptionRow({
  label, actionLabel, projectName, path, count, icon, selected, colors, onPress,
}: {
  label: string;
  actionLabel?: string;
  projectName?: string;
  path?: string;
  count?: number;
  icon?: PluginIcon;
  selected: boolean;
  colors: Colors;
  onPress(): void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={actionLabel ?? (projectName ? `${label}，${projectName}` : label)}
      accessibilityState={{ selected }}
      onPress={onPress}
      onHoverIn={() => setHovered(true)}
      onHoverOut={() => setHovered(false)}
      style={[
        styles.option,
        hovered && { backgroundColor: colors.surface2 },
      ]}
    >
      {icon || count === undefined
        ? <Icon icon={icon ?? "Layers"} size={16} color={colors.foregroundMuted} />
        : <ProjectMark label={label} colors={colors} />}
      <View style={styles.optionContent}>
        <Text numberOfLines={1} style={[styles.optionLabel, { color: colors.foreground }]}>{label}</Text>
        {path && <Text numberOfLines={1} ellipsizeMode="head" style={[styles.path, { color: colors.foregroundMuted }]}>{path}</Text>}
      </View>
      {count !== undefined && <Text style={[styles.count, { color: colors.foregroundMuted }]}>{count}</Text>}
      <View style={styles.check}>
        {selected && <Icon name="Check" size={14} color={colors.accent} />}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filterArea: { gap: 8, minHeight: 0, flexShrink: 1 },
  compactFill: { flex: 1, minHeight: 0 },
  filterRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  overlayRow: { zIndex: 2 },
  resultArea: { minHeight: 0, flexShrink: 1 },
  dropdownAnchor: {
    position: "absolute", top: 0, width: FILTER_MENU_WIDTH, maxWidth: "100%", zIndex: 1,
    borderRadius: FILTER_MENU_RADIUS, elevation: 8,
  },
  dropdown: { borderWidth: 1, borderRadius: FILTER_MENU_RADIUS, overflow: "hidden" },
  menuSearch: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  menuSearchInput: { flex: 1, minHeight: 40, minWidth: 0, outlineWidth: 0, fontSize: 13 },
  menuOptions: { flexGrow: 0, flexShrink: 1 },
  choices: { padding: 6, gap: 2 },
  menuGroup: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 3, marginTop: 3 },
  groupHeading: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 8, paddingVertical: 6 },
  groupTitle: { flex: 1, fontSize: 12, fontWeight: "600" },
  projectMark: { width: 18, height: 18, borderRadius: 5, alignItems: "center", justifyContent: "center" },
  markText: { fontSize: 11, fontWeight: "700" },
  status: { padding: 8, fontSize: 12 },
  hint: {
    position: "absolute", marginTop: 4,
    paddingVertical: 4, paddingHorizontal: 8, borderWidth: StyleSheet.hairlineWidth, borderRadius: 8,
  },
  hintText: { fontSize: 12 },
  button: {
    minHeight: 34, flexDirection: "row", alignItems: "center",
    gap: 6, paddingHorizontal: 10, borderWidth: 1, borderRadius: 7,
  },
  compactButton: { minHeight: 44 },
  buttonText: { fontSize: 13, fontWeight: "500" },
  option: {
    minHeight: 34, flexDirection: "row", alignItems: "center",
    gap: 8, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 6,
  },
  optionContent: { flex: 1, minWidth: 0, gap: 2 },
  optionLabel: { fontSize: 13 },
  path: { fontSize: 11 },
  count: { minWidth: 20, textAlign: "right", fontSize: 12 },
  check: { width: 14, alignItems: "center" },
});

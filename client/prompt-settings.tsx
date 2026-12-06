import { settingsRpc } from "@getpaseo/plugin";
import {
  useRpc, useSettings, type PluginSurfaceProps, type SettingsState,
} from "@getpaseo/plugin/client";
import {
  SettingsAction, SettingsCard, SettingsRow, SettingsSection, SettingsSelect, SettingsSwitch, TextInput,
} from "@getpaseo/plugin/client/ui";
import { useCallback, useEffect, useRef, useState } from "react";
import { Text } from "react-native";
import { agentIdPlaceholder, promptSettings, sessionDisplaySettings } from "../shared/settings";

type PromptSettingsValues = ReturnType<typeof promptSettings.schema.parse>;
type PromptEdits = Partial<PromptSettingsValues>;
const promptSettingsRpc = settingsRpc(promptSettings.id);
const TEXT_AUTOSAVE_DELAY_MS = 350;
const insertionModeOptions = [
  { value: "prompt", label: "提示词模式" },
  { value: "id", label: "插入模式" },
] as const;

function usePromptAutosave(settings: SettingsState<typeof promptSettings.schema>) {
  const write = useRpc(promptSettingsRpc.write);
  const [draft, setDraft] = useState<PromptEdits>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const refresh = useRef(settings.reload);
  refresh.current = settings.reload;
  const base = useRef<{ values: PromptSettingsValues; revision: string } | null>(null);
  if (settings.status === "ready") {
    base.current = { values: settings.values, revision: settings.revision };
  }
  const queue = useRef<{
    pending: PromptEdits | null;
    timer?: ReturnType<typeof setTimeout>;
    writing: boolean;
    rerun: boolean;
  }>({ pending: null, writing: false, rerun: false });

  const savePending = useCallback(async () => {
    const current = queue.current;
    if (current.writing || !current.pending) return;
    const baseValue = base.current;
    if (!baseValue) return;
    current.writing = true;
    setSaving(true);
    setSaveError(null);

    let values = baseValue.values;
    let revision = baseValue.revision;
    let failed = false;

    try {
      while (current.pending && current.timer === undefined) {
        const patch = current.pending;
        current.pending = null;
        try {
          values = { ...values, ...patch };
          const result = await write({ revision, values });
          if (result.status !== "saved") throw new Error(result.error);
          revision = result.revision;
        } catch (error) {
          failed = true;
          current.pending = { ...patch, ...(current.pending ?? {}) };
          setSaveError(error instanceof Error ? error.message : "保存失败");
          void refresh.current();
          return;
        }
        if (!current.pending) setDraft({});
      }
      await refresh.current();
    } finally {
      current.writing = false;
      setSaving(false);
      // 写入或刷新期间到达的编辑不会被上面的循环看到，这里再调度一次。
      const rerun = !failed && current.rerun && current.pending !== null;
      current.rerun = false;
      if (rerun) void savePending();
    }
  }, [write]);

  const flush = useCallback(() => {
    const current = queue.current;
    if (current.timer !== undefined) clearTimeout(current.timer);
    current.timer = undefined;
    if (current.writing) {
      current.rerun = true;
      return;
    }
    void savePending();
  }, [savePending]);

  useEffect(() => () => {
    if (queue.current.timer !== undefined) flush();
  }, [flush]);

  function edit(patch: PromptEdits, debounce = false) {
    setDraft((previous) => ({ ...previous, ...patch }));
    const current = queue.current;
    current.pending = { ...current.pending, ...patch };
    if (debounce) {
      if (current.timer !== undefined) clearTimeout(current.timer);
      current.timer = setTimeout(flush, TEXT_AUTOSAVE_DELAY_MS);
    } else {
      flush();
    }
  }

  return { draft, saving, saveError, edit, flush };
}

function SessionDisplaySettings() {
  const settings = useSettings(sessionDisplaySettings);
  if (settings.status === "loading") return null;

  return (
    <SettingsSection title="会话列表">
      <SettingsCard>
        {settings.status === "ready" ? (
          <SettingsSwitch
            label="显示已归档会话"
            value={settings.values.showArchived}
            disabled={settings.saving}
            error={settings.saveError ?? undefined}
            onValueChange={(showArchived) => {
              void settings.save({ ...settings.values, showArchived }, settings.revision);
            }}
          />
        ) : (
          <SettingsAction label="读取显示设置失败" error={settings.error} actionLabel="重试" onPress={settings.reload} />
        )}
        {settings.saveError && (
          <SettingsAction
            label="读取已保存的显示设置"
            actionLabel="重新读取"
            disabled={settings.saving}
            onPress={settings.reload}
          />
        )}
      </SettingsCard>
    </SettingsSection>
  );
}

export function PromptSettings(props: PluginSurfaceProps) {
  return (
    <>
      <SessionDisplaySettings />
      <PromptSettingsEditor {...props} />
    </>
  );
}

function PromptSettingsEditor({ theme }: PluginSurfaceProps) {
  const settings = useSettings(promptSettings);
  const { draft, saving, saveError, edit, flush } = usePromptAutosave(settings);
  const { colors } = theme;

  if (settings.status === "loading") {
    return <Text style={{ color: colors.foregroundMuted }}>正在读取会话引用设置…</Text>;
  }

  if (settings.status !== "ready") {
    return (
      <SettingsSection title="会话引用">
        <SettingsCard>
          <SettingsAction label="会话引用设置读取失败" error={settings.error} actionLabel="重试" onPress={settings.reload} />
        </SettingsCard>
      </SettingsSection>
    );
  }

  const edited = { ...settings.values, ...draft };
  const insertId = edited.insertionMode === "id";
  const inputLabel = insertId ? "ID 前缀" : "提示词模板";
  const inputHint = insertId
    ? "留空时只插入 ID。"
    : `用 ${agentIdPlaceholder} 指定 ID 的位置。未使用占位符时，ID 会另起一行追加。`;

  return (
    <SettingsSection title="会话引用">
      <SettingsCard>
        <SettingsSelect
          label="插入方式"
          value={edited.insertionMode}
          options={insertionModeOptions}
          hint={insertId ? "在光标处插入 Agent ID 和所设前缀。" : "将生成的提示词追加到草稿末尾。"}
          onValueChange={(insertionMode) => edit({ insertionMode })}
        />
        <SettingsRow label={inputLabel} hint={saving ? "正在保存…" : inputHint}>
          <TextInput
            key={edited.insertionMode}
            accessibilityLabel={inputLabel}
            value={insertId ? edited.insertionPrefix : edited.prompt}
            placeholder={insertId ? "例如 Agent" : undefined}
            placeholderTextColor={colors.foregroundMuted}
            onChangeText={(text) => edit(insertId ? { insertionPrefix: text } : { prompt: text }, true)}
            onBlur={flush}
            multiline={!insertId}
            style={{
              minHeight: insertId ? 40 : 84,
              padding: 10,
              borderWidth: 1,
              borderColor: colors.border,
              borderRadius: 6,
              backgroundColor: colors.surface0,
              color: colors.foreground,
            }}
          />
        </SettingsRow>
        {saveError && (
          <SettingsAction
            label="会话引用设置未保存"
            actionLabel="重试"
            error={saveError}
            onPress={flush}
          />
        )}
      </SettingsCard>
    </SettingsSection>
  );
}

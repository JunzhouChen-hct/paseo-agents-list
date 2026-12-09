import { settingsRpc } from "@getpaseo/plugin";
import { useRpc } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { pickerFilterSettings, type PickerFilters } from "../shared/settings";

const filterSettingsRpc = settingsRpc(pickerFilterSettings.id);

export function usePickerFilterSettings(hostId: string, defaultWorkspaceId: string | null) {
  const read = useRpc(filterSettingsRpc.read);
  const write = useRpc(filterSettingsRpc.write);
  const client = useQueryClient();
  const toast = useToast();
  const queryKey = ["agents-list", "picker-filters", hostId];
  const defaults: PickerFilters = { projectId: null, workspaceId: defaultWorkspaceId, search: "" };

  async function readSettings() {
    const result = await read({});
    if (result.status !== "ready") throw new Error(result.error);
    return result;
  }

  const saved = useQuery({
    queryKey,
    queryFn: async () => pickerFilterSettings.schema.parse((await readSettings()).values).last,
    staleTime: Infinity,
  });

  const { mutate } = useMutation({
    scope: { id: JSON.stringify(queryKey) },
    retry: 1,
    mutationFn: async (last: PickerFilters) => {
      if (client.getQueryData(queryKey) !== last) return;
      const { revision } = await readSettings();
      if (client.getQueryData(queryKey) !== last) return;
      const result = await write({ revision, values: { last } });
      if (result.status !== "saved") throw new Error(result.error);
    },
    onError: (_error, last) => {
      if (client.getQueryData(queryKey) === last) toast.error("筛选保存失败，请重试。");
    },
  });

  function update(patch: Partial<PickerFilters>) {
    const latest = client.setQueryData<PickerFilters | null>(queryKey, (previous) => ({ ...(previous ?? defaults), ...patch }));
    if (latest) mutate(latest);
  }

  return { filters: saved.data ?? defaults, update, saved };
}

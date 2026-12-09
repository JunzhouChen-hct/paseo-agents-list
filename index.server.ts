import type { PluginServerContext } from "@getpaseo/plugin/server";
import { pickerFilterSettings, promptSettings, sessionDisplaySettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  server.registerSettings(promptSettings);
  server.registerSettings(sessionDisplaySettings);
  server.registerSettings(pickerFilterSettings);
  return () => {};
}

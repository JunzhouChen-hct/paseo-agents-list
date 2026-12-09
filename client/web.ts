import { Platform } from "react-native";

declare const window: {
  location: { pathname: string };
  atob(value: string): string;
  TextDecoder: new (label: string, options: { fatal: boolean }) => {
    decode(bytes: Uint8Array): string;
  };
};

export function getWebWorkspaceId(hostId: string): string | undefined {
  if (Platform.OS !== "web" || typeof window === "undefined") return undefined;

  const route = window.location.pathname.match(/^\/h\/([^/]+)\/workspace\/([^/]+)\/?$/);
  if (!route) return undefined;

  try {
    if (decodeURIComponent(route[1]) !== hostId) return undefined;
    const workspaceId = decodeURIComponent(route[2]);
    if (!workspaceId.startsWith("b64_")) return workspaceId;

    // Paseo 使用带 b64_ 前缀的 Base64URL 路径段表示含特殊字符的工作区 ID。
    const encoded = workspaceId.slice("b64_".length).replaceAll("-", "+").replaceAll("_", "/");
    const bytes = Uint8Array.from(window.atob(encoded), (character) => character.charCodeAt(0));
    return new window.TextDecoder("utf-8", { fatal: true }).decode(bytes) || undefined;
  } catch {
    return undefined;
  }
}

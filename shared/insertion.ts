export const agentIdPlaceholder = "{agentId}";

/** 插入模式下写入草稿的文本：前缀非空时与 ID 以空格分隔。 */
export function formatAgentId(prefix: string, agentId: string): string {
  const trimmed = prefix.trim();
  return trimmed ? `${trimmed} ${agentId}` : agentId;
}

/** 提示词模式下按模板生成文本：模板含占位符时替换，否则把 ID 另起一行追加。 */
export function buildPrompt(template: string, agentId: string): string {
  return template.includes(agentIdPlaceholder)
    ? template.replaceAll(agentIdPlaceholder, () => agentId)
    : [template.trimEnd(), agentId].filter(Boolean).join("\n");
}

/** 把生成文本追加到现有草稿末尾，草稿为空时直接使用生成文本。 */
export function appendToPrompt(current: string, text: string): string {
  return current ? `${current}\n\n${text}` : text;
}

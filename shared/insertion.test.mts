import assert from "node:assert/strict";
import { test } from "node:test";
import { agentIdPlaceholder, appendToPrompt, buildPrompt, formatAgentId } from "./insertion.ts";

test("formatAgentId：空前缀只插入 ID", () => {
  assert.equal(formatAgentId("", "abc"), "abc");
  assert.equal(formatAgentId("   ", "abc"), "abc");
});

test("formatAgentId：前缀去掉首尾空白后与 ID 空格分隔", () => {
  assert.equal(formatAgentId("Agent", "abc"), "Agent abc");
  assert.equal(formatAgentId("  Agent  ", "abc"), "Agent abc");
});

test("buildPrompt：替换模板中的全部占位符", () => {
  assert.equal(buildPrompt(`请查看 ${agentIdPlaceholder} 的进展`, "abc"), "请查看 abc 的进展");
  assert.equal(buildPrompt(`${agentIdPlaceholder}/${agentIdPlaceholder}`, "abc"), "abc/abc");
});

test("buildPrompt：没有占位符时另起一行追加 ID", () => {
  assert.equal(buildPrompt("请查看历史", "abc"), "请查看历史\nabc");
  assert.equal(buildPrompt("请查看历史  \n", "abc"), "请查看历史\nabc");
  assert.equal(buildPrompt("", "abc"), "abc");
});

test("appendToPrompt：空草稿直接使用生成文本，非空时用空行分隔", () => {
  assert.equal(appendToPrompt("", "text"), "text");
  assert.equal(appendToPrompt("current", "text"), "current\n\ntext");
});

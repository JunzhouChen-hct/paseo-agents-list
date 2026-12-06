# Agents list

Paseo 插件，在消息框上方提供会话选择器，把选中的 Agent ID 填入当前草稿。支持桌面、网页和手机端。

## 安装

要求 Paseo 主机和客户端均为 **0.18.0 或更高版本**。在 **设置 → 插件** 中开启插件功能，再执行安装命令。

```bash
paseo plugin add git:JunzhouChen-hct/paseo-agents-list
```

## 使用

1. 点击消息框上方的 **Agents list**。列表默认显示当前工作区，打开 **显示所有工作区** 可切换到同一台 Paseo 主机的所有工作区。
2. 按会话标题、Agent ID 或工作区搜索。
3. 点选会话，将内容填入草稿。发送前可以继续编辑。

在 **设置 → 插件 → Agents list** 中修改插入方式。设置会自动保存。

- **插入模式（默认）** 将完整 Agent ID 插到光标位置。可以设置 **ID 前缀**，例如填入 `Agent` 后会插入 `Agent <ID>`。
- **提示词模式** 将整段模板追加到草稿末尾。例如填入 `请用 Paseo 查看会话 {agentId} 并总结进展。`，点选会话后会替换 `{agentId}`。模板未使用占位符时，ID 会另起一行追加。
- 归档会话默认隐藏，可在设置中打开 **显示已归档会话**。

## 开发

```bash
npm ci
npm run typecheck
```

开发时可用 `paseo plugin add /path/to/paseo-agents-list` 从本地目录安装。修改源码后用 `paseo plugin reload agents-list` 重新加载。

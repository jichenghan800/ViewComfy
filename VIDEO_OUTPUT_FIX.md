# 视频输出错误修复报告

## 问题描述

工作流"图片生成视频_Wan2.2"在 ComfyUI 中成功生成视频，但 ViewComfy 项目报错，无法展示视频。

## 错误分析

### 错误 1: WebSocket 数据解析失败

```
Error parsing event data: <Buffer 00 00 00 03 00 00 00 02 36 34 3c 74 72 3e...>
SyntaxError: Unexpected token '', "64"... is not valid JSON
```

**原因**：
- ComfyUI 某些节点通过 WebSocket 发送了 HTML 或二进制格式数据
- 代码尝试将所有 WebSocket 消息都解析为 JSON
- 发送的数据包含 HTML 标签 `<tr><td>` (0x3c 0x74 0x72...)

**影响位置**：`app/services/comfyui-api-service.ts:93`

### 错误 2: 输出文件解析失败

```
SyntaxError: Unexpected token '【', "【0-1秒】镜头以中"... is not valid JSON
```

**原因**：
- 某些 ComfyUI 节点输出纯文本（如中文描述文本）
- 代码假设所有字符串输出都是 JSON 格式
- 解析失败后使用 `return` 导致后续视频/GIF 文件无法处理

**影响位置**：`app/services/comfyui-service.ts:56-74`

## 修复方案

### 修复 1: 改进 WebSocket 数据处理

**文件**: `app/services/comfyui-api-service.ts`

**修改内容**:
```typescript
// 原来：打印完整错误信息，可能污染日志
console.log("Error parsing event data:", eventData);
console.error(error);

// 修复后：友好的日志提示，只显示前200个字符
console.log("Skipping non-JSON WebSocket message (likely HTML/text output from ComfyUI node)");
if (typeof eventData === 'string' && eventData.length > 0) {
    console.log("Preview:", eventData.substring(0, 200));
}
```

**效果**:
- 优雅地跳过非 JSON 数据（HTML、二进制、纯文本）
- 不会因为文本输出而中断 WebSocket 连接
- 日志更清晰，不会被大量数据淹没

### 修复 2: 改进输出文件处理

**文件**: `app/services/comfyui-service.ts`

**修改内容**:
```typescript
// 原来：遇到非 JSON 数据时 return，中断所有后续文件处理
if (textOutputEnabled) {
    outputBuffer = new File([file], `text_${Date.now()}.txt`, {
        type: "text/plain"
    });
} else {
    return;  // ❌ 这会导致后续视频/GIF无法处理！
}

// 修复后：使用 continue 跳过当前文件，继续处理其他文件
if (textOutputEnabled) {
    outputBuffer = new File([file], `text_${Date.now()}.txt`, {
        type: "text/plain"
    });
} else {
    console.log("Text output skipped (textOutputEnabled is false).");
    continue;  // ✓ 跳过文本，继续处理视频/GIF
}
```

**效果**:
- 文本输出不会阻止视频/GIF/音频文件的处理
- 通过 `continue` 跳过单个失败文件，确保其他文件正常返回
- 更好的错误日志，便于调试

### 修复 3: 改进错误处理日志

**修改内容**:
```typescript
// 原来：简单的错误提示
console.error("Failed to get output file");

// 修复后：详细的错误信息，便于调试
console.error("Failed to process output file, but continuing with others:", error);
console.log("Problematic file info:", typeof file === 'string' ? file.substring(0, 200) : file);
```

**效果**:
- 清楚说明错误不会中断整个流程
- 提供具体的文件信息用于调试
- 便于定位是哪个节点输出了问题数据

## 修复后的工作流程

1. **ComfyUI 工作流执行**
   - 节点 152: 生成 GIF
   - 节点 134: 生成图片
   - 节点 170: 生成文本描述（中文）
   - 节点 155: 生成 GIF
   - 节点 168: 生成音频

2. **ViewComfy 处理流程**
   - ✓ WebSocket 接收到文本输出 → 跳过（记录日志）
   - ✓ WebSocket 接收到 HTML 数据 → 跳过（记录日志）
   - ✓ 处理 GIF 文件（节点 152）→ 成功
   - ✓ 处理图片文件（节点 134）→ 成功
   - ✓ 遇到文本输出（节点 170）→ 跳过，继续
   - ✓ 处理 GIF 文件（节点 155）→ 成功（**这就是视频！**）
   - ✓ 处理音频文件（节点 168）→ 成功

## 如何启用文本输出

如果您想保留文本输出（如中文描述），在 `view_comfy.json` 中设置：

```json
{
  "viewComfyJSON": {
    "textOutputEnabled": true
  }
}
```

启用后，文本会被保存为 `.txt` 文件并一起返回。

## 测试建议

1. **测试视频生成工作流**
   ```bash
   # 查看实时日志
   tail -f /opt/ViewComfy/dev-server.log
   ```

2. **验证视频输出**
   - 检查是否显示 "Skipping non-JSON output" 日志
   - 确认 GIF/视频文件被成功处理
   - 验证前端能正常展示视频

3. **多输出类型测试**
   - 测试同时输出：图片 + 视频 + 音频 + 文本
   - 确认所有媒体文件都能正常返回

## 技术细节

### ComfyUI 节点输出类型

- **标准输出**: `{type: "output", filename: "xxx.png"}`（JSON 格式）
- **文本输出**: 直接返回纯文本字符串（非 JSON）
- **HTML 输出**: 某些节点返回 HTML 表格或其他格式

### ViewComfy 处理策略

- **JSON 输出**: 正常解析，获取文件
- **文本输出**: 
  - `textOutputEnabled=true`: 保存为 .txt 文件
  - `textOutputEnabled=false`: 跳过，继续处理其他文件
- **非 JSON 数据**: 优雅地跳过，记录日志

## 修复文件清单

- ✓ `/opt/ViewComfy/app/services/comfyui-api-service.ts`
- ✓ `/opt/ViewComfy/app/services/comfyui-service.ts`

## 服务器状态

- **状态**: ✓ 运行中
- **URL**: http://localhost:9188
- **PID**: 查看 `.dev-server.pid`
- **日志**: `tail -f dev-server.log`

---
修复完成时间: $(date)

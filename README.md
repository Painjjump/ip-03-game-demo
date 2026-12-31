# 纸境维度：马里奥 2D/3D 冒险 · Web 试玩版

这是《互动编程》作业三 Godot 游戏的 **Web 导出试玩版**，用于在浏览器里直接打开游玩。

- **在线试玩**：https://Painjjump.github.io/ip-03-game-demo/
- **作品名**：纸境维度：马里奥 2D/3D 冒险（Godot 4.7）
- **作者**：吴瑾贤（学号 25610109131745）
- **技术**：Godot 4.7 Web 导出（HTML5 + WebAssembly），配合 `coi-serviceworker.min.js` 启用跨源隔离以支持 SharedArrayBuffer。
- **源码仓库**：`Painjjump/ip-03-portfolio`（私有，按作业要求不公开源码；如需查看源码请联系作者授权）
- **版权**：游戏代码与资源沿用原项目 LICENSE（GNU LGPL v3）· © 2026 吴瑾贤

## 说明

本仓库只包含编译后的 Web 试玩文件（`index.html`、`index.js`、`index.wasm`、`index.pck` 等），不含 Godot 工程源码。首次打开需要下载约 130 MB 的游戏资源，请耐心等待加载完成；建议使用桌面版 Chrome / Edge。

## 资源分片（Cloudflare Workers 部署）

Cloudflare Workers 静态资源单文件上限 25 MiB，而 Godot 导出包远超该限制：

| 原始文件 | 大小 | 处理 |
| --- | --- | --- |
| `index.pck` | 84.9 MiB | 切成 `index.pck.part-aa` ~ `index.pck.part-ae`（每片 20 MiB） |
| `index.wasm` | 36.1 MiB | 切成 `index.wasm.part-aa`、`index.wasm.part-ab` |

`pack-loader.js` 会在引擎启动前并行取回全部分片（逐个检查 `r.ok`，失败时抛出带分片名的错误），
按顺序拼成 `Blob` 并用 `URL.createObjectURL` 生成 blob URL，再把引擎对 `index.pck` / `index.wasm` 的请求重定向到该 blob，
因此不需要 R2，也不改动任何游戏资源内容。

重新导出游戏后需要重新切分，并更新 `pack-loader.js` 里的 `VERSION`（换成新提交短哈希）和 `PACKS` 分片清单：

```bash
split -b 20M index.pck index.pck.part-
split -b 20M index.wasm index.wasm.part-
rm index.pck index.wasm
```

> 注意：`index.html` 不再加载 `coi-serviceworker.min.js`。本次导出 `GODOT_THREADS_ENABLED = false`，不需要跨源隔离，
> 而该脚本会在首次访问时整页重载一次，导致 121 MB 资源下载两遍。如果以后开启线程导出，需要恢复这一行。

分片 URL 形如 `index.pck.part-aa?v=<VERSION>`，配合根目录 `_headers` 的长期缓存；重新导出时改 `VERSION`，旧缓存自然失效。

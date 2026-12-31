/*
 * 资源包分片加载器
 * Cloudflare Workers 静态资源单文件上限 25 MiB，Godot 导出的 index.pck（约 85 MiB）
 * 和 index.wasm（约 36 MiB）都超限，已用 `split -b 20M` 切成若干 *.part-* 分片。
 * 这里在引擎启动前并行取回所有分片，按顺序拼成 Blob 并生成 blob: URL，
 * 再把引擎对 index.pck / index.wasm 的请求重定向到该 blob。
 */
(function () {
	'use strict';

	// 重新导出游戏后要改 VERSION（可用提交短哈希）和下面的分片清单：
	// 分片 URL 带上 VERSION，才能长期缓存又不会把新旧分片拼在一起。
	const VERSION = '2112d20';

	// split 的后缀是 aa, ab, ...；重新导出后分片数量会变，改这里即可。
	const PACKS = [
		{ name: 'index.pck', type: 'application/octet-stream', parts: ['aa', 'ab', 'ac', 'ad', 'ae'] },
		{ name: 'index.wasm', type: 'application/wasm', parts: ['aa', 'ab'] },
	];

	function partUrl(pack, suffix) {
		return pack.name + '.part-' + suffix + '?v=' + VERSION;
	}

	async function fetchPart(url) {
		const response = await fetch(url);
		if (!response.ok) {
			throw new Error('分片加载失败：' + url + '（HTTP ' + response.status + '）');
		}
		return response.arrayBuffer();
	}

	async function assemble(pack, onPart) {
		const buffers = await Promise.all(pack.parts.map(async (suffix) => {
			const url = partUrl(pack, suffix);
			const buffer = await fetchPart(url);
			onPart();
			return buffer;
		}));
		const blob = new Blob(buffers, { type: pack.type });
		pack.blob = blob;
		pack.blobUrl = URL.createObjectURL(blob);
	}

	function patchFetch() {
		if (window.__packFetchPatched) {
			return;
		}
		window.__packFetchPatched = true;
		const nativeFetch = window.fetch.bind(window);
		window.fetch = function (input, init) {
			const url = typeof input === 'string' ? input : (input && input.url) || '';
			const path = url.split('?')[0].split('#')[0];
			for (let i = 0; i < PACKS.length; i++) {
				const pack = PACKS[i];
				if (!pack.blobUrl) {
					continue;
				}
				if (path === pack.name || path.endsWith('/' + pack.name)) {
					return nativeFetch(pack.blobUrl, init);
				}
			}
			return nativeFetch(input, init);
		};
	}

	window.loadGamePacks = async function (onProgress) {
		const total = PACKS.reduce(function (sum, pack) { return sum + pack.parts.length; }, 0);
		let done = 0;
		await Promise.all(PACKS.map(function (pack) {
			return assemble(pack, function () {
				done += 1;
				if (onProgress) {
					onProgress(done, total);
				}
			});
		}));
		patchFetch();
		window.__gamePacks = PACKS;
		return PACKS;
	};
}());

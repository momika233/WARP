#!/usr/bin/env node
/*
 * 构建脚本：为管理页静态资源生成版本号，并把它注入到 _worker.js。
 *
 * 目的（对应「部署了还是旧版」问题）：
 *   - /admin/index.html 引用的 app.css / qr.js / app.js 都带 ?v=__ADMIN_VER__；
 *   - 只有 worker 响应头改为 no-store 还不够——浏览器若在改前已缓存旧路径，
 *     需要新 URL 才能绕过缓存；版本号注入让每次改动都产生新 URL。
 *   - 版本号 = admin/ 下全部资源内容的 short hash，内容不变则稳定（利于缓存命中）。
 *
 * 用法：
 *   node scripts/build-pages.mjs
 *
 * 说明：
 *   - 「未构建直接上传源码」也能跑：页面会带 `?v=__ADMIN_VER__`（字面量），
 *     只是缓存命中率略低，不影响功能；建议上传前跑一次本脚本。
 *   - 本脚本不依赖任何第三方包（只用 node 内置模块），Pages 上传资产时不需要它。
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const adminDir = path.join(root, "admin");
const workerPath = path.join(root, "_worker.js");

/** 参与版本号计算的文件（顺序稳定，保证 hash 可复现）。 */
const FILES = ["index.html", "app.css", "app.js", "qr.js", "login.html", "ips.json"];

function computeVersion() {
    const h = crypto.createHash("sha256");
    for (const f of FILES) {
        const p = path.join(adminDir, f);
        if (fs.existsSync(p)) h.update(f).update("\0").update(fs.readFileSync(p));
    }
    return h.digest("hex").slice(0, 12);
}

function main() {
    const ver = computeVersion();

    // 1) 写回 _worker.js：只替换 ADMIN_VERSION 常量的值（每行只替换一次）
    if (fs.existsSync(workerPath)) {
        let src = fs.readFileSync(workerPath, "utf8");
        if (src.includes("const ADMIN_VERSION =")) {
            src = src.replace(/const ADMIN_VERSION = "[^"]*";/, `const ADMIN_VERSION = "${ver}";`);
            fs.writeFileSync(workerPath, src);
            console.log(`[build-pages] _worker.js ADMIN_VERSION = ${ver}`);
        } else {
            console.warn("[build-pages] 未找到 ADMIN_VERSION 常量，跳过 _worker.js 注入");
        }
    }

    // 2) 校验 admin/index.html 是否仍保留占位符（占位符保留即可：由 worker 运行时替换）
    const idx = path.join(adminDir, "index.html");
    if (fs.existsSync(idx)) {
        const html = fs.readFileSync(idx, "utf8");
        const n = (html.match(/__ADMIN_VER__/g) || []).length;
        console.log(`[build-pages] admin/index.html 占位符个数 = ${n}（由 worker 运行时替换）`);
    }

    console.log(`[build-pages] 版本号 v=${ver}，构建完成`);
}

main();

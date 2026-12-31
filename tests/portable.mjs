import { chromium, expect } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

// Unlike the preview suite, start offline before loading either entry point.
const root = resolve(process.argv[2] ?? "release/portable");
const browser = await chromium.launch();
/** @type {string[]} */
const errors = [];

/**
 * @param {string} entry
 * @param {number} width
 * @param {number} height
 */
async function open(entry, width, height) {
  const page = await browser.newPage({ offline: true, viewport: { width, height } });
  page.setDefaultTimeout(10000);
  page.on("pageerror", e => errors.push(e.message));
  page.on("request", request => {
    if (/^https?:/.test(request.url())) errors.push(request.url());
  });
  await page.goto(pathToFileURL(resolve(root, entry)).href);
  await expect(page.locator("h1")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  return page;
}

try {
  const reader = await open("index.html", 375, 812);
  /** @param {string} name */
  const button = name => reader.getByRole("button", { name, exact: true });
  await button("搜索").click();
  await reader.getByLabel("检索").fill("徒16:11-15");
  await button("在地图中查看 · 使徒行传 16:11–15").click();
  await expect(reader.locator("h1")).toHaveText("使徒行传 16:11–15");
  await expect(reader.locator(".marker")).toHaveCount(5);
  await expect(reader.locator(".overlay path")).toHaveCount(0);
  await button("返回圣经目录").click();
  const heading = reader.locator(".catalog-heading");
  await expect(heading).toContainText("使徒行传 16:11–15");
  await reader.getByLabel("选择节号").selectOption("14");
  await expect(heading).toContainText("使徒行传 16:14");
  await button("展开人物").click();
  await reader.getByRole("region", { name: "人物", exact: true })
    .getByRole("button", { name: "吕底亚", exact: true }).click();
  await expect(reader.getByRole("dialog").locator("h2")).toHaveText("吕底亚");
  await reader.getByRole("dialog").getByRole("button", { name: "返回圣经目录", exact: true }).click();
  await expect(heading).toContainText("使徒行传 16:14");
  await button("标记 · 使徒行传 16:14").click();
  await button("写笔记 · 经节 · 使徒行传 16:14").click();
  await reader.getByLabel("研读笔记").fill("区分籍贯与听道地点");
  await button("保存笔记").click();
  await reader.reload();
  await button("我的收藏").click();
  const entry = button("打开经节 · 使徒行传 16:14");
  await expect(entry).toContainText("区分籍贯与听道地点");
  await entry.click();
  await expect(heading).toContainText("使徒行传 16:14");
  await expect(button("取消标记 · 使徒行传 16:14")).toBeVisible();
  await reader.keyboard.press("Escape");
  await reader.getByTitle("旅程与专题", { exact: true }).click();
  const maps = reader.getByRole("dialog");
  await maps.getByRole("group", { name: "地图类别", exact: true })
    .getByRole("button", { name: "专题", exact: true }).click();
  await maps.getByRole("button", { name: /拔摩岛与亚细亚七教会/ }).click();
  await expect(reader.locator("h1")).toHaveText("拔摩岛与亚细亚七教会");
  await expect(reader.locator(".marker")).toHaveCount(8);
  await expect(reader.locator(".overlay path")).toHaveCount(0);

  const editor = await open("editor.html", 1280, 800);
  const save = editor.getByRole("button", { name: "导出 JSON" });
  await expect(save).toBeEnabled();
  await editor.getByLabel("出处", { exact: true }).fill("创世记 51:1");
  await expect(save).toBeDisabled();
  await editor.getByRole("button", { name: "撤销" }).click();
  await expect(save).toBeEnabled();
  expect(errors).toEqual([]);
  console.log("离线冷启动通过：经节目录、地图、人物、标记、笔记、专题及编辑校验，无 HTTP 请求。");
} finally {
  await browser.close();
}

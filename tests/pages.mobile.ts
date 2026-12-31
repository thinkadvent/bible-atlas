import { expect, test as base, type Locator, type Page } from "@playwright/test";

const test = base.extend({
  page: async ({ page, baseURL }, run) => {
    const failures: string[] = [];
    page.on("pageerror", (e) => failures.push(e.message.slice(-300)));
    page.on("request", (request) => {
      const url = request.url();
      if (/^https?:/.test(url) && (!url.startsWith(baseURL!) || request.resourceType() === "font"))
        failures.push(url);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`);
    });
    await run(page);
    expect(failures).toEqual([]);
  },
});

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });

// Playwright will scroll before tapping. Check the undisturbed first view too:
// a rendered control can still be underneath the time axis or another toolbar.
async function reachable(control: Locator) {
  await expect(control).toBeInViewport({ ratio: 1 });
  await expect.poll(() => control.evaluate((el) => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(x + width / 2, y + height / 2));
  })).toBe(true);
}

async function checkLayout(page: Page) {
  await expect.poll(() => page.evaluate(() =>
    document.documentElement.scrollWidth - window.innerWidth,
  )).toBe(0);
  await expect(page.locator("main")).toBeInViewport({ ratio: 1 });
}

test("项目目录首屏、经节与地图往返、转屏和刷新后回查标记", async ({ page }) => {
  await page.goto("./");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
  await expect.poll(() => page.locator(".terrain img").evaluate((el: HTMLImageElement) =>
    el.naturalWidth,
  )).toBe(3900);
  await checkLayout(page);
  await button(page, "搜索").tap();
  const query = page.getByLabel("检索", { exact: true });
  await expect(query).toHaveCSS("font-size", "16px");
  await query.fill("徒16:12");
  await query.press("Enter");
  await expect(query).not.toBeFocused();
  await button(page, "在地图中查看 · 使徒行传 16:12").tap();
  await expect(page.locator("h1")).toHaveText("使徒行传 16:12");
  await expect(page.locator(".marker")).toHaveCount(2);
  await expect(page.locator(".overlay path")).toHaveCount(0);
  await button(page, "查看腓立比地点档案").tap();
  await button(page, "查目录 · 使徒行传 16:12–15").tap();
  const heading = page.locator(".catalog-heading");
  await expect(heading).toContainText("使徒行传 16:12–15");
  const verse = page.getByLabel("选择节号", { exact: true });
  await verse.selectOption("14");
  await expect(heading).toContainText("使徒行传 16:14");
  await button(page, "标记 · 使徒行传 16:14").tap();
  await button(page, "在地图中查看").tap();
  await expect(page.locator("h1")).toHaveText("使徒行传 16:14");
  await page.setViewportSize({ width: 844, height: 340 });
  // Simulate a landscape camera cutout and home indicator.
  await page.addStyleTag({ content: ":root { --safe-left: 47px; --safe-right: 47px; --safe-bottom: 21px; }" });
  await checkLayout(page);
  await expect(page.locator("main")).toHaveCSS("width", "750px");
  await expect(page.locator("main")).toHaveCSS("height", "319px");
  await expect(button(page, "查看推雅推喇地点档案")).toBeInViewport();
  await expect(button(page, "查看腓立比地点档案")).toBeInViewport();
  await expect(page.locator(".overlay path")).toHaveCount(0);
  await button(page, "返回圣经目录").tap();
  await expect(verse).toHaveValue("14");
  await expect(button(page, "取消标记 · 使徒行传 16:14")).toBeVisible();
  await page.reload();
  await button(page, "我的收藏").tap();
  await button(page, "打开经节 · 使徒行传 16:14").tap();
  await expect(heading).toContainText("使徒行传 16:14");
  await expect(verse).toHaveValue("14");
  await button(page, "取消标记 · 使徒行传 16:14").tap();
  await expect(button(page, "标记 · 使徒行传 16:14")).toBeVisible();
});

test("旋转后当前时期仍可见，横屏键盘压缩可用高度后仍能选卷", async ({ page }) => {
  await page.setViewportSize({ width: 812, height: 375 });
  await page.goto("./");
  const exile = page.locator(".timeline button").filter({ hasText: "被掳时期" });
  await exile.tap();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(exile).toHaveAttribute("aria-pressed", "true");
  await expect(exile).toBeInViewport({ ratio: 1 });
  await page.setViewportSize({ width: 667, height: 375 });
  await page.getByTitle("圣经目录", { exact: true }).tap();
  const query = page.getByLabel("查找书卷或章节");
  await expect(query).toHaveCSS("font-size", "16px");
  await query.fill("徒16:14");
  await page.setViewportSize({ width: 667, height: 160 });
  await page.locator(".book-choice").tap();
  await page.setViewportSize({ width: 667, height: 375 });
  await expect(page.locator(".catalog-heading")).toContainText("使徒行传 16:14");
  await expect(page.getByLabel("选择节号")).toHaveValue("14");
  await button(page, "在地图中查看").tap();
  await expect(page.locator("h1")).toHaveText("使徒行传 16:14");
  await page.setViewportSize({ width: 320, height: 480 });
  await expect(button(page, "地图图层")).toBeInViewport({ ratio: 1 });
  await button(page, "地图图层").tap();
  await expect(page.locator(".layers")).toBeVisible();
});

test("短屏地址栏下图层和缩放可点，专题切换不误连路线", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("./index.html");
  for (const [width, height] of [[320, 480], [568, 255], [360, 640]]) {
    await page.setViewportSize({ width, height });
    await checkLayout(page);
    const layers = button(page, "地图图层");
    await expect(layers).toBeInViewport({ ratio: 1 });
    await layers.tap();
    const rivers = button(page, "河流");
    await rivers.tap();
    await expect(rivers).toHaveAttribute("aria-pressed", "true");
    await rivers.tap();
    await layers.tap();
    await button(page, "放大").tap();
    await button(page, "显示完整旅程").tap();
    await expect(page.locator(".marker.active")).toBeInViewport();
  }
  await button(page, "旅程与专题").tap();
  await button(page, "专题").tap();
  await page.getByText("拔摩岛与亚细亚七教会", { exact: false }).tap();
  await expect(page.locator(".marker")).toHaveCount(8);
  await expect(page.locator(".overlay path")).toHaveCount(0);
});

test("五个主入口在窄屏和安全区内均可点，放大地图后仍可切换专题和旅程", async ({ page }) => {
  await page.goto("./");
  const nav = page.getByRole("navigation", { name: "图集导航" }).getByRole("button");
  await expect(nav).toHaveText(["圣经目录", "人物志", "地点志", "旅程与专题", "地图导览"]);
  for (const [width, height] of [
    [320, 480], [360, 640], [430, 932], [820, 1180], [821, 1180],
    [844, 390], [667, 375], [568, 255], [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate((cutout) => {
      for (const side of ["left", "right"])
        document.documentElement.style.setProperty(`--safe-${side}`, `${cutout}px`);
    }, width > height ? 47 : 0);
    await checkLayout(page);
    for (const entry of await nav.all()) {
      await reachable(entry);
      expect((await entry.boundingBox())!.height).toBeGreaterThanOrEqual(40);
    }
    await reachable(button(page, "搜索"));
    await reachable(button(page, "使用指南"));
    expect(await nav.evaluateAll((entries) => entries.every((entry) => {
      const bounds = entry.getBoundingClientRect();
      const container = entry.parentElement!.getBoundingClientRect();
      return bounds.left >= container.left - 1 && bounds.right <= container.right + 1 &&
        entry.scrollWidth <= entry.clientWidth + 1;
    }))).toBe(true);
  }
  await button(page, "收起旅程").tap();
  await button(page, "旅程与专题").tap();
  const input = page.getByLabel("检索", { exact: true });
  await expect(input).not.toBeFocused();
  await button(page, "专题").tap();
  await reachable(page.locator(".result").first());
  await input.fill("七教会");
  await page.locator(".result").tap();
  await expect(page.locator("h1")).toHaveText("拔摩岛与亚细亚七教会");
  await expect(page.locator(".overlay path")).toHaveCount(0);
  await reachable(page.locator(".stop").first());
  await button(page, "旅程与专题").tap();
  await expect(button(page, "专题")).toHaveAttribute("aria-pressed", "true");
  await button(page, "旅程").tap();
  await input.fill("路斯");
  await page.getByRole("button", { name: /亚伯拉罕的旅程/ }).tap();
  await expect(page.locator(".marker")).toHaveCount(6);
  await expect(page.locator(".overlay path").first()).toBeVisible();
});

test("人物志、地点志一触直达完整列表，不自动唤起手机键盘", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("./");
  const query = page.getByLabel("检索", { exact: true });
  for (const [title, list] of [["人物志", "人物90"], ["地点志", "地点92"]]) {
    await button(page, title).tap();
    await expect(page.getByRole("dialog", { name: title, exact: true })).toBeVisible();
    await expect(query).toHaveValue("");
    await expect(query).not.toBeFocused();
    await expect(page.locator(".search-group h3")).toHaveText(list);
    await reachable(page.locator(".search-group .result").first());
    await query.fill("约书亚");
    await button(page, "Close").tap();
  }
});

test("地点精确命中优先，旋转和横屏键盘压缩后能从档案回原关键词", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 480 });
  await page.goto("./");
  await button(page, "搜索").tap();
  const input = page.getByLabel("检索", { exact: true });
  await input.fill("耶路撒冷");
  const first = page.locator(".result").first();
  await expect(page.locator(".search-group").first()).toHaveAttribute("aria-label", "地点");
  await reachable(first);
  await button(page, "地点").tap();
  await expect(input).toHaveValue("耶路撒冷");
  await input.fill("路斯");
  await page.setViewportSize({ width: 568, height: 160 });
  await reachable(first);
  await expect(first).toContainText("伯特利");
  await first.tap();
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator(".place-banner h3")).toHaveText("伯特利");
  await button(page, "附近地点").tap();
  await button(page, "在地图上定位").tap();
  await button(page, "查看地点档案").tap();
  await expect(button(page, "附近地点")).toHaveAttribute("aria-pressed", "true");
  await button(page, "返回地点列表").tap();
  await expect(input).toHaveValue("路斯");
  await expect(button(page, "地点")).toHaveAttribute("aria-pressed", "true");
  await button(page, "清空关键词").tap();
  await expect(page.locator(".search-group h3")).toHaveText("地点92");
});

test("键盘仅推移和缩小可视区域时，输入框和首个地点仍在键盘上方", async ({ page }) => {
  await page.setViewportSize({ width: 667, height: 375 });
  await page.goto("./");
  await button(page, "搜索").tap();
  await button(page, "地点").tap();
  const input = page.getByLabel("检索", { exact: true });
  await input.fill("路斯");
  // Mobile browser emulation has no OS keyboard. Keep the layout viewport
  // unchanged and model the two visualViewport events independently.
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Object.defineProperty(viewport, "height", { configurable: true, value: 160 });
    viewport.dispatchEvent(new Event("resize"));
    Object.defineProperty(viewport, "offsetTop", { configurable: true, value: 49 });
    viewport.dispatchEvent(new Event("scroll"));
  });
  const first = page.locator(".result").first();
  for (const control of [input, button(page, "地点"), first]) {
    await reachable(control);
    const box = (await control.boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(49);
    expect(box.y + box.height).toBeLessThanOrEqual(209);
  }
  await page.evaluate(() => {
    const viewport = window.visualViewport!;
    Reflect.deleteProperty(viewport, "height");
    Reflect.deleteProperty(viewport, "offsetTop");
    viewport.dispatchEvent(new Event("resize"));
  });
  await expect(page.getByRole("heading", { name: "搜索", exact: true })).toBeInViewport();
  await first.tap();
  await expect(page.locator(".place-banner h3")).toHaveText("伯特利");
});

test("小屏长经节无需横滚，筛选故事进入地图后可接着查看原结果", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto("./");
  await button(page, "搜索").tap();
  const query = page.getByLabel("检索", { exact: true });
  await query.fill("使徒行传16:11–15");
  for (const tab of ["地点", "人物", "故事"]) {
    await button(page, tab).tap();
    await expect(query).toHaveValue("使徒行传16:11–15");
    await expect(page.locator(".search-group").first()).toHaveAttribute("aria-label", tab);
    expect(await query.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
  await query.fill("耶路撒冷");
  const period = page.getByLabel("筛选时期");
  await period.selectOption("divided");
  const last = page.locator(".result").last();
  await last.scrollIntoViewIfNeeded();
  const scroll = () => page.locator(".results").evaluate((el) => el.scrollTop);
  const offset = await scroll();
  expect(offset).toBeGreaterThan(0);
  await last.tap();
  await expect(page.locator(".reading-body")).toBeVisible();
  await button(page, "搜索").tap();
  await expect(period).toHaveValue("divided");
  await expect(query).toHaveValue("耶路撒冷");
  await expect.poll(scroll).toBeCloseTo(offset, 0);
  await button(page, "全部").tap();
  await expect(period).toHaveCount(0);
});

test("全卷展开地点查罗马，返目录不丢筛选、展开和滚动位置", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("./");
  await button(page, "圣经目录").tap();
  await button(page, "全部书卷 · 搜索章节").tap();
  const input = page.getByLabel("查找书卷或章节");
  await input.fill("使徒行传");
  await input.press("Enter");
  await button(page, "仅看有故事的章").tap();
  await button(page, "展开地点").tap();
  const rome = button(page, "罗马");
  await rome.scrollIntoViewIfNeeded();
  const scroll = () => page.locator(".catalog-results").evaluate((el) => el.scrollTop);
  const offset = await scroll();
  expect(offset).toBeGreaterThan(0);
  await rome.tap();
  await expect(page.locator(".place-banner h3")).toHaveText("罗马");
  await button(page, "返回圣经目录").tap();
  await expect(button(page, "显示全部章")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "收起地点")).toHaveAttribute("aria-expanded", "true");
  await expect.poll(scroll).toBeCloseTo(offset, 0);
  await reachable(rome);
});

test("短横屏故事可滚动查地名，导览前后翻页与小测均不被时间轴遮挡", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 255 });
  await page.goto("./");
  await button(page, "第2站 哈兰").tap();
  const location = page.locator(".reading-body > button").first();
  await location.scrollIntoViewIfNeeded();
  await reachable(location);
  await location.tap();
  await expect(page.locator(".place-banner h3")).toHaveText("哈兰");
  await button(page, "Close").tap();
  await button(page, "地图导览").tap();
  await page.locator(".lesson-list button").nth(1).tap();
  for (const name of ["下一则", "下一则", "随堂小测"]) {
    await reachable(button(page, name));
    await expect(page.locator(".lesson-controls")).toBeInViewport({ ratio: 1 });
    expect(await page.locator(".lesson-main").evaluate((el) => el.clientHeight)).toBeGreaterThanOrEqual(60);
    await button(page, name).tap();
  }
  await page.locator(".quiz > button").first().tap();
  await expect(page.getByRole("status")).toContainText(/答对了|再想一想/);
  await page.setViewportSize({ width: 320, height: 480 });
  await reachable(button(page, "回看"));
  await button(page, "回看").tap();
  await button(page, "退出导览").tap();
  await expect(page.locator("h1")).toHaveText("从哈兰再出发");
  await checkLayout(page);
});

test("不依赖新版数组 API 启动，正反查询保留同一亲属路径", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(Array.prototype, "toSorted");
    Reflect.deleteProperty(Array.prototype, "toReversed");
  });
  await page.goto("./");
  await button(page, "搜索").tap();
  await button(page, "人物").tap();
  await page.getByLabel("检索", { exact: true }).fill("亚伯拉罕");
  await page.getByRole("button", { name: /以撒的父亲/ }).tap();
  await button(page, "查两人关系").tap();
  await page.getByLabel("查找终点人物").fill("流珥");
  await page.locator('[data-member="reuel-esau"]').tap();
  const path = page.getByRole("list", { name: "已收录关系路径" });
  const route = ["abraham", "isaac", "esau", "reuel-esau"];
  for (const ids of [route, [...route].reverse()]) {
    await expect(page.getByRole("status")).toContainText("亚伯拉罕是流珥的曾祖父");
    expect(await path.locator("[data-member]").evaluateAll((nodes) =>
      nodes.map((node) => node.getAttribute("data-member")),
    )).toEqual(ids);
    if (ids === route) await button(page, "交换起点和终点").tap();
  }
});

test("编辑器直达、横屏目录、短屏输入、校验、预览及草稿恢复", async ({ page }) => {
  await page.goto("./editor.html");
  await expect(page.locator("h1")).toHaveText("图集资料编辑器");
  await button(page, "目录").tap();
  await page.setViewportSize({ width: 667, height: 320 });
  await checkLayout(page);
  const search = page.getByLabel("搜索资料");
  await search.fill("lydia-riverside");
  await page.getByTitle(/ · lydia-riverside$/).tap();
  // Check the remaining layout space with a portrait keyboard open.
  await page.setViewportSize({ width: 375, height: 360 });
  const ref = page.getByLabel("出处", { exact: true });
  await ref.fill("使徒行传 16:15–12");
  await expect(button(page, "导出 JSON")).toBeDisabled();
  await button(page, "撤销").tap();
  await expect(button(page, "导出 JSON")).toBeEnabled();
  await page.getByLabel("摘要", { exact: true }).fill("手机研读校订样本");
  await page.setViewportSize({ width: 375, height: 812 });
  await button(page, "预览").tap();
  await expect(page.getByLabel("实时预览")).toContainText("手机研读校订样本");
  await page.reload();
  await expect(page.getByLabel("摘要", { exact: true })).toHaveValue("手机研读校订样本");
  await checkLayout(page);
});

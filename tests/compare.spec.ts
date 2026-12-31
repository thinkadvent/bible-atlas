import { test, expect } from "@playwright/test";
import world from "../data/world.json" with { type: "json" };
import modern from "../data/modern.json" with { type: "json" };
import family from "../data/family.json" with { type: "json" };

test.beforeEach(async ({ page, context }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
  await context.setOffline(true);
});

test("古今切换保持视野与站点，现代边界和历史疆域互不干扰", async ({ page }) => {
  const plate = page.locator(".terrain img");
  await page.getByLabel("第1站 吾珥").click();
  await page.getByLabel("放大").click();
  const view = await plate.boundingBox();
  await page.getByText("古今对照", { exact: true }).click();
  await expect(page.locator(".modern-borders")).toBeAttached();
  await expect(page.locator(".overlay polygon")).toHaveCount(0);
  expect(await plate.boundingBox()).toEqual(view);
  await expect(page.locator(".today-name")).toContainText(modern.ur.region);
  await page.getByLabel("地图图层").click();
  await page.getByText("现代边界", { exact: true }).click();
  await expect(page.locator(".modern-borders")).toHaveCount(0);
  await page.getByLabel("地图图层").click();
  await page.getByText("返回古图").click();
  await expect(page.locator(".overlay polygon")).not.toHaveCount(0);
  await expect(page.locator(".marker.active")).toHaveAccessibleName(
    "第1站 吾珥",
  );
  expect(await plate.boundingBox()).toEqual(view);
});

test("按今名或地区查古址，从档案打开地图并核对存疑地点", async ({ page }) => {
  const dialog = page.getByRole("dialog");
  const openPlaces = async () => {
    await page.getByRole("button", { name: "搜索", exact: true }).click();
    await dialog
      .getByRole("group", { name: "搜索类别", exact: true })
      .getByRole("button", { name: "地点", exact: true })
      .click();
  };
  const query = dialog.getByLabel("检索", { exact: true });
  await openPlaces();
  await query.fill("伊拉克");
  await expect(page.locator(".result").filter({ hasText: "吾珥" })).toHaveCount(
    1,
  );
  await query.fill(modern.antioch.name);
  await page.locator(".result").first().click();
  await expect(page.locator(".place-banner h3")).toHaveText("安提阿");
  await expect(page.locator(".today-place")).toContainText(
    modern.antioch.region,
  );
  await page.getByText("在图上对照古今").click();
  await expect(page.locator(".marker.active strong")).toContainText(
    modern.antioch.name,
  );
  await openPlaces();
  await query.fill("西奈山");
  await page.locator(".result").filter({ hasText: "西奈山" }).first().click();
  await expect(page.locator(".today-place small")).toHaveText("存疑");
});

test("主线每一段都能查到有方向的经文关系，最后一段为监护", async ({ page }) => {
  await page.getByText("人物家谱", { exact: true }).click();
  await page.locator(".lineage summary").click();
  const members = page.locator(".lineage button");
  const ids = await members.evaluateAll((items) =>
    items.map((item) => item.dataset.member),
  );
  expect(ids[0]).toBe("adam");
  expect(ids.at(-1)).toBe("jesus");
  for (const [i, to] of ids.entries()) {
    if (!i) continue;
    const edge = family.links.find((l) => l.from === ids[i - 1] && l.to === to);
    expect(to === "jesus" ? ["guardian"] : ["parent", "lineage"]).toContain(
      edge?.kind,
    );
  }
  await members.last().click();
  await expect(page.locator(".kin-self h3")).toHaveText("耶稣");
});

test("家谱可双向追溯、跳转出处和原人物故事，区分两位约瑟", async ({ page }) => {
  await page.getByText("人物家谱", { exact: true }).click();
  const current = page.locator(".kin-self h3");
  await expect(current).toHaveText("亚伯拉罕");
  await page.locator('.mind-node[data-person="isaac"] .mind-name').click();
  await expect(current).toHaveText("以撒");
  await expect(page.locator('.mind-node[data-person="abraham"]')).toContainText(
    "父亲",
  );
  await expect(page.locator('.mind-node[data-person="sarah"]')).toContainText(
    "母亲",
  );
  await page.locator(".family-evidence > summary").click();
  await page
    .locator(".family-evidence > .family-panel > .kin-source button:last-child")
    .first()
    .click();
  await expect(page.locator(".catalog-heading")).toContainText("创世记");
  await page.getByText("返回以撒的家谱").click();
  await page.getByText("返回亚伯拉罕的家谱").click();
  await page.getByLabel("查找家谱人物").fill("约瑟");
  const choices = page.locator(".result").filter({ hasText: /^约瑟/ });
  expect(await choices.count()).toBeGreaterThanOrEqual(2);
  await choices.filter({ hasText: "拿撒勒" }).first().click();
  const guardian = page.locator(
    '.mind-node[data-kind="relative"][data-person="jesus"]',
  );
  await expect(guardian).toContainText("受照管者耶稣");
  await guardian.locator(".mind-name").click();
  await expect(current).toHaveText("耶稣");
  await page.getByText("人物与故事").click();
  await expect(page.locator(".profile")).toContainText("经文与故事");
  await page.getByText("查看耶稣的家谱").click();
  await expect(current).toHaveText("耶稣");
});

test("全谱按代展开，父系可追溯到亚当，也可反向追到后裔", async ({ page }) => {
  await page.getByText("人物家谱", { exact: true }).click();
  const map = page.locator(".mind-viewport");
  const ancestors = map.locator('[data-kind="root"], [data-kind="ancestor"]');
  await expect(ancestors.locator("strong")).toHaveText([
    "亚伯拉罕",
    "他拉",
    "拿鹤",
    "西鹿",
  ]);
  await expect(ancestors.locator("small")).toHaveText([
    "本人",
    "父亲",
    "祖父",
    "曾祖父",
  ]);
  await page.getByRole("button", { name: "大图", exact: true }).click();
  await page.getByLabel("祖先代数").selectOption("Infinity");
  await expect(ancestors).toHaveCount(21);
  await expect(
    map.locator(".mind-name").filter({ hasText: "亚当" }),
  ).toContainText("19世祖亚当");
  await expect(
    map.locator(".mind-name").filter({ hasText: "夏娃" }),
  ).toContainText("19世祖母夏娃");
  await page.getByLabel("祖先代数").selectOption("3");
  await page.getByLabel("后裔代数").selectOption("Infinity");
  await expect(map.getByText("约书亚", { exact: true })).toBeVisible();
  // The editorial lineage from Salmon to Boaz is not a direct parent edge.
  await expect(map.getByText("波阿斯", { exact: true })).toHaveCount(0);
  await page.getByLabel("后裔代数").selectOption("1");
  await expect(map.getByText("约书亚", { exact: true })).toHaveCount(0);
  await map.getByRole("button", { name: "展开以撒的子女" }).click();
  await expect(map.getByText("雅各", { exact: true })).toBeVisible();
  await map.getByText("雅各", { exact: true }).click();
  await expect(page.locator(".kin-self h3")).toHaveText("雅各");
});

test("按母亲分组，人数多时先显示一代，单支可依次展开到曾孙", async ({
  page,
}) => {
  await page.getByText("人物家谱", { exact: true }).click();
  const household = page.locator(".mind-viewport");
  const children = household.locator('[data-kind="child"]');
  await expect(household.locator('[data-kind="ancestor"]')).toHaveCount(3);
  await expect(household.locator("path[data-from]")).toHaveCount(14);
  await expect(children).toHaveCount(8);
  for (const [mother, kids] of [
    ["撒拉", ["以撒"]],
    ["夏甲", ["以实玛利"]],
    ["基土拉", ["心兰", "约珊", "米但", "米甸", "伊施巴", "书亚"]],
  ] as const) {
    const group = household
      .locator('[data-kind="parent"]')
      .filter({ hasText: mother });
    await expect(group).toContainText("子女的母亲");
    const key = await group.getAttribute("data-key");
    const linked = household.locator(`[data-parent="${key}"]`);
    await expect(linked).toHaveCount(kids.length);
    for (const kid of kids)
      await expect(linked.filter({ hasText: kid })).toHaveCount(1);
  }
  await expect(page.getByLabel("后裔代数")).toHaveValue("1");
  await household.getByRole("button", { name: "收起基土拉这一支" }).click();
  await expect(children).toHaveCount(2);
  await household.getByRole("button", { name: "展开基土拉这一支" }).click();
  await household.getByRole("button", { name: "展开以撒的子女" }).click();
  await expect(
    household.locator('[data-parent^="group:isaac:"][data-person="jacob"]'),
  ).toContainText("孙子雅各");
  await household.getByRole("button", { name: "展开雅各的子女" }).click();
  await expect(household.locator('[data-person="joseph"]')).toContainText(
    "曾孙约瑟",
  );
  await expect(household.locator('[data-person="dinah"]')).toContainText(
    "曾孙女底拿",
  );
  await page.getByRole("button", { name: "适应画布" }).click();
  await household.getByRole("button", { name: "收起以撒的子女" }).click();
  await expect(children).toHaveCount(8);
  await household.locator(".mind-name").filter({ hasText: "撒拉" }).click();
  await expect(page.locator(".kin-self h3")).toHaveText("撒拉");
  await expect(household.locator('[data-kind="parent"]')).toContainText(
    "子女的父亲亚伯拉罕",
  );
  await expect(children).toContainText("儿子以撒");
});

test("小家庭自动显示三代；母系祖先与未知母亲不混为一谈", async ({ page }) => {
  await page.getByText("人物家谱", { exact: true }).click();
  const shortcuts = page.locator(".family-shortcuts");
  await shortcuts.getByText("雅各", { exact: true }).click();
  const map = page.locator(".mind-viewport");
  await expect(
    map.locator(".mind-name").filter({ hasText: "彼土利" }),
  ).toContainText("外祖父");
  await expect(
    map.locator(".mind-name").filter({ hasText: "撒拉" }),
  ).toContainText("祖母");
  await shortcuts.getByText("路得", { exact: true }).click();
  await expect(map).toContainText("儿子俄备得");
  await expect(map).toContainText("孙子耶西");
  await expect(map).toContainText("曾孙大卫");
  await shortcuts.getByText("挪亚", { exact: true }).click();
  await expect(map.locator('[data-kind="parent"]')).toContainText(
    "母亲暂未收录",
  );
  await expect(map.locator('[data-kind="child"]')).toHaveCount(3);
});

test("从经节进入家谱：同名拿鹤按世代和出处区分", async ({ page }) => {
  await page.getByTitle("圣经目录", { exact: true }).click();
  const query = page.getByLabel("查找书卷或章节");
  await query.fill("创11:24");
  const index = page.locator(".chapter-family");
  if (!(await index.locator("button").first().isVisible()))
    await index.locator("summary").click();
  await expect(index.locator("button")).toHaveText(["拿鹤", "他拉"]);
  await index.getByText("拿鹤", { exact: true }).click();
  await expect(page.locator(".kin-self")).toContainText("西鹿的儿子");
  await page.getByLabel("查找家谱人物").fill("拿鹤");
  await page
    .locator(".result")
    .filter({ hasText: "他拉的儿子" })
    .first()
    .click();
  await expect(page.locator(".kin-self h3")).toHaveText("拿鹤");
  await expect(page.locator(".kin-self")).toContainText("密迦的丈夫");
});

test("世界史逐期对应，年代未定可继续阅读，史料对读返回地图", async ({
  page,
}) => {
  await page.getByText("世界史", { exact: true }).click();
  const eras = page.locator(".world-periods button");
  for (const [i, entry] of Object.values(world).entries()) {
    await eras.nth(i).click();
    await expect(page.locator(".world-note")).toHaveText(entry.note);
    await expect(page.locator(".world-events article")).toHaveCount(
      entry.events.length,
    );
  }
  await eras.first().click();
  await page.getByText("从先祖时期开始对照").click();
  await page.locator(".world-events summary").first().click();
  await expect(page.locator(".source[open]")).toContainText(
    world.patriarchs.events[0].source,
  );
  await page.locator(".parallel-story").first().click();
  await expect(page.locator("h1")).toHaveText("父子在埃及重逢");
  await page.getByLabel("搜索", { exact: true }).click();
  await page.getByLabel("检索").fill("西拿基立进攻");
  await page.locator(".result").filter({ hasText: "世界史对照" }).click();
  await page.getByText("查看时期地图").click();
  await expect(page.locator(".timeline [aria-pressed=true] b")).toHaveText(
    "王国分裂",
  );
});

test.describe("触屏研读", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  test("手机按母亲展开两层后裔，姓名与折叠按钮可以独立操作", async ({
    page,
  }) => {
    await page.getByText("人物家谱", { exact: true }).tap();
    const panel = page.locator(".mind-viewport");
    await panel.getByRole("button", { name: "展开以撒的子女" }).tap();
    await panel.getByRole("button", { name: "展开雅各的子女" }).tap();
    expect(
      await page
        .locator(".family-scroll")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBe(0);
    const benjamin = panel.locator('[data-person="benjamin"] .mind-name');
    await expect(benjamin).toBeInViewport();
    await benjamin.tap();
    await expect(page.locator(".kin-self h3")).toHaveText("便雅悯");
  });
  test("手机可连续打开三种对照工具，家谱与时间轴均未横向溢出", async ({
    page,
  }) => {
    await page.getByText("古今对照", { exact: true }).tap();
    await expect(page.locator(".marker.active")).toBeInViewport();
    await page.getByText("人物家谱", { exact: true }).tap();
    await page
      .locator(".family-shortcuts")
      .getByText("雅各", { exact: true })
      .tap();
    await expect(page.locator(".kin-self h3")).toHaveText("雅各");
    expect(
      await page
        .locator('[data-kind="child"]')
        .filter({ hasText: /儿子|女儿/ })
        .count(),
    ).toBeGreaterThanOrEqual(12);
    await expect(page.locator(".kin-self")).toBeInViewport();
    await page.getByRole("button", { name: "Close" }).tap();
    await page.getByText("世界史", { exact: true }).tap();
    await page.locator(".world-periods button").last().tap();
    await expect(page.locator(".world-heading h3")).toHaveText("保罗宣教");
    await page.getByText("查看时期地图").tap();
    await expect(page.locator(".timeline [aria-pressed=true] b")).toHaveText(
      "保罗宣教",
    );
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  });
});

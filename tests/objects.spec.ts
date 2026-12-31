import { expect, test, type Locator, type Page } from "@playwright/test";

const button = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole("button", { name, exact: true });
const group = (dialog: Locator, name: string) =>
  dialog.getByRole("region", { name, exact: true });
const query = (dialog: Locator) => dialog.getByLabel("检索", { exact: true });
const arkRef = "列王纪上 8:1–9";
const shilohRef = "撒母耳记上 4:3–5";

async function openIndex(page: Page, category: "人物" | "地点") {
  const title = `${category}志`;
  await button(page, title).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await expect(query(dialog)).toHaveValue("");
  await expect(group(dialog, category)).toBeVisible();
  return dialog;
}

async function searchArk(page: Page) {
  await button(page, "搜索").click();
  const dialog = page.getByRole("dialog");
  await query(dialog).fill("约柜");
  return dialog;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("亚伯拉罕的旅程");
});

test("人物志直达：同名约书亚的身份与生平各自对应", async ({ page }) => {
  const dialog = await openIndex(page, "人物");
  await query(dialog).fill("约书亚");
  const people = group(dialog, "人物");
  const leader = button(people, /约书亚.*嫩的儿子/);
  const priest = button(people, /约书亚.*归回时期的大祭司/);
  await expect(priest).toBeVisible();
  await leader.click();
  const life = group(dialog, "生平脉络");
  await expect(life).toContainText("在示罗支搭会幕");
  await expect(life).not.toContainText("圣殿重建完工");
  await button(dialog, /^返回人物/).click();
  await expect(query(dialog)).toHaveValue("约书亚");
  await priest.click();
  await expect(life).toContainText("圣殿重建完工");
  await expect(life).not.toContainText("在示罗支搭会幕");
});

test("搜索故事跳到地图后，志入口不应恢复旧搜索", async ({ page }) => {
  for (const category of ["地点", "人物"] as const) {
    await button(page, "搜索").click();
    const dialog = page.getByRole("dialog");
    await query(dialog).fill("示罗夜里的呼唤");
    await button(group(dialog, "故事"), /示罗夜里的呼唤/).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("示罗夜里的呼唤");
    await openIndex(page, category);
    await expect(group(dialog, "故事")).toHaveCount(0);
    await page.keyboard.press("Escape");
  }
});

test("地点志进入耶路撒冷：归回重建不沿用联合王国的约柜和石版", async ({ page }) => {
  const dialog = await openIndex(page, "地点");
  await query(dialog).fill("耶路撒冷");
  await button(group(dialog, "地点"), /^耶路撒冷/).click();
  const expand = button(dialog, "建筑与器物");
  await expect(expand).toHaveAttribute("aria-expanded", "false");
  await expand.click();
  await expect(expand).toHaveAttribute("aria-expanded", "true");
  const panel = group(dialog, "建筑与器物");
  await button(panel, "联合王国").click();
  await expect(button(panel, "两块石版")).toBeVisible();
  await button(panel, "约柜").click();
  await expect(button(panel, `查目录 · ${arkRef}`)).toBeVisible();
  await button(panel, "归回重建").click();
  await expect(button(panel, "归回重建")).toHaveAttribute("aria-pressed", "true");
  await expect(button(panel, "第二圣殿")).toBeVisible();
  await expect(button(panel, "约柜")).toHaveCount(0);
  await expect(button(panel, "两块石版")).toHaveCount(0);
  await expect(button(panel, `查目录 · ${arkRef}`)).toHaveCount(0);
  await button(panel, "第二圣殿").click();
  await expect(button(panel, "查目录 · 以斯拉记 6:13–18")).toBeVisible();
});

test("约柜检索分三种场景：耶城按本行经节查目录，返回仍在原出处", async ({ page }) => {
  const dialog = await searchArk(page);
  const results = group(dialog, "建筑与器物");
  await expect(results.getByRole("button", { name: /^约柜 · / })).toHaveCount(3);
  const city = button(results, /^约柜 · 耶路撒冷/);
  await expect(city).toContainText("祭司抬入");
  await expect(city).toContainText(arkRef);
  const shiloh = button(results, /^约柜 · 示罗/);
  await expect(shiloh).toContainText("从示罗抬出");
  await expect(shiloh).toContainText(shilohRef);
  const tent = button(results, /^约柜 · 会幕结构/);
  await expect(tent).toContainText("安放幔内");
  await expect(tent).toContainText("出埃及记 26:33–34");
  await city.click();
  const expand = button(dialog, "建筑与器物");
  await expect(expand).toHaveAttribute("aria-expanded", "true");
  const panel = group(dialog, "建筑与器物");
  const cite = button(panel, `查目录 · ${arkRef}`);
  await expect(button(panel, "定位耶路撒冷")).toBeVisible();
  await cite.click();
  // 同城故事覆盖 8:1–53；只看书名、章节或故事标题会误判。
  await expect(dialog.locator(".catalog-heading").getByText(arkRef, { exact: true })).toBeVisible();
  await button(dialog, "返回耶路撒冷").click();
  await expect(expand).toHaveAttribute("aria-expanded", "true");
  await expect(button(panel, "联合王国")).toHaveAttribute("aria-pressed", "true");
  await expect(cite).toBeFocused();
  await expect(cite).toBeInViewport();
});

test("示罗约柜没有关联故事：只定位一城，不画行程，查看档案回到约柜", async ({ page }) => {
  const dialog = await searchArk(page);
  await button(group(dialog, "建筑与器物"), /^约柜 · 示罗/).click();
  const panel = group(dialog, "建筑与器物");
  const cite = button(panel, `查目录 · ${shilohRef}`);
  await expect(cite).toBeVisible();
  await expect(panel).not.toContainText(/在示罗支搭会幕|示罗夜里的呼唤/);
  await button(panel, "定位示罗").click();
  // 地点概览可以列出同城故事，但不得自动打开其中任何一则。
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("示罗");
  await expect(page.locator(".marker")).toHaveCount(1);
  await expect(button(page, "查看示罗地点档案")).toBeVisible();
  await expect(page.locator(".overlay path")).toHaveCount(0);
  await button(page, "查看地点档案").click();
  await expect(button(dialog, "建筑与器物")).toHaveAttribute("aria-expanded", "true");
  await expect(cite).toBeVisible();
  await expect(button(panel, "定位示罗")).toBeFocused();
});

test("示剑圣所与见证石同引一段，查目录返回不能退到同出处的第一条", async ({ page }) => {
  const dialog = await openIndex(page, "地点");
  await query(dialog).fill("示剑");
  await button(group(dialog, "地点"), /^示剑/).click();
  await button(dialog, "建筑与器物").click();
  const panel = group(dialog, "建筑与器物");
  await button(panel, "出埃及").click();
  await button(panel, "示剑圣所").click();
  await expect(button(panel, "会幕")).toHaveCount(0);
  const cite = button(panel, "查目录 · 约书亚记 24:25–27");
  await expect(cite).toBeVisible();
  await button(panel, "见证石").click();
  await expect(panel).toContainText("石头立在圣所旁");
  await cite.click();
  await button(dialog, "返回示剑").click();
  await expect(cite).toBeFocused();
  await expect(panel).toContainText("石头立在圣所旁");
});

test("会幕结构是独立背景：示意图可切换灯台与约柜，无城镇定位", async ({ page }) => {
  const dialog = await searchArk(page);
  await button(group(dialog, "建筑与器物"), /^约柜 · 会幕结构/).click();
  await expect(dialog.getByRole("heading", { name: "会幕结构", exact: true })).toBeVisible();
  await expect(button(dialog, /定位|在地图中查看/)).toHaveCount(0);
  const ark = button(dialog, "查目录 · 出埃及记 40:20–21");
  const lamp = button(dialog, "查目录 · 出埃及记 40:24–25");
  await expect(ark).toBeVisible();
  await button(dialog, "查看灯台").click();
  await expect(lamp).toBeVisible();
  await expect(ark).toHaveCount(0);
  await button(dialog, "查看约柜").click();
  await expect(lamp).toHaveCount(0);
  await expect(button(dialog, "查目录 · 出埃及记 26:33–34")).toBeVisible();
  await expect(ark).toBeVisible();
  await expect(button(dialog, /定位|在地图中查看/)).toHaveCount(0);
  // 第二段省略了书名，不应被错误地当作第一段打开。
  await ark.click();
  await expect(dialog.locator(".catalog-heading").getByText("出埃及记 40:20–21", { exact: true })).toBeVisible();
});

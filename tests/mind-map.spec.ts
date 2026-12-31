import { expect, test, type Locator, type Page } from "@playwright/test";

const root = '.mind-node[data-key="root"]';

test.beforeEach(async ({ page, context, hasTouch }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
  await context.setOffline(true);
  const open = page.getByText("人物家谱", { exact: true });
  if (hasTouch) await open.tap();
  else await open.click();
  const viewport = page.locator(".mind-viewport");
  await expect(viewport.locator(root)).toContainText("亚伯拉罕");
  await viewport.scrollIntoViewIfNeeded();
});

// Measure relative to the canvas, so scrolling the surrounding dialog cannot pass a pan test.
function view(viewport: Locator) {
  return viewport.evaluate((canvas, selector) => {
    const frame = canvas.getBoundingClientRect();
    const self = canvas.querySelector(selector)!.getBoundingClientRect();
    return {
      x: self.left + self.width / 2 - (frame.left + frame.width / 2),
      y: self.top + self.height / 2 - (frame.top + frame.height / 2),
      width: self.width,
    };
  }, root);
}

async function drag(page: Page, from: "空白处" | "亲属节点", touch = false) {
  const viewport = page.locator(".mind-viewport");
  const before = await view(viewport);
  const person = await viewport.locator(root).innerText();
  const { x, y, dx, dy } = await viewport.evaluate((canvas, from) => {
    const box = canvas.getBoundingClientRect();
    const path = (x: number, y: number) => ({
      x,
      y,
      dx: x < box.left + box.width / 2 ? 80 : -80,
      dy: y < box.top + box.height / 2 ? 40 : -40,
    });
    // Hit-test the current layout instead of assuming fixed node positions.
    if (from === "亲属节点") {
      const relatives = canvas.querySelectorAll(
        '.mind-node:not([data-key="root"])',
      );
      for (const node of relatives) {
        const rect = node.getBoundingClientRect();
        const x = rect.left + rect.width / 2;
        const y = rect.top + rect.height / 2;
        if (document.elementFromPoint(x, y)?.closest(".mind-node") === node)
          return path(x, y);
      }
    } else {
      for (let y = box.top + 20; y < box.bottom - 20; y += 20) {
        for (let x = box.left + 20; x < box.right - 20; x += 20) {
          const hit = document.elementFromPoint(x, y);
          if (
            hit &&
            canvas.contains(hit) &&
            !hit.closest(".mind-node, button, a, input")
          )
            return path(x, y);
        }
      }
    }
    throw new Error(`画布内找不到可拖动的${from}`);
  }, from);

  if (touch) {
    // A real touch sequence exercises pointer capture, touch-action and synthesized clicks.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchStart",
      touchPoints: [{ x, y }],
    });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: "touchMove",
        touchPoints: [{ x: x + (dx * i) / 8, y: y + (dy * i) / 8 }],
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 8 });
    await page.mouse.up();
  }

  await expect
    .poll(async () => {
      const after = await view(viewport);
      return Math.hypot(after.x - before.x - dx, after.y - before.y - dy);
    })
    .toBeLessThan(16);
  await expect(viewport.locator(root)).toHaveText(person, {
    useInnerText: true,
  });
}

test("空白处拖动画布，回到本人将当前人物置中", async ({ page }) => {
  await drag(page, "空白处");
  await page.getByRole("button", { name: "回到本人", exact: true }).click();
  await expect
    .poll(async () => {
      const { x, y } = await view(page.locator(".mind-viewport"));
      return Math.hypot(x, y);
    })
    .toBeLessThan(2);
});

test("从亲属节点拖动只平移画布，不切换人物", async ({ page }) => {
  await drag(page, "亲属节点");
});

test("两侧的代数独立，手动分支可重置，点本人查看经文", async ({ page }) => {
  const viewport = page.locator(".mind-viewport");
  const descendants = page.getByLabel("后裔代数");
  const grandchildren = viewport.locator('[data-person="jacob"]');
  await viewport.getByRole("button", { name: "展开以撒的子女" }).click();
  await expect(descendants).toHaveValue("custom");
  await page.getByLabel("祖先代数").selectOption("2");
  await expect(grandchildren).toHaveText("孙子雅各");
  await expect(viewport.locator('[data-kind="ancestor"]')).toHaveCount(2);
  await descendants.selectOption("1");
  await expect(grandchildren).toHaveCount(0);
  await viewport.locator(root).click();
  await expect(page.getByText("亚伯拉罕的亲属与经文")).toBeVisible();
});

test("放大和缩小改变节点尺寸，适应画布后全图可见", async ({ page }) => {
  const viewport = page.locator(".mind-viewport");
  const zoomIn = page.getByRole("button", { name: "放大家谱", exact: true });
  const fit = page.getByRole("button", { name: "适应画布", exact: true });
  const width = async () => (await view(viewport)).width;
  await fit.click();
  const fitted = await width();
  await zoomIn.click();
  await expect.poll(width).toBeGreaterThan(fitted + 1);
  const enlarged = await width();
  await page.getByRole("button", { name: "缩小家谱", exact: true }).click();
  await expect.poll(width).toBeLessThan(enlarged - 1);
  await zoomIn.click();
  await zoomIn.click();
  await expect.poll(width).toBeGreaterThan(fitted + 1);
  await fit.click();
  await expect.poll(width).toBeCloseTo(fitted, 0);
  await expect
    .poll(() =>
      viewport.evaluate((canvas) => {
        const frame = canvas.getBoundingClientRect();
        const nodes = Array.from(canvas.querySelectorAll(".mind-node"));
        return (
          nodes.length > 1 &&
          nodes.every((node) => {
            const r = node.getBoundingClientRect();
            return (
              r.left >= frame.left - 1 &&
              r.right <= frame.right + 1 &&
              r.top >= frame.top - 1 &&
              r.bottom <= frame.bottom + 1
            );
          })
        );
      }),
    )
    .toBe(true);
});

test("画布获得焦点后，方向键可沿两轴往返平移", async ({ page }) => {
  const viewport = page.locator(".mind-viewport");
  await viewport.focus();
  await expect(viewport).toBeFocused();
  const before = await view(viewport);
  for (const [axis, forward, back] of [
    ["x", "ArrowRight", "ArrowLeft"],
    ["y", "ArrowDown", "ArrowUp"],
  ] as const) {
    const offset = async () =>
      Math.abs((await view(viewport))[axis] - before[axis]);
    await page.keyboard.press(forward);
    await expect.poll(offset).toBeGreaterThan(5);
    await page.keyboard.press(back);
    await expect.poll(offset).toBeLessThan(1);
  }
});

test.describe("手机触屏家谱", () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });
  test("单指从亲属节点拖动可平移且不误选人物", async ({ page }) => {
    await drag(page, "亲属节点", true);
  });

  test("双指张开可放大导图，不会触发姓名跳转或页面缩放", async ({ page }) => {
    const viewport = page.locator(".mind-viewport");
    const frame = (await viewport.boundingBox())!;
    const before = await view(viewport);
    const cdp = await page.context().newCDPSession(page);
    for (const radius of [40, 50, 65, 80]) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: radius === 40 ? "touchStart" : "touchMove",
        touchPoints: [-1, 1].map((sign, id) => ({
          id,
          x: frame.x + frame.width / 2 + sign * radius,
          y: frame.y + frame.height / 2,
        })),
      });
    }
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await cdp.detach();
    await expect
      .poll(async () => (await view(viewport)).width)
      .toBeGreaterThan(before.width * 1.7);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
    await expect(viewport.locator(root)).toContainText("亚伯拉罕");
  });

  test("手机默认三代的家庭也能看见本人、另一位家长及孩子", async ({ page }) => {
    await page
      .locator(".family-shortcuts")
      .getByText("路得", { exact: true })
      .tap();
    const viewport = page.locator(".mind-viewport");
    for (const name of ["路得", "波阿斯", "俄备得"]) {
      await expect(viewport.getByText(name, { exact: true })).toBeInViewport({
        // Chromium reports fractional intersection ratios for scaled text.
        ratio: 0.999,
      });
    }
    await expect(viewport).toContainText("曾孙大卫");
  });
});

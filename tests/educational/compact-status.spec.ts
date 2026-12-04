// Copyright © 2026 Christopher Snow

import { expect, test } from "@playwright/test";
import { deployment } from "./offline-site";
import { offlineReady, openStatus } from "./app-status-helper";
import { setTheme } from "./theme-helper";
import { STATUS_STRINGS as S } from "../../apps/course/src/strings.status";

test("the real offline badge tracks terminal failure, repair and fresh offline model access", async ({
  context,
  page,
}, info) => {
  test.setTimeout(120000);
  await page.emulateMedia({ reducedMotion: "reduce" });
  const site = await deployment();
  const trigger = page.locator("#app-status-open");
  const badge = trigger.locator(".header-offline-badge");
  const shot = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  try {
    await page.goto(`${site.url}#/lesson/one-addition`);
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expect(trigger).toHaveAttribute("data-header-badge", "neutral");
    await expect(page.locator("#code-runner-open")).toHaveCount(0);
    site.failure("/assembly-lab/native/Makefile", true);
    const panel = await openStatus(page);
    await panel.getByRole("button", { name: S.actions.download, exact: true }).click();
    await expect(trigger).toHaveAttribute("data-header-badge", "busy");
    expect(await badge.locator("svg").evaluate((e) => getComputedStyle(e).animationName)).toBe(
      "none",
    );
    await shot("saving");
    await expect(panel.getByRole("alert")).toBeVisible({ timeout: 30000 });
    await expect(trigger).toHaveAttribute("data-header-badge", "unavailable");
    await expect(trigger).toHaveAccessibleDescription(/download stopped/i);
    await shot("mismatched-release");
    site.failure();
    await panel.getByRole("button", { name: S.actions.resume, exact: true }).click();
    await offlineReady(page);
    await expect(trigger).toHaveAttribute("data-header-badge", "ready");
    await shot("verified");
    // Remove actual previously verified bytes; a new document still detects corruption.
    await page.evaluate(async () => {
      const names = (await caches.keys()).filter((name) =>
        name.startsWith("assembly-lab-offline:"),
      );
      for (const name of names) {
        const cache = await caches.open(name);
        const asset = (await cache.keys()).find((entry) => entry.url.endsWith("/native/Makefile"));
        if (asset) await cache.delete(asset);
      }
    });
    await page.reload();
    await openStatus(page);
    await expect(trigger).toHaveAttribute("data-header-badge", "unavailable");
    await shot("evicted-copy");
    await panel.getByRole("button", { name: S.actions.resume, exact: true }).click();
    await offlineReady(page);
    await expect(trigger).toHaveAttribute("data-header-badge", "ready");
    site.connected(false);
    await context.setOffline(true);
    const fresh = await context.newPage();
    expect((await fresh.goto(`${site.url}#/lesson/one-addition`))?.fromServiceWorker()).toBe(true);
    await offlineReady(fresh);
    await expect(fresh.locator("#app-status-open")).toHaveAttribute("data-header-badge", "ready");
    await fresh.close();
    await context.setOffline(false);
    site.connected(true);
    for (const width of [320, 360, 390, 768, 1440])
      for (const theme of ["light", "dark"]) {
        await page.setViewportSize({ width, height: 900 });
        await setTheme(page, theme);
        await expect(trigger).toHaveAttribute("data-header-badge", "ready");
        const icon = (await trigger.locator(".header-control-icon").boundingBox())!;
        const box = (await badge.boundingBox())!;
        const button = (await trigger.boundingBox())!;
        expect(box).toMatchObject({ width: 15, height: 15 });
        expect(box.x + box.width - icon.x - icon.width).toBe(5);
        expect(box.y + box.height - icon.y - icon.height).toBe(3);
        expect(button.height).toBeGreaterThanOrEqual(48);
        expect(button.x + button.width).toBeLessThanOrEqual(width);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
          true,
        );
        await shot(`${width}-${theme}`);
      }
  } finally {
    await site.close();
  }
});

test("an actual verified older offline copy remains ready after a newer save fails", async ({
  context,
}, info) => {
  test.setTimeout(120000);
  const site = await deployment();
  try {
    const a = await context.newPage();
    await a.goto(site.url);
    await expect.poll(() => a.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    const panelA = await openStatus(a);
    await panelA.getByRole("button", { name: S.actions.download, exact: true }).click();
    await offlineReady(a);
    const b = site.publish("newer-prior-verified");
    const newer = await context.newPage();
    await newer.goto(site.url);
    await expect.poll(() => newer.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
    await expect(newer.locator("meta[name=course-build-id]")).toHaveAttribute("content", b.buildId);
    const panel = await openStatus(newer),
      tool = newer.locator("#app-status-open");
    await expect(tool).toHaveAttribute("data-header-badge", "ready");
    await expect(tool).toHaveAccessibleDescription(/older version.*still use that copy offline/);
    site.failure("/assembly-lab/native/Makefile", true);
    await panel.getByRole("button", { name: /^(Update offline copy|Save offline copy)$/ }).click();
    await expect(panel.getByRole("alert")).toBeVisible({ timeout: 30000 });
    await expect(tool).toHaveAttribute("data-header-badge", "ready");
    await expect(tool).toHaveAccessibleDescription(/older version.*still use that copy offline/);
    await expect(newer.locator(".header-control-state[role=status]")).toHaveText(
      S.olderOfflineExplanation,
    );
    await newer.screenshot({ path: info.outputPath("prior-copy-retained.png") });
    site.connected(false);
    await context.setOffline(true);
    const fresh = await context.newPage();
    expect((await fresh.goto(site.url))?.fromServiceWorker()).toBe(true);
    await expect(fresh.locator("meta[name=course-build-id]")).toHaveAttribute(
      "content",
      site.initial.buildId,
    );
    await offlineReady(fresh);
    await expect(fresh.locator("#app-status-open")).toHaveAttribute("data-header-badge", "ready");
    await fresh.screenshot({ path: info.outputPath("actual-fresh-offline-prior.png") });
  } finally {
    await site.close();
  }
});

import { expect, test, type Page } from "@playwright/test";

async function openRegistration(page: Page, isOpen = true) {
  await page.route("**/api/**", async (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === "/api/submissions/config") {
      return route.fulfill({ json: { isOpen, paymentRequired: false, paymentAmount: "Gratuito" } });
    }
    if (pathname.startsWith("/api/analytics/")) return route.fulfill({ status: 204 });
    return route.fulfill({ status: 401, json: {} });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "Apenas essenciais" }).first().click();
  await page.locator('a[href="/inscricao"]:visible').first().click();
  await expect(page.getByRole("group", { name: "Tipo de exposição" })).toBeVisible();
}

test("abre a inscrição gratuita pelo Memorial e conserva a escolha ao pedir o login", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openRegistration(page);
  await expect(page.getByText(/A inscrição é gratuita/)).toBeVisible();

  const choices = page.getByRole("group", { name: "Tipo de exposição" }).getByRole("button");
  await expect(choices).toHaveCount(3);
  const arrangement = await choices.evaluateAll((items) => {
    const boxes = items.map((item) => item.getBoundingClientRect());
    return {
      allFit: document.documentElement.scrollWidth <= innerWidth,
      inRow: boxes.every((box) => Math.abs(box.top - boxes[0].top) < 1),
      desktop: matchMedia("(min-width: 915px)").matches,
    };
  });
  expect(arrangement.allFit).toBe(true);
  expect(arrangement.inRow).toBe(arrangement.desktop);

  await page.getByRole("link", { name: "Voltar ao início" }).focus();
  await page.keyboard.press("Tab");
  await expect(choices.first()).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(choices.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator(".feira-category-wipe")).toHaveCount(0);
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get("redirect")).toBe("/submeter?tipo=negocio");
});

test("a expansão conserva a primeira escolha mesmo com outro clique", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openRegistration(page);
  await page.getByRole("button", { name: /Expor Projeto/ }).click();
  await expect(page.locator('.feira-category-wipe[data-feira-theme="projeto"]')).toBeVisible();
  // Dispatch directly because Playwright normally waits until aria-disabled is removed.
  await page.getByRole("button", { name: /Expor Produto/ }).dispatchEvent("click");
  await expect(page).toHaveURL(/\/login\?/);
  expect(new URL(page.url()).searchParams.get("redirect")).toBe("/submeter?tipo=projeto");
});

test("mantém as três modalidades indisponíveis com as inscrições encerradas", async ({ page }) => {
  await openRegistration(page, false);
  await expect(page.getByText("Inscrições encerradas")).toBeVisible();
  await expect(page.getByRole("group", { name: "Tipo de exposição" }).locator("button:disabled")).toHaveCount(3);
});

import { expect, test } from "@playwright/test";

test("mantém acessível o login activo da UÓR", async ({ page }) => {
  await page.goto("/login");
  const number = page.getByLabel("Número de estudante", { exact: true });
  const password = page.getByLabel("Palavra-passe", { exact: true });

  await expect(number).toBeVisible();
  await expect(password).toBeVisible();
  await expect(password).toHaveAttribute("type", "password");
  await expect(page.getByRole("button", { name: "Entrar com UOR", exact: true })).toBeVisible();

  await number.focus();
  await expect(number).toBeFocused();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});

test("mantém a área académica desactivada sem consultar dados privados", async ({ page }) => {
  const privateRequests: string[] = [];
  await page.route("**/api/v1/student/**", async (route) => {
    privateRequests.push(new URL(route.request().url()).pathname);
    await route.abort();
  });

  for (const removedPath of ["/estudante-login", "/estudante", "/estudante/agenda"]) {
    await page.goto(removedPath);
    await expect(page.getByRole("heading", { name: "404", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Return to Home" })).toHaveAttribute("href", "/");
    await expect(page.getByLabel("Palavra-passe da Secretaria")).toHaveCount(0);
  }
  expect(privateRequests).toEqual([]);
});

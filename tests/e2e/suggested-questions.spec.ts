import { test, expect } from "@playwright/test";
import suggestedQuestions from "@/data/suggestedQuestions.json";

test("renders one suggested-question card per entry in the data file", async ({
  page,
}) => {
  await page.goto("/");

  for (const question of suggestedQuestions) {
    await expect(page.getByRole("button", { name: question })).toBeVisible();
  }
});

test("clicking a suggested-question card submits it as the user's message", async ({
  page,
}) => {
  await page.goto("/");

  const [firstQuestion] = suggestedQuestions;
  await page.getByRole("button", { name: firstQuestion }).click();

  const messageList = page.getByRole("list");
  await expect(messageList.getByText(firstQuestion)).toBeVisible();
});

import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.clear());
  await page.reload();
});

/**
 * Plays the active player's turn through the UI: one free Gate notch and a move to a Past spot (any action
 * choice answered), else Recalibrate, else Pass — passing is only allowed when nothing else is (RD-63).
 */
async function playTurn(page: Page) {
  const choice = page.getByRole('group', { name: 'Action choice' });
  const decision = page.getByRole('group', { name: 'Card decision' });
  const handoff = page.getByRole('dialog', { name: 'Next player' });
  const over = page.getByRole('dialog', { name: 'Game over' });

  // Try each wheel arrow (one notch) until a destination lights up, like a player would.
  const destinations = page.getByRole('button', { name: /^Move to / });
  const reset = page.getByRole('button', { name: 'Reset preview' });
  let moved = false;
  // RD-76: a destination may already be open without turning any wheel.
  if ((await destinations.count()) > 0) {
    await destinations.first().click();
    moved = true;
  }
  if (!moved) for (const arrow of [/Gate wheel clockwise/, /Gate wheel counter-clockwise/, /Profession wheel counter-clockwise/, /Profession wheel clockwise/]) {
    const btn = page.getByRole('button', { name: arrow });
    if (!(await btn.isEnabled().catch(() => false))) continue;
    await btn.click();
    await page.waitForTimeout(250);
    if ((await destinations.count()) > 0) {
      await destinations.first().click();
      moved = true;
      break;
    }
    if (await reset.isEnabled().catch(() => false)) await reset.click();
    else {
      const undo = page.getByRole('button', { name: 'Undo' });
      if (await undo.isEnabled().catch(() => false)) await undo.click(); // RD-76: rotations apply at once
    }
  }
  if (!moved) {
    const recal = page.getByRole('button', { name: 'Recalibrate' });
    if (await recal.isVisible().catch(() => false)) {
      await recal.click();
      await page.getByRole('group', { name: 'Recalibrate' }).getByRole('button').first().click();
    } else {
      await page.getByRole('button', { name: 'Pass' }).click();
    }
  }

  // The destination may need an action choice (Exchange / recruiting at Scientific Council) or a card decision.
  await expect(choice.or(decision).or(handoff).or(over)).toBeVisible();
  if (await choice.isVisible()) {
    if (await choice.getByRole('button', { name: 'Confirm exchange' }).count()) {
      await choice.getByRole('button', { name: /More (Energy|Credits) paid/ }).first().click();
      await choice.getByRole('button', { name: 'Confirm exchange' }).click();
    } else if (await choice.getByRole('button', { name: 'Take an Agenda' }).count()) {
      // RD-69: Scientific Council — take the Agenda action.
      await choice.getByRole('button', { name: 'Take an Agenda' }).click();
    } else {
      await choice.getByRole('button', { name: 'Confirm the move' }).click();
    }
  }
  await expect(decision.or(handoff).or(over)).toBeVisible();
  if (await decision.isVisible()) {
    const keep = decision.getByRole('button', { name: /this card/ }).first();
    if (await keep.isEnabled()) await keep.click();
    else await decision.getByRole('button', { name: 'Take nothing' }).click();
  }
}

test('a full hot-seat turn: wheel arrow → destination → hand-off → next player', async ({ page }) => {
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('button', { name: 'Begin reconstruction' }).click();
  const panel = page.getByRole('complementary', { name: 'Active player' });
  await expect(panel.getByRole('heading', { name: 'ADA' })).toBeVisible();

  await playTurn(page);

  // Privacy hand-off, then the next player's lab.
  await expect(page.getByRole('dialog', { name: 'Next player' })).toBeVisible();
  await page.getByRole('button', { name: 'Begin turn' }).click();
  await expect(panel.getByRole('heading', { name: 'BRAHE' })).toBeVisible();
  await expect(page.getByRole('progressbar', { name: 'Temporal Restoration' })).toBeVisible();
});

test('a round-limited game reaches the final standings and the history replay', async ({ page }) => {
  await page.getByRole('button', { name: 'New game' }).click();
  await page.getByRole('spinbutton').nth(1).fill('1'); // round limit
  await page.getByRole('button', { name: 'Begin reconstruction' }).click();
  for (let i = 0; i < 2; i++) {
    await playTurn(page);
    const begin = page.getByRole('button', { name: 'Begin turn' });
    if (await begin.isVisible().catch(() => false)) await begin.click();
  }
  const over = page.getByRole('dialog', { name: 'Game over' });
  await expect(over).toBeVisible();
  await expect(over.getByRole('table', { name: 'Final standings' })).toBeVisible();
  await over.getByRole('button', { name: 'Review turn history' }).click();
  await expect(page.getByRole('heading', { name: 'TURN HISTORY' })).toBeVisible();
  await page.getByRole('button', { name: 'Start of game' }).click();
  await expect(page.getByText('Setup', { exact: true })).toBeVisible();
});

test('the catalog lists all 228 designs and filters by category', async ({ page }) => {
  await page.getByRole('button', { name: 'Card catalog' }).click();
  await expect(page.getByText('228 cards')).toBeVisible();
  await page.getByRole('radio', { name: 'Masteries' }).click();
  await expect(page.getByText('30 cards')).toBeVisible();
});

test('the rules reference has an interactive rotation demo', async ({ page }) => {
  await page.getByRole('button', { name: 'Rules' }).click();
  await expect(page.getByRole('heading', { name: '3. Turning wheels & payments' })).toBeVisible();
  const cw = page.getByRole('button', { name: 'gate cw' });
  await cw.click();
  await cw.click();
  await expect(page.getByText(/2 notches CW → cost 1E/)).toBeVisible();
});

test('four players get red, blue, green and yellow; the active player wheels are in their lab panel', async ({ page }) => {
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('radio', { name: '5 players' })).toHaveCount(0);
  await page.getByRole('radio', { name: '4 players' }).click();
  await page.getByRole('button', { name: 'Begin reconstruction' }).click();
  const colors = await page.evaluate(() => JSON.parse(localStorage.getItem('chronotechnia.save.v1')!).players.map((p: { color: string }) => p.color));
  expect(colors).toEqual(['#d9473f', '#3f7fd9', '#3fa864', '#e3bf2f']);
  const panel = page.getByRole('complementary', { name: 'Active player' });
  await expect(panel.getByRole('group', { name: 'Ada Gate wheel' })).toBeVisible();
  await expect(panel.getByRole('button', { name: /Gate wheel clockwise/ })).toBeVisible();
});

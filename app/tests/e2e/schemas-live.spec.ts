import { expect, test } from './helpers';

const strip = (page: import('@playwright/test').Page) => page.locator('.stage-chords');

test('prompter: the strip names the chord now and the next one, follows the reading, and can be hidden', async ({ page }) => {
  // A long song: the chords change further down.
  await page.goto('#/scene/morceau/s3');
  const top = Array.from({ length: 14 }, (_, i) => `[G]Ligne ${i + 1} du [D]début`).join('\n');
  await page.locator('.chordpro').fill(`{c:Couplet}\n${top}\n{c:Refrain}\n${Array.from({ length: 12 }, (_, i) => `[Am]Tout en [F]bas ${i + 1}`).join('\n')}`);
  await page.goto('#/scene/repet-jeudi/play/0');

  // Off by default (a simpler reading window): « ••• › Accords » shows the strip.
  await expect(strip(page)).toHaveCount(0);
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.getByRole('button', { name: 'Accords', exact: true }).click();
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await expect(strip(page)).toHaveAttribute('aria-label', 'Accord : G, ensuite D');
  await expect(strip(page).locator('.sc-chord.now .sc-name')).toHaveText('G');
  await expect(strip(page).locator('.sc-chord.now .chord-svg')).toBeVisible();
  await expect(strip(page).locator('.sc-chord.next .sc-name')).toHaveText('D');

  // Scrolled to the end: the chords of the last lines.
  await page.locator('.lyrics').evaluate(el => { el.scrollTop = el.scrollHeight; el.dispatchEvent(new Event('scroll')); });
  await expect(strip(page).locator('.sc-chord.now .sc-name')).toHaveText(/Am|F/);
  await expect(strip(page)).not.toHaveAttribute('aria-label', /Accord : G/);

  // « Accords » hides the strip, and the choice is remembered.
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  const toggle = page.getByRole('button', { name: 'Accords', exact: true });
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await toggle.click();
  await expect(strip(page)).toHaveCount(0);
  await page.reload();
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await expect(page.getByRole('button', { name: 'Accords', exact: true })).toHaveAttribute('aria-pressed', 'false');
  await expect(strip(page)).toHaveCount(0);
});

test('prompter: written chords like C#m, Bbmaj7 or D/F# get their diagram', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  await page.locator('.chordpro').fill('[C#m]Un [Bbmaj7]deux');
  await page.goto('#/scene/repet-jeudi/play/0');
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.getByRole('button', { name: 'Accords', exact: true }).click();
  await expect(strip(page).locator('.sc-chord.now .sc-name')).toHaveText('C#m');
  await expect(strip(page).locator('.sc-chord.next .sc-name')).toHaveText('Bbmaj7');
  await expect(strip(page).locator('.chord-svg')).toHaveCount(2);
});

test('a position chosen in the chord library is the one shown on stage, and stays chosen', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  await page.locator('.chordpro').fill('[G]Une ligne [D]deux');
  await page.goto('#/scene/repet-jeudi/play/0');
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.getByRole('button', { name: 'Accords', exact: true }).click();
  const shape = () => strip(page).locator('.sc-chord.now .sc-diagram').innerHTML();
  const first = await shape();

  // Pratiquer › Accords : G major, third position, « Utiliser cette forme au live ».
  await page.goto('#/pratiquer/accords');
  await page.getByRole('button', { name: 'Sol', exact: true }).click();
  await page.getByRole('button', { name: 'Majeur', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Forme utilisée au live' })).toBeVisible();
  await page.getByRole('button', { name: 'Position suivante' }).click();
  await page.getByRole('button', { name: 'Position suivante' }).click();
  await page.getByRole('button', { name: /Utiliser cette forme au live/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Forme utilisée au live' })).toBeVisible();
  await expect(page.locator('.shape-label')).toContainText('3/');

  // The library opens on it again, and the live shows it.
  await page.reload();
  await expect(page.locator('.shape-label')).toContainText('3/');
  await page.goto('#/scene/repet-jeudi/play/0');
  await expect(strip(page).locator('.sc-chord.now .sc-name')).toHaveText('G');
  expect(await shape()).not.toBe(first);
});

test('on stage, a tap on a chord of the strip chooses its shape, kept for the live and the library', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  await page.locator('.chordpro').fill('[G]Une ligne [D]deux');
  await page.goto('#/scene/repet-jeudi/play/0');
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.getByRole('button', { name: 'Accords', exact: true }).click();
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  const first = await strip(page).locator('.sc-chord.now .sc-diagram').innerHTML();

  await page.getByRole('button', { name: 'G : changer de forme' }).click();
  const picker = page.getByRole('group', { name: 'Formes de G' });
  await expect(picker.getByRole('button', { pressed: true })).toHaveCount(1);
  await picker.getByRole('button', { name: /^Forme 3 sur/ }).click();
  await expect(picker).toHaveCount(0);
  expect(await strip(page).locator('.sc-chord.now .sc-diagram').innerHTML()).not.toBe(first);

  // Kept: after a reload, and in Pratiquer › Accords (G major opens on its 3rd position).
  await page.reload();
  expect(await strip(page).locator('.sc-chord.now .sc-diagram').innerHTML()).not.toBe(first);
  await page.goto('#/pratiquer/accords');
  await page.getByRole('button', { name: 'Sol', exact: true }).click();
  await page.getByRole('button', { name: 'Majeur', exact: true }).click();
  await expect(page.locator('.shape-label')).toContainText('3/');
  await expect(page.getByRole('status').filter({ hasText: 'Forme utilisée au live' })).toBeVisible();
});

test('several chords on one line: the strip goes through each of them as the line scrolls past', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  const lines = Array.from({ length: 30 }, (_, i) => `[G]Un [C]deux [D]trois [Em]quatre ${i + 1}`).join('\n');
  await page.locator('.chordpro').fill(lines);
  await page.goto('#/scene/repet-jeudi/play/0');
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.getByRole('button', { name: 'Accords', exact: true }).click();
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  const now = strip(page).locator('.sc-chord.now .sc-name');
  await expect(now).toHaveText('G');

  // Scroll a few pixels at a time past the first line: G, then C, D, Em in turn.
  const h = await page.locator('[data-line="0"]').evaluate(el => el.getBoundingClientRect().height);
  const seen = new Set<string>();
  for (let y = 0; y <= 2 * h; y += 3) {
    await page.locator('.lyrics').evaluate((el, top) => { el.scrollTop = top; el.dispatchEvent(new Event('scroll')); }, y);
    seen.add((await now.textContent()) ?? '');
  }
  expect([...seen]).toEqual(['G', 'C', 'D', 'Em']);
});

test('on stage, a tap on a chord in the lyrics shows its shapes; the one chosen is kept for the strip', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  await page.locator('.chordpro').fill('[G]Une ligne [D]deux');
  await page.goto('#/scene/repet-jeudi/play/0');
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.getByRole('button', { name: 'Accords', exact: true }).click();
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  const first = await strip(page).locator('.sc-chord.now .sc-diagram').innerHTML();

  await page.locator('.lyrics').getByRole('button', { name: 'G : voir ses formes' }).click();
  const picker = page.getByRole('group', { name: 'Formes de G' });
  await expect(picker.getByRole('button', { pressed: true })).toHaveCount(1);
  await picker.getByRole('button', { name: /^Forme 2 sur/ }).click();
  await expect(picker).toHaveCount(0);
  expect(await strip(page).locator('.sc-chord.now .sc-diagram').innerHTML()).not.toBe(first);
  await page.reload();
  expect(await strip(page).locator('.sc-chord.now .sc-diagram').innerHTML()).not.toBe(first);
});

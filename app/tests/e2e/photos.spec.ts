import { button, expect, test, texts } from './helpers';
import type { Page } from '@playwright/test';

/** A 40 × 60 picture drawn in the page (a portrait « score »). */
async function png(page: Page) {
  const b64 = await page.evaluate(() => {
    const c = document.createElement('canvas'); c.width = 40; c.height = 60;
    const g = c.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, 40, 60); g.fillStyle = '#000'; g.fillRect(5, 5, 30, 4);
    return c.toDataURL('image/png').split(',')[1];
  });
  return Buffer.from(b64, 'base64');
}

test('photos: add from the gallery, name, sort, turn, link to a song, delete', async ({ page }) => {
  await page.goto('#/composer');
  await page.locator('.photos-chip').click();
  await expect(page).toHaveURL(/#\/composer\/photos$/);
  const img = await png(page);

  await page.getByLabel('Choisir des photos').setInputFiles({ name: 'Solo_Hotel.png', mimeType: 'image/png', buffer: img });
  // One photo opens right away, to name it.
  await expect(page.getByRole('dialog', { name: 'Photo : Solo Hotel' })).toBeVisible();
  const viewer = page.locator('.photo-viewer');
  await expect(viewer.locator('.pv-stage img')).toBeVisible();
  await expect(viewer.locator('.pv-size')).toContainText('40×60');
  await viewer.getByLabel('Modifier les informations').click();
  await viewer.getByLabel('Nom').fill('Solo de l’intro');
  await viewer.getByRole('button', { name: 'Solo', exact: true }).click();
  await viewer.getByLabel('Morceau').selectOption({ label: 'Minuit Shuffle' });
  await viewer.getByLabel('Note').fill('Tempo 80 pour commencer');
  await button(page, 'Terminé').click();
  await expect(page.locator('.pv-caption')).toHaveText('Tempo 80 pour commencer');
  await page.getByLabel('Tourner à droite').click();
  await expect(page.locator('.pv-size')).toContainText('60×40');
  await page.getByLabel('Fermer').click();

  // Two more at once, as scores.
  await page.getByLabel('Choisir des photos').setInputFiles([
    { name: 'page1.png', mimeType: 'image/png', buffer: img }, { name: 'page2.png', mimeType: 'image/png', buffer: img },
  ]);
  await expect(page.locator('.photos-msg')).toHaveText('2 photos ajoutées.');
  await expect(page.locator('.photo-thumb')).toHaveCount(3);
  await page.getByRole('group', { name: 'Catégorie' }).getByRole('button', { name: 'Solos' }).click();
  expect(await texts(page, '.photo-thumb-title')).toEqual(['Solo de l’intro']);
  await page.reload();
  await expect(page.locator('.photo-thumb-img img')).toHaveCount(1);
  await page.getByRole('group', { name: 'Catégorie' }).getByRole('button', { name: 'Toutes' }).click();

  // From the song: its photos only.
  await page.goto('#/scene/morceaux');
  await page.locator('.lib-row', { hasText: 'Minuit Shuffle' }).click();
  await page.getByRole('button', { name: /Photos du morceau \(1\)/ }).click();
  await expect(page).toHaveURL(/photos\?song=/);
  expect(await texts(page, '.photo-thumb-title')).toEqual(['Solo de l’intro']);

  // Delete.
  await page.locator('.photo-thumb').first().click();
  await button(page, 'Supprimer…').click();
  await button(page, 'Supprimer définitivement').click();
  await expect(page.locator('.photo-thumb')).toHaveCount(0);
  await page.goto('#/composer/photos');
  await expect(page.locator('.photo-thumb')).toHaveCount(2);
});

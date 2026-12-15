import { readFileSync } from 'node:fs';
import { button, expect, test } from './helpers';

test('the library shows what each song has, and searches', async ({ page }) => {
  await page.goto('#/scene');
  await page.locator('.scene-tabs a', { hasText: 'Morceaux' }).click();
  await expect(page).toHaveURL(/#\/scene\/morceaux$/);
  const status = (t: string) => page.locator('.lib-row', { hasText: t }).locator('.lib-status');
  await expect(status('Minuit Shuffle')).toHaveText('Paroles');
  await expect(status('Café noir')).toHaveText('Accords');
  await expect(status('Bayou sec')).toHaveText('À écrire');
  await page.locator('.search').fill('caf');
  await expect(page.locator('.lib-row .song-title')).toHaveText(['Café noir']);
});

test('lyrics are typed with chords inserted from the bar, previewed and shown on stage', async ({ page }) => {
  await page.goto('#/scene/morceau/s6');
  await expect(page.locator('.ins:not(.sec)')).toHaveText(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'G7']);
  await page.locator('.chordpro').click();
  await page.locator('.ins.sec', { hasText: 'Couplet' }).click();
  await page.locator('.ins', { hasText: /^C$/ }).click(); await page.keyboard.type('Le fleuve dort sous ');
  await page.locator('.ins', { hasText: /^F$/ }).click(); await page.keyboard.type('la chaleur');
  await expect(page.locator('.chordpro')).toHaveValue('{c:Couplet}\n[C]Le fleuve dort sous [F]la chaleur');
  await page.locator('.mini-seg button', { hasText: 'Aperçu' }).click();
  await expect(page.locator('.preview .lyric-line')).toHaveText(/C\s*Le fleuve dort sous F\s*la chaleur/);
  await button(page, 'OK').click();
  await page.goto('#/scene/bar-du-port/play/5');
  await expect(page.locator('.lyrics .lyric-line').first()).toHaveText(/C\s*Le fleuve dort sous F\s*la chaleur/);
  await page.getByRole('button', { name: 'Réglages du live' }).click();
  await page.locator('.stage-edit').click();
  await expect(page).toHaveURL(/#\/scene\/morceau\/s6$/);
});

test('a new song from the library: title focused, minor key chords', async ({ page }) => {
  await page.goto('#/scene/morceaux');
  await page.getByText('+ Nouveau morceau').click();
  await expect(page.locator('.text-input').first()).toBeFocused();
  await page.keyboard.type('Ma chanson');
  await page.locator('select').nth(0).selectOption('4');
  await page.locator('select').nth(1).selectOption('m');
  await expect(page.locator('.ins:not(.sec)')).toHaveText(['Em', 'G', 'Am', 'Bm', 'C', 'D', 'B7']);
  await button(page, 'OK').click();
  await expect(page.locator('.lib-row', { hasText: 'Ma chanson' }).locator('.song-meta')).toHaveText(/^Mi m · 90 BPM/);
});

test('a song created from a setlist joins it', async ({ page }) => {
  await page.goto('#/scene/repet-jeudi');
  await button(page, 'Modifier').click();
  await page.getByText('+ Ajouter un titre').click();
  await page.getByText('Créer un morceau').click();
  await page.keyboard.type('Inédit du jeudi');
  await button(page, 'Ajouter').click();
  await expect(page).toHaveURL(/#\/scene\/repet-jeudi$/);
  await expect(page.locator('.song-title').last()).toHaveText('Inédit du jeudi');
});

test('a grid song gets its own record once, chords inserted once, deletion unlinks', async ({ page }) => {
  await page.goto('#/composer');
  await page.getByText('+ Grille').click();
  await button(page, 'Grille vide').click();
  for (const n of ['A', 'D', 'E']) await page.locator('.wheel-chord', { has: page.locator('.wc-name', { hasText: new RegExp('^' + n + '$') }) }).click();
  await page.getByText('Setlist +').click();
  await page.locator('.set-sheet .pick-row', { hasText: 'Répét' }).click();
  await button(page, 'Modifier').click();
  await page.locator('.song-row', { hasText: 'Nouvelle grille' }).locator('.song-text').click();
  await expect(page).toHaveURL(/#\/scene\/morceau\/song-grid\d+$/);
  await expect(page.locator('.grid-link')).toContainText('Grille reliée : Nouvelle grille');
  await button(page, 'Insérer ses accords').click();
  await expect(page.locator('.chordpro')).toHaveValue('{c:Couplet}\n[A][D][E]');
  await page.getByText('Supprimer le morceau…').click();
  await page.locator('.btn-danger').click();
  await page.goto('#/scene/repet-jeudi');
  await expect(page.locator('.song-row', { hasText: 'Nouvelle grille' })).toHaveCount(0);
});

test('ChordPro: export one song, then the whole library', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  const [one] = await Promise.all([page.waitForEvent('download'), button(page, 'Exporter en ChordPro').click()]);
  expect(one.suggestedFilename()).toBe('minuit-shuffle.cho');
  const text = readFileSync((await one.path())!, 'utf8');
  expect(text).toMatch(/^\{title: Minuit Shuffle\}\n\{key: A\}\n\{tempo: 92\}\n/);
  expect(text).toContain('[A7]');

  await page.goto('#/scene/morceaux');
  const count = Number((await page.locator('.sets-count').textContent())!.match(/\d+/)![0]);
  const [all] = await Promise.all([page.waitForEvent('download'), button(page, 'Tout exporter').click()]);
  expect(all.suggestedFilename()).toMatch(/^riffbox-morceaux-\d{4}-\d{2}-\d{2}\.cho$/);
  const book = readFileSync((await all.path())!, 'utf8');
  expect(book.match(/^\{title: /gm)).toHaveLength(count);
  expect(book.match(/^\{new_song\}$/gm)).toHaveLength(count - 1);
  await expect(page.locator('.cp-msg')).toHaveText(`${count} morceaux exportés en ChordPro, dans un seul fichier.`);
});

test('ChordPro: import files from another app, skipping a title already there', async ({ page }) => {
  await page.goto('#/scene/morceaux');
  const before = await page.locator('.lib-row').count();
  await page.locator('input[type=file]').setInputFiles([
    { name: 'le-quai.chopro', mimeType: 'text/plain', buffer: Buffer.from(
      '{title: Le Quai}\n{artist: Les Néons}\n{key: Em}\n{tempo: 84}\n{capo: 2}\n\n{start_of_verse}\n[Em]Les néons tremblent [C]au bord du quai\n{end_of_verse}\n{soc}\n[G]La nuit s’é[D]tire\n{eoc}\n') },
    { name: 'recueil.cho', mimeType: 'text/plain', buffer: Buffer.from(
      '{t: Café noir}\n[Dm]Déjà là\n{new_song}\n{t: Route 12}\n{key: G}\n[G]On roule [C]encore') },
  ]);
  const sheet = page.getByRole('dialog', { name: 'Importer des morceaux' });
  await expect(sheet.locator('.sheet-kicker')).toHaveText('3 morceaux trouvés');
  await expect(sheet.locator('.cp-pick .song-title')).toHaveText(['Le Quai', 'Café noir', 'Route 12']);
  await expect(sheet.locator('.cp-pick').nth(0).locator('.song-meta')).toHaveText('Les Néons · Mi m · 84 BPM · shuffle · paroles et accords');
  // The title already in the library is not ticked.
  await expect(sheet.locator('.cp-pick').nth(1)).toHaveAttribute('aria-pressed', 'false');
  await expect(sheet.locator('.cp-dup')).toHaveText(['Un titre du même nom existe déjà']);
  await button(page, 'Importer 2 morceaux').click();
  await expect(page.locator('.cp-msg')).toHaveText('2 morceaux importés.');
  await expect(page.locator('.lib-row')).toHaveCount(before + 2);
  await expect(page.locator('.lib-row', { hasText: 'Le Quai' }).locator('.song-meta')).toHaveText(/^Les Néons · Mi m · 84 BPM/);

  // The sections became labels, and the song plays on stage with its capo.
  await page.locator('.lib-row', { hasText: 'Le Quai' }).click();
  await expect(page.locator('textarea')).toHaveValue('{c:Couplet}\n[Em]Les néons tremblent [C]au bord du quai\n\n{c:Refrain}\n[G]La nuit s’é[D]tire');
  await page.reload();
  await expect(page.locator('textarea')).toHaveValue(/^\{c:Couplet\}/);
});

test('a file without any chord is refused', async ({ page }) => {
  await page.goto('#/scene/morceaux');
  await page.locator('input[type=file]').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('juste une liste de courses') });
  await expect(page.locator('.cp-msg.error')).toHaveText('Aucun morceau trouvé : pas d’accords reconnus (ni ChordPro, ni accords au-dessus des paroles).');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('lyrics help: syllables and rhyme letters per line, a rhyme finder on the last word', async ({ page }) => {
  await page.goto('#/scene/morceau/s3'); // Minuit Shuffle
  await page.locator('.mini-seg button', { hasText: 'Rimes' }).click();
  const first = page.locator('.lyr-sec').first();
  await expect(first.locator('.kicker')).toHaveText('Couplet 1');
  await expect(first.locator('.lyr-line').first()).toContainText('J\'ai pris la route avant le jour');
  await expect(first.locator('.lyr-count').first()).toHaveText('8');
  // jour / retour rhyme (A), grésille / brille (B).
  await expect(first.locator('.lyr-letter')).toHaveText(['A', 'B', 'A', 'B']);

  await first.locator('.lyr-line').first().click();
  const sheet = page.getByRole('dialog', { name: 'Chercher des rimes' });
  await expect(sheet.getByLabel('Rimes avec')).toHaveValue('jour');
  await expect(sheet.locator('.rhyme-word', { hasText: /^amour/ })).toBeVisible();
  await expect(sheet.locator('.rhyme-word', { hasText: /^amour/ }).locator('.rhyme-syl')).toHaveText('2');
  // Any word can be looked up.
  await sheet.getByLabel('Rimes avec').fill('chanson');
  await expect(sheet.locator('.rhyme-group').first().locator('.rhyme-group-title')).toHaveText('Rimes riches');
  await expect(sheet.locator('.rhyme-word', { hasText: /^garçon/ })).toBeVisible();
  await sheet.locator('.rhyme-word', { hasText: /^garçon/ }).click();
  await expect(sheet).toContainText('« garçon » copié.');
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  // Lyrics typed in « Écrire » are counted right away.
  await page.locator('.mini-seg button', { hasText: 'Écrire' }).click();
  await page.locator('.chordpro').fill('{c:Couplet}\nUne porte\nUne amie');
  await page.locator('.mini-seg button', { hasText: 'Rimes' }).click();
  await expect(page.locator('.lyr-count')).toHaveText(['3', '3']);
});

test('strong beats: stressed syllables shown, chords moved onto them one by one or all at once, undo', async ({ page }) => {
  await page.goto('#/scene/morceau/s6'); // Bayou sec: write a couplet with chords on weak syllables
  await page.locator('.chordpro').fill('{c:Couplet}\n[C]Je chante [G]sous la pluie\n[F]Le moteur tous[C]se la radio\n[Am]Il pleure dans mon [G]cœur');
  await page.locator('.mini-seg button', { hasText: 'Temps' }).click();

  const lines = page.locator('.st-line');
  await expect(lines).toHaveCount(3);
  await expect(lines.nth(0).locator('.st-syl.s3')).toHaveText('pluie');
  await expect(lines.nth(1).locator('.st-syl.s0')).toHaveText(['Cse']); // the chord C sits on the mute « se »
  await expect(lines.nth(2)).not.toHaveClass(/wrong/); // already on the beat
  await expect(page.locator('.st-chord.off')).toHaveText(['G', 'C']);

  // One chord.
  await button(page, 'Caler G sur « pluie »').click();
  await expect(page.locator('.backup-msg')).toContainText('G calé sur « pluie ».');
  await expect(lines.nth(0).locator('.st-syl', { hasText: 'pluie' }).locator('.st-chord')).toHaveText('G');

  // Undo, then all at once.
  await page.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.locator('.st-chord.off')).toHaveCount(2);
  await button(page, 'Caler 2 accords sur les temps forts').click();
  await expect(page.locator('.backup-msg')).toContainText('2 accords calés sur les temps forts.');
  await expect(button(page, 'Tous les accords sont sur un temps fort')).toBeDisabled();

  await page.locator('.mini-seg button', { hasText: 'Écrire' }).click();
  await expect(page.locator('.chordpro')).toHaveValue('{c:Couplet}\n[C]Je chante sous la [G]pluie\n[F]Le moteur [C]tousse la radio\n[Am]Il pleure dans mon [G]cœur');
});

test('stage: a long line wraps between words, inside the screen, each chord above its syllable', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  await page.locator('.chordpro').fill("[Em]Sous la pluie d'oc[B7]tobre je marche lentement vers la ri[G]vière endormie du village");
  await page.goto('#/scene/repet-jeudi/play/0');
  const lyrics = page.locator('.lyrics');
  // No sideways scrolling: everything fits the width.
  expect(await lyrics.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  // Several rows, and a chord inside a word stays on that word: « oc|tobre », « ri|vière ».
  const rows = await page.locator('.lyric-word').evaluateAll(ws => new Set(ws.map(w => Math.round(w.getBoundingClientRect().top))).size);
  expect(rows).toBeGreaterThan(1);
  await expect(page.locator('.lyric-word', { hasText: 'B7' })).toHaveText(/oc\s*B7\s*tobre/);
  await expect(page.locator('.lyric-word', { hasText: 'vière' })).toHaveText(/ri\s*G\s*vière/);
  // The chord starts where its syllable starts.
  const seg = page.locator('.lyric-seg', { hasText: 'vière' });
  const [c, t] = await Promise.all([seg.locator('.lyric-chord').boundingBox(), seg.locator('.lyric-text').boundingBox()]);
  expect(Math.abs(c!.x - t!.x)).toBeLessThan(1);
});

test('writing a song: « + Tous les accords » inserts any chord, sharps and flats included', async ({ page }) => {
  await page.goto('#/scene/morceau/s3');
  const text = page.locator('.chordpro');
  await text.fill('');
  await text.click();
  await page.getByRole('button', { name: '+ Tous les accords' }).click();
  await page.getByRole('radio', { name: 'B♭', exact: true }).click();
  await page.getByRole('button', { name: 'Insérer B♭m7', exact: true }).click();
  await text.pressSequentially('La pluie ');
  await page.getByRole('radio', { name: 'F♯', exact: true }).click();
  await page.getByRole('button', { name: 'Insérer F♯sus4', exact: true }).click();
  await expect(text).toHaveValue('[B♭m7]La pluie [F♯sus4]');
  await page.getByRole('button', { name: '✕ Fermer' }).click();
  await expect(page.getByRole('group', { name: 'Tous les accords' })).toHaveCount(0);
});

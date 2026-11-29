import { describe, expect, it } from 'vitest';
import { filterPhotos, fitSize, imgKey, titleFromFile, type Photo } from '../../src/lib/photos';
import { referencedAudio } from '../../src/lib/cloudSync';

const P = (id: string, extra: Partial<Photo>): Photo => ({ id, title: id, cat: 'partition', created: 0, w: 1, h: 1, size: 1, ...extra });

describe('photo library', () => {
  it('names a photo from its file, or from the date for a camera name', () => {
    expect(titleFromFile('Hotel_California-solo.jpg')).toBe('Hotel California solo');
    expect(titleFromFile('IMG_20261129_101500.jpg', new Date(2026, 10, 29))).toBe('Photo du 29 novembre');
    expect(titleFromFile('PXL 2041.png', new Date(2026, 0, 3))).toBe('Photo du 3 janvier');
  });
  it('shrinks big pictures only', () => {
    expect(fitSize(4000, 3000, 2000)).toEqual({ w: 2000, h: 1500 });
    expect(fitSize(800, 1200, 2000)).toEqual({ w: 800, h: 1200 });
  });
  it('filters by category, song and search (accents ignored), newest first', () => {
    const list = [
      P('a', { title: 'Solo étude', cat: 'solo', created: 1 }), P('b', { title: 'Partition', songId: 's1', created: 3 }),
      P('c', { title: 'Notes cours', cat: 'note', note: 'Doigtés du solo', created: 2 }),
    ];
    expect(filterPhotos(list, {}).map(p => p.id)).toEqual(['b', 'c', 'a']);
    expect(filterPhotos(list, { cat: 'solo' }).map(p => p.id)).toEqual(['a']);
    expect(filterPhotos(list, { songId: 's1' }).map(p => p.id)).toEqual(['b']);
    expect(filterPhotos(list, { q: 'etude' }).map(p => p.id)).toEqual(['a']);
    expect(filterPhotos(list, { q: 'solo' }).map(p => p.id)).toEqual(['c', 'a']);
  });
  it('the images travel with the sync, under their current name', () => {
    expect(imgKey(P('x', {}))).toBe('x');
    expect([...referencedAudio({ photos: [P('a', {}), P('b', { img: 'b-turned' })] })]).toEqual(['a', 'b-turned']);
  });
});

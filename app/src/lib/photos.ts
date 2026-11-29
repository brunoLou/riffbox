/**
 * The photo library: scores, solos and notes photographed or picked from the phone. The image
 * itself is kept in the device database (blobs.ts) under the photo's id, made smaller first (a
 * phone photo of a page is often 4 to 8 MB: 2000 pixels on the long side are plenty to read it).
 * The list is synced item by item; the images travel with the recordings (cloudSync.ts).
 */
export type PhotoCat = 'partition' | 'solo' | 'note';
export const PHOTO_CATS: { id: PhotoCat; label: string; one: string }[] = [
  { id: 'partition', label: 'Partitions', one: 'Partition' },
  { id: 'solo', label: 'Solos', one: 'Solo' },
  { id: 'note', label: 'Prises de notes', one: 'Prise de notes' },
];
export const catLabel = (c: PhotoCat) => PHOTO_CATS.find(x => x.id === c)?.one ?? '';

export interface Photo {
  id: string; title: string; cat: PhotoCat;
  created: number; updated?: number;
  /** Song it belongs to (Live › Morceaux). */
  songId?: string;
  /** A few words under the photo. */
  note?: string;
  /** Size of the stored image, in pixels and bytes. */
  w: number; h: number; size: number;
  /**
   * Where the image is stored (blobs.ts), when not under the photo's id: a turned image gets a new
   * name, so the other devices fetch it (the sync only sends what the other side does not have).
   */
  img?: string;
}
export const imgKey = (p: Photo) => p.img ?? p.id;
export const PHOTOS_KEY = 'photos';
export const newPhotoId = () => 'ph' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/** « IMG_2041.jpg » → « IMG 2041 »; a camera's default name becomes the date. */
export function titleFromFile(name: string, now = new Date()): string {
  const base = name.replace(/\.[a-z0-9]+$/i, '').replace(/[_-]+/g, ' ').trim();
  if (!base || /^(img|image|photo|pxl|dsc|screenshot|capture)?\s*\d[\d\s]*$/i.test(base)) {
    return 'Photo du ' + new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long' }).format(now);
  }
  return base.slice(0, 60);
}

/** Photos of a category, a song, or matching a search (title, note), newest first. */
export function filterPhotos(list: Photo[], f: { cat?: PhotoCat | ''; songId?: string; q?: string }): Photo[] {
  const q = (f.q ?? '').trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const plain = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return list
    .filter(p => (!f.cat || p.cat === f.cat) && (!f.songId || p.songId === f.songId) && (!q || plain(p.title + ' ' + (p.note ?? '')).includes(q)))
    .sort((a, b) => b.created - a.created);
}

/** The size to draw an image at: the long side at most `max` pixels, never enlarged. */
export function fitSize(w: number, h: number, max: number) {
  const k = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}

const canvasBlob = (c: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((ok, ko) => c.toBlob(b => (b ? ok(b) : ko(new Error('image'))), 'image/jpeg', quality));

async function bitmap(blob: Blob): Promise<ImageBitmap | HTMLImageElement> {
  // The orientation the phone wrote in the photo is applied, so a portrait page stays upright.
  if ('createImageBitmap' in window) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* fall back below */ }
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    await new Promise((ok, ko) => { img.onload = ok; img.onerror = ko; img.src = url; });
    return img;
  } finally { URL.revokeObjectURL(url); }
}

/**
 * A smaller JPEG of the picture (white behind transparent parts). If the browser cannot read the
 * format (HEIC outside Safari, for instance), the file is kept as it is.
 */
export async function shrinkImage(file: Blob, max = 2000, quality = 0.85): Promise<{ blob: Blob; w: number; h: number }> {
  let img: ImageBitmap | HTMLImageElement;
  try { img = await bitmap(file); } catch { return { blob: file, w: 0, h: 0 }; }
  const { w, h } = fitSize(img.width, img.height, max);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  g.drawImage(img, 0, 0, w, h);
  const blob = await canvasBlob(c, quality);
  // Already small and light: keep the original rather than a heavier copy.
  return blob.size < file.size || file.type !== 'image/jpeg' ? { blob, w, h } : { blob: file, w, h };
}

/** The image turned a quarter to the right (1) or to the left (-1). */
export async function rotateImage(blob: Blob, dir: 1 | -1): Promise<{ blob: Blob; w: number; h: number }> {
  const img = await bitmap(blob);
  const c = document.createElement('canvas');
  c.width = img.height; c.height = img.width;
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2);
  g.rotate((dir * Math.PI) / 2);
  g.drawImage(img, -img.width / 2, -img.height / 2);
  return { blob: await canvasBlob(c, 0.9), w: c.width, h: c.height };
}

export const sizeLabel = (bytes: number) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1).replace('.', ',')} Mo` : `${Math.max(1, Math.round(bytes / 1e3))} ko`);

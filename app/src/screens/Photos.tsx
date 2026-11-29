import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton, Phone, StatusBar, TabBar } from '../components/Chrome';
import { deleteBlob, getBlob, putBlob } from '../lib/blobs';
import { useSongs } from '../lib/hooks';
import {
  PHOTOS_KEY, PHOTO_CATS, catLabel, filterPhotos, imgKey, newPhotoId, rotateImage, shrinkImage, sizeLabel, titleFromFile,
  type Photo, type PhotoCat,
} from '../lib/photos';
import { shareOrDownload } from '../lib/files';
import { useStoredState } from '../lib/store';
import { useDialog } from '../lib/useDialog';
import { markUsed } from '../lib/usage';
import './Photos.css';

export const usePhotos = () => useStoredState<Photo[]>(PHOTOS_KEY, []);

/** The image of a photo, read from the device; null while loading, '' when it is not on this device. */
function usePhotoUrl(id: string) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let u: string | null = null, live = true;
    setUrl(null);
    void getBlob(id).then(b => { if (!live) return; if (b) { u = URL.createObjectURL(b); setUrl(u); } else setUrl(''); });
    return () => { live = false; if (u) URL.revokeObjectURL(u); };
  }, [id]);
  return url;
}

/** Composer › Photos: scores, solos and notes, photographed or picked from the phone. */
export default function Photos() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const songId = params.get('song') ?? '';
  const [photos, setPhotos] = usePhotos();
  const [songs] = useSongs();
  const song = songs.find(s => s.id === songId);
  const [cat, setCat] = useStoredState<PhotoCat | ''>('photos.cat', '');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  useEffect(() => markUsed('photos'), []);

  const shown = filterPhotos(photos, { cat, songId, q });

  const addFiles = async (files: File[]) => {
    const images = files.filter(f => f.type.startsWith('image/') || /\.(heic|heif|jpe?g|png|webp)$/i.test(f.name));
    if (!images.length) { setMsg('Choisissez une image (photo, capture d’écran).'); return; }
    setBusy(true); setMsg('');
    const added: Photo[] = [];
    try {
      for (const f of images) {
        const { blob, w, h } = await shrinkImage(f);
        const id = newPhotoId();
        if (!(await putBlob(id, blob))) throw new Error('save');
        added.push({ id, title: titleFromFile(f.name), cat: cat || 'partition', created: Date.now() - added.length, w, h, size: blob.size, ...(songId ? { songId } : {}) });
      }
    } catch {
      setMsg('Enregistrement impossible : la mémoire de l’appareil est peut-être pleine.');
    } finally {
      if (added.length) setPhotos(list => [...added, ...list]);
      setBusy(false);
    }
    // One photo: open it, to name it right away.
    if (added.length === 1) setOpen(added[0].id);
    else if (added.length > 1) setMsg(`${added.length} photos ajoutées.`);
  };

  const remove = (id: string) => {
    setPhotos(list => list.filter(p => p.id !== id));
    const p = photos.find(x => x.id === id);
    if (p) void deleteBlob(imgKey(p));
    setOpen(null);
  };
  const update = (id: string, patch: Partial<Photo>) => setPhotos(list => list.map(p => (p.id === id ? { ...p, ...patch } : p)));

  return (
    <Phone label="Photos">
      <StatusBar />
      <div className="photos-scroll">
        <div className="head">
          <div className="head-l">
            <BackButton fallback="/composer" />
            <div className="head-titles">
              <span className="kicker">Composer</span>
              <h1 className="display" style={{ fontSize: 30 }}>PHOTOS</h1>
            </div>
          </div>
          <span className="sets-count mono">{photos.length} photo{photos.length > 1 ? 's' : ''}</span>
        </div>

        <div className="photos-add">
          <button className="btn-primary" disabled={busy} onClick={() => camera.current?.click()}>📷 Prendre une photo</button>
          <button className="btn-outline" disabled={busy} onClick={() => gallery.current?.click()}>🖼 Depuis la galerie</button>
          <input ref={camera} type="file" hidden accept="image/*" capture="environment" aria-label="Prendre une photo"
            onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} />
          <input ref={gallery} type="file" hidden accept="image/*" multiple aria-label="Choisir des photos"
            onChange={e => { const f = [...(e.target.files ?? [])]; e.target.value = ''; void addFiles(f); }} />
        </div>
        {busy && <p className="photos-msg" role="status">Préparation des photos…</p>}
        {msg && <p className="photos-msg" role="status">{msg}</p>}

        {song && (
          <div className="photos-song">
            <span>Morceau : <b>{song.title}</b></span>
            <button className="photos-song-x" onClick={() => setParams({}, { replace: true })} aria-label="Voir toutes les photos">✕</button>
          </div>
        )}
        <div className="hscroll photos-cats" role="group" aria-label="Catégorie">
          {[{ id: '' as const, label: 'Toutes' }, ...PHOTO_CATS].map(c => (
            <button key={c.id || 'all'} className={'chip' + (cat === c.id ? ' on-cream' : '')} aria-pressed={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</button>
          ))}
        </div>
        {photos.length > 6 && <input className="text-input" type="search" value={q} placeholder="Chercher une photo" aria-label="Chercher une photo" onChange={e => setQ(e.target.value)} />}

        {shown.length ? (
          <div className="photos-grid">
            {shown.map(p => <Thumb key={p.id} p={p} onOpen={() => setOpen(p.id)} />)}
          </div>
        ) : (
          <div className="carnet-empty">
            {photos.length ? 'Aucune photo ici.' : 'Photographiez une partition, un solo ou vos notes : ils seront là, sur le téléphone comme sur l’ordinateur.'}
          </div>
        )}
      </div>

      {open && photos.some(p => p.id === open) && (
        <Viewer list={shown.some(p => p.id === open) ? shown : photos} id={open} songs={songs.map(s => ({ id: s.id, title: s.title }))}
          onMove={setOpen} onClose={() => setOpen(null)} onUpdate={update} onDelete={remove}
          onSong={id => nav(`/scene/morceau/${id}`)} />
      )}
      <TabBar active={1} />
    </Phone>
  );
}

function Thumb({ p, onOpen }: { p: Photo; onOpen: () => void }) {
  const url = usePhotoUrl(imgKey(p));
  return (
    <button className="photo-thumb" onClick={onOpen} aria-label={`${p.title}, ${catLabel(p.cat)}`}>
      <span className="photo-thumb-img">
        {url ? <img src={url} alt="" loading="lazy" /> : url === '' ? <span className="photo-missing">Pas encore sur cet appareil</span> : null}
      </span>
      <span className="photo-thumb-title">{p.title}</span>
      <span className="photo-thumb-cat">{catLabel(p.cat)}</span>
    </button>
  );
}

function Viewer({ list, id, songs, onMove, onClose, onUpdate, onDelete, onSong }: {
  list: Photo[]; id: string; songs: { id: string; title: string }[];
  onMove: (id: string) => void; onClose: () => void; onUpdate: (id: string, patch: Partial<Photo>) => void; onDelete: (id: string) => void; onSong: (id: string) => void;
}) {
  const i = Math.max(0, list.findIndex(p => p.id === id));
  const p = list[i];
  const url = usePhotoUrl(imgKey(p));
  const [zoom, setZoom] = useState(1);
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [turning, setTurning] = useState(false);
  const dlg = useDialog(onClose);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const go = (d: number) => { const n = list[i + d]; if (n) { onMove(n.id); setZoom(1); setConfirm(false); } };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (editing) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const turn = async (dir: 1 | -1) => {
    const old = imgKey(p);
    const b = await getBlob(old);
    if (!b) return;
    setTurning(true);
    try {
      const r = await rotateImage(b, dir);
      // Saved under a new name, so the turned image reaches the other devices too.
      const key = `${p.id}-${Date.now().toString(36)}`;
      if (!(await putBlob(key, r.blob))) return;
      onUpdate(p.id, { img: key, w: r.w, h: r.h, size: r.blob.size });
      void deleteBlob(old);
    } finally { setTurning(false); }
  };
  const share = async () => {
    const b = await getBlob(imgKey(p));
    if (b) await shareOrDownload(`${p.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'photo'}.jpg`, b, p.title);
  };
  // A swipe sideways (not zoomed in) moves to the next or previous photo.
  const onTouchStart = (e: TouchEvent) => { touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; };
  const onTouchEnd = (e: TouchEvent) => {
    const t = touch.current; touch.current = null;
    if (!t || zoom > 1) return;
    const dx = e.changedTouches[0].clientX - t.x, dy = e.changedTouches[0].clientY - t.y;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.5) go(dx < 0 ? 1 : -1);
  };
  const songTitle = songs.find(s => s.id === p.songId)?.title;

  return (
    <div className="photo-viewer" data-theme="dark" ref={dlg} role="dialog" aria-label={`Photo : ${p.title}`}>
      <div className="pv-top">
        <button className="pv-btn" onClick={onClose} aria-label="Fermer">✕</button>
        <div className="pv-title">
          <span className="pv-name">{p.title}</span>
          <span className="pv-meta">{catLabel(p.cat)}{songTitle ? ` · ${songTitle}` : ''} · {i + 1}/{list.length}</span>
        </div>
        <button className="pv-btn" onClick={() => setEditing(!editing)} aria-pressed={editing} aria-label="Modifier les informations">✎</button>
      </div>

      <div className={'pv-stage' + (zoom > 1 ? ' zoomed' : '')} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {url ? <img src={url} alt={p.title} style={zoom > 1 ? { width: `${zoom * 100}%`, maxWidth: 'none', maxHeight: 'none' } : undefined} onDoubleClick={() => setZoom(z => (z > 1 ? 1 : 2.5))} />
          : url === '' ? <p className="photo-missing big">Cette photo n’est pas encore sur cet appareil : lancez une synchronisation.</p> : null}
      </div>

      {editing ? (
        <div className="pv-edit">
          <label className="sheet-field">
            <span>Nom</span>
            <input className="text-input" value={p.title} maxLength={60} onChange={e => onUpdate(p.id, { title: e.target.value })}
              onBlur={e => !e.target.value.trim() && onUpdate(p.id, { title: 'Sans titre' })} />
          </label>
          <div className="seg" role="group" aria-label="Catégorie de la photo" style={{ gridTemplateColumns: 'repeat(3,minmax(0,1fr))' }}>
            {PHOTO_CATS.map(c => <button key={c.id} className={p.cat === c.id ? 'on' : ''} aria-pressed={p.cat === c.id} onClick={() => onUpdate(p.id, { cat: c.id })}>{c.one}</button>)}
          </div>
          <label className="sheet-field">
            <span>Morceau</span>
            <select className="text-input" value={p.songId ?? ''} onChange={e => onUpdate(p.id, { songId: e.target.value || undefined })}>
              <option value="">Aucun</option>
              {songs.map(s => <option key={s.id} value={s.id}>{s.title}</option>)}
            </select>
          </label>
          <label className="sheet-field">
            <span>Note</span>
            <textarea className="text-input pv-note" value={p.note ?? ''} maxLength={300} placeholder="Ex. : doigtés de la 2ᵉ partie, tempo 80"
              onChange={e => onUpdate(p.id, { note: e.target.value || undefined })} />
          </label>
          <button className="btn-primary" onClick={() => setEditing(false)}>Terminé</button>
        </div>
      ) : (
        <>
          {p.note && <p className="pv-caption">{p.note}</p>}
          <div className="pv-tools">
            <button className="pv-btn" disabled={i === 0} onClick={() => go(-1)} aria-label="Photo précédente">‹</button>
            <button className="pv-btn" onClick={() => setZoom(z => Math.max(1, z - 0.75))} disabled={zoom <= 1} aria-label="Dézoomer">−</button>
            <button className="pv-btn" onClick={() => setZoom(z => Math.min(4, z + 0.75))} disabled={zoom >= 4} aria-label="Zoomer">+</button>
            <button className="pv-btn" disabled={turning || !url} onClick={() => void turn(-1)} aria-label="Tourner à gauche">↺</button>
            <button className="pv-btn" disabled={turning || !url} onClick={() => void turn(1)} aria-label="Tourner à droite">↻</button>
            <button className="pv-btn" disabled={!url} onClick={() => void share()} aria-label="Partager ou enregistrer">⇪</button>
            <button className="pv-btn" disabled={i === list.length - 1} onClick={() => go(1)} aria-label="Photo suivante">›</button>
          </div>
          <div className="pv-foot">
            {p.songId && songTitle && <button className="btn-link" onClick={() => onSong(p.songId!)}>Ouvrir le morceau ›</button>}
            <span className="pv-size mono">{p.w ? `${p.w}×${p.h} · ` : ''}{sizeLabel(p.size)}</span>
            {confirm
              ? <button className="btn-danger pv-del" onClick={() => onDelete(p.id)}>Supprimer définitivement</button>
              : <button className="btn-link danger" onClick={() => setConfirm(true)}>Supprimer…</button>}
          </div>
        </>
      )}
    </div>
  );
}

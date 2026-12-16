import { useState } from 'react';
import { capPos, voicings } from '../lib/chords';
import { parseChordName } from '../lib/chordDetect';
import { useStoredState } from '../lib/store';
import { ChordDiagram } from './ChordDiagram';
import { PianoChord } from './PianoChord';
import { VOICING_PREF_KEY, savedVoicing, voicingKey } from './GridChordSheet';
import './StageChords.css';

/** One chord written in a song (« A7 », « C#m », « D/F# »): its name and its diagram. */
function Shape({ name, prefs, now, onPick }: { name: string; prefs: Record<string, number>; now?: boolean; onPick: () => void }) {
  const s = parseChordName(name);
  const list = s ? voicings(s.root, s.type) : [];
  const v = s ? list[Math.min(savedVoicing(prefs, s.root, s.type.id, name), Math.max(0, list.length - 1))] : undefined;
  return (
    <button className={'sc-chord' + (now ? ' now' : ' next')} onClick={onPick} disabled={list.length < 2}
      aria-label={`${name} : changer de forme`} title="Choisir la forme de cet accord">
      <span className="sc-label">
        <span className="sc-name">{name}</span>
        {v && capPos(v) ? <span className="sc-pos">case {capPos(v)}</span> : null}
      </span>
      <div className="sc-diagram" key={name}>
        {v && s ? <ChordDiagram v={v} root={s.root} type={s.type} labels="fingers" size="big" /> : <span className="sc-none">—</span>}
      </div>
    </button>
  );
}

/** Touched in the strip or in the lyrics: the shapes of a chord, the one tapped is kept for the live (and the library). */
export function ShapePicker({ name, prefs, onSave, onClose }: {
  name: string; prefs: Record<string, number>; onSave: (key: string, i: number) => void; onClose: () => void;
}) {
  const s = parseChordName(name);
  if (!s) return null;
  const list = voicings(s.root, s.type);
  const cur = Math.min(savedVoicing(prefs, s.root, s.type.id, name), list.length - 1);
  return (
    <div className="sc-picker" role="group" aria-label={`Formes de ${name}`}>
      <div className="sc-picker-head">
        <span>Forme de <b>{name}</b> au live</span>
        <button className="sc-picker-close" onClick={onClose} aria-label="Fermer">✕</button>
      </div>
      <div className="hscroll sc-picker-row">
        {list.map((v, i) => (
          <button key={i} className={'sc-thumb' + (i === cur ? ' on' : '')} aria-pressed={i === cur}
            aria-label={`Forme ${i + 1} sur ${list.length}${capPos(v) ? `, case ${capPos(v)}` : ', position ouverte'}`}
            onClick={() => { onSave(voicingKey(s.root, s.type.id), i); onClose(); }}>
            <ChordDiagram v={v} root={s.root} type={s.type} size="small" />
            <span>{v.shape ?? i + 1} {capPos(v) ? `c.${capPos(v)}` : 'ouv.'}{i === cur ? ' ★' : ''}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * Under the stage lyrics: the diagram of the chord to play now and of the next one, so the hand
 * is ready before the change.
 */
export function StageChords({ now, next, diagrams = true, piano = false }: { now?: string; next?: string; diagrams?: boolean; piano?: boolean }) {
  const [prefs, setPrefs] = useStoredState<Record<string, number>>(VOICING_PREF_KEY, {});
  const [pick, setPick] = useState<string | null>(null);
  if (!now || (!diagrams && !piano)) return null;
  const s = parseChordName(now);
  const list = s ? voicings(s.root, s.type) : [];
  return (
    <div className="stage-chords-wrap">
      {diagrams && pick && (
        <ShapePicker name={pick} prefs={prefs} onClose={() => setPick(null)} onSave={(k, i) => setPrefs({ ...prefs, [k]: i })} />
      )}
      {diagrams && (
        <div className="stage-chords" role="status" aria-live="polite"
          aria-label={`Accord : ${now}${next ? `, ensuite ${next}` : ''}`}>
          <Shape name={now} prefs={prefs} now onPick={() => setPick(now)} />
          {next && <span className="sc-arrow" aria-hidden>›</span>}
          {next && <Shape name={next} prefs={prefs} onPick={() => setPick(next)} />}
        </div>
      )}
      {piano && s && (
        <div className="sc-piano">
          {!diagrams && <span className="sc-kicker" aria-live="polite">Maintenant · <b>{now}</b></span>}
          <PianoChord root={s.root} type={s.type} voicing={list[Math.min(savedVoicing(prefs, s.root, s.type.id, now), Math.max(0, list.length - 1))]} compact />
        </div>
      )}
    </div>
  );
}

import { voicings } from '../lib/chords';
import { parseChordName } from '../lib/chordDetect';
import { useStoredState } from '../lib/store';
import { PianoChord } from './PianoChord';
import { VOICING_PREF_KEY } from './GridChordSheet';
import './StageChords.css';

/**
 * Under the stage lyrics: the name of the chord to play now and of the next one (no diagram:
 * the lyrics keep the room), so the hand is ready before the change.
 */
export function StageChords({ now, next, diagrams = true, piano = false }: { now?: string; next?: string; diagrams?: boolean; piano?: boolean }) {
  const [prefs] = useStoredState<Record<string, number>>(VOICING_PREF_KEY, {});
  if (!now || (!diagrams && !piano)) return null;
  const s = parseChordName(now);
  const list = s ? voicings(s.root, s.type) : [];
  return (
    <div className="stage-chords-wrap">
      {diagrams && (
        <div className="stage-chords" role="status" aria-live="polite"
          aria-label={`Accord : ${now}${next ? `, ensuite ${next}` : ''}`}>
          <span className="sc-chord now"><span className="sc-name">{now}</span></span>
          {next && <span className="sc-arrow" aria-hidden>›</span>}
          {next && <span className="sc-chord next"><span className="sc-name">{next}</span></span>}
        </div>
      )}
      {piano && s && (
        <div className="sc-piano">
          {!diagrams && <span className="sc-kicker" aria-live="polite">Maintenant · <b>{now}</b></span>}
          <PianoChord root={s.root} type={s.type} voicing={list[Math.min(prefs[now] ?? 0, Math.max(0, list.length - 1))]} compact />
        </div>
      )}
    </div>
  );
}

/**
 * « Suivre ma guitare »: where the player is in the song, from the chords heard.
 * Pure logic (testable without a browser) plus the microphone listener.
 */
import { chroma, rankChords, type ChordShape } from './chordDetect';
import { listenSpectrum } from './micSpectrum';
import type { SongLine } from './music';

/** One chord of the song where it is written: line index (in the parsed lines) and segment. */
export interface FollowEvent { line: number; seg: number; chord: string }

/** « N.C. », « NC », « x », « % »: written in the chords but nothing to play. */
const NO_CHORD = /^(n\.?c\.?|x|%|-|—|\|)$/i;

/** Every chord of the parsed song, in reading order (chord-less segments and « N.C. » skipped). */
export function followEvents(lines: SongLine[]): FollowEvent[] {
  const out: FollowEvent[] = [];
  lines.forEach((l, line) => {
    if (l.kind !== 'line') return;
    l.segs.forEach((g, seg) => { const chord = g.chord.trim(); if (chord && !NO_CHORD.test(chord)) out.push({ line, seg, chord }); });
  });
  return out;
}

/** How well each candidate chord matches what the microphone hears (0…1), from listenForChords. */
export type HeardScores = { name: string; score: number }[];

export interface FollowOptions {
  /** How far ahead (in chords) a heard chord may move the position. */
  lookahead: number;
  /** How long a chord must be heard before it counts (ms). */
  holdMs: number;
}
export const FOLLOW_DEFAULTS: FollowOptions = { lookahead: 6, holdMs: 350 };

/**
 * Follows the player through the song's chords. It only moves forward, to the next place where
 * the heard chord is written (repeats of the current chord are passed over), within a few chords:
 * a stray or misheard chord cannot send it to the end of the song.
 */
export class ChordFollower {
  pos = 0;
  private cand: string | null = null;
  private since = 0;
  private committed: string | null = null;

  constructor(private events: FollowEvent[], private opts: FollowOptions = FOLLOW_DEFAULTS) {}

  get current(): FollowEvent | undefined { return this.events[this.pos]; }
  /** The next chord that is different from the current one (what the player should play next). */
  get next(): FollowEvent | undefined {
    const cur = this.current?.chord;
    return this.events.slice(this.pos + 1).find(e => e.chord !== cur);
  }

  /**
   * A chord heard at `ms` (null: nothing clear). With the scores of every chord of the song, the
   * song itself decides between close chords (A and A7, Em and G): the current chord if it still
   * sounds about right, else the first of the next chords that does. Returns true when it moved.
   */
  hear(chord: string | null, ms: number, scores?: HeardScores): boolean {
    if (scores?.length) chord = this.expected(scores) ?? chord;
    if (chord !== this.cand) { this.cand = chord; this.since = ms; return false; }
    if (chord === null || chord === this.committed || ms - this.since < this.opts.holdMs) return false;
    this.committed = chord;
    if (this.current?.chord === chord) return false;
    const end = Math.min(this.events.length, this.pos + 1 + this.opts.lookahead);
    for (let i = this.pos + 1; i < end; i++) {
      if (this.events[i].chord === chord) { this.pos = i; return true; }
    }
    return false;
  }

  private expected(scores: HeardScores): string | null {
    const best = scores[0].score;
    if (best < 0.55) return null;
    const ok = (name: string | undefined) => {
      const s = scores.find(x => x.name === name)?.score ?? 0;
      return s >= 0.6 && s >= best - 0.06;
    };
    if (ok(this.current?.chord)) return this.current!.chord;
    const end = Math.min(this.events.length, this.pos + 1 + this.opts.lookahead);
    for (let i = this.pos + 1; i < end; i++) if (ok(this.events[i].chord)) return this.events[i].chord;
    return null;
  }

  /** The player moved by hand (pedal, buttons, scrolling): follow from this chord on. */
  resync(pos: number) {
    this.pos = Math.max(0, Math.min(this.events.length - 1, pos));
    this.committed = this.current?.chord ?? null;
    this.cand = null;
  }
}

/* ---------- Microphone ---------- */

export interface ChordListener { stop(): void }

/** Below this level (RMS), the guitar is not playing: a guitar a metre from a laptop or phone mic is quiet. */
export const SILENCE_RMS = 0.004;

/**
 * Reports, about ten times a second, the best of `candidates` when the match is clear (else null),
 * with the scores of every candidate (best first) for those that can use the context.
 */
export async function listenForChords(candidates: ChordShape[], onChord: (chord: string | null, ms: number, scores: HeardScores) => void): Promise<ChordListener> {
  return listenSpectrum(({ mags, sampleRate, fftSize, rms, ms }) => {
    if (rms < SILENCE_RMS) { onChord(null, ms, []); return; }
    const ranked = rankChords(chroma(mags, sampleRate, fftSize), candidates);
    const [best, second] = ranked;
    const clear = best && best.score >= 0.72 && (!second || best.score - second.score >= 0.04);
    onChord(clear ? best.name : null, ms, ranked.map(r => ({ name: r.name, score: r.score })));
  });
}

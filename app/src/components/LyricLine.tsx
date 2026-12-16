import type { CSSProperties } from 'react';
import type { Seg } from '../lib/music';

/** A piece of a lyric: the chord above it (only on the first piece of a segment) and its text. */
export interface Piece { seg: number; chord: string; text: string }

/**
 * A line's segments cut into words, so that a long line wraps between words (not by whole
 * segment, which put the end of a line under the wrong chord, nor past the right edge).
 * A chord placed inside a word stays glued to it: « oc[B7]tobre » is one unbreakable word.
 */
export function lyricWords(segs: Seg[]): Piece[][] {
  const words: Piece[][] = [];
  let endsWithSpace = true;
  segs.forEach((g, seg) => {
    // Cut before every non-space that follows a space: « la pluie » → « la », « pluie ».
    const chunks = g.text.split(/(?<=\s)(?=\S)/);
    chunks.forEach((text, k) => {
      const piece = { seg, chord: k === 0 ? g.chord : '', text };
      const startsWord = k > 0 || endsWithSpace || /^\s/.test(text) || !text;
      if (startsWord || !words.length) words.push([piece]);
      else words[words.length - 1].push(piece);
      endsWithSpace = /\s$/.test(text) || !text.trim();
    });
  });
  return words;
}

export function LyricLine({ segs, line, now, next, chordStyle, textStyle, onChord }: {
  segs: Seg[];
  /** Line index, for the prompter (scrolling and guitar following). */
  line?: number;
  /** The segment being played and the next one (prompter). */
  now?: number;
  next?: number;
  chordStyle?: CSSProperties;
  textStyle?: CSSProperties;
  /** The prompter: a tap on a chord (to choose its shape). */
  onChord?: (chord: string) => void;
}) {
  const chordsOnly = segs.every(g => !g.text.trim());
  return (
    <div data-line={line} className={'lyric-line' + (chordsOnly ? ' chords-only' : '')}>
      {lyricWords(segs).map((w, i) => (
        <span key={i} className="lyric-word">
          {w.map((p, j) => (
            <span key={j} data-seg={p.seg} className={'lyric-seg'
              + (p.chord && p.seg === now ? ' now' : '')
              + (p.chord && p.seg === next ? ' next' : '')}>
              <span className="lyric-chord" style={chordStyle}>
                {p.chord ? <>{onChord && p.chord.trim()
                  ? <button className="chord-tap" onClick={() => onChord(p.chord.trim())} aria-label={`${p.chord.trim()} : voir ses formes`}><b>{p.chord.trimEnd()}</b></button>
                  : <b>{p.chord.trimEnd()}</b>}{p.chord.slice(p.chord.trimEnd().length)}</> : null}
              </span>
              <span className="lyric-text" style={textStyle}>{p.text}</span>
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

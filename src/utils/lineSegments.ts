import type { ThemedToken } from 'shiki/core';
import type { OutgoingCallDto } from '../types/api';

export interface CodeSegment {
  text: string;
  color?: string;
  call: OutgoingCallDto | null;
}

/**
 * Merges Shiki syntax-highlighted tokens on a single line with non-overlapping
 * 1-based [startColumn, endColumn] ranges from outgoingCalls.
 */
export function buildLineSegments(
  tokens: ThemedToken[] | null,
  rawLine: string,
  lineCalls: OutgoingCallDto[],
): CodeSegment[] {
  const baseTokens: Array<{ content: string; color?: string }> =
    tokens && tokens.length > 0
      ? tokens.map((t) => ({ content: t.content, color: t.color }))
      : [{ content: rawLine, color: '#e2e8f0' }];

  const sortedCalls = [...lineCalls].sort((a, b) => a.startColumn - b.startColumn);
  if (sortedCalls.length === 0) {
    return baseTokens.map((t) => ({ text: t.content, color: t.color, call: null }));
  }

  const segments: CodeSegment[] = [];
  let currentCol = 1; // 1-based inclusive column cursor

  for (const token of baseTokens) {
    const tokenText = token.content;
    if (tokenText.length === 0) {
      continue;
    }

    const tokenStart = currentCol;
    const tokenEnd = currentCol + tokenText.length - 1;
    let cursor = tokenStart;

    for (const call of sortedCalls) {
      if (call.endColumn < cursor || call.startColumn > tokenEnd) {
        continue;
      }

      const overlapStart = Math.max(cursor, call.startColumn);
      const overlapEnd = Math.min(tokenEnd, call.endColumn);

      if (overlapStart > cursor) {
        const prefix = tokenText.slice(cursor - tokenStart, overlapStart - tokenStart);
        segments.push({ text: prefix, color: token.color, call: null });
      }

      if (overlapEnd >= overlapStart) {
        const matched = tokenText.slice(overlapStart - tokenStart, overlapEnd - tokenStart + 1);
        const prev = segments[segments.length - 1];
        if (prev && prev.call && prev.call.callId === call.callId) {
          prev.text += matched;
        } else {
          segments.push({ text: matched, color: token.color, call });
        }
        cursor = overlapEnd + 1;
      }
    }

    if (cursor <= tokenEnd) {
      const suffix = tokenText.slice(cursor - tokenStart);
      segments.push({ text: suffix, color: token.color, call: null });
    }

    currentCol = tokenEnd + 1;
  }

  return segments;
}

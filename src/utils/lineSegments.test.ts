import { describe, expect, it } from 'vitest';
import type { ThemedToken } from 'shiki/core';
import { buildLineSegments } from './lineSegments';
import type { OutgoingCallDto } from '../types/api';

function makeCall(
  callId: string,
  methodName: string,
  startColumn: number,
  endColumn: number,
): OutgoingCallDto {
  return {
    callId,
    relativeLine: 1,
    startColumn,
    endColumn,
    methodName,
    expression: `${methodName}()`,
    targetMethodId: `com.acme.Svc#${methodName}()`,
    resolvedTargets: [],
    resolutionKind: 'DIRECT',
    isProjectCode: true,
  };
}

describe('buildLineSegments', () => {
  it('returns raw line as a single segment when no tokens or calls exist', () => {
    const segments = buildLineSegments(null, 'return user;', []);
    expect(segments).toEqual([{ text: 'return user;', color: '#e2e8f0', call: null }]);
  });

  it('splits a single token around an embedded method call range (1-based inclusive)', () => {
    // Columns: 12345678901234567890
    // Text:    userService.find(id)
    // "find" is at columns 13..16
    const call = makeCall('call-0', 'find', 13, 16);
    const segments = buildLineSegments(null, 'userService.find(id)', [call]);

    expect(segments.map((s) => ({ text: s.text, callId: s.call?.callId ?? null }))).toEqual([
      { text: 'userService.', callId: null },
      { text: 'find', callId: 'call-0' },
      { text: '(id)', callId: null },
    ]);
  });

  it('handles multiple unsorted calls on the same line across Shiki tokens', () => {
    // Line:  "svc.save(mapper.toEntity(dto));"
    // Cols:   1234567890123456789012345678901
    // save: 5..8, toEntity: 17..24
    const tokens: ThemedToken[] = [
      { content: 'svc', offset: 0, color: '#fff' },
      { content: '.', offset: 3, color: '#aaa' },
      { content: 'save', offset: 4, color: '#61afef' },
      { content: '(mapper.', offset: 8, color: '#fff' },
      { content: 'to', offset: 16, color: '#61afef' },
      { content: 'Entity', offset: 18, color: '#61afef' },
      { content: '(dto));', offset: 24, color: '#fff' },
    ];

    const callToEntity = makeCall('call-2', 'toEntity', 17, 24);
    const callSave = makeCall('call-1', 'save', 5, 8);

    const segments = buildLineSegments(tokens, 'svc.save(mapper.toEntity(dto));', [
      callToEntity,
      callSave,
    ]);

    const interactive = segments.filter((s) => s.call !== null);
    expect(interactive).toHaveLength(2);
    expect(interactive[0].text).toBe('save');
    expect(interactive[0].call?.callId).toBe('call-1');
    // Adjacent tokens matching the same callId should be merged into a single segment
    expect(interactive[1].text).toBe('toEntity');
    expect(interactive[1].call?.callId).toBe('call-2');
    expect(segments.map((s) => s.text).join('')).toBe('svc.save(mapper.toEntity(dto));');
  });
});

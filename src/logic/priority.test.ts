import { describe, expect, it } from 'vitest';
import { parseISO } from 'date-fns';
import type { Task } from '../types';
import { escalate, REPEATED_DEFERRAL_THRESHOLD } from './priority';

const NOW = parseISO('2026-07-12T12:00:00Z');

let counter = 0;
function makeTask(overrides: Partial<Task> = {}): Task {
  counter += 1;
  const quadrant = overrides.quadrant ?? 'noturgent-important';
  return {
    id: `task-${counter}`,
    title: `Task ${counter}`,
    durationMinutes: 30,
    status: 'pending',
    elapsedMinutes: 0,
    extensionsMinutes: 0,
    createdAt: '2026-07-12T09:00:00Z',
    escalated: false,
    hasUnseenUpdate: false,
    allowOverlap: false,
    deadlineDerived: false,
    deferralCount: 0,
    sortOrder: counter,
    originalQuadrant: quadrant,
    ...overrides,
    quadrant,
  };
}

describe('escalate (§7.5 rule table)', () => {
  it('noturgent-important with deadline ≤ 24h → urgent-important', () => {
    const t = makeTask({ doneByLatest: '2026-07-13T10:00:00Z' }); // 22h away
    const [out] = escalate([t], NOW);
    expect(out.quadrant).toBe('urgent-important');
    expect(out.escalated).toBe(true);
    expect(out.originalQuadrant).toBe('noturgent-important');
  });

  it('deadline exactly 24h away counts as soon (boundary case)', () => {
    const t = makeTask({ doneByLatest: '2026-07-13T12:00:00Z' });
    expect(escalate([t], NOW)[0].quadrant).toBe('urgent-important');
  });

  it('deadline just over 24h away does not escalate', () => {
    const t = makeTask({ doneByLatest: '2026-07-13T12:01:00Z' });
    const [out] = escalate([t], NOW);
    expect(out.quadrant).toBe('noturgent-important');
    expect(out.escalated).toBe(false);
    expect(out).toBe(t); // unchanged tasks returned by reference
  });

  it('a past-due deadline also escalates', () => {
    const t = makeTask({ doneByLatest: '2026-07-12T08:00:00Z' });
    expect(escalate([t], NOW)[0].quadrant).toBe('urgent-important');
  });

  it('noturgent-important repeatedly deferred → urgent-important even without a deadline', () => {
    const t = makeTask({ deferralCount: REPEATED_DEFERRAL_THRESHOLD });
    expect(escalate([t], NOW)[0].quadrant).toBe('urgent-important');
  });

  it('noturgent-notimportant with deadline ≤ 24h → urgent-notimportant (not important)', () => {
    const t = makeTask({
      quadrant: 'noturgent-notimportant',
      doneByLatest: '2026-07-13T10:00:00Z',
    });
    const [out] = escalate([t], NOW);
    expect(out.quadrant).toBe('urgent-notimportant');
    expect(out.escalated).toBe(true);
  });

  it('noturgent-notimportant repeatedly deferred does NOT escalate (rule table)', () => {
    const t = makeTask({ quadrant: 'noturgent-notimportant', deferralCount: 5 });
    expect(escalate([t], NOW)[0].quadrant).toBe('noturgent-notimportant');
  });

  it('already-urgent quadrants are unchanged', () => {
    const q1 = makeTask({ quadrant: 'urgent-important', doneByLatest: '2026-07-12T13:00:00Z' });
    const q3 = makeTask({ quadrant: 'urgent-notimportant', doneByLatest: '2026-07-12T13:00:00Z' });
    const out = escalate([q1, q3], NOW);
    expect(out[0].quadrant).toBe('urgent-important');
    expect(out[1].quadrant).toBe('urgent-notimportant');
    expect(out[0].escalated).toBe(false);
  });

  it('never de-escalates: repeated passes are stable once escalated', () => {
    const t = makeTask({ doneByLatest: '2026-07-13T10:00:00Z' });
    const once = escalate([t], NOW);
    const twice = escalate(once, NOW);
    expect(twice[0].quadrant).toBe('urgent-important');
    expect(twice[0]).toBe(once[0]);
  });

  it('completed tasks are never touched', () => {
    const t = makeTask({ status: 'completed', doneByLatest: '2026-07-12T13:00:00Z' });
    expect(escalate([t], NOW)[0]).toBe(t);
  });

  it('handles an empty list', () => {
    expect(escalate([], NOW)).toEqual([]);
  });
});

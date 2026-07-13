/**
 * Deadline rules + same-day escalation (DESIGN_V2 §7 / §13).
 */
import { describe, expect, it } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import type { Task } from '../types';
import { newTask } from '../types';
import { defaultDeadline, presetDeadline, requiresDeadline } from './deadline';
import { escalate } from './priority';

const NOW = parseISO('2026-07-17T09:00:00'); // a Friday
const iso = (s: string) => formatISO(parseISO(s));

describe('requiresDeadline (§7.1)', () => {
  it('is required for everything except Whenever', () => {
    expect(requiresDeadline('urgent-important')).toBe(true);
    expect(requiresDeadline('noturgent-important')).toBe(true);
    expect(requiresDeadline('urgent-notimportant')).toBe(true);
    expect(requiresDeadline('noturgent-notimportant')).toBe(false);
  });
});

describe('defaultDeadline (§7.1)', () => {
  it('defaults to dayEndsAt on the chosen start day (Friday task → Friday day end)', () => {
    expect(defaultDeadline(iso('2026-07-17T14:00:00'), '23:00', NOW)).toBe(
      iso('2026-07-17T23:00:00'),
    );
  });

  it('a task without a start defaults to the end of today', () => {
    expect(defaultDeadline(undefined, '23:00', NOW)).toBe(iso('2026-07-17T23:00:00'));
  });
});

describe('presetDeadline (§7.2)', () => {
  it('End of today and In N days land on dayEndsAt of the right day', () => {
    expect(presetDeadline(0, '23:00', NOW)).toBe(iso('2026-07-17T23:00:00'));
    expect(presetDeadline(3, '23:00', NOW)).toBe(iso('2026-07-20T23:00:00'));
    expect(presetDeadline(7, '22:30', NOW)).toBe(iso('2026-07-24T22:30:00'));
  });
});

describe('same-day escalation (§7.4)', () => {
  function scheduled(quadrant: Task['quadrant'], deadline: string): Task {
    return {
      ...newTask({ title: 't', durationMinutes: 30, quadrant }),
      scheduledStart: iso('2026-07-17T10:00:00'),
      scheduledEnd: iso('2026-07-17T10:30:00'),
      doneByLatest: deadline,
    };
  }

  it('a scheduled task whose deadline day is today becomes Do First, with the indicator', () => {
    const [out] = escalate([scheduled('urgent-notimportant', iso('2026-07-17T17:00:00'))], NOW);
    expect(out.quadrant).toBe('urgent-important');
    expect(out.escalated).toBe(true);
    expect(out.hasUnseenUpdate).toBe(true);
    expect(out.lastUpdateReason).toMatch(/deadline is today — moved to do first/i);
  });

  it('an unscheduled task is not same-day escalated (§7.4 applies to scheduled tasks)', () => {
    const backlog: Task = {
      ...newTask({ title: 't', durationMinutes: 30, quadrant: 'urgent-notimportant' }),
      doneByLatest: iso('2026-07-17T17:00:00'),
    };
    const [out] = escalate([backlog], NOW);
    expect(out.quadrant).toBe('urgent-notimportant');
  });

  it('already Do First tasks are untouched (no indicator churn)', () => {
    const task = scheduled('urgent-important', iso('2026-07-17T17:00:00'));
    const [out] = escalate([task], NOW);
    expect(out).toBe(task);
  });

  it('a deadline on a future day does not trigger the same-day rule', () => {
    const [out] = escalate([scheduled('urgent-notimportant', iso('2026-07-19T17:00:00'))], NOW);
    expect(out.quadrant).toBe('urgent-notimportant');
  });
});

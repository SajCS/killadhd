import { describe, expect, it } from 'vitest';
import { parseISO } from 'date-fns';
import { formatDuration, roundDuration, roundToSlot, snapToNextSlot } from './time';

describe('roundToSlot (§2.3 — nearest, ties up)', () => {
  it('keeps multiples of 5 unchanged', () => {
    expect(roundToSlot(0)).toBe(0);
    expect(roundToSlot(5)).toBe(5);
    expect(roundToSlot(60)).toBe(60);
  });

  it('rounds to the nearest multiple of 5', () => {
    expect(roundToSlot(1)).toBe(0);
    expect(roundToSlot(2)).toBe(0);
    expect(roundToSlot(3)).toBe(5);
    expect(roundToSlot(4)).toBe(5);
    expect(roundToSlot(23)).toBe(25);
    expect(roundToSlot(21)).toBe(20);
  });

  it('rounds ties up: 2.5 → 5, 7.5 → 10', () => {
    expect(roundToSlot(2.5)).toBe(5);
    expect(roundToSlot(7.5)).toBe(10);
  });
});

describe('roundDuration', () => {
  it('never returns less than one slot', () => {
    expect(roundDuration(1)).toBe(5);
    expect(roundDuration(0)).toBe(5);
  });

  it('otherwise rounds like roundToSlot', () => {
    expect(roundDuration(23)).toBe(25);
    expect(roundDuration(25)).toBe(25);
  });
});

describe('snapToNextSlot (§4.3 — forward to the next 5-min block)', () => {
  it('snaps forward: 3:23 → 3:25', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:23:00'))).toEqual(
      parseISO('2026-07-12T15:25:00'),
    );
  });

  it('leaves an on-grid time unchanged: 3:25 → 3:25', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:25:00'))).toEqual(
      parseISO('2026-07-12T15:25:00'),
    );
  });

  it('an on-grid minute with stray seconds moves to the next block', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:25:30'))).toEqual(
      parseISO('2026-07-12T15:30:00'),
    );
  });

  it('crosses the hour: 3:58 → 4:00', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:58:00'))).toEqual(
      parseISO('2026-07-12T16:00:00'),
    );
  });
});

describe('formatDuration', () => {
  it('formats minutes, hours, and mixes', () => {
    expect(formatDuration(45)).toBe('45m');
    expect(formatDuration(60)).toBe('1h');
    expect(formatDuration(80)).toBe('1h 20m');
  });
});

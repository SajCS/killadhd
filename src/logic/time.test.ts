import { describe, expect, it } from 'vitest';
import { parseISO } from 'date-fns';
import { formatDuration, roundDuration, roundToSlot, snapToNextSlot, SLOT_MINUTES } from './time';

describe('slot granularity (DESIGN_V2 §4.1)', () => {
  it('is 15 minutes everywhere', () => {
    expect(SLOT_MINUTES).toBe(15);
  });
});

describe('roundToSlot (nearest, ties up)', () => {
  it('keeps multiples of 15 unchanged', () => {
    expect(roundToSlot(0)).toBe(0);
    expect(roundToSlot(15)).toBe(15);
    expect(roundToSlot(60)).toBe(60);
  });

  it('rounds to the nearest multiple of 15', () => {
    expect(roundToSlot(5)).toBe(0);
    expect(roundToSlot(7)).toBe(0);
    expect(roundToSlot(8)).toBe(15);
    expect(roundToSlot(20)).toBe(15);
    expect(roundToSlot(23)).toBe(30);
    expect(roundToSlot(80)).toBe(75);
  });

  it('rounds ties up: 7.5 → 15, 22.5 → 30', () => {
    expect(roundToSlot(7.5)).toBe(15);
    expect(roundToSlot(22.5)).toBe(30);
  });
});

describe('roundDuration', () => {
  it('never returns less than one slot', () => {
    expect(roundDuration(1)).toBe(15);
    expect(roundDuration(0)).toBe(15);
  });

  it('otherwise rounds like roundToSlot', () => {
    expect(roundDuration(23)).toBe(30);
    expect(roundDuration(30)).toBe(30);
  });
});

describe('snapToNextSlot (forward to the next 15-min block)', () => {
  it('snaps forward: 3:23 → 3:30', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:23:00'))).toEqual(
      parseISO('2026-07-12T15:30:00'),
    );
  });

  it('leaves an on-grid time unchanged: 3:30 → 3:30', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:30:00'))).toEqual(
      parseISO('2026-07-12T15:30:00'),
    );
  });

  it('an on-grid minute with stray seconds moves to the next block', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:30:30'))).toEqual(
      parseISO('2026-07-12T15:45:00'),
    );
  });

  it('crosses the hour: 3:50 → 4:00', () => {
    expect(snapToNextSlot(parseISO('2026-07-12T15:50:00'))).toEqual(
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

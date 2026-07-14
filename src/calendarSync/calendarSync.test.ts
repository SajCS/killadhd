// @vitest-environment jsdom
/**
 * Calendar sync (DESIGN_V3 §1 / §8): freebusy-only scope, busy blocks
 * stored locally and treated as blocked time by the scheduler and the
 * smart-slot suggestions, disconnect clears everything, and the consent
 * copy stays honest (no overstated guarantees).
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatISO, parseISO } from 'date-fns';
import { freeSlots } from '../logic/freeSlots';
import { placeTaskAt } from '../logic/scheduler';
import type { Task } from '../types';
import { newTask } from '../types';
import {
  CONSENT_POINTS,
  disconnectCalendarSync,
  fetchFreeBusy,
  FREEBUSY_ENDPOINT,
  FREEBUSY_SCOPE,
  getBusyBlocks,
  getSyncState,
} from './googleBusy';

const iso = (s: string) => formatISO(parseISO(s));
const DAY = parseISO('2026-07-14T00:00:00');

function seed(id: string, overrides: Partial<Task> = {}): Task {
  return {
    ...newTask({ title: id, durationMinutes: 60, quadrant: 'noturgent-important' }),
    id,
    ...overrides,
  };
}

// This vitest jsdom setup has no localStorage — provide a Map-backed stand-in.
function fakeStorage(): Storage {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => void map.set(k, String(v)),
    removeItem: (k) => void map.delete(k),
    clear: () => map.clear(),
    key: (i) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  } as Storage;
}

beforeEach(() => {
  vi.stubGlobal('localStorage', fakeStorage());
});

describe('scope & consent copy (§1.1)', () => {
  it('requests ONLY the freebusy scope', () => {
    expect(FREEBUSY_SCOPE).toBe('https://www.googleapis.com/auth/calendar.freebusy');
  });

  it('states the read-only direction and what is/isn\'t accessed (§1.4 v4)', () => {
    const all = CONSENT_POINTS.join(' ');
    expect(all).toMatch(/read when you're busy from your google calendar/i);
    // The v4 point: never writes, one-way into the app.
    expect(all).toMatch(/never add to, change, or write anything to your google calendar/i);
    expect(all).toMatch(/not event titles, descriptions, attendees, or locations/i);
    expect(all).toMatch(/stays on your device/i);
    expect(all).toMatch(/does not request, use, or store your email or profile/i);
    expect(all).toMatch(/disconnect and delete/i);
    // Honesty limits: never claim "no PII" or that the app can't know the user.
    expect(all).not.toMatch(/no PII/i);
    expect(all).not.toMatch(/cannot know/i);
  });

  it('the whole flow makes exactly one Google call — the read-only freeBusy query (§1.1 v4)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ calendars: { primary: { busy: [] } } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await fetchFreeBusy('tok', parseISO('2026-07-14T00:00:00'), parseISO('2026-07-21T00:00:00'));

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(FREEBUSY_ENDPOINT);
    expect(url).not.toMatch(/events/); // never the events (write-capable) API
    // POST here is the freeBusy QUERY verb — the request body is a time
    // window + calendar id only; nothing resembling an event payload.
    expect(init.method).toBe('POST');
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(Object.keys(body).sort()).toEqual(['items', 'timeMax', 'timeMin']);
  });
});

describe('local storage & disconnect (§1.4/§1.5)', () => {
  it('busy blocks live in localStorage only; disconnect deletes everything', () => {
    localStorage.setItem(
      'killadhd.busyBlocks',
      JSON.stringify([{ start: iso('2026-07-14T10:00:00'), end: iso('2026-07-14T11:00:00') }]),
    );
    localStorage.setItem(
      'killadhd.calendarSync',
      JSON.stringify({ connected: true, lastSync: iso('2026-07-14T09:00:00') }),
    );

    expect(getBusyBlocks()).toHaveLength(1);
    expect(getSyncState().connected).toBe(true);

    disconnectCalendarSync();

    expect(getBusyBlocks()).toEqual([]);
    expect(getSyncState()).toEqual({ connected: false, lastSync: null });
    expect(localStorage.getItem('killadhd.busyBlocks')).toBeNull();
  });
});

describe('busy blocks are blocked time (§1.4)', () => {
  const busy = [{ start: iso('2026-07-14T10:00:00'), end: iso('2026-07-14T11:00:00') }];
  const WINDOW = { dayStartsAt: '09:00', dayEndsAt: '12:00', busyBlocks: busy };

  it('smart-slot suggestions avoid the meeting', () => {
    const slots = freeSlots([], DAY, 60, WINDOW);
    expect(
      slots.map((s) => `${formatISO(s.start).slice(11, 16)}-${formatISO(s.end).slice(11, 16)}`),
    ).toEqual(['09:00-10:00', '11:00-12:00']);
  });

  it('pushed tasks skip over busy time (auto-scheduling avoids meetings)', () => {
    const moved = seed('moved');
    const sitting = seed('sitting', {
      scheduledStart: iso('2026-07-14T09:30:00'),
      scheduledEnd: iso('2026-07-14T10:00:00'),
      durationMinutes: 30,
    });

    // moved lands 09:00–10:00 → sitting must move, but 10:00–11:00 is busy.
    const { tasks } = placeTaskAt([moved, sitting], 'moved', iso('2026-07-14T09:00:00'), WINDOW);
    expect(tasks.find((t) => t.id === 'sitting')!.scheduledStart).toBe(iso('2026-07-14T11:00:00'));
  });

  it('busy time alone never triggers a push (only anchors do)', () => {
    const meeting_overlapper = seed('overlapper', {
      scheduledStart: iso('2026-07-14T10:30:00'),
      scheduledEnd: iso('2026-07-14T11:30:00'),
    });
    const moved = seed('moved', { durationMinutes: 30 });

    // moved goes to a free 09:00 slot; overlapper sits on the meeting but
    // was never touched by the anchor's chain — it must not move.
    const { tasks, moves } = placeTaskAt(
      [moved, meeting_overlapper],
      'moved',
      iso('2026-07-14T09:00:00'),
      WINDOW,
    );
    expect(moves).toHaveLength(0);
    expect(tasks.find((t) => t.id === 'overlapper')!.scheduledStart).toBe(
      iso('2026-07-14T10:30:00'),
    );
  });
});

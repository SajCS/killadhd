/**
 * Duration input (DESIGN_CALENDAR.md §2.2; DESIGN_V3.md §4): typing `1`
 * shows `1` (never `01`), the field can be cleared while editing, and the
 * typed value is honored EXACTLY — no rounding.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

afterEach(cleanup);
import userEvent from '@testing-library/user-event';
import { DurationInput } from './DurationInput';

const hoursField = () => screen.getByLabelText('Duration hours') as HTMLInputElement;
const minutesField = () => screen.getByLabelText('Duration minutes') as HTMLInputElement;

describe('DurationInput', () => {
  it('typing 1 shows 1, not 01', async () => {
    const user = userEvent.setup();
    render(<DurationInput value={25} onChange={() => {}} />);

    await user.clear(minutesField());
    await user.type(minutesField(), '1');
    expect(minutesField().value).toBe('1');
  });

  it('the field can be emptied while editing', async () => {
    const user = userEvent.setup();
    render(<DurationInput value={25} onChange={() => {}} />);

    await user.clear(minutesField());
    expect(minutesField().value).toBe('');
  });

  it('a stored leading zero is deletable (05 → type over → 15)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DurationInput value={5} onChange={onChange} />);

    await user.clear(minutesField());
    await user.type(minutesField(), '15');
    await user.tab();
    expect(onChange).toHaveBeenCalledWith(15);
  });

  it('honors exact durations — 29 stays 29, no rounding (§4)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DurationInput value={45} onChange={onChange} />);

    await user.clear(minutesField());
    await user.type(minutesField(), '29');
    await user.tab();
    expect(onChange).toHaveBeenCalledWith(29);
    expect(minutesField().value).toBe('29');
  });

  it('combines hours and minutes exactly (1h20 → 80)', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DurationInput value={25} onChange={onChange} />);

    await user.clear(hoursField());
    await user.type(hoursField(), '1');
    await user.clear(minutesField());
    await user.type(minutesField(), '20');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith(80);
  });

  it('an emptied field commits clamped to a one-minute minimum', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<DurationInput value={25} onChange={onChange} />);

    await user.clear(hoursField());
    await user.clear(minutesField());
    await user.tab();
    expect(onChange).toHaveBeenCalledWith(1);
  });

  it('ignores non-digit characters', async () => {
    const user = userEvent.setup();
    render(<DurationInput value={25} onChange={() => {}} />);

    await user.clear(minutesField());
    await user.type(minutesField(), '-1.5e');
    expect(minutesField().value).toBe('15');
  });
});

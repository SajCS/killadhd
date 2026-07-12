import { useState } from 'react';
import type { FormEvent } from 'react';
import { useTaskStore } from '../stores/taskStore';
import type { Quadrant } from '../types';
import { QUADRANT_META, QUADRANTS } from './quadrant';

export function TaskForm() {
  const addTask = useTaskStore((s) => s.addTask);
  const [title, setTitle] = useState('');
  const [duration, setDuration] = useState(25);
  const [quadrant, setQuadrant] = useState<Quadrant>('urgent-important');
  const [notes, setNotes] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = title.trim();
    if (!trimmed || duration <= 0) return;
    await addTask({
      title: trimmed,
      notes: notes.trim() || undefined,
      durationMinutes: duration,
      quadrant,
    });
    setTitle('');
    setNotes('');
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3 rounded-xl border border-zinc-800 bg-zinc-900 p-4">
      <div className="flex gap-2">
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-500"
        />
        <label className="flex items-center gap-1 text-sm text-zinc-400">
          <input
            type="number"
            min={1}
            max={600}
            value={duration}
            onChange={(e) => setDuration(Number(e.target.value))}
            className="w-16 rounded-lg border border-zinc-700 bg-zinc-950 px-2 py-2 text-right text-sm outline-none focus:border-zinc-500"
          />
          min
        </label>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {QUADRANTS.map((q) => (
          <button
            key={q}
            type="button"
            onClick={() => setQuadrant(q)}
            className={`rounded-full border px-2.5 py-1 text-xs transition ${QUADRANT_META[q].badge} ${
              quadrant === q ? 'ring-2 ring-zinc-300' : 'opacity-60 hover:opacity-100'
            }`}
          >
            {QUADRANT_META[q].label}
          </button>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Notes (optional)"
          className="min-w-0 flex-1 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm outline-none focus:border-zinc-500"
        />
        <button
          type="submit"
          disabled={!title.trim() || duration <= 0}
          className="rounded-lg bg-zinc-100 px-4 py-2 text-sm font-medium text-zinc-900 transition hover:bg-white disabled:opacity-40"
        >
          Add task
        </button>
      </div>
    </form>
  );
}

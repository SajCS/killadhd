/**
 * Guidance links (DESIGN_CALENDAR.md §8): a small, unobtrusive footer with
 * the User Guide, a short "How KillADHD works" explainer, the repo /
 * report-an-issue link, and a supportive pointer to external ADHD resources.
 */
import { useState } from 'react';
import { useTaskStore } from '../stores/taskStore';
import { APP_VERSION } from '../update/updater';
import { openExternal } from './openExternal';

const REPO_URL = 'https://github.com/SajCS/killadhd';
const GUIDE_URL = `${REPO_URL}/blob/main/docs/USER_GUIDE.md`;
const ISSUES_URL = `${REPO_URL}/issues`;

const linkClass = 'underline decoration-dotted underline-offset-2 transition hover:text-body';

/** External link that works from both the Tauri webview and a browser tab. */
function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={(e) => {
        e.preventDefault();
        openExternal(href);
      }}
      className={linkClass}
    >
      {children}
    </a>
  );
}

export function GuidanceFooter() {
  const [explainerOpen, setExplainerOpen] = useState(false);
  const autoUpdate = useTaskStore((s) => s.settings.autoUpdate);
  const conflictPromptEnabled = useTaskStore((s) => s.settings.conflictPromptEnabled);
  const saveSettings = useTaskStore((s) => s.saveSettings);

  return (
    <footer className="border-t border-edge pt-3 text-xs text-faint">
      <nav aria-label="Help and guidance" className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <ExternalLink href={GUIDE_URL}>User Guide</ExternalLink>
        <button
          onClick={() => setExplainerOpen((o) => !o)}
          className={linkClass}
          aria-expanded={explainerOpen}
        >
          How KillADHD works
        </button>
        <ExternalLink href={REPO_URL}>Source code</ExternalLink>
        <ExternalLink href={ISSUES_URL}>Report an issue</ExternalLink>
        <span className="ml-auto flex items-center gap-3">
          <label
            className="flex cursor-pointer items-center gap-1.5"
            title="When off (default), tasks may overlap freely like a normal calendar. When on, moving a task onto another asks whether to push, overlap, or cancel."
          >
            <input
              type="checkbox"
              checked={conflictPromptEnabled}
              onChange={(e) => void saveSettings({ conflictPromptEnabled: e.target.checked })}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            prompt on overlap
          </label>
          <label
            className="flex cursor-pointer items-center gap-1.5"
            title="When on, new versions install in the background and apply on restart. When off, you're asked first."
          >
            <input
              type="checkbox"
              checked={autoUpdate}
              onChange={(e) => void saveSettings({ autoUpdate: e.target.checked })}
              className="h-3.5 w-3.5 accent-emerald-500"
            />
            auto-update
          </label>
          <span title="App version">v{APP_VERSION}</span>
        </span>
      </nav>

      {explainerOpen && (
        <div className="mt-2 space-y-1.5 rounded-lg border border-edge bg-panel p-3 leading-relaxed">
          <p>
            Every task gets a <strong className="text-muted">duration</strong>. Start one and a
            timer runs — in the app and in the floating tracker. When it expires, KillADHD asks
            for one small decision: <strong className="text-muted">done, or more time?</strong>{' '}
            Adding time pushes the rest of your day back, so the plan always reflects reality —
            nothing is quietly ignored.
          </p>
          <p>
            Schedule tasks on the calendar (or don't — the backlog is fine). Anything a move
            would displace snaps to the next 15-minute block, and you're always asked before
            other tasks are moved.
          </p>
          <p className="text-faint">
            KillADHD is a tool, not treatment. If ADHD is weighing on you, organisations such as
            CHADD (chadd.org) and ADDA (add.org) offer evidence-based information and support —
            and a clinician can help you find what works for you.
          </p>
        </div>
      )}
    </footer>
  );
}

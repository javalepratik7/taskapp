// TaskItem.jsx: one row in the task list, with a checkbox and a Delete button.
import { useState } from 'react';
import { readError } from '../api.js';

// Shows one task. It calls the backend itself, then tells the parent (App)
// what changed through onUpdated / onDeleted, or reports a problem with onError.
export default function TaskItem({ task, onUpdated, onDeleted, onError }) {
  // true while a request for this task is running, so it can't be clicked twice
  const [busy, setBusy] = useState(false);

  // MySQL stores done as 0 or 1; turn it into a real true/false
  const isDone = Boolean(task.done);

  // Runs when the checkbox is clicked: asks the backend to set the opposite value
  async function handleToggle() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        // Send the exact value we want, so a double-click can't flip it back by accident
        body: JSON.stringify({ done: !isDone }),
      });
      if (!res.ok) throw new Error(await readError(res));
      onUpdated(await res.json());
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Runs when Delete is clicked: deletes on the backend, then removes it from the list
  async function handleDelete() {
    setBusy(true);
    try {
      const res = await fetch(`/api/tasks/${task.id}`, { method: 'DELETE' });
      // 204 means deleted. If it's already gone (404), removing it from the list is still right
      if (!res.ok && res.status !== 404) throw new Error(await readError(res));
      onDeleted(task.id); // this row disappears, so there's no need to reset "busy"
    } catch (err) {
      onError(err.message);
      setBusy(false);
    }
  }

  return (
    <li className={isDone ? 'task done' : 'task'}>
      <label className="task-label">
        <input type="checkbox" checked={isDone} onChange={handleToggle} disabled={busy} />
        <span className="task-title">{task.title}</span>
      </label>
      <button
        type="button"
        className="delete-button"
        onClick={handleDelete}
        disabled={busy}
        aria-label={`Delete "${task.title}"`}
      >
        Delete
      </button>
    </li>
  );
}

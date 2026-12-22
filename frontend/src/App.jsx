// App.jsx: the single page of the app. It loads the tasks, shows the form
// and the list, and talks to the backend whenever something changes.
import { useEffect, useState } from 'react';
import TaskItem from './components/TaskItem.jsx';
import VersionFooter from './components/VersionFooter.jsx';
import ThemeToggle from './components/ThemeToggle.jsx';
import { readError } from './api.js';

// The main component: holds the task list and everything the page needs to remember
export default function App() {
  const [tasks, setTasks] = useState([]);           // tasks from the API
  const [loading, setLoading] = useState(true);     // true until the first load finishes
  const [listError, setListError] = useState('');   // problems loading/updating/deleting
  const [title, setTitle] = useState('');           // what the user is typing in the form
  const [submitting, setSubmitting] = useState(false); // true while "Add" is in progress
  const [formError, setFormError] = useState('');   // error from adding a task

  // Load all tasks once, when the page first opens
  useEffect(() => {
    // Fetches the task list and stores it (or the error) in state
    async function loadTasks() {
      try {
        // Relative URL: Vite (in dev) or nginx (in Docker) forwards /api to the backend
        const res = await fetch('/api/tasks');
        if (!res.ok) throw new Error(await readError(res));
        setTasks(await res.json());
      } catch (err) {
        setListError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadTasks();
  }, []);

  // Runs when the form is submitted: sends the new title to the backend
  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    setSubmitting(true);    // disables the button so the task can't be added twice
    setFormError('');

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error(await readError(res)); // e.g. "Title cannot be empty"

      const newTask = await res.json();
      setTasks((current) => [newTask, ...current]); // new task goes at the top
      setTitle('');                                 // clear the input
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false); // re-enable the button whether it worked or not
    }
  }

  // Called by a TaskItem after the backend saved a change: swap in the updated task
  function handleTaskUpdated(updatedTask) {
    setTasks((current) =>
      current.map((task) => (task.id === updatedTask.id ? updatedTask : task))
    );
    setListError('');
  }

  // Called by a TaskItem after the backend deleted it: drop it from the list
  function handleTaskDeleted(id) {
    setTasks((current) => current.filter((task) => task.id !== id));
    setListError('');
  }

  return (
    <div className="page">
      <main className="container">
        <header className="header">
          <h1>Tasks</h1>
          <ThemeToggle />
        </header>

        <form onSubmit={handleSubmit} className="task-form">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="What needs doing?"
            aria-label="New task title"
          />
          <button type="submit" disabled={submitting}>
            {submitting ? 'Adding…' : 'Add'}
          </button>
        </form>

        {formError && <p className="error" role="alert">{formError}</p>}
        {listError && <p className="error" role="alert">{listError}</p>}

        {loading ? (
          <p>Loading…</p>
        ) : tasks.length === 0 ? (
          <p className="empty">No tasks yet. Add one above.</p>
        ) : (
          <ul className="task-list">
            {tasks.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                onUpdated={handleTaskUpdated}
                onDeleted={handleTaskDeleted}
                onError={setListError}
              />
            ))}
          </ul>
        )}
      </main>

      <VersionFooter />
    </div>
  );
}

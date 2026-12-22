// App.jsx: the single page of the app. It shows the task list and a form.
import { useEffect, useState } from 'react';

export default function App() {
  const [tasks, setTasks] = useState([]);   // the list of tasks from the API
  const [title, setTitle] = useState('');   // what the user is typing
  const [error, setError] = useState('');   // an error message to show, if any
  const [loading, setLoading] = useState(true);

  // Load the tasks once, when the page first opens
  useEffect(() => {
    async function loadTasks() {
      try {
        // Relative URL: Vite's proxy sends this to http://localhost:3000
        const res = await fetch('/api/tasks');
        if (!res.ok) throw new Error('Could not load tasks');
        setTasks(await res.json());
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    }
    loadTasks();
  }, []);

  // Runs when the form is submitted
  async function handleSubmit(event) {
    event.preventDefault(); // stop the browser from reloading the page
    if (!title.trim()) return;

    try {
      const res = await fetch('/api/tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title }),
      });
      if (!res.ok) throw new Error('Could not add task');

      const newTask = await res.json();
      setTasks([newTask, ...tasks]); // put the new task at the top
      setTitle('');                  // clear the input
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="container">
      <h1>Tasks</h1>

      <form onSubmit={handleSubmit} className="task-form">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="What needs doing?"
        />
        <button type="submit">Add</button>
      </form>

      {error && <p className="error">{error}</p>}

      {loading ? (
        <p>Loading…</p>
      ) : tasks.length === 0 ? (
        <p>No tasks yet. Add one above.</p>
      ) : (
        <ul className="task-list">
          {tasks.map((task) => (
            <li key={task.id} className={task.done ? 'done' : ''}>
              {task.title}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

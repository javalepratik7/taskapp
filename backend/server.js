// server.js: a small REST API for tasks, built with Express and MySQL.

const express = require('express');
const mysql = require('mysql2/promise'); // the "promise" version lets us use async/await

const app = express();
const PORT = 3000;

// The longest title the database column (VARCHAR(255)) can hold
const MAX_TITLE_LENGTH = 255;

// Let Express read JSON request bodies (needed for POST and PATCH)
app.use(express.json());

// A connection pool keeps a few database connections open and reuses them,
// which is faster than opening a new connection for every request.
// The settings come from environment variables so no passwords live in the code.
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  waitForConnections: true,
  connectionLimit: 10,
  // MySQL 8 logs users in with "caching_sha2_password". Without TLS, that needs the
  // server's public key, and fetching it over the network is off by default for safety.
  // docker-compose turns it on, because there the database is only reachable on
  // Docker's private network. Leave it off when the database is on another machine.
  allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true',
});

// Helper: turn the ":id" part of a URL into a positive whole number.
// Returns null for things like "abc", "1.5" or "-3", so routes can reject them.
function parseId(value) {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Helper: read one task by id. Returns the task object, or undefined if there is none.
async function findTask(id) {
  const [rows] = await pool.query('SELECT * FROM tasks WHERE id = ?', [id]);
  return rows[0];
}

// GET /api/health
// A quick "are you alive?" check. It runs the simplest possible query, so it
// answers "ok" only when both the server and the database are working.
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Health check failed:', err);
    console.error('Health check is failed for some reason, maybe database is not reachable');
    res.status(500).json({ status: 'error', message: 'Database not reachable' });
  }
});

// GET /api/version
// Tells you which version of the app is running and in which environment.
// Both values come from environment variables; if they aren't set we fall back
// to "dev" and "development". Handy for checking what a deployment is running.
app.get('/api/version', (req, res) => {
  try {
    res.json({
      version: process.env.APP_VERSION || 'dev',
      environment: process.env.NODE_ENV || 'development',
    });
  } catch (err) {
    console.error('Failed to read version:', err);
    res.status(500).json({ error: 'Failed to read version' });
  }
});

// GET /api/tasks
// Returns every task as a JSON array, newest first.
app.get('/api/tasks', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM tasks ORDER BY created_at DESC, id DESC');
    res.json(rows);
  } catch (err) {
    console.error('Failed to fetch tasks:', err);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// POST /api/tasks
// Creates a new task. Send a JSON body like { "title": "Buy milk" }.
// The title must be text, can't be empty (spaces alone don't count),
// and can be at most 255 characters. On success it returns the new task with status 201.
app.post('/api/tasks', async (req, res) => {
  try {
    const { title } = req.body || {};

    // Validate the input before touching the database
    if (typeof title !== 'string') {
      return res.status(400).json({ error: 'Title is required and must be a string' });
    }
    const cleanTitle = title.trim(); // remove spaces at the start and end
    if (cleanTitle.length === 0) {
      return res.status(400).json({ error: 'Title cannot be empty' });
    }
    if (cleanTitle.length > MAX_TITLE_LENGTH) {
      return res
        .status(400)
        .json({ error: `Title must be at most ${MAX_TITLE_LENGTH} characters` });
    }

    // The "?" placeholder keeps us safe from SQL injection: mysql2 fills it in safely
    const [result] = await pool.query('INSERT INTO tasks (title) VALUES (?)', [cleanTitle]);

    // Read the new row back so the client gets id, done and created_at too
    const task = await findTask(result.insertId);
    res.status(201).json(task);
  } catch (err) {
    console.error('Failed to create task:', err);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

// PATCH /api/tasks/:id
// Marks a task as done or not done. ":id" is the task's number, e.g. /api/tasks/3.
//   - Send { "done": true } or { "done": false } to set it to that value.
//   - Send no body (or a body without "done") to flip it: done becomes not done, and back.
// Returns the updated task, or 404 if there is no task with that id.
app.patch('/api/tasks/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      return res.status(400).json({ error: 'Task id must be a positive whole number' });
    }

    const { done } = req.body || {};
    if (done !== undefined && typeof done !== 'boolean') {
      return res.status(400).json({ error: '"done" must be true or false' });
    }

    // Look the task up first so we can return 404 and know its current value
    const task = await findTask(id);
    if (!task) {
      return res.status(404).json({ error: `Task ${id} not found` });
    }

    // Use the value we were given, or flip the current one if none was sent
    const newDone = done !== undefined ? done : !task.done;

    await pool.query('UPDATE tasks SET done = ? WHERE id = ?', [newDone, id]);

    // Return the task as it is now stored in the database
    res.json(await findTask(id));
  } catch (err) {
    console.error('Failed to update task:', err);
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// DELETE /api/tasks/:id
// Deletes the task with that id. On success it returns status 204 ("No Content"),
// which means "it worked, and there's nothing to send back". Returns 404 if no such task.
app.delete('/api/tasks/:id', async (req, res) => {
  try {
    const id = parseId(req.params.id);
    if (id === null) {
      return res.status(400).json({ error: 'Task id must be a positive whole number' });
    }

    const [result] = await pool.query('DELETE FROM tasks WHERE id = ?', [id]);

    // affectedRows tells us how many rows were deleted; 0 means the id didn't exist
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: `Task ${id} not found` });
    }

    res.status(204).end();
  } catch (err) {
    console.error('Failed to delete task:', err);
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

// Error handler: catches errors that happen before a route runs, such as a request
// body that isn't valid JSON. Without this, Express would reply with an HTML page.
// Express recognises an error handler by its four arguments (err, req, res, next).
app.use((err, req, res, next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON' });
  }
  console.error('Unexpected error:', err);
  res.status(500).json({ error: 'Something went wrong' });
});

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

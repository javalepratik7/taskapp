// server.js: a small REST API for tasks, built with Express and MySQL.

const express = require('express');
const mysql = require('mysql2/promise'); // the "promise" version lets us use async/await

const app = express();
const PORT = 3000;

// Let Express read JSON request bodies (needed for POST /api/tasks)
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

// GET /api/health: a quick check that the server (and database) are up
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1'); // simplest possible query
    res.json({ status: 'ok' });
  } catch (err) {
    console.error('Health check failed:', err.message);
    res.status(500).json({ status: 'error', message: 'Database not reachable' });
  }
});

// GET /api/tasks: return every task, newest first
app.get('/api/tasks', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM tasks ORDER BY created_at DESC, id DESC');
    res.json(rows);
  } catch (err) {
    console.error('Failed to fetch tasks:', err.message);
    res.status(500).json({ error: 'Failed to fetch tasks' });
  }
});

// POST /api/tasks: add a new task. Expects a body like { "title": "Buy milk" }
app.post('/api/tasks', async (req, res) => {
  try {
    const title = (req.body.title || '').trim();

    // Basic validation: a task needs a title
    if (!title) {
      return res.status(400).json({ error: 'Title is required' });
    }

    // The "?" placeholder keeps us safe from SQL injection
    const [result] = await pool.query('INSERT INTO tasks (title) VALUES (?)', [title]);

    // Read the new row back so the client gets id, done and created_at too
    const [rows] = await pool.query('SELECT * FROM tasks WHERE id = ?', [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (err) {
    console.error('Failed to create task:', err.message);
    res.status(500).json({ error: 'Failed to create task' });
  }
});

app.listen(PORT, () => {
  console.log(`API listening on http://localhost:${PORT}`);
});

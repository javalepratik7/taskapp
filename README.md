# Task App

A beginner-friendly full-stack app: React (Vite) frontend, Express + MySQL backend.

```
taskapp/
├── backend/    Node.js + Express + mysql2 REST API (port 3000)
├── frontend/   React + Vite app (port 5173 in dev)
└── db/         SQL init script
```

## 1. Set up the database

```bash
mysql -u root -p < db/init.sql
```

## 2. Start the backend

```bash
cd backend
npm install
DB_HOST=localhost DB_USER=root DB_PASSWORD=yourpassword DB_NAME=taskapp npm start
```

Check it works: open http://localhost:3000/api/health

## 3. Start the frontend (in a second terminal)

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. Requests to `/api` are proxied to the backend by `vite.config.js`.

## API

| Method | Path          | Body                  | Description         |
|--------|---------------|-----------------------|---------------------|
| GET    | /api/health   |                       | Server + DB status  |
| GET    | /api/tasks    |                       | List all tasks      |
| POST   | /api/tasks    | `{ "title": "..." }`  | Create a task       |

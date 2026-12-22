# 03 · Dockerize the backend

## Goal

Package the Express API in `backend/` into a Docker image, and run it on its own.

## What you'll learn

- What each line of `backend/Dockerfile` does, and why it's in that order
- Why `.dockerignore` matters
- How to build and run the backend image by itself
- How the backend reads its database settings from environment variables

## Prerequisites

- [02 · Docker basics](02-docker-basics.md)

## Steps

### Step 1: Know what the backend expects

`backend/server.js` is an Express app that listens on port **3000**. It reads its database settings from environment variables:

| Variable | Meaning |
|---|---|
| `DB_HOST` | Where MySQL is (a hostname or IP address) |
| `DB_USER` | The MySQL username |
| `DB_PASSWORD` | That user's password |
| `DB_NAME` | The database name (`taskapp`) |
| `APP_VERSION` | Optional. Shown by `/api/version` (default `dev`) |
| `NODE_ENV` | Optional. Shown by `/api/version` (default `development`) |

Because these come from the environment, **the same image** can run on your laptop, in CI and on a server. Only the variables change.

These are the routes:

- `GET /api/health`
- `GET /api/version`
- `GET /api/tasks`
- `POST /api/tasks`
- `PATCH /api/tasks/:id`
- `DELETE /api/tasks/:id`

### Step 2: Write backend/Dockerfile

Create `backend/Dockerfile`:

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
EXPOSE 3000
CMD ["node", "server.js"]
```

Line by line:

1. `FROM node:20-alpine` starts from a small official image with Node.js 20 installed.
2. `WORKDIR /app` makes `/app` the current folder inside the image for every following line.
3. `COPY package*.json ./` copies **only** `package.json` and `package-lock.json` first.
4. `RUN npm install --omit=dev` installs the dependencies. `--omit=dev` skips development-only packages, which keeps the image smaller.
5. `COPY . .` copies the rest of the code (`server.js` and so on) into `/app`.
6. `EXPOSE 3000` documents that the app listens on port 3000.
7. `CMD ["node", "server.js"]` runs the API when a container starts.

**Why copy package files first?** Docker caches each layer (see [part 2](02-docker-basics.md#key-ideas-read-this-first)). When you change only `server.js`, steps 1 to 4 come from the cache, so the slow `npm install` is skipped. If you used `COPY . .` first, every code change would reinstall all the packages.

### Step 3: Write backend/.dockerignore

Create `backend/.dockerignore`:

```
node_modules
npm-debug.log
```

This keeps these files out of the **build context**, the files Docker can see during the build. Your local `node_modules` would be wasted upload time, and it could even contain packages compiled for the wrong system and overwrite the ones installed by `RUN npm install`.

> Consider adding `.env` here too, so a local secrets file can never end up inside an image.

### Step 4: Build the image

From the project root, run:

```bash
docker build -t taskapp-backend ./backend
```

This builds the image and names it `taskapp-backend`. Run it a second time: every step should say `CACHED` and finish almost instantly.

### Step 5: Run the backend alone

```bash
docker run --rm -p 3000:3000 --name backend-alone taskapp-backend
```

This starts the API and publishes port 3000. The `--rm` flag deletes the container when you stop it with Ctrl+C.

### Step 6: Test it from another terminal

```bash
curl http://localhost:3000/api/version
curl http://localhost:3000/api/health
```

You should see this:

- `/api/version` returns `{"version":"dev","environment":"development"}`.
- `/api/health` returns `{"status":"error","message":"Database not reachable"}`.

The health error is **expected**: you haven't given the container any database settings yet. The API itself is running fine. [Part 5](05-compose-and-mysql.md) runs it together with MySQL.

### Step 7 (optional): Point it at a MySQL on your computer

If you have MySQL installed directly on your computer, pass the settings with `-e`:

```bash
docker run --rm -p 3000:3000 \
  --add-host=host.docker.internal:host-gateway \
  -e DB_HOST=host.docker.internal \
  -e DB_USER=<your-db-user> \
  -e DB_PASSWORD=<your-db-password> \
  -e DB_NAME=taskapp \
  taskapp-backend
```

Here's what the two less obvious flags do:

- `-e NAME=value` sets an environment variable inside the container.
- Inside a container, `localhost` means *the container itself*, not your computer. `host.docker.internal` (enabled by `--add-host=...:host-gateway`) is the name for your computer.

## Checkpoint

- `docker images` lists `taskapp-backend`.
- `curl http://localhost:3000/api/version` returns JSON while the container runs.
- `docker logs backend-alone` shows `API listening on http://localhost:3000`.

## Common errors

- [Port is already allocated](10-troubleshooting.md#port-already-allocated)
- [caching_sha2_password needs the server's RSA public key](10-troubleshooting.md#mysql-public-key-retrieval)
- [Permission denied while trying to connect to the Docker daemon socket](10-troubleshooting.md#docker-permission-denied)

## Recap

- The backend Dockerfile copies the package files, installs, then copies the code, so code changes rebuild fast.
- `.dockerignore` keeps `node_modules` out of the image's build context.
- Database settings come from `DB_*` environment variables, not from the code.
- With no database configured, `/api/version` works and `/api/health` reports the database as unreachable.

Next: [04 · Dockerize the frontend](04-frontend-docker.md)

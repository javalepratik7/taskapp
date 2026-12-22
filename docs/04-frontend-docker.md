# 04 · Dockerize the frontend

## Goal

Build the React app into static files with Node, then serve them with nginx from a small image. nginx also forwards `/api` requests to the backend.

## What you'll learn

- What a **multi-stage** Dockerfile is and why it makes images smaller
- What each line of `frontend/nginx.conf` does
- How a request to `/api/...` travels from the browser to the backend
- Why the React code only uses relative URLs such as `/api/tasks`

## Prerequisites

- [03 · Dockerize the backend](03-backend-docker.md)

## Key idea: two different web servers

In **development** (`npm run dev`), Vite runs a dev server on port 5173. `vite.config.js` forwards `/api` to `http://localhost:3000`:

```js
server: {
  proxy: {
    '/api': 'http://localhost:3000',
  },
},
```

In **Docker**, there is no Vite. You build the app once into plain HTML, CSS and JS files, and **nginx** (a fast web server) serves them. nginx also takes over Vite's job of forwarding `/api` to the backend.

Either way, the React code just calls `fetch('/api/tasks')`, a **relative URL**. The browser sends it to whatever server served the page, and that server forwards it. That's why the same code works in both places without changes.

## Steps

### Step 1: Write frontend/Dockerfile (multi-stage)

Create `frontend/Dockerfile`:

```dockerfile
# Stage 1: build the React app
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install
COPY . .
RUN npm run build

# Stage 2: serve it with nginx
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
```

**Stage 1 (`build`)** has Node and all the build tools:

1. `FROM node:20-alpine AS build` starts from Node 20 and names this stage `build`.
2. `WORKDIR /app` does the work in `/app`.
3. `COPY package*.json ./` copies the package files first, so the install layer is cached.
4. `RUN npm install` installs **all** dependencies, including dev ones such as Vite, because you need them to build.
5. `COPY . .` copies the source code.
6. `RUN npm run build` creates the production files in `/app/dist`.

**Stage 2** is the image you actually run:

7. `FROM nginx:alpine` starts a **fresh** image with only nginx. Everything from stage 1 is left behind.
8. `COPY nginx.conf /etc/nginx/conf.d/default.conf` replaces nginx's default site with ours.
9. `COPY --from=build /app/dist /usr/share/nginx/html` takes **only** the built files from stage 1.
10. `EXPOSE 80` documents that nginx listens on port 80. The nginx image already has a `CMD` that starts nginx.

**Why multi-stage?** The final image doesn't include Node.js, `node_modules` or the source code. That makes it much smaller and leaves less to attack.

### Step 2: Write frontend/.dockerignore

Create `frontend/.dockerignore`:

```
node_modules
dist
npm-debug.log
```

This keeps your local `node_modules` and `dist` out of the build.

It matters more here than in the backend. Vite's build tools contain compiled programs. The ones installed on your computer were built for regular Linux (or macOS), not for Alpine. If `COPY . .` copied them over the ones `npm install` just put in the image, `npm run build` could fail.

### Step 3: Write frontend/nginx.conf

Create `frontend/nginx.conf`:

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  index index.html;

  location / {
    try_files $uri /index.html;
  }

  location /api/ {
    resolver 127.0.0.11 valid=10s;
    set $backend_upstream http://backend:3000;
    proxy_pass $backend_upstream;
  }
}
```

Line by line:

- `listen 80;` means nginx accepts HTTP on port 80 inside the container.
- `root /usr/share/nginx/html;` is where the built React files are, because the Dockerfile copied them there.
- `index index.html;` is the file to serve for `/`.
- `location / { try_files $uri /index.html; }` serves the requested file if it exists (for example `/assets/index-abc.js`). Otherwise it sends `index.html`, so React can handle routes such as `/some/page` instead of nginx returning 404.
- `location /api/ { ... }` handles every request that starts with `/api/`:
  - `resolver 127.0.0.11 valid=10s;` uses Docker's built-in DNS server, which is always at `127.0.0.11`, to look up names, and re-checks them every 10 seconds.
  - `set $backend_upstream http://backend:3000;` stores the backend address in a variable. Using a variable makes nginx look the name up **at request time**, not just once at startup.
  - `proxy_pass $backend_upstream;` forwards the request, with its full path, to port 3000 on the container named `backend`.

**Why the resolver line?** Without it, nginx looks up `backend` once when it starts and keeps that IP address forever. If the backend container restarts and gets a new IP address, nginx keeps sending traffic to the old one. You'd get `502 Bad Gateway`, or even your API calls hitting MySQL by accident.

**Where does the name `backend` come from?** It's the service name in `docker-compose.yml`. Docker Compose gives each service a hostname equal to its name ([part 5](05-compose-and-mysql.md)).

### Step 4: Follow a request from start to finish

When you click **Add** in the browser:

```
Browser                 nginx (frontend container, port 80)       Express (backend container, port 3000)
   │  POST /api/tasks          │                                          │
   │ ─────────────────────────▶│  matches "location /api/"                │
   │                           │ ────────────────────────────────────────▶│  INSERT INTO tasks ...
   │                           │◀──────────────────────────────────────── │  201 {"id":4,...}
   │◀───────────────────────── │                                          │
```

On your computer, you reach nginx through `http://localhost:8080`. Docker forwards host port **8080** to the container's port **80**.

### Step 5: Build the image

```bash
docker build -t taskapp-frontend ./frontend
```

This runs both stages and keeps only the nginx stage as `taskapp-frontend`.

### Step 6: Run frontend and backend together by hand

nginx needs a container called `backend` on the same network:

```bash
docker network create taskapp-test
docker run -d --rm --name backend  --network taskapp-test taskapp-backend
docker run -d --rm --name frontend --network taskapp-test -p 8080:80 taskapp-frontend
```

What these commands do:

1. The first command creates a private network.
2. The second starts the backend on it, with the name `backend`.
3. The third starts nginx on the same network and publishes it on port 8080.

Containers on the same user-created network can find each other **by name**.

### Step 7: Test, then clean up

```bash
curl -s http://localhost:8080/ | grep '<title>'     # <title>Task App</title>
curl http://localhost:8080/api/version              # reaches Express through nginx
docker stop frontend backend
docker network rm taskapp-test
```

The first two commands check that the page loads and that `/api` reaches the backend. The last two clean up.

Compose will do all of this wiring for you in the next part.

## Checkpoint

- `docker images` shows `taskapp-frontend`, and it's much smaller than a Node image.
- `http://localhost:8080` shows the task page in the browser.
- `http://localhost:8080/api/version` returns JSON, which proves nginx forwards `/api` to the backend.
- `http://localhost:8080/any/route` still returns the page (200), not a 404.

## Common errors

- [The page loads, but /api returns 502 Bad Gateway](10-troubleshooting.md#nginx-502)
- [Port is already allocated](10-troubleshooting.md#port-already-allocated)

## Recap

- A multi-stage build uses Node to **build** and nginx to **serve**. Only the built files reach the final image.
- `try_files $uri /index.html` lets React handle its own routes.
- `location /api/` forwards API calls to `http://backend:3000`. `resolver 127.0.0.11` keeps that working after restarts.
- Relative URLs (`/api/tasks`) work in both Vite dev mode and Docker, because both forward `/api`.

Next: [05 · Docker Compose and MySQL](05-compose-and-mysql.md)

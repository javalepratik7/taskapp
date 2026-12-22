# Docker study notes (taskapp)

Notes on the Docker parts of **taskapp**: a React frontend (served by nginx), an Express backend and MySQL 8, run together with Docker Compose. Everything here is something this project actually uses.

Images on Docker Hub: `pratikjavale712/taskapp-backend` and `pratikjavale712/taskapp-frontend`.

## 1. What Docker solves

"It works on my machine" happens because every computer has different versions of Node, MySQL and system libraries. Docker packs an app **together with everything it needs** (operating system files, runtime, dependencies, code) into one package. That package runs the same way on your laptop and on GitHub's build machines. You install Docker once, and you no longer install Node or MySQL by hand.

## 2. Core concepts

| Concept | Simple analogy | In taskapp |
|---|---|---|
| **Image** | A blueprint, or a *class* in programming | `pratikjavale712/taskapp-backend` |
| **Container** | A house built from the blueprint, or an *object* made from the class | `taskapp-backend-1`, running the API |
| **Layer** | One floor of the house; floors stack on each other | Each line of `backend/Dockerfile` |
| **Registry** | An app store for images | Docker Hub |
| **Repository** | One app's page in the store, listing all its versions | `pratikjavale712/taskapp-frontend` |
| **Compose project** | A folder that groups related containers | `taskapp` |

**Image vs container.** An image is read-only and never runs by itself. `docker run` creates a **container**: a running copy with its own files, network and processes. One image can start many containers.

**Layers.** Each Dockerfile instruction adds a **layer**, a saved snapshot of what that step changed. An image is a stack of layers. Layers are **not** separate images; they're the pieces one image is built from. Docker reuses (*caches*) unchanged layers, which makes rebuilds fast.

**Registry, repository and naming.** A **registry** stores images online; Docker Hub is the default. A **repository** holds every version of one image. The full name format is `user/name:tag`, for example `pratikjavale712/taskapp-backend:latest`. If you leave the tag out, Docker uses `latest`.

**Compose project name.** Compose names the project after the folder holding `docker-compose.yml`, in lowercase, which turns `Taskapp/` into `taskapp`. The name is a prefix for everything Compose creates, which groups them:

- Containers: `taskapp-db-1`, `taskapp-backend-1`, `taskapp-frontend-1`
- Network: `taskapp_default`
- Volume: `taskapp_db-data`
- Built images: `taskapp-backend`, `taskapp-frontend`

## 3. Dockerfile basics

A **Dockerfile** is a recipe: a list of instructions that build an image.

### backend/Dockerfile

```dockerfile
FROM node:20-alpine          # base image: Node 20 on Alpine (a tiny Linux)
WORKDIR /app                 # following commands run in /app (created if missing)
COPY package*.json ./        # copy ONLY package.json + package-lock.json first
RUN npm install --omit=dev   # build-time command; --omit=dev skips dev-only packages
COPY . .                     # now copy the rest of the code
EXPOSE 3000                  # documents the port; it does NOT publish it
CMD ["node", "server.js"]    # runs every time a container starts
```

`RUN` happens once, **at build time**, and is saved as a layer. `CMD` happens **each time a container starts**. Publishing a port is done with `-p` or `ports:`, not `EXPOSE`.

### frontend/Dockerfile (multi-stage)

```dockerfile
# Stage 1: build the React app
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm install                  # all deps, including Vite (needed to build)
COPY . .
RUN npm run build                # creates /app/dist (plain HTML, CSS and JS)

# Stage 2: serve it with nginx
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
```

A **multi-stage build** has more than one `FROM`. Each `FROM` starts a fresh stage, and **only the last stage becomes the image**. Stage 1 has Node, `node_modules` and the source code, all needed only to *build*. Stage 2 starts clean from `nginx:alpine` and copies just `dist/` with `COPY --from=build`.

So the final image contains **only nginx and the built files**. It's much smaller and leaves less to attack.

### .dockerignore

`backend/.dockerignore` contains `node_modules` and `npm-debug.log`. `frontend/.dockerignore` contains those plus `dist`.

The **build context** is the folder you build from (`./backend`); its files are sent to the builder, and `.dockerignore` leaves some out. `node_modules` is excluded because:

1. It's huge, so the build would upload it for nothing.
2. The Dockerfile installs fresh packages inside the image anyway.
3. Your local packages were built for *your* computer, not Alpine. `COPY . .` would copy them over the Alpine ones and could break the build.

### Why instruction order matters (cache)

Docker rebuilds from the **first layer whose inputs changed**, and every layer after it is rebuilt too.

| You changed… | Package files copied first (our way) | If `COPY . .` came first |
|---|---|---|
| `server.js` only | `npm install` is **cached**, so the rebuild takes seconds | `npm install` runs again |
| `package.json` | `npm install` runs (correct) | `npm install` runs |

**Rule:** put the things that change least at the top and the things that change most (your code) at the bottom.

## 4. Docker commands I used

| Command | What it does | Example |
|---|---|---|
| `docker build` | Builds an image from a Dockerfile (`-t` names it) | `docker build -t taskapp-backend ./backend` |
| `docker run` | Creates and starts a container | `docker run -d --rm -p 3000:3000 --name api taskapp-backend` |
| `docker ps` | Lists **running** containers | `docker ps` |
| `docker ps -a` | Lists **all** containers, including stopped ones | `docker ps -a` |
| `docker images` | Lists images on this machine | `docker images` |
| `docker logs` | Shows a container's output (`-f` keeps following) | `docker logs -f api` |
| `docker exec` | Runs a command inside a running container | `docker exec -it api sh` |
| `docker stop` | Stops a container gracefully | `docker stop api` |
| `docker rm` | Deletes a stopped container | `docker rm api` |
| `docker login` | Signs in to Docker Hub (paste a token, not your password) | `docker login -u pratikjavale712` |
| `docker pull` | Downloads an image | `docker pull pratikjavale712/taskapp-backend:latest` |
| `docker push` | Uploads an image | `docker push pratikjavale712/taskapp-backend:latest` |
| `docker system df` | Shows disk space used by images, containers, volumes and build cache | `docker system df` |
| `docker image prune` | Deletes *dangling* images (old builds with no name) | `docker image prune` |

Flags for `docker run`:

- `-d` runs the container in the background (*detached*).
- `--rm` deletes it when it stops.
- `-p host:container` publishes a port.
- `--name` gives it a friendly name.

For `docker exec`, `-it` makes it interactive. Alpine images have `sh`, not `bash`.

## 5. Docker Compose (docker-compose.yml)

**Docker Compose** runs several containers together from one YAML file, with one command.

### Services, build vs image, ports

```yaml
services:
  db:
    image: mysql:8.0           # image: download a ready-made image
  backend:
    build: ./backend           # build: build from ./backend/Dockerfile
  frontend:
    build: ./frontend
    ports:
      - "8080:80"              # host port 8080 → container port 80
```

A **service** is one container definition. `image:` uses an existing image, and `build:` builds one from a Dockerfile.

`ports` uses the format `host:container`. Only `frontend` publishes a port. The backend (3000) and MySQL (3306) are reachable only inside Docker.

### Environment variables and .env

```yaml
  db:
    environment:
      MYSQL_USER: ${MYSQL_USER}
      MYSQL_PASSWORD: ${MYSQL_PASSWORD}      # plus MYSQL_ROOT_PASSWORD and MYSQL_DATABASE
  backend:
    environment:
      DB_HOST: db
      DB_USER: ${MYSQL_USER}
      DB_PASSWORD: ${MYSQL_PASSWORD}
      DB_NAME: ${MYSQL_DATABASE}
```

Compose reads the `.env` file next to `docker-compose.yml`:

```
MYSQL_ROOT_PASSWORD=<your-password>
MYSQL_DATABASE=taskapp
MYSQL_USER=taskapp
MYSQL_PASSWORD=<your-password>
```

**Interpolation** means each `${MYSQL_PASSWORD}` in the YAML is replaced with the `.env` value *before* the containers start. That's how MySQL and the backend share the same password without it ever appearing in the YAML.

`.env` holds real secrets, so it's in `.gitignore` and **never committed**. `.env.example`, with fake values, is committed instead.

### Named volume db-data

```yaml
  db:
    volumes:
      - db-data:/var/lib/mysql
volumes:
  db-data:
```

A container's own files are lost when the container is removed. A **named volume** is storage managed by Docker that lives *outside* the container. MySQL writes to `/var/lib/mysql`, which is the volume, so your tasks survive restarts and rebuilds.

| Command | Containers | Volume `db-data` (your data) |
|---|---|---|
| `docker compose down` | removed | **kept** |
| `docker compose down -v` | removed | **deleted**: all data is lost |

### The init.sql mount

```yaml
      - ./db/init.sql:/docker-entrypoint-initdb.d/init.sql
```

This **bind mount** puts your local file inside the container. The MySQL image runs the files in `/docker-entrypoint-initdb.d/` **only when its data folder is empty**, meaning the first start. After that, `init.sql` is skipped, and so is creating `MYSQL_USER` and its password. To run them again, you need an empty volume (`down -v`).

### Healthcheck and depends_on

```yaml
  db:
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-u", "root", "-p${MYSQL_ROOT_PASSWORD}"]
      interval: 5s
      retries: 10
  backend:
    depends_on:
      db:
        condition: service_healthy
```

A **healthcheck** is a command Docker runs regularly to ask "are you really ready?". When it succeeds, `db` is marked `healthy`.

`condition: service_healthy` makes the backend wait for that, not just for the container to start, because MySQL needs several seconds before it accepts connections. `127.0.0.1` is used instead of `localhost` because, during first-time setup, MySQL briefly answers on `localhost` before `init.sql` has finished.

### Networking by service name

Compose puts all services on one private network, `taskapp_default`. On it, **each service name is a hostname**:

- The backend reaches MySQL with `DB_HOST: db`.
- nginx forwards to `proxy_pass http://backend:3000`.

You never need container IP addresses.

### Compose commands

| Command | What it does |
|---|---|
| `docker compose up` | Creates and starts all services (`-d` runs them in the background) |
| `docker compose up --build` | Rebuilds the images first; use it after changing code |
| `docker compose ps` | Shows the services, their status and health |
| `docker compose logs -f backend` | Follows one service's logs |
| `docker compose exec db mysql -u taskapp -p taskapp` | Opens a MySQL prompt inside `db` |
| `docker compose images` | Lists the images the services use |
| `docker compose config` | Prints the final YAML with `.env` values filled in (**it shows passwords**) |
| `docker compose down` | Stops and removes the containers and network, and keeps volumes |

## 6. Container networking with nginx

The browser only ever talks to **one** address: `http://localhost:8080`.

```
Browser ──▶ localhost:8080 ──▶ frontend container (nginx, port 80)
                                 ├── /         → React files in /usr/share/nginx/html
                                 └── /api/...  → http://backend:3000 ──▶ backend ──▶ db:3306
```

From `frontend/nginx.conf`:

```nginx
location / {
  try_files $uri /index.html;                  # serve the file, or let React handle the route
}
location /api/ {
  resolver 127.0.0.11 valid=10s;               # Docker's built-in DNS server
  set $backend_upstream http://backend:3000;
  proxy_pass $backend_upstream;                # forward /api/... to the backend container
}
```

The React code uses **relative** URLs such as `fetch('/api/tasks')`, so requests go back to nginx, which forwards them. That's why the backend publishes no port, and there are no CORS problems (CORS is the browser's rule against calling a different address).

`resolver` plus the variable makes nginx look up `backend` again at request time. Without it, nginx keeps the backend's **old** IP address after a restart and returns `502 Bad Gateway`.

## 7. Docker Hub

### Access tokens

An **access token** is a password just for tools such as the terminal or GitHub Actions. You can limit what it may do and delete it any time. To create one, go to **Account settings → Personal access tokens → Generate new token**, and copy it immediately, because it's shown only once.

| Permission | Pull | Push | Use for |
|---|---|---|---|
| Read-only | ✅ | ❌ | Machines that only download images |
| **Read & Write** | ✅ | ✅ | **Pushing** images, from your laptop or GitHub Actions |

Pushing *writes* to the repository, so the token needs **Read & Write**. A read-only token can still log in, which makes the error confusing (see section 10).

### Repository names and tags

The repositories are `pratikjavale712/taskapp-backend` and `pratikjavale712/taskapp-frontend`. A **tag** names one version:

| Tag | Meaning | Pushed by this project? |
|---|---|---|
| `latest` | The newest build from `main`; it moves with every push | ✅ yes |
| commit SHA, e.g. `3f2a1b9…` (40 characters) | The exact Git commit; it never changes | ✅ yes |
| branch name, e.g. `main`, `dev` | The newest build of that branch | ❌ not yet (see 8.5) |
| version, e.g. `1.1.0` from the Git tag `v1.1.0` | A named release | ❌ not yet (see 8.5) |

### Reading the tags list

Open `https://hub.docker.com/r/pratikjavale712/taskapp-backend/tags` and choose **Sort by → Newest**. The top entry is your most recent push, with its push time, size and *digest* (a unique fingerprint of the image). `latest` and the SHA tag from the same CI run have the **same digest**, because they're two names for one image.

## 8. CI/CD with GitHub Actions (Docker parts)

**CI/CD** means GitHub builds and ships your code automatically on every push. The workflow is `.github/workflows/docker-publish.yml`.

### 8.1 Trigger

```yaml
on:
  push:
    branches: [main]
```

The workflow runs on every push to `main`.

### 8.2 Matrix

```yaml
    strategy:
      matrix:
        service: [backend, frontend]
```

A **matrix** runs the same job once per value, at the same time. `${{ matrix.service }}` is `backend` in one run and `frontend` in the other.

### 8.3 Login with secrets

```yaml
      - uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}
```

**Secrets** are encrypted values stored under **Settings → Secrets and variables → Actions**. GitHub hides them in logs (shown as `***`), so the token never appears in the YAML.

### 8.4 Build and push

```yaml
      - uses: docker/build-push-action@v6
        with:
          context: ./${{ matrix.service }}
          push: true
          tags: |
            pratikjavale712/taskapp-${{ matrix.service }}:latest
            pratikjavale712/taskapp-${{ matrix.service }}:${{ github.sha }}
```

This builds `./backend` or `./frontend` and pushes it with two tags, `latest` and the commit SHA. An earlier step, `docker/setup-buildx-action`, sets up **Buildx**, Docker's modern builder, which this action uses.

### 8.5 Branch and version tags with metadata-action (not in this repo yet)

The current workflow runs only on `main` and pushes `latest` plus the SHA. The planned upgrade also runs on `dev` and on version tags, and lets `docker/metadata-action` work out the tag names. `build-push-action` then pushes them all:

The trigger becomes `branches: [main, dev]` plus `tags: ['v*.*.*']`, and two steps change:

```yaml
      - id: meta
        uses: docker/metadata-action@v5
        with:
          images: pratikjavale712/taskapp-${{ matrix.service }}
          flavor: latest=false
          tags: |
            type=ref,event=branch                               # main / dev
            type=semver,pattern={{version}}                     # v1.1.0 → 1.1.0
            type=sha                                            # sha-3f2a1b9
            type=raw,value=latest,enable={{is_default_branch}}  # latest, only on main
      - uses: docker/build-push-action@v6
        with:
          context: ./${{ matrix.service }}
          push: true
          tags: ${{ steps.meta.outputs.tags }}
```

The full walkthrough is in [08-cicd-github-actions.md](08-cicd-github-actions.md).

### 8.6 Reading a failed run and re-running

1. Open the **Actions** tab and click the run with the red ❌, then the failed job, e.g. `build-and-push (backend)`.
2. Expand the step with the ❌ and read the **last red lines** first; they usually name the real problem.
3. Fix the cause. Updating a secret doesn't need a new commit.
4. Click **Re-run jobs → Re-run failed jobs**. Only the failed matrix job runs again.

## 9. Quick reference

| Group | Command | Purpose |
|---|---|---|
| **Images** | `docker build -t <name> <folder>` | Build an image |
| | `docker images` | List images |
| | `docker image prune` / `docker system df` | Clean up / show disk usage |
| **Containers** | `docker run -d --rm -p 3000:3000 <image>` | Start a container |
| | `docker ps` / `docker ps -a` | List running / all containers |
| | `docker logs -f <name>` | Follow logs |
| | `docker exec -it <name> sh` | Open a shell inside |
| | `docker stop <name>` / `docker rm <name>` | Stop / delete |
| **Compose** | `docker compose up -d --build` | Build and start everything |
| | `docker compose ps` / `logs -f <service>` | Status / follow logs |
| | `docker compose exec <service> <cmd>` | Run a command in a service |
| | `docker compose images` / `config` | Images used / final config (contains secrets) |
| | `docker compose down` / `down -v` | Stop / stop and **delete data** |
| **Registry** | `docker login -u pratikjavale712` | Sign in with a token |
| | `docker push pratikjavale712/<repo>:<tag>` | Upload |
| | `docker pull pratikjavale712/<repo>:<tag>` | Download |

## 10. Common problems I hit and how I fixed them

**MySQL "Access denied" after changing .env**

- **Symptom:** `ERROR 1045 (28000): Access denied for user 'taskapp'@'localhost'`
- **Cause:** MySQL creates its users from `.env` **only when the volume is first created**. Editing `.env` later doesn't change the passwords stored in `db-data`.
- **Fix:** run `docker compose down -v`, then `docker compose up --build`. ⚠️ `-v` **deletes all the data**. MySQL then starts empty, creates the users with the new values and runs `init.sql` again.

**Logging in with the wrong user name**

- **Cause:** the user name is whatever `MYSQL_USER` is in `.env`. It was `taskapp`, not `taskuser`.
- **Fix:** check with `grep MYSQL .env` (this prints the passwords too, so be careful), then run `docker compose exec db mysql -u taskapp -p taskapp`.

**Unterminated SQL statement at the mysql prompt**

- **Symptom:** the prompt changes to `->`, then the next statement gives `ERROR 1064`.
- **Cause:** a statement without `;` isn't finished, so MySQL waits and joins it with what you type next.
- **Fix:** type `\c` and press Enter to clear the buffer, then retype the statement ending with `;`, e.g. `SELECT * FROM tasks;`.

**Docker Hub push fails: "access token has insufficient scopes"**

- **Symptom:** in GitHub Actions, the login step passes ✅ but the push fails with `401 Unauthorized: access token has insufficient scopes`.
- **Cause:** `DOCKERHUB_TOKEN` was a **Read-only** token. That's enough to log in, but not to push.
- **Fix:** create a new token with **Read & Write**, update the `DOCKERHUB_TOKEN` secret, click **Re-run failed jobs**, and delete the old token.

More errors and fixes are in [10-troubleshooting.md](10-troubleshooting.md).

## 11. Self-check questions

<details><summary>1. What's the difference between an image and a container?</summary>
An image is a read-only blueprint. A container is a running instance of it. One image can run many containers.
</details>

<details><summary>2. Why copy package*.json before the rest of the code?</summary>
So the <code>npm install</code> layer stays cached. Changing only the code then skips reinstalling the dependencies.
</details>

<details><summary>3. Why is the frontend image so much smaller than a Node image?</summary>
It's a multi-stage build. Only the last stage (nginx plus <code>dist/</code>) becomes the image; Node and <code>node_modules</code> stay behind.
</details>

<details><summary>4. What does "8080:80" mean in ports?</summary>
Port 8080 on your computer is forwarded to port 80 in the container (<code>host:container</code>).
</details>

<details><summary>5. You changed MYSQL_PASSWORD in .env and get "Access denied". Why, and what's the fix?</summary>
The user was created with the old password when the volume was new. Run <code>docker compose down -v</code> (which deletes the data), then <code>up --build</code>.
</details>

<details><summary>6. How does the backend find MySQL without an IP address?</summary>
Compose's network turns service names into hostnames, so <code>DB_HOST: db</code> is enough.
</details>

<details><summary>7. Why doesn't the browser need to reach port 3000?</summary>
nginx on port 8080 forwards <code>/api/</code> to <code>http://backend:3000</code> inside Docker's network.
</details>

<details><summary>8. CI logs in to Docker Hub fine, but the push fails. Most likely cause?</summary>
A Read-only token. Make a Read &amp; Write token, update <code>DOCKERHUB_TOKEN</code>, and re-run the failed jobs.
</details>

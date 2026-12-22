# 02 · Docker basics

## Goal

Understand what images and containers are, and practise the handful of Docker commands you will use every day.

## What you'll learn

- The difference between an **image** and a **container**
- What image **layers** are and why the order of a Dockerfile matters
- What each instruction in a Dockerfile does
- The core commands: `build`, `run`, `ps`, `logs`, `exec`, `stop`, `rm`, `images`

## Prerequisites

- [01 · Project setup](01-project-setup.md)
- Docker is installed and this command works:
  ```bash
  docker run hello-world
  ```

## Key ideas (read this first)

**Image.** An image is a read-only package that holds everything a program needs to run: the operating system files, Node.js, your code and its dependencies. It works like a recipe or a template. Example: `node:20-alpine`.

**Container.** A container is a running copy of an image. You can start many containers from one image, and each one gets its own private filesystem, network and processes. If an image is like a class in programming, a container is like an object made from it.

**Layers.** An image is built in steps, and each Dockerfile instruction adds one **layer** on top of the previous one. Docker **caches** layers. When you rebuild, it reuses every layer up to the first one whose inputs changed, and rebuilds from there.

That's why Dockerfiles copy `package.json` and run `npm install` **before** copying the source code. When you only edit `server.js`, the slow install layer comes from the cache.

**Registry.** A registry is an online store for images. Docker Hub is the default one, and you'll use it in [part 7](07-docker-hub.md).

## Steps

### Step 1: Learn the Dockerfile instructions

A Dockerfile is a text file with one instruction per line. These are the ones taskapp uses:

| Instruction | What it does |
|---|---|
| `FROM node:20-alpine` | Starts from an existing image. *Alpine* is a very small Linux distribution. |
| `WORKDIR /app` | Sets the folder inside the image where the next commands run. It's created if it doesn't exist. |
| `COPY src dest` | Copies files from your computer into the image. |
| `RUN npm install` | Runs a command **while building** the image. The result is saved as a layer. |
| `EXPOSE 3000` | Notes which port the app listens on. It's documentation only and doesn't publish the port. |
| `CMD ["node", "server.js"]` | The command that runs **when a container starts**. |

`RUN` happens once, at build time. `CMD` happens every time a container starts.

### Step 2: Build an image

From the project root, run:

```bash
docker build -t taskapp-backend ./backend
```

This reads `backend/Dockerfile` and builds an image named (tagged) `taskapp-backend`. Here's what each part means:

- `-t` gives the image a name.
- `./backend` is the **build context**: the folder whose files `COPY` can use.

### Step 3: List your images

```bash
docker images
```

This shows every image on your machine, with its name, tag, ID and size.

### Step 4: Run a container

```bash
docker run -d --name api-test -p 3000:3000 taskapp-backend
```

This starts a container from the image. Here's what each option means:

- `-d` (detached) runs it in the background.
- `--name api-test` gives it a friendly name.
- `-p 3000:3000` publishes the port as `HOST:CONTAINER`. Port 3000 on your computer is forwarded to port 3000 inside the container.

### Step 5: See running containers

```bash
docker ps
```

This lists the running containers. Add `-a` to also see stopped ones:

```bash
docker ps -a
```

### Step 6: Read a container's logs

```bash
docker logs api-test
```

This shows everything the app printed to the console. Add `-f` to keep following new lines, and press Ctrl+C to stop:

```bash
docker logs -f api-test
```

### Step 7: Run a command inside a container

```bash
docker exec -it api-test sh
```

This opens a shell **inside** the running container. Here's what each part means:

- `-it` makes it interactive, so you can type.
- `sh` is the shell. Alpine images don't include `bash`.

Try `ls` and `cat package.json`, then type `exit` to leave. Exiting doesn't stop the container.

### Step 8: Stop the container

```bash
docker stop api-test
```

This stops the app gracefully. The container still exists (see `docker ps -a`), so you can start it again with `docker start api-test`.

### Step 9: Remove the container

```bash
docker rm api-test
```

This deletes the stopped container. The image is kept, so you can run new containers from it any time.

### Step 10: Remove an image (optional)

```bash
docker rmi taskapp-backend
```

This deletes the image. You can't remove an image while a container (even a stopped one) still uses it.

> **Tip:** `docker run --rm ...` removes the container automatically when it stops, so you don't have to clean up with `docker rm`.

## Checkpoint

Run this whole cycle without errors:

```bash
docker build -t taskapp-backend ./backend
docker run -d --rm --name api-test -p 3000:3000 taskapp-backend
docker ps                                   # api-test is listed
curl http://localhost:3000/api/version      # {"version":"dev","environment":"development"}
docker logs api-test                        # "API listening on http://localhost:3000"
docker stop api-test                        # --rm removes it automatically
```

`/api/version` works even without a database, which makes it a good first test.

## Common errors

- [Permission denied while trying to connect to the Docker daemon socket](10-troubleshooting.md#docker-permission-denied)
- [Port is already allocated](10-troubleshooting.md#port-already-allocated)

## Recap

- An **image** is a read-only template. A **container** is a running copy of it.
- Each Dockerfile instruction adds a cached **layer**. Put the things that change least at the top.
- `build` makes images, `run` starts containers, and `ps`, `logs` and `exec` let you look inside them.
- `stop` pauses a container, `rm` deletes it, and `images` / `rmi` manage images.
- `-p HOST:CONTAINER` is how the outside world reaches a container.

Next: [03 · Dockerize the backend](03-backend-docker.md)

# 13 · Build targets

## Goal

Split `backend/Dockerfile` into three named **stages**, then use `--target` to choose which one becomes the image. The image that runs the API then contains only what it needs, and development tools (devDependencies such as `nodemon`) stay out of it.

Prerequisites: [03 · Dockerize the backend](03-backend-docker.md) and [04 · Dockerize the frontend](04-frontend-docker.md), where you first met a multi-stage build.

## What a build stage is (analogy)

Think of a **restaurant kitchen**.

- The **prep station** washes and chops the vegetables.
- The **plating station** takes only the chopped vegetables and puts the dish on a plate for the customer. The peelings, knives and chopping boards stay behind.
- The **test kitchen** has everything, including experimental gadgets, for the chefs to try things out. It never serves customers.

Each station is a **stage**: it starts with an empty, clean bench (`FROM`), has a name (`AS`), and can take finished items from another station (`COPY --from`). The **target** is the order ticket that says which station's result goes out of the kitchen.

In Dockerfile terms:

| Word | Meaning |
|---|---|
| `FROM node:20-alpine` | Start a new stage from this base image, with a clean slate. Nothing from earlier stages comes along by itself. |
| `AS runtime` | Give the stage a name, so other stages and `--target` can refer to it. |
| `COPY --from=deps /app/node_modules ./node_modules` | Copy files **out of another stage** (here `deps`), instead of from your computer. |
| `--target runtime` | Build up to the stage called `runtime`, and make **it** the final image. |

## What --target does, and what happens without it

```bash
docker build --target runtime -t taskapp-backend:runtime ./backend
```

`--target runtime` tells Docker to stop at the `runtime` stage and use it as the image. Docker also skips any stage the target doesn't need. `runtime` only needs `deps`, so the `tools` stage isn't built at all.

In `docker-compose.yml`, the same thing is written like this:

```yaml
  backend:
    build:
      context: ./backend     # folder that holds the Dockerfile and code
      target: runtime        # build only up to the "runtime" stage
```

**Without `--target`, Docker builds the LAST stage in the file.** In this Dockerfile the last stage is `tools`. So a plain `docker build ./backend` gives you the tools image, with devDependencies included and `CMD ["node", "--version"]`. It prints a version number and exits; it doesn't start the API.

That's why every place that builds the backend must say `target: runtime`. That means `docker-compose.yml`, and also the GitHub Actions workflow:

```yaml
          target: ${{ matrix.service == 'backend' && 'runtime' || '' }}
```

This picks `runtime` for the backend. For the frontend it's empty, which means "no target", so the frontend keeps building its last stage, the nginx one. Without this line, CI would push the tools image to Docker Hub as `pratikjavale712/taskapp-backend`.

## The three stages and why each exists

```
           package*.json
                │
   ┌────────────▼────────────┐
   │ deps                    │  npm ci --omit=dev → production node_modules
   └────────────┬────────────┘
                │ COPY --from=deps /app/node_modules
   ┌────────────▼────────────┐
   │ runtime                 │  node_modules + app code → CMD node server.js
   └─────────────────────────┘

   ┌─────────────────────────┐
   │ tools                   │  npm ci (with devDependencies) + app code
   └─────────────────────────┘  → CMD node --version (placeholder)
```

| Stage | What it does | Why it exists |
|---|---|---|
| **deps** | Copies `package*.json` and runs `npm ci --omit=dev` | Installs **only** `dependencies` (express, mysql2). It's a separate stage so its result can be copied cleanly, and its layer stays cached until `package*.json` changes. |
| **runtime** | Starts fresh, copies `node_modules` from `deps`, copies the code, `EXPOSE 3000`, `CMD ["node", "server.js"]` | This is the image that **runs the API**, in Compose and on Docker Hub. It has no devDependencies and no npm download cache, so it's smaller and has fewer packages that could have security holes. |
| **tools** | Runs a full `npm ci` (with devDependencies), copies the code, `CMD ["node", "--version"]` | A place for **development tasks** later, such as running `nodemon` or tests. The CMD is just a placeholder for now. It's never deployed. |

**Why `npm ci` instead of `npm install`?** `npm ci` installs exactly the versions in `package-lock.json`, and it fails if that file doesn't match `package.json`. Every build gets the same packages.

Remember to commit `package-lock.json` whenever you change dependencies.

**Why `nodemon`?** It's added to `devDependencies` only, as a marker. Wherever you find `node_modules/nodemon`, devDependencies were installed. It's in `tools`, and it should never be in `runtime`.

## How to check the difference

Run these from the project root.

**1. Build each target as its own image:**

```bash
docker build --target runtime -t taskapp-backend:runtime ./backend
docker build --target tools   -t taskapp-backend:tools   ./backend
```

`-t name:tag` gives each result its own tag, so you can compare them.

**2. Is nodemon (a devDependency) inside?**

```bash
docker run --rm taskapp-backend:runtime sh -c 'ls node_modules | grep -x nodemon || echo "no nodemon"'
docker run --rm taskapp-backend:tools   sh -c 'ls node_modules | grep -x nodemon || echo "no nodemon"'
```

`runtime` prints `no nodemon`, and `tools` prints `nodemon`.

**3. How many packages are installed in each?**

```bash
docker run --rm taskapp-backend:runtime sh -c 'ls node_modules | wc -l'   # 76
docker run --rm taskapp-backend:tools   sh -c 'ls node_modules | wc -l'   # 102
```

The 26 extra packages are nodemon and the packages it depends on.

**4. What command does each image run?**

```bash
docker inspect taskapp-backend:runtime --format '{{json .Config.Cmd}}'   # ["node","server.js"]
docker inspect taskapp-backend:tools   --format '{{json .Config.Cmd}}'   # ["node","--version"]
```

**5. Compare the sizes:**

```bash
docker images taskapp-backend
```

When this was written, `runtime` was **205 MB** and `tools` was **216 MB**. The old single-stage image was 211 MB, because it still carried npm's download cache.

**6. Prove that "no target = last stage":**

```bash
docker build -t taskapp-backend:no-target ./backend
docker inspect taskapp-backend:no-target --format '{{json .Config.Cmd}}'   # ["node","--version"] → it's tools!
docker rmi taskapp-backend:no-target
```

**7. Check what Compose actually runs:**

```bash
docker compose up -d --build
docker compose exec backend sh -c 'ls node_modules | grep -x nodemon || echo "no nodemon"'   # no nodemon
curl http://localhost:8080/api/health                                                        # {"status":"ok"}
```

**Bonus: security.** `npm audit` reports two moderate issues in `minimatch`, a package that only nodemon uses. Check that it isn't in the runtime image:

```bash
docker run --rm taskapp-backend:runtime sh -c 'ls node_modules | grep -x minimatch || echo "not in runtime"'
```

It prints `not in runtime`. Keeping dev tools out of the runtime image also keeps their security problems out.

**Clean up the test images when you're done:**

```bash
docker rmi taskapp-backend:runtime taskapp-backend:tools
```

## Recap

- Each `FROM` starts a new, clean **stage**. `AS name` labels it, and `COPY --from=name` takes only chosen files from it.
- `--target <stage>` (or `target:` in Compose) picks which stage becomes the image. Stages it doesn't need are skipped.
- **Without a target, Docker builds the last stage.** Here that's `tools`, so Compose **and** CI must say `target: runtime`.
- `deps` installs production packages, `runtime` runs the API without devDependencies, and `tools` keeps dev packages such as nodemon for development tasks.
- Check with `ls node_modules`, `docker inspect … .Config.Cmd` and `docker images`: `runtime` has no nodemon, fewer packages and a smaller size.

Back to the [index](README.md)

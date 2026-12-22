# 08 · CI/CD with GitHub Actions

## Goal

Make GitHub build both images and push them to Docker Hub automatically, with useful tags, every time you push code or a version tag.

## What you'll learn

- What CI/CD and a GitHub Actions **workflow** are
- How **triggers** (`on:`) decide when a workflow runs
- How a **matrix** runs the same job for `backend` and `frontend`
- How to log in to Docker Hub safely with **GitHub secrets**
- How `docker/metadata-action` creates **branch, semver, sha and latest** tags

## Prerequisites

- [07 · Docker Hub](07-docker-hub.md)
- A Docker Hub access token with **Read & Write** permission

## Key ideas

- **CI (Continuous Integration)** automatically builds (and tests) your code on every push.
- **CD (Continuous Delivery/Deployment)** automatically ships the result. Here, that means pushing images, and in [part 9](09-deploy-ec2.md) deploying them.
- A **workflow** is a YAML file in `.github/workflows/`. GitHub runs it on a fresh virtual machine called a **runner**.
- A workflow has **jobs**, and a job has **steps**. A step either runs a command or uses a ready-made **action**, such as `actions/checkout@v4`.

## Steps

### Step 1: Add the secrets to GitHub

In the GitHub repo, go to **Settings → Secrets and variables → Actions → New repository secret**, and add:

| Name | Value |
|---|---|
| `DOCKERHUB_USERNAME` | `pratikjavale712` |
| `DOCKERHUB_TOKEN` | your Docker Hub token with **Read & Write** permission |

Secrets are encrypted, and GitHub hides them in logs (shown as `***`). You can't read a secret back after saving it, only replace it.

### Step 2: Start with the first version of the workflow

This is the workflow taskapp started with, in `.github/workflows/docker-publish.yml`:

```yaml
name: Build and Push Docker Images

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        service: [backend, frontend]

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Build and push ${{ matrix.service }}
        uses: docker/build-push-action@v6
        with:
          context: ./${{ matrix.service }}
          push: true
          tags: |
            pratikjavale712/taskapp-${{ matrix.service }}:latest
            pratikjavale712/taskapp-${{ matrix.service }}:${{ github.sha }}
```

Line by line:

- `on: push: branches: [main]` is the **trigger**: the workflow runs on every push to `main`.
- `permissions: contents: read` means the job's GitHub token can only **read** the repo. Give it the least power it needs.
- `runs-on: ubuntu-latest` runs the job on a fresh Ubuntu machine provided by GitHub.
- `strategy: matrix: service: [backend, frontend]` runs the job **twice, at the same time**: once with `matrix.service = backend` and once with `frontend`.
- `actions/checkout@v4` downloads your repository onto the runner.
- `docker/setup-buildx-action@v3` sets up **Buildx**, Docker's modern builder.
- `docker/login-action@v3` logs in to Docker Hub with the two secrets.
- `docker/build-push-action@v6` builds `./backend` or `./frontend` and pushes the image:
  - `context: ./${{ matrix.service }}` is the folder to build.
  - `tags:` lists the names to push. `${{ github.sha }}` is the full 40-character commit ID.

### Step 3: Upgrade to automatic tags with metadata-action

The first version always pushes `latest` plus a long commit ID. For releases you'll want better tags:

| You push… | Images get these tags |
|---|---|
| a commit to `main` | `main`, `latest`, `sha-3f2a1b9` |
| a commit to `dev` | `dev`, `sha-3f2a1b9` |
| the tag `v1.2.3` | `1.2.3`, `1.2`, `sha-3f2a1b9` |

`docker/metadata-action` works these tags out for you. Replace the whole file with:

```yaml
name: Build and Push Docker Images

on:
  push:
    branches: [main, dev]
    tags: ['v*.*.*']

permissions:
  contents: read

jobs:
  build-and-push:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        service: [backend, frontend]

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Set up Docker Buildx
        uses: docker/setup-buildx-action@v3

      - name: Log in to Docker Hub
        uses: docker/login-action@v3
        with:
          username: ${{ secrets.DOCKERHUB_USERNAME }}
          password: ${{ secrets.DOCKERHUB_TOKEN }}

      - name: Work out image tags
        id: meta
        uses: docker/metadata-action@v5
        with:
          images: pratikjavale712/taskapp-${{ matrix.service }}
          flavor: |
            latest=false
          tags: |
            type=ref,event=branch
            type=semver,pattern={{version}}
            type=semver,pattern={{major}}.{{minor}}
            type=sha
            type=raw,value=latest,enable={{is_default_branch}}

      - name: Build and push ${{ matrix.service }}
        uses: docker/build-push-action@v6
        with:
          context: ./${{ matrix.service }}
          push: true
          tags: ${{ steps.meta.outputs.tags }}
          labels: ${{ steps.meta.outputs.labels }}
```

What changed:

- **Triggers:**
  - `branches: [main, dev]` builds both branches.
  - `tags: ['v*.*.*']` also runs the workflow when you push a version tag such as `v1.2.3`.
- **`id: meta`** names the step, so later steps can read its results as `steps.meta.outputs...`.
- **`images:`** is the repository to tag. It changes with the matrix.
- **`flavor: latest=false`** turns off the action's own automatic `latest` rule, so the last tag rule below is the only thing that decides `latest`.
- **The tag rules**, one per line:

| Rule | What it creates |
|---|---|
| `type=ref,event=branch` | the branch name: `main` or `dev` |
| `type=semver,pattern={{version}}` | `1.2.3` from the git tag `v1.2.3` (the `v` is removed) |
| `type=semver,pattern={{major}}.{{minor}}` | `1.2`, which always points to the newest `1.2.x` |
| `type=sha` | `sha-` plus the first 7 characters of the commit, e.g. `sha-3f2a1b9` |
| `type=raw,value=latest,enable={{is_default_branch}}` | `latest`, **only** for pushes to `main` |

- **`tags: ${{ steps.meta.outputs.tags }}`** uses the list the meta step produced.
- **`labels:`** adds information to the image, such as the source repo and commit.

**Which tag should I deploy?**

- `latest` is convenient but changes all the time.
- `sha-xxxxxxx` and `1.2.3` never change, so you always know exactly what's running, and you can roll back by deploying an older one.

### Step 4: Commit and push the workflow

```bash
git add .github/workflows/docker-publish.yml
git commit -m "Tag images with branch, semver, sha and latest"
git push
```

This saves the workflow. Pushing it to `main` (or `dev`) also triggers its first run.

### Step 5: Watch it run

On GitHub, open the **Actions** tab and click the newest run. You'll see two jobs: `build-and-push (backend)` and `build-and-push (frontend)`. Click one to see each step's log.

### Step 6: Try a release tag

```bash
git switch main && git pull
git tag v1.0.0
git push origin v1.0.0
```

This starts a run that pushes images tagged `1.0.0` and `1.0`.

### Step 7: Re-run a failed run

If a run fails, for example because of a wrong token, fix the cause first. Then open the run and click **Re-run jobs → Re-run failed jobs**. There's no need to push a new commit.

## Checkpoint

- The latest run in the **Actions** tab has a green tick ✅ on both jobs.
- `https://hub.docker.com/r/pratikjavale712/taskapp-backend/tags` shows `main`, `latest` and a `sha-...` tag, plus `1.0.0` and `1.0` after Step 6.
- A push to `dev` adds a `dev` tag but doesn't change `latest`.

## Common errors

- [401 Unauthorized: access token has insufficient scopes](10-troubleshooting.md#ci-insufficient-scopes)
- [Login passes, but the push still fails](10-troubleshooting.md#ci-login-ok-push-fails)

## Recap

- A workflow in `.github/workflows/` runs on GitHub's machines when its `on:` triggers match.
- The `matrix` builds `backend` and `frontend` in parallel with one job definition.
- Credentials live in **GitHub secrets**, never in the YAML.
- `metadata-action` creates the tags `main`/`dev`, `1.2.3`/`1.2`, `sha-xxxxxxx`, and `latest` for `main` only.
- Deploy a fixed tag (`sha-…` or `1.2.3`) when you need to know exactly what is running.

Next: [09 · Deploy to AWS EC2](09-deploy-ec2.md)

# 06 · Git and GitHub

## Goal

Use a simple everyday Git workflow: commit and push, work on a `dev` branch, merge to `main`, and mark releases with tags. And never commit `.env`.

## What you'll learn

- The daily loop: `git status`, `git add`, `git commit`, `git push`
- Why there are two branches, `main` and `dev`, and how changes move between them
- What a **tag** is (for example `v1.0.0`) and how to push one
- Why `.env` must never be committed, and what to do if it happens

## Prerequisites

- [05 · Docker Compose and MySQL](05-compose-and-mysql.md)
- The repo is already on GitHub ([part 1](01-project-setup.md))

## Steps

### Step 1: The everyday loop

```bash
git status                       # what changed?
git add backend/server.js        # stage a specific file (or: git add . for everything)
git commit -m "Add PATCH and DELETE routes"
git push
```

What each command does:

- `status` shows what changed.
- `add` chooses what goes into the next snapshot.
- `commit` saves the snapshot locally.
- `push` uploads it to GitHub.

Write commit messages that say **what** changed, in a few words.

### Step 2: Look at the history

```bash
git log --oneline -10
```

This shows your last 10 commits, one per line, newest first.

### Step 3: Understand the two branches

A **branch** is a separate line of work. taskapp uses two:

| Branch | Purpose | What CI does with it ([part 8](08-cicd-github-actions.md)) |
|---|---|---|
| `main` | Stable code. What runs on the server. | Builds images tagged `main` and `latest`, then deploys |
| `dev` | Work in progress, for trying things out | Builds images tagged `dev` only, with no deploy |

### Step 4: Create the dev branch

```bash
git switch -c dev
git push -u origin dev
```

The first command creates `dev` from where you are and switches to it. The second publishes it to GitHub and links the two (`-u`), so later a plain `git push` works.

### Step 5: Work on dev

```bash
git switch dev
# ...edit files...
git add .
git commit -m "Add dark mode"
git push
```

This makes changes on `dev` without touching `main`.

### Step 6: Merge dev into main

When `dev` is working, bring its changes into `main`. Either use the **GitHub way** (recommended), which lets you review the changes first:

1. On GitHub, click **Pull requests → New pull request**.
2. Set **base: `main`** and **compare: `dev`**.
3. Click **Create pull request**, then **Merge pull request**.

Or the **command-line way**:

```bash
git switch main
git pull                # get the latest main from GitHub
git merge dev
git push
```

Then switch back so you don't accidentally work on `main`:

```bash
git switch dev
```

### Step 7: Tag a release

A **tag** is a permanent name for one exact commit, such as `v1.0.0`. Branches move forward with every commit, but tags never move.

```bash
git switch main
git pull
git tag v1.0.0
git push origin v1.0.0
```

This marks the current `main` commit as version 1.0.0 and uploads the tag. Tags aren't pushed by a normal `git push`, so you push each one by name.

Use **semantic versioning**, `vMAJOR.MINOR.PATCH`:

- **PATCH** (`v1.0.1`): bug fixes only.
- **MINOR** (`v1.1.0`): new features that don't break anything.
- **MAJOR** (`v2.0.0`): changes that break how things used to work.

To see your tags:

```bash
git tag
```

In [part 8](08-cicd-github-actions.md), pushing a `v*.*.*` tag will build images tagged `1.0.0` and `1.0`.

### Step 8: Why .env must never be committed

`.env` contains your database passwords. Once it's pushed:

- Everyone who can see the repo can read the passwords. A public repo is scanned by bots within minutes.
- **Deleting the file later doesn't help.** The passwords stay in the Git history, and anyone can check out the old commit.

So `.env` is in `.gitignore` (see [part 1](01-project-setup.md#step-5-create-gitignore)), and `.env.example`, with fake values, is committed instead.

### Step 9: Double-check before pushing

```bash
git check-ignore -v .env
```

This should print the `.gitignore` line that ignores `.env`, for example `.gitignore:3:.env  .env`. If it prints nothing, `.env` is **not** ignored. Fix `.gitignore` before you commit.

## Checkpoint

- `git branch -a` shows `main`, `dev`, `remotes/origin/main` and `remotes/origin/dev`.
- `git tag` lists `v1.0.0`, and the tag is visible on GitHub under **Tags**.
- `git ls-files | grep '^\.env$'` prints nothing.

## Common errors

- [I committed my .env file by mistake](10-troubleshooting.md#env-committed)
- [Password authentication was removed on git push](10-troubleshooting.md#git-push-auth)

## Recap

- Daily loop: `status` → `add` → `commit` → `push`.
- Work on `dev`, merge to `main` with a pull request, and keep `main` stable.
- Tags such as `v1.0.0` name a release forever. Push them with `git push origin <tag>`.
- `.env` never goes into Git. If it does, untrack it **and change the passwords**.

Next: [07 · Docker Hub](07-docker-hub.md)

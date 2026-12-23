# taskapp: learning Docker, CI/CD and AWS step by step

These guides take one small app, **taskapp**, all the way from a folder on your laptop to a server on AWS. Each guide follows the same order the project was built in.

taskapp has three parts:

| Part | Folder | Technology | Port |
|---|---|---|---|
| Frontend | `frontend/` | React + Vite, served by nginx | **8080** (on your computer) → 80 (in the container) |
| Backend | `backend/` | Node.js + Express + mysql2 | **3000** (inside Docker only) |
| Database | `db/` | MySQL 8 | **3306** (inside Docker only) |

Images on Docker Hub: `pratikjavale712/taskapp-backend` and `pratikjavale712/taskapp-frontend`.

## Table of contents

| # | Guide | You will… |
|---|---|---|
| 01 | [Project setup](01-project-setup.md) | Create the folders, `.gitignore` and the GitHub repo, and make the first commit |
| 02 | [Docker basics](02-docker-basics.md) | Learn images, containers and layers, and the core commands |
| 03 | [Dockerize the backend](03-backend-docker.md) | Write the backend Dockerfile and run the API alone |
| 04 | [Dockerize the frontend](04-frontend-docker.md) | Write a multi-stage build and configure nginx to forward `/api` |
| 05 | [Docker Compose and MySQL](05-compose-and-mysql.md) | Run all three services with one command |
| 06 | [Git and GitHub](06-git-and-github.md) | Use the `main` and `dev` branches and release tags, and keep `.env` safe |
| 07 | [Docker Hub](07-docker-hub.md) | Create access tokens, and push and pull images |
| 08 | [CI/CD with GitHub Actions](08-cicd-github-actions.md) | Build and push images automatically, with smart tags |
| 09 | [Deploy to AWS EC2](09-deploy-ec2.md) | Run the app on a server, and deploy on every push |
| 10 | [Troubleshooting](10-troubleshooting.md) | Fix real errors: symptom, cause and fix |
| 11 | [Next steps](11-next-steps.md) | Learn about HTTPS, backups, migrations, rollbacks and scanning |
| 12 | [Resource limits](12-resource-limits.md) | Cap each service's memory and CPU, and understand exit code 137 |
| 13 | [Build targets](13-build-targets.md) | Split the backend into deps / runtime / tools stages and pick one with `--target` |

## Progress checklist

Tick each box (change `[ ]` to `[x]`) when you reach that guide's **Checkpoint**.

- [ ] [01 · Project setup](01-project-setup.md): repo is on GitHub, `.env` is not
- [ ] [02 · Docker basics](02-docker-basics.md): build → run → logs → stop cycle works
- [ ] [03 · Dockerize the backend](03-backend-docker.md): `curl localhost:3000/api/version` answers
- [ ] [04 · Dockerize the frontend](04-frontend-docker.md): `localhost:8080/api/version` answers through nginx
- [ ] [05 · Docker Compose and MySQL](05-compose-and-mysql.md): `/api/health` returns `ok`, and tasks are kept after a restart
- [ ] [06 · Git and GitHub](06-git-and-github.md): `dev` branch and `v1.0.0` tag are on GitHub
- [ ] [07 · Docker Hub](07-docker-hub.md): both images are on Docker Hub
- [ ] [08 · CI/CD with GitHub Actions](08-cicd-github-actions.md): green run, images have `main`, `latest` and `sha-…` tags
- [ ] [09 · Deploy to AWS EC2](09-deploy-ec2.md): app is live at `http://<EC2_PUBLIC_IP>:8080`, and deploys automatically
- [ ] [10 · Troubleshooting](10-troubleshooting.md): read through once, so you recognise the errors
- [ ] [11 · Next steps](11-next-steps.md): pick one topic and try it
- [ ] [12 · Resource limits](12-resource-limits.md): `docker stats` shows a real LIMIT for every service
- [ ] [13 · Build targets](13-build-targets.md): `runtime` has no nodemon, `tools` does

## How each guide is laid out

Every guide uses the same sections, so you always know where to look:

1. **Goal**: what you'll have at the end
2. **What you'll learn**
3. **Prerequisites**: usually the previous guide
4. **Steps**: numbered, each with the exact command or file and a short explanation
5. **Checkpoint**: how to prove it worked
6. **Common errors**: links to the matching fix in [troubleshooting](10-troubleshooting.md)
7. **Recap**: the 3 to 5 things to remember

## A note on passwords

The guides never contain real passwords. Wherever you see a placeholder such as `<your-db-password>` or `<your-root-password>`, use your own value. Keep real values only in your `.env` file (never committed) and in GitHub secrets.

## Quick start (if you've done it all before)

```bash
cp .env.example .env          # then edit the passwords
docker compose up -d --build
open http://localhost:8080    # or just visit it in your browser
```

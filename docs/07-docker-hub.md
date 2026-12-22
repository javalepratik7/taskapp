# 07 · Docker Hub

## Goal

Store the taskapp images on Docker Hub, so any machine (GitHub Actions, your EC2 server) can download them without building them.

## What you'll learn

- What Docker Hub, a **repository** and an image **tag** are
- How to create an **access token** with the right permissions
- How to log in with `docker login`
- How to tag, push and pull `pratikjavale712/taskapp-backend` and `pratikjavale712/taskapp-frontend`

## Prerequisites

- [06 · Git and GitHub](06-git-and-github.md)
- The images build locally ([part 5](05-compose-and-mysql.md))

## Key ideas

- **Docker Hub** is an online store for images (a *registry*).
- A **repository** holds all the versions of one image, for example `pratikjavale712/taskapp-backend`. The part before the `/` is your username.
- A **tag** names one version inside a repository, for example `latest`, `1.0.0` or `sha-3f2a1b9`. The full image name is `repository:tag`. If you leave the tag out, Docker uses `latest`.

## Steps

### Step 1: Create a Docker Hub account

Sign up at `https://hub.docker.com`. This project uses the username **`pratikjavale712`**.

### Step 2: Create the two repositories

1. Click **Create repository**.
2. Set **Name** to `taskapp-backend`, choose **Public** (anyone can pull) or **Private** (only you), and click **Create**.
3. Repeat for `taskapp-frontend`.

> If you skip this step, Docker Hub creates a **public** repository automatically the first time you push. Creating them yourself lets you choose private.

### Step 3: Create an access token

An **access token** is a password just for tools. You can limit what it's allowed to do, and delete it at any time without changing your real password.

1. Click your avatar, then **Account settings → Personal access tokens → Generate new token**.
2. Give it a description such as `taskapp-laptop`, and choose its **Access permissions**:

| Permission | Can pull | Can push | Use it for |
|---|---|---|---|
| Read-only | ✅ | ❌ | A server that only **downloads** images (EC2) |
| **Read & Write** | ✅ | ✅ | Your laptop and **GitHub Actions**, which **upload** images |
| Read, Write & Delete | ✅ | ✅ | Rarely needed. It can delete images too. |

3. Click **Generate** and **copy the token now**. Docker Hub won't show it again.

Make one token per place: one for your laptop, one for GitHub Actions, one for the server. Then you can delete one without breaking the others.

### Step 4: Log in from the terminal

```bash
docker login -u pratikjavale712
```

When asked for a **Password**, paste the **token**, not your account password. Docker saves the login in `~/.docker/config.json`.

### Step 5: Tag your local images with the Docker Hub name

Compose built your images as `taskapp-backend` and `taskapp-frontend`. Give them their Docker Hub names:

```bash
docker tag taskapp-backend  pratikjavale712/taskapp-backend:latest
docker tag taskapp-frontend pratikjavale712/taskapp-frontend:latest
```

`docker tag` adds a second name to the same image. Nothing is copied.

You can also add a version tag:

```bash
docker tag taskapp-backend pratikjavale712/taskapp-backend:1.0.0
```

### Step 6: Push the images

```bash
docker push pratikjavale712/taskapp-backend:latest
docker push pratikjavale712/taskapp-frontend:latest
```

This uploads the images. Layers that Docker Hub already has, such as the `node:20-alpine` base, are skipped.

### Step 7: Pull an image

To prove it works, delete the local copy and download it again:

```bash
docker rmi pratikjavale712/taskapp-backend:latest
docker pull pratikjavale712/taskapp-backend:latest
```

This is exactly what your EC2 server will do in [part 9](09-deploy-ec2.md).

### Step 8: Log out (on shared machines)

```bash
docker logout
```

This removes the saved login from this machine.

## Checkpoint

- `https://hub.docker.com/r/pratikjavale712/taskapp-backend/tags` lists the `latest` tag.
- The same page for `taskapp-frontend` lists `latest`.
- `docker pull pratikjavale712/taskapp-backend:latest` works.

## Common errors

- [401 Unauthorized: access token has insufficient scopes](10-troubleshooting.md#ci-insufficient-scopes): you're using a Read-only token to push.
- [manifest unknown / pull access denied](10-troubleshooting.md#image-not-found)

## Recap

- A Docker Hub repository is named `username/image`, for example `pratikjavale712/taskapp-backend`. Tags name its versions.
- Log in with an **access token**, not your password. Use **Read & Write** to push and **Read-only** to only pull.
- `docker tag` gives an image its Docker Hub name, `docker push` uploads it and `docker pull` downloads it.
- In the next part, GitHub Actions does this tagging and pushing for you on every push.

Next: [08 · CI/CD with GitHub Actions](08-cicd-github-actions.md)

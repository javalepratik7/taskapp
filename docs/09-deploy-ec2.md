# 09 · Deploy to AWS EC2

## Goal

Run taskapp on an Ubuntu server in AWS, using the images from Docker Hub. Then make GitHub Actions deploy every push to `main` automatically.

## What you'll learn

- How to launch an Ubuntu **EC2 instance** and connect with SSH
- What a **security group** is and which ports to open
- How to install Docker on Ubuntu
- How `docker-compose.prod.yml` uses `image:` instead of `build:`
- How to add an **SSH deploy job** to the workflow

## Prerequisites

- [08 · CI/CD with GitHub Actions](08-cicd-github-actions.md)
- An AWS account. EC2 can cost money, so check the free tier and stop or terminate the instance when you're done.

> ⚠️ **The images must exist on Docker Hub before the server can pull them.** The server never builds anything. It only downloads `pratikjavale712/taskapp-backend` and `pratikjavale712/taskapp-frontend`. Before you deploy, check that the latest GitHub Actions run is green and that the tag you want is listed at `https://hub.docker.com/r/pratikjavale712/taskapp-backend/tags`. If it isn't, `docker compose pull` fails with `manifest unknown`.

## Steps

### Step 1: Launch an Ubuntu instance

In the AWS console, go to **EC2 → Instances → Launch instances** and set:

| Setting | Value |
|---|---|
| Name | `taskapp-server` |
| AMI (operating system) | **Ubuntu Server 24.04 LTS** |
| Instance type | `t2.micro` or `t3.micro` (free-tier eligible), or `t3.small` for more memory |
| Key pair | **Create new key pair** → name `taskapp-key`, type RSA, format `.pem` → download it |
| Storage | 8 GB or more |

Keep the downloaded `taskapp-key.pem` safe. It's the only way to log in, and AWS can't give you another copy.

### Step 2: Create the security group

A **security group** is a firewall around the instance. It lists which traffic is allowed in. In **Network settings → Edit**, add these inbound rules:

| Type | Port | Source | Why |
|---|---|---|---|
| SSH | 22 | **My IP** | So you can log in from your computer |
| Custom TCP | **8080** | `0.0.0.0/0` (anywhere) | So anyone can open the app |

Do **not** open 3000 (backend) or 3306 (MySQL). Those stay inside Docker's private network.

> **SSH and GitHub Actions:** the automatic deploy in Step 10 connects over SSH from GitHub's servers, whose IP addresses change all the time. "My IP" will block them. Beginner options:
>
> - Allow port 22 from `0.0.0.0/0`. This is acceptable **only** because Ubuntu on EC2 accepts keys, not passwords. Keep your key secret.
> - Or skip the automatic deploy and deploy by hand (Steps 7 and 8).
>
> Safer, more advanced options are covered in [part 11](11-next-steps.md).

Click **Launch instance**. When it's running, copy its **Public IPv4 address**. This guide calls it `<EC2_PUBLIC_IP>`.

### Step 3: Connect with SSH

On your computer:

```bash
chmod 400 ~/Downloads/taskapp-key.pem
ssh -i ~/Downloads/taskapp-key.pem ubuntu@<EC2_PUBLIC_IP>
```

The first command makes the key readable only by you, which `ssh` requires. The second logs in as the default user, `ubuntu`. Type `yes` the first time.

### Step 4: Install Docker on the server

On the server:

```bash
sudo apt-get update
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh
```

This uses Docker's official install script, which installs Docker Engine **and** the Compose plugin.

```bash
sudo usermod -aG docker ubuntu
exit
```

This lets the `ubuntu` user run `docker` without `sudo`. Log out and SSH in again for it to take effect.

```bash
docker --version
docker compose version
```

Both should print a version.

### Step 5: Create the project folder on the server

```bash
mkdir -p ~/taskapp/db
```

The server only needs **three files**: the production compose file, `init.sql` and `.env`. No source code.

### Step 6: Write docker-compose.prod.yml

On your computer, create `docker-compose.prod.yml` in the project root:

```yaml
# Production: pulls ready-made images from Docker Hub instead of building them.
services:
  db:
    image: mysql:8.0
    restart: unless-stopped
    environment:
      MYSQL_ROOT_PASSWORD: ${MYSQL_ROOT_PASSWORD}
      MYSQL_DATABASE: ${MYSQL_DATABASE}
      MYSQL_USER: ${MYSQL_USER}
      MYSQL_PASSWORD: ${MYSQL_PASSWORD}
    volumes:
      - db-data:/var/lib/mysql
      - ./db/init.sql:/docker-entrypoint-initdb.d/init.sql
    healthcheck:
      test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", "-u", "root", "-p${MYSQL_ROOT_PASSWORD}"]
      interval: 5s
      timeout: 3s
      retries: 10

  backend:
    image: pratikjavale712/taskapp-backend:${IMAGE_TAG:-latest}
    restart: unless-stopped
    environment:
      DB_HOST: db
      DB_USER: ${MYSQL_USER}
      DB_PASSWORD: ${MYSQL_PASSWORD}
      DB_NAME: ${MYSQL_DATABASE}
      DB_ALLOW_PUBLIC_KEY_RETRIEVAL: "true"
      NODE_ENV: production
      APP_VERSION: ${IMAGE_TAG:-latest}
    depends_on:
      db:
        condition: service_healthy

  frontend:
    image: pratikjavale712/taskapp-frontend:${IMAGE_TAG:-latest}
    restart: unless-stopped
    ports:
      - "8080:80"
    depends_on:
      - backend

volumes:
  db-data:
```

How it differs from `docker-compose.yml`:

- **`image:` instead of `build:`.** The server downloads the images CI built, so it doesn't need the source code or Node.js.
- **`${IMAGE_TAG:-latest}`** uses the value of `IMAGE_TAG` if it's set, and `latest` if it isn't. That lets you deploy an exact version, such as `sha-3f2a1b9` or `1.0.0`.
- **`restart: unless-stopped`** restarts containers automatically if they crash or the server reboots.
- **`NODE_ENV: production`** and **`APP_VERSION`** make the footer show which build is running, for example `Version: sha-3f2a1b9 (production)`.

Commit it:

```bash
git add docker-compose.prod.yml
git commit -m "Add production compose file"
git push
```

### Step 7: Copy the files to the server

From the project root on your computer:

```bash
scp -i ~/Downloads/taskapp-key.pem docker-compose.prod.yml ubuntu@<EC2_PUBLIC_IP>:~/taskapp/
scp -i ~/Downloads/taskapp-key.pem db/init.sql             ubuntu@<EC2_PUBLIC_IP>:~/taskapp/db/
```

`scp` copies files over SSH.

Now create `.env` **on the server**, with new, strong passwords that are different from your laptop's:

```bash
ssh -i ~/Downloads/taskapp-key.pem ubuntu@<EC2_PUBLIC_IP>
nano ~/taskapp/.env
```

Put this in the file:

```
MYSQL_ROOT_PASSWORD=<your-root-password>
MYSQL_DATABASE=taskapp
MYSQL_USER=taskapp
MYSQL_PASSWORD=<your-db-password>
IMAGE_TAG=latest
```

Save with Ctrl+O and Enter, then exit with Ctrl+X. Then make the file readable only by you:

```bash
chmod 600 ~/taskapp/.env
```

### Step 8: Deploy by hand (first time)

On the server:

```bash
cd ~/taskapp
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
```

What these do:

- `-f` chooses the production file.
- `pull` downloads the images from Docker Hub.
- `up -d` starts everything in the background.
- `ps` shows the status. Wait until `db` is `(healthy)`.

If the repositories are **private**, run `docker login -u pratikjavale712` on the server first, with a **Read-only** token.

### Step 9: Open the app

In your browser, go to `http://<EC2_PUBLIC_IP>:8080`. You should see the task list, with `Version: latest (production)` in the footer.

### Step 10: Deploy automatically with an SSH job

Add three more secrets in GitHub (**Settings → Secrets and variables → Actions**):

| Name | Value |
|---|---|
| `EC2_HOST` | `<EC2_PUBLIC_IP>` |
| `EC2_USER` | `ubuntu` |
| `EC2_SSH_KEY` | the **entire** contents of `taskapp-key.pem`, including the `-----BEGIN` and `-----END` lines |

Then add this job at the end of `.github/workflows/docker-publish.yml`. It goes under `jobs:`, at the same indentation as `build-and-push:`:

```yaml
  deploy:
    needs: build-and-push
    if: github.ref == 'refs/heads/main'
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to EC2 over SSH
        uses: appleboy/ssh-action@v1
        with:
          host: ${{ secrets.EC2_HOST }}
          username: ${{ secrets.EC2_USER }}
          key: ${{ secrets.EC2_SSH_KEY }}
          script: |
            set -e
            cd ~/taskapp
            TAG=sha-$(echo "${{ github.sha }}" | cut -c1-7)
            sed -i '/^IMAGE_TAG=/d' .env
            echo "IMAGE_TAG=$TAG" >> .env
            docker compose -f docker-compose.prod.yml pull
            docker compose -f docker-compose.prod.yml up -d
            docker image prune -f
```

Line by line:

- `needs: build-and-push` waits until **both** images have been pushed. This is the rule from the top of this page: the images must exist before the server pulls them.
- `if: github.ref == 'refs/heads/main'` deploys only from `main`, not from `dev` or tags.
- `appleboy/ssh-action@v1` logs in to the server with the key and runs the `script`.
- `set -e` stops at the first failing command.
- `TAG=sha-...` builds the same short tag `metadata-action` created, for example `sha-3f2a1b9`.
- The `sed` and `echo` lines replace `IMAGE_TAG` in the server's `.env`, so the version stays the same even if you run `up` by hand later.
- `pull` and `up -d` download the new images and recreate only the containers that changed. The database keeps running, and its data is kept.
- `docker image prune -f` deletes old unused images so the disk doesn't fill up.

Commit and push to `main`:

```bash
git add .github/workflows/docker-publish.yml
git commit -m "Deploy to EC2 after pushing images"
git push
```

### Step 11: Roll back to an older version (if needed)

On the server, set `IMAGE_TAG` in `.env` to an older tag, for example `sha-1a2b3c4` or `1.0.0`. Then run:

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

## Checkpoint

- `http://<EC2_PUBLIC_IP>:8080` shows the app, and you can add, tick and delete tasks.
- After a push to `main`, the Actions run shows three green jobs: two builds and `deploy`.
- The footer then shows `Version: sha-xxxxxxx (production)`, matching the commit you pushed.
- `docker compose -f docker-compose.prod.yml ps` on the server shows all three services `Up`.

## Common errors

- [SSH to EC2 times out](10-troubleshooting.md#ssh-timeout)
- [Permission denied … Docker daemon socket](10-troubleshooting.md#docker-permission-denied)
- [manifest unknown / pull access denied](10-troubleshooting.md#image-not-found)
- [Containers keep restarting (exit code 137)](10-troubleshooting.md#out-of-memory)
- [ERROR 1045 Access denied](10-troubleshooting.md#mysql-access-denied), if you change `.env` passwords after the first start

## Recap

- The server only needs Docker, `docker-compose.prod.yml`, `db/init.sql` and `.env`. It never builds.
- **The images must be on Docker Hub first**, which is why `deploy` has `needs: build-and-push`.
- Open only ports 22 (SSH) and 8080 (app) in the security group. Keep 3000 and 3306 closed.
- `IMAGE_TAG` chooses which version runs, so rolling back means changing one line.
- The SSH deploy job runs `pull` and `up -d` on the server after every push to `main`.

Next: [10 · Troubleshooting](10-troubleshooting.md)

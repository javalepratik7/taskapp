# 10 · Troubleshooting

## Goal

Fix the errors you are most likely to hit while building, running and deploying taskapp. Each entry tells you what you see, why it happens and how to fix it.

## What you'll learn

- How to read an error and find its real cause
- Where MySQL users and passwords really come from in Docker
- Why some Docker Hub tokens can log in but not push
- What to check first when a container or deploy fails

## Prerequisites

None. Come here from any other part when something breaks. Part 9 was [09 · Deploy to AWS EC2](09-deploy-ec2.md).

## Steps

Before you start on a specific error, these four commands answer most questions:

1. See which containers are running and whether they are healthy:
   ```bash
   docker compose ps
   ```
2. Read the logs of one service (`-f` keeps following new lines; press Ctrl+C to stop):
   ```bash
   docker compose logs -f backend
   ```
3. Look at the variable *names* in your `.env`, without printing the passwords:
   ```bash
   cut -d= -f1 .env
   ```
4. Test the API through nginx, the same way the browser does:
   ```bash
   curl http://localhost:8080/api/health
   ```

The sections below are grouped by area: MySQL, CI/CD, Docker and nginx, and finally Git and the server.

---

## MySQL

<a id="mysql-access-denied"></a>
### 1. "ERROR 1045 (28000): Access denied" when logging into MySQL

**Symptom**

You run:

```bash
docker compose exec db mysql -u taskapp -p
```

You type the password from `.env`, and MySQL answers:

```
ERROR 1045 (28000): Access denied for user 'taskapp'@'localhost' (using password: YES)
```

The backend log may show the same error, and `/api/health` returns `Database not reachable`.

**Cause**

The MySQL image reads `MYSQL_USER`, `MYSQL_PASSWORD` and `MYSQL_ROOT_PASSWORD` **only once**, the first time it starts with an empty data volume (`db-data`). It creates the users then, and saves them inside the volume.

After that, MySQL ignores those variables. If you change a password in `.env` later, the users in the database still have the **old** password. Your `.env` and the database no longer agree.

**Fix**

Delete the volume, so MySQL starts empty and creates the users again with the current `.env` values:

```bash
docker compose down -v
docker compose up --build
```

- `down` stops and removes the containers.
- `-v` also removes the volumes, including `db-data`.
- `up --build` rebuilds the images and starts everything. MySQL creates the users with the new passwords and runs `db/init.sql` again.

> ⚠️ **`docker compose down -v` deletes all the data in the database.** Every task you added is gone. That is fine while learning. On a real server, back up first:
>
> ```bash
> docker compose exec db mysqldump -u root -p taskapp > backup.sql
> ```

**Option without losing data:** if you still know the *old* root password, log in as root and change the user's password to match `.env`:

```sql
ALTER USER 'taskapp'@'%' IDENTIFIED BY '<your-db-password>';
```

---

<a id="mysql-wrong-user"></a>
### 2. Logging in with the wrong username

**Symptom**

You try a name such as `root`, `admin` or `pratik` with the app password, and you get `ERROR 1045 Access denied`.

**Cause**

The app's MySQL user is not a name you choose when you log in. It was created from `MYSQL_USER` in `.env` the first time the database started. The password that goes with it is `MYSQL_PASSWORD`. The `root` user uses a different password, `MYSQL_ROOT_PASSWORD`.

**Fix**

Check which names your `.env` uses:

```bash
grep MYSQL .env
```

> This prints the passwords too. Don't run it while sharing your screen.

Then log in with the value of `MYSQL_USER` and, when asked, type the value of `MYSQL_PASSWORD`:

```bash
docker compose exec db mysql -u <your-mysql-user> -p taskapp
```

If you changed `MYSQL_USER` after the first start, the new user does not exist yet. See [section 1](#mysql-access-denied).

---

<a id="mysql-stuck-prompt"></a>
### 3. The mysql> prompt gets stuck, then "ERROR 1064"

**Symptom**

You type a query, press Enter, and instead of a result the prompt changes to `->`:

```
mysql> SELECT * FROM tasks
    ->
```

You type another statement and get:

```
ERROR 1064 (42000): You have an error in your SQL syntax ...
```

**Cause**

MySQL only runs a statement when it sees a semicolon `;`. Without it, MySQL thinks you are still typing and keeps everything in a buffer, which is what the `->` prompt means. When you type the next statement, both are joined into one long, broken statement, which causes the syntax error.

**Fix**

Type `\c` and press Enter to clear the buffer. Then retype the statement and end it with a semicolon:

```
    -> \c
mysql> SELECT * FROM tasks;
```

---

<a id="mysql-password-warning"></a>
### 4. "Using a password on the command line interface can be insecure"

**Symptom**

```
mysql: [Warning] Using a password on the command line interface can be insecure.
```

**Cause**

You put the password right after `-p`, for example `-p<your-db-password>`. It's only a warning, and the command still works.

**Why it matters**

A password typed in a command is saved in your shell history (`~/.bash_history`). Other users on the same machine can also see it in the process list (`ps aux`) while the command runs.

**Fix**

Type `-p` on its own. MySQL then asks for the password and hides it as you type:

```bash
docker compose exec db mysql -u taskapp -p
```

The healthcheck in `docker-compose.yml` uses `-p${MYSQL_ROOT_PASSWORD}`. That is acceptable, because it runs inside the database container, but never do it with real passwords on a shared machine.

---

<a id="mysql-public-key-retrieval"></a>
### 5. Backend log: "caching_sha2_password ... needs the server's RSA public key"

**Symptom**

All the containers are running, but `/api/health` returns `Database not reachable`, and `docker compose logs backend` shows:

```
Server requested authentication using caching_sha2_password, which needs the server's RSA public key ...
set `allowPublicKeyRetrieval` to `true` to accept this risk.
```

**Cause**

MySQL 8 logs users in with a method called `caching_sha2_password`. Without an encrypted (TLS) connection, the client must first download the server's public key. The `mysql2` library refuses to do that by default, for safety.

**Fix**

This project lets you turn it on with an environment variable, and `docker-compose.yml` already sets it:

```yaml
DB_ALLOW_PUBLIC_KEY_RETRIEVAL: "true"
```

That is acceptable here because the database is only reachable on Docker's private network. If you remove this line, or run the backend against a database on another machine, you will see this error again. For a remote database, use TLS instead.

---

## CI/CD and Docker Hub

<a id="ci-insufficient-scopes"></a>
### 6. GitHub Actions: "401 Unauthorized: access token has insufficient scopes"

**Symptom**

The **Build and push** step in GitHub Actions fails with:

```
ERROR: failed to push pratikjavale712/taskapp-backend:latest:
401 Unauthorized: access token has insufficient scopes
```

**Cause**

The Docker Hub access token saved in the `DOCKERHUB_TOKEN` secret was created with **Read-only** permission. It can download images but not upload them.

**Fix**

1. On Docker Hub, go to **Account settings → Personal access tokens → Generate new token**.
2. Give it a description such as `github-actions-taskapp` and set **Access permissions** to **Read & Write**.
3. Copy the token now. Docker Hub shows it only once.
4. In GitHub, open the repo and go to **Settings → Secrets and variables → Actions**. Open `DOCKERHUB_TOKEN`, choose **Update**, paste the new token and save.
5. Go to **Actions**, open the failed run and click **Re-run jobs → Re-run failed jobs**.
6. Back on Docker Hub, delete the old read-only token so it can't be used.

---

<a id="ci-login-ok-push-fails"></a>
### 7. "Log in to Docker Hub" passes, but the push still fails

**Symptom**

In the workflow run, **Log in to Docker Hub** shows a green tick ✅, so the login seems fine. But **Build and push** fails with `401 Unauthorized` or `insufficient scopes`.

**Cause**

This has the same cause as [section 6](#ci-insufficient-scopes). Logging in only checks that the username and token are valid, and a **Read-only** token is valid. The missing permission only shows up when the workflow tries to *write* (push) an image.

**Fix**

Follow the steps in [section 6](#ci-insufficient-scopes): create a **Read & Write** token, update `DOCKERHUB_TOKEN`, then re-run the failed jobs.

Also check that the `DOCKERHUB_USERNAME` secret is exactly `pratikjavale712`. You can only push to repositories that start with your own username.

---

<a id="image-not-found"></a>
### 8. "manifest unknown" or "pull access denied" when pulling an image

**Symptom**

On the server or your laptop:

```
Error response from daemon: manifest for pratikjavale712/taskapp-backend:sha-abc1234 not found: manifest unknown
```

or

```
pull access denied for pratikjavale712/taskapp-backend, repository does not exist or may require 'docker login'
```

**Cause**

One of these:

- The image or tag has never been pushed. For example, the GitHub Actions run failed, or hasn't finished yet.
- The name has a typo.
- The repository on Docker Hub is **private** and this machine hasn't logged in.

**Fix**

1. Open the **Actions** tab in GitHub and check that the last run finished with a green tick ✅.
2. Open `https://hub.docker.com/r/pratikjavale712/taskapp-backend/tags` and check that the tag you are pulling exists.
3. For a private repository, log in on that machine with a **Read-only** token:
   ```bash
   docker login -u pratikjavale712
   ```

---

## Docker and nginx

<a id="docker-permission-denied"></a>
### 9. "permission denied while trying to connect to the Docker daemon socket"

**Symptom**

```
permission denied while trying to connect to the Docker daemon socket at unix:///var/run/docker.sock
```

**Cause**

Your Linux user isn't allowed to talk to Docker. This is common right after installing Docker on a new machine, such as an EC2 server.

**Fix**

Add your user to the `docker` group, then log out and back in:

```bash
sudo usermod -aG docker $USER
exit
```

Connect again (on EC2, with `ssh` again) and check:

```bash
docker ps
```

> Being in the `docker` group gives almost the same power as `sudo`. Only add users you trust.

---

<a id="port-already-allocated"></a>
### 10. "port is already allocated"

**Symptom**

```
Bind for 0.0.0.0:8080 failed: port is already allocated
```

**Cause**

Something else on your machine is already using that port. Often it's an older container you forgot to stop.

**Fix**

Find what is using the port:

```bash
docker ps                      # is another container publishing 8080?
sudo ss -ltnp | grep ':8080'   # or a program outside Docker?
```

Stop it (`docker stop <container-name>`), or use a different host port. For example, `"8081:80"` in `docker-compose.yml` makes the app available at `http://localhost:8081`.

---

<a id="nginx-502"></a>
### 11. The page loads, but /api returns "502 Bad Gateway"

**Symptom**

The React page appears, but no tasks load, and the API gives a 502 error:

```bash
curl http://localhost:8080/api/tasks
# <title>502 Bad Gateway</title>
```

**Cause**

nginx is working, but it can't reach the backend. Common reasons:

- The backend container crashed or is still starting.
- You ran the frontend container on its own, without a container called `backend` on the same network.
- nginx is still using the backend's old IP address after the backend restarted. This project's `nginx.conf` prevents that with `resolver 127.0.0.11` (see [part 4](04-frontend-docker.md)).

**Fix**

```bash
docker compose ps                # is backend "Up"?
docker compose logs backend      # did it crash? read the last lines
docker compose up -d             # start anything that is stopped
```

If you edited `nginx.conf` and removed the `resolver` line, put it back and rebuild:

```bash
docker compose up -d --build frontend
```

---

## Git and the server

<a id="git-push-auth"></a>
### 12. "Support for password authentication was removed" on git push

**Symptom**

```
remote: Support for password authentication was removed on August 13, 2021.
fatal: Authentication failed for 'https://github.com/javalepratik7/taskapp.git/'
```

**Cause**

GitHub doesn't accept your account password for `git push` any more.

**Fix**

Use one of these instead:

- **GitHub CLI (easiest):** run `gh auth login` and follow the prompts.
- **Personal access token:** create one under GitHub **Settings → Developer settings → Personal access tokens**, then paste it when git asks for a password.
- **SSH key:** add your public key under GitHub **Settings → SSH and GPG keys**, then switch the remote:
  ```bash
  git remote set-url origin git@github.com:javalepratik7/taskapp.git
  ```

---

<a id="env-committed"></a>
### 13. I committed my .env file by mistake

**Symptom**

`git ls-files` lists `.env`, or you can see the `.env` file on GitHub.

**Cause**

`.env` wasn't in `.gitignore` when you ran `git add`, or you forced it in with `git add -f`.

**Fix**

1. Stop tracking the file, but keep it on your disk:
   ```bash
   git rm --cached .env
   git commit -m "Stop tracking .env"
   git push
   ```
2. Make sure `.gitignore` contains `.env`.
3. **Change every password that was in the file.** The old values are still in your Git history, and anyone who saw the repo may have copied them. Changing the database passwords means following [section 1](#mysql-access-denied).

---

<a id="ssh-timeout"></a>
### 14. SSH to EC2 times out (from your laptop or from GitHub Actions)

**Symptom**

```
ssh: connect to host <EC2_PUBLIC_IP> port 22: Connection timed out
```

In GitHub Actions, the deploy step shows `dial tcp <EC2_PUBLIC_IP>:22: i/o timeout`.

**Cause**

The EC2 **security group** doesn't allow SSH from where you are connecting. It may only allow "My IP" and your IP has changed, or it may not allow GitHub's servers. Another possibility: the public IP changed because you stopped and started the instance.

**Fix**

- In the EC2 console, check the instance's **current** public IP address. Update `EC2_HOST` in GitHub secrets if it changed.
- In **Security groups → Inbound rules**, check the SSH (port 22) rule. See [part 9](09-deploy-ec2.md#step-2-create-the-security-group) for the trade-offs of each option.

---

<a id="out-of-memory"></a>
### 15. Containers on EC2 keep restarting (exit code 137)

**Symptom**

`docker compose ps` shows a service, often `db`, restarting again and again. `docker inspect` shows `"OOMKilled": true`, or the exit code is `137`.

**Cause**

The server ran out of memory. A `t2.micro` or `t3.micro` has only 1 GB of RAM, and MySQL 8 uses a large part of it.

**Fix**

Add 1 GB of **swap**, which is disk space Linux can use as extra memory when RAM is full:

```bash
sudo fallocate -l 1G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile
sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab   # keep it after reboot
```

Or use a bigger instance type, such as `t3.small`.

---

## Checkpoint

You've fixed an error when:

- `docker compose ps` shows every service as `Up`, and `db` as `(healthy)`.
- `curl http://localhost:8080/api/health` returns `{"status":"ok"}`.
- The latest GitHub Actions run has a green tick ✅.

## Common errors

This page *is* the list of common errors. If your error isn't here, copy the exact first error line into a search engine. Error messages are very searchable.

## Recap

- Read the logs first: `docker compose logs <service>` usually names the real problem.
- MySQL users and passwords are created **once**, when the volume is first created. Changing `.env` later needs `down -v`, which deletes the data.
- A Docker Hub token must be **Read & Write** for CI to push, even though a read-only token can log in.
- Never put real passwords in commands, docs or Git. If one leaks, change it.

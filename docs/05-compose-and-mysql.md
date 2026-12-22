# 05 · Docker Compose and MySQL

## Goal

Start MySQL, the backend and the frontend together with one command, using `docker-compose.yml` and a `.env` file.

## What you'll learn

- What a **service** is in Docker Compose
- How environment variables flow from `.env` into the containers
- How **volumes** keep the database data, and when `init.sql` runs
- How the **healthcheck** and `depends_on` start things in the right order
- How containers find each other **by service name**
- How to open a MySQL prompt inside the database container

## Prerequisites

- [04 · Dockerize the frontend](04-frontend-docker.md)
- A `.env` file in the project root ([part 1, step 7](01-project-setup.md#step-7-create-your-real-env))

## Steps

### Step 1: Check your .env file

Your `.env` file should contain these four variables:

```
MYSQL_ROOT_PASSWORD=<your-root-password>
MYSQL_DATABASE=taskapp
MYSQL_USER=taskapp
MYSQL_PASSWORD=<your-db-password>
```

Docker Compose automatically reads `.env` from the same folder as `docker-compose.yml`. Each `${NAME}` in the compose file is then replaced with the matching value.

Keep `MYSQL_DATABASE=taskapp`, because `db/init.sql` runs `USE taskapp`.

### Step 2: Write docker-compose.yml

Create `docker-compose.yml` in the project root:

```yaml
services:
  db:
    image: mysql:8.0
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
    build: ./backend
    environment:
      DB_HOST: db
      DB_USER: ${MYSQL_USER}
      DB_PASSWORD: ${MYSQL_PASSWORD}
      DB_NAME: ${MYSQL_DATABASE}
      DB_ALLOW_PUBLIC_KEY_RETRIEVAL: "true"
    depends_on:
      db:
        condition: service_healthy

  frontend:
    build: ./frontend
    ports:
      - "8080:80"
    depends_on:
      - backend

volumes:
  db-data:
```

The next steps explain each part of this file.

### Step 3: Understand services

Each entry under `services:` becomes one container:

| Service | Where its image comes from | Port inside the container | Reachable from your computer? |
|---|---|---|---|
| `db` | `image: mysql:8.0`, downloaded from Docker Hub | 3306 | No |
| `backend` | `build: ./backend`, built from your Dockerfile | 3000 | No |
| `frontend` | `build: ./frontend`, built from your Dockerfile | 80 | **Yes**, at `http://localhost:8080` |

Only `frontend` has a `ports:` section. MySQL (3306) and the API (3000) are reachable only **inside** Docker's network, which is safer: the only way in from outside is through nginx.

> If you ever need a desktop tool such as MySQL Workbench to connect, you could add `ports: ["3306:3306"]` to `db`. Don't do that on a public server.

### Step 4: Understand environment variables

- `environment:` sets variables **inside** that container.
- `${MYSQL_USER}` is replaced with the value from `.env` **before** the container starts.
- The backend gets the **same** user and password as MySQL, but under the names it expects (`DB_USER`, `DB_PASSWORD`, and so on).
- `DB_ALLOW_PUBLIC_KEY_RETRIEVAL: "true"` lets the `mysql2` library complete MySQL 8's login without TLS. That's acceptable here because the database is only on Docker's private network. See [troubleshooting #5](10-troubleshooting.md#mysql-public-key-retrieval).

### Step 5: Understand volumes

```yaml
volumes:
  - db-data:/var/lib/mysql
  - ./db/init.sql:/docker-entrypoint-initdb.d/init.sql
```

There are two different kinds of volume here:

1. **Named volume** `db-data` is storage managed by Docker and mounted where MySQL keeps its files. It survives `docker compose down` and restarts, so your tasks are kept.
2. **Bind mount** `./db/init.sql` puts your local file inside the container. The MySQL image runs every `.sql` file in `/docker-entrypoint-initdb.d/`, but **only when the data folder is empty**, which means the very first start.

> **Important:** MySQL creates the users and passwords from `.env` only on that first start, too. If you change a password in `.env` later, it isn't applied. See [troubleshooting #1](10-troubleshooting.md#mysql-access-denied).

### Step 6: Understand the healthcheck and depends_on

```yaml
healthcheck:
  test: ["CMD", "mysqladmin", "ping", "-h", "127.0.0.1", ...]
```

Docker runs this command every 5 seconds. When it succeeds, `db` is marked **healthy**.

`127.0.0.1` is used on purpose instead of `localhost`. During its first-time setup, MySQL runs a temporary server that `localhost` can already reach, which would mark it healthy too early. `127.0.0.1` forces a network connection, and that only works once the real server is running and `init.sql` has finished.

```yaml
depends_on:
  db:
    condition: service_healthy
```

This makes the backend wait until `db` is healthy, not just started. MySQL takes several seconds to get ready.

The frontend's `depends_on: [backend]` only waits for the backend container to start.

### Step 7: Understand the network and service names

Compose automatically creates one network for the project (`taskapp_default`) and connects every service to it. On that network, **each service name is a hostname**:

- The backend connects to MySQL at `DB_HOST: db`.
- nginx forwards `/api` to `http://backend:3000`.

You never need to know the containers' IP addresses.

### Step 8: Start everything

```bash
docker compose up -d --build
```

This builds the backend and frontend images, then starts all three containers in the background:

- `--build` rebuilds the images if the code changed.
- `-d` (detached) runs everything in the background.

The first time, MySQL needs about 15 to 30 seconds to initialise.

### Step 9: Watch it start

```bash
docker compose ps
docker compose logs -f db
```

Wait until `db` shows `(healthy)`. In the logs, look for `running /docker-entrypoint-initdb.d/init.sql` and then `ready for connections`. Press Ctrl+C to stop following the logs.

### Step 10: Open a MySQL prompt

```bash
docker compose exec db mysql -u taskapp -p taskapp
```

This runs the `mysql` client inside the `db` container. Type `<your-db-password>` when asked. Then try:

```sql
SHOW TABLES;
SELECT * FROM tasks;
exit
```

Every SQL statement must end with `;`.

### Step 11: Stop, and stop-and-wipe

```bash
docker compose down        # stop and remove containers; data in db-data is KEPT
docker compose down -v     # also delete volumes: ALL DATA IS LOST, init.sql runs again next time
```

## Checkpoint

- `docker compose ps` shows three services `Up`, and `db` is `(healthy)`.
- `curl http://localhost:8080/api/health` returns `{"status":"ok"}`.
- `http://localhost:8080` lists **My first task**. You can add, tick and delete tasks.
- After `docker compose down` and `docker compose up -d`, your tasks are still there.

## Common errors

- [ERROR 1045 Access denied when logging into MySQL](10-troubleshooting.md#mysql-access-denied)
- [Logging in with the wrong username](10-troubleshooting.md#mysql-wrong-user)
- [The mysql> prompt gets stuck, then ERROR 1064](10-troubleshooting.md#mysql-stuck-prompt)
- ["Using a password on the command line" warning](10-troubleshooting.md#mysql-password-warning)
- [caching_sha2_password needs the server's RSA public key](10-troubleshooting.md#mysql-public-key-retrieval)
- [The page loads, but /api returns 502](10-troubleshooting.md#nginx-502)

## Recap

- `docker-compose.yml` describes all three services. `docker compose up -d --build` starts them.
- `.env` provides the `${...}` values, and the same values configure MySQL and the backend.
- The `db-data` volume keeps the data. `init.sql`, and the user creation, run only when the volume is empty.
- The healthcheck plus `depends_on: condition: service_healthy` makes the backend wait for MySQL.
- Services reach each other by name (`db`, `backend`). Only port 8080 is published to your computer.

Next: [06 · Git and GitHub](06-git-and-github.md)

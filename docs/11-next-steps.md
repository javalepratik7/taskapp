# 11 · Next steps

## Goal

Learn what separates "it runs on a server" from "it's safe to rely on", and pick what to learn next.

## What you'll learn

- How a **reverse proxy** and **HTTPS** put the app on a real domain, safely
- How to **back up** and restore the MySQL data
- What database **migrations** are and why `init.sql` isn't enough
- How to **roll back** a bad deploy quickly
- How to **scan** images for known security problems

## Prerequisites

- [10 · Troubleshooting](10-troubleshooting.md)
- taskapp running on EC2 ([part 9](09-deploy-ec2.md))

## Steps

Each step below is a short starting point for one topic, with a first command or file to try.

### Step 1: Put a reverse proxy with HTTPS in front

Right now, people visit `http://<EC2_PUBLIC_IP>:8080`. Traffic isn't encrypted, and the address is an IP and a port.

A **reverse proxy** is a web server that sits in front of your app. It receives all traffic on ports 80 and 443 and passes it to the right container. It can also get a free **HTTPS certificate** from Let's Encrypt for your domain.

**Caddy** is the easiest to start with, because it gets certificates automatically. Add it as a fourth service, and remove `ports:` from `frontend`:

```yaml
  caddy:
    image: caddy:2
    restart: unless-stopped
    ports: ["80:80", "443:443"]
    command: caddy reverse-proxy --from tasks.<your-domain> --to frontend:80
    volumes: [caddy-data:/data]
```

This serves `https://tasks.<your-domain>` and forwards to the frontend. Also add `caddy-data:` under `volumes:`.

To use it:

- Point your domain's DNS **A record** at the EC2 IP.
- Open ports 80 and 443 in the security group, and close 8080.
- Attach an **Elastic IP** to the instance, so the IP address doesn't change when the instance restarts.

### Step 2: Back up the database

The `db-data` volume is your only copy of the data. Deleting it (`down -v`) or losing the server loses everything.

```bash
docker compose -f docker-compose.prod.yml exec -T db \
  sh -c 'mysqldump -u root -p"$MYSQL_ROOT_PASSWORD" taskapp' > backup-$(date +%F).sql
```

This writes all your tables and rows to a dated `.sql` file. The password is read from the container's own environment, so it isn't typed on the command line.

Restore a backup with:

```bash
docker compose -f docker-compose.prod.yml exec -T db \
  sh -c 'mysql -u root -p"$MYSQL_ROOT_PASSWORD" taskapp' < backup-2026-12-23.sql
```

What to learn next:

- Run the backup every night with `cron`.
- Copy the file off the server, for example to S3.
- **Test a restore** now and then. A backup you've never restored is only a hope.

### Step 3: Learn database migrations

`init.sql` runs **only once**, on an empty database. To add a column later, such as `due_date`, editing `init.sql` does nothing on the existing server.

A **migration** is a small numbered SQL file that changes the schema one step at a time, for example `002_add_due_date.sql`:

```sql
ALTER TABLE tasks ADD COLUMN due_date DATE NULL;
```

A migration tool records which files have already run, and runs only the new ones on every deploy. Tools to look at: **Knex** or **Prisma** (Node.js), or **Flyway** (any language).

### Step 4: Practise rollbacks

When a deploy breaks something, the fastest fix is usually to go back to the last good version. You don't need to fix the bug first.

Because every image has a fixed `sha-…` tag ([part 8](08-cicd-github-actions.md)), a rollback is one line in `.env` on the server:

```bash
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=sha-<last-good-sha>/' ~/taskapp/.env
docker compose -f ~/taskapp/docker-compose.prod.yml up -d
```

This switches the backend and frontend back to that version. Practise it once while nothing is broken, so you're calm when it matters.

One catch: rolling back the **code** doesn't undo a **migration**. Write migrations that old code can still work with, for example adding a column rather than renaming one.

### Step 5: Scan images for security problems

Images contain an operating system and many packages, and some of them will have known security holes (**CVEs**). A scanner checks them against public lists.

On your computer:

```bash
docker scout quickview pratikjavale712/taskapp-backend:latest
```

Or run **Trivy** in CI, so the build fails if serious problems are found:

```yaml
      - name: Scan image
        uses: aquasecurity/trivy-action@0.28.0
        with:
          image-ref: ${{ fromJSON(steps.meta.outputs.json).tags[0] }}
          severity: CRITICAL,HIGH
          exit-code: '1'
```

Put this step after **Build and push**. `image-ref` uses the first tag the `meta` step created, which is an image the run has just pushed.

A few more security habits to pick up:

- Run the Node container as a non-root user (`USER node` in the Dockerfile).
- Keep base images up to date. Dependabot can open pull requests for that.
- Restrict SSH with AWS **Systems Manager Session Manager** instead of opening port 22.

### Other topics worth learning

- **Tests in CI:** run `npm test` before building, so broken code never becomes an image.
- **Logs and monitoring:** send container logs somewhere searchable, and get an alert when `/api/health` fails.
- **Managed database:** AWS RDS takes care of MySQL backups and updates for you.
- **Infrastructure as code:** Terraform creates the EC2 instance and security group from files, instead of by clicking in the console.

## Checkpoint

You're ready to move on when you can:

- [ ] Open the app at `https://` on a domain, with no port number
- [ ] Make a backup, restore it on a test machine, and see your tasks
- [ ] Add a column with a migration instead of editing `init.sql`
- [ ] Roll back to a previous `sha-…` tag in under two minutes
- [ ] See a vulnerability scan result for each image

## Common errors

See [10 · Troubleshooting](10-troubleshooting.md). In particular, [ERROR 1045 Access denied](10-troubleshooting.md#mysql-access-denied) explains why backups matter before running `down -v`.

## Recap

- A reverse proxy such as Caddy adds HTTPS and a real domain in a few lines.
- Back up the database regularly, store the backup somewhere else, and test restoring it.
- Use migrations for schema changes, because `init.sql` only runs once.
- Fixed image tags make rollbacks a one-line change.
- Scan images and run containers as non-root to keep the attack surface small.

Back to the [index](README.md).

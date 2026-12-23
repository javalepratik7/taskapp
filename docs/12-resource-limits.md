# 12 · Resource limits

## Goal

Stop any one container from using up all of your computer's memory or CPU. To do that, you give each taskapp service a **memory limit** and a **CPU limit** in `docker-compose.yml`, then check that Docker applies them.

Prerequisite: [05 · Docker Compose and MySQL](05-compose-and-mysql.md).

## What a limit is (analogy)

Think of your computer as a **shared flat**, and the containers as flatmates.

- **Memory** is the fridge. Each flatmate gets a shelf (`mem_limit`). If someone tries to put more on their shelf than fits, the landlord throws them out. That's the container being **killed**.
- **CPU** is the one bathroom. Each flatmate gets a time allowance (`cpus`). If someone has used up their time, they have to **wait in the queue**. Nobody is thrown out; things just take longer.
- A **reservation** (`mem_reservation`) is the part of your shelf that's "really yours". On a normal day you can spread out up to your full shelf. When the fridge gets crowded, people using more than their reservation are asked to shrink back first.

Without limits there are no shelves. One flatmate with a memory leak can fill the whole fridge, and the computer itself starts killing programs at random.

## The difference between memory and CPU limits

| | Memory (`mem_limit`) | CPU (`cpus`) |
|---|---|---|
| What it caps | How many bytes of RAM the container may use | How much processor time it gets |
| Unit | `512m` = 512 MiB, `1g` = 1 GiB | `1.0` = one full core, `0.5` = half a core |
| What happens when it's reached | The kernel **kills** the container: **exit code 137** | The container is **throttled**, made to wait, so it runs **slower** |
| Can it go over? | No, never | No, it just has to wait for its next time slot |
| Why the difference | Memory can't be "slowed down": once it's full, something must go | Time can always be shared out more slowly |

**Limit vs reservation (memory):**

- **`mem_limit`** is a **hard ceiling**. The container can never use more.
- **`mem_reservation`** is a **soft target**. Docker does **not** set this memory aside up front, and the container can use more than its reservation whenever memory is free. It only matters when the *host* runs low on memory: then containers using more than their reservation are squeezed back towards it first. Docker requires the reservation to be **lower** than the limit.

The `cpus` setting has no reservation in this project. It's purely a ceiling.

## The values I used and why

The limits come first, and the reservations are about half of each limit. The "measured" column is real usage from `docker stats` with the app running.

| Service | `mem_limit` | `mem_reservation` | `cpus` | Measured memory | Why |
|---|---|---|---|---|---|
| `db` (MySQL 8.0) | `512m` | `256m` | `1.0` | ~414 MiB | MySQL is the hungriest: its InnoDB buffer pool alone is 128 MB, plus caches and performance_schema. It also needs a whole core for queries and its startup work. |
| `backend` (Express) | `256m` | `128m` | `0.5` | ~72 MiB | Node + Express + the mysql2 pool. 256m gives about 3× headroom but still catches a memory leak early. It mostly waits for MySQL, so half a core is plenty. |
| `frontend` (nginx) | `128m` | `64m` | `0.25` | ~18 MiB | nginx only serves static files and forwards `/api`. Both values are generous. |

In total, the app can use at most **896 MiB** of RAM and **1.75 CPU cores**, however badly anything misbehaves.

> **Note on `db`:** MySQL already uses about **81 %** of its 512 MiB while idle, leaving only about 100 MiB of headroom. That's fine for this small app. If MySQL is ever killed with 137, this is the first limit to raise, for example to `768m`.

This is the `db` part of `docker-compose.yml`:

```yaml
  db:
    image: mysql:8.0
    # ...environment, volumes, healthcheck...
    mem_limit: 512m          # hard ceiling: over it → killed, exit 137
    mem_reservation: 256m    # soft target when the host is short of memory
    cpus: 1.0                # one core: over it → slowed down, not killed
```

`backend` and `frontend` follow the same pattern with their own values.

## How to check limits

After `docker compose up -d`, ask Docker what it actually applied:

```bash
docker inspect taskapp-db-1 --format '{{.HostConfig.Memory}}'
```

This prints the memory limit **in bytes**: `536870912`, which is 512 × 1024 × 1024.

To see the memory and CPU limits together:

```bash
docker inspect taskapp-db-1 --format 'Memory: {{.HostConfig.Memory}} CPUs: {{.HostConfig.NanoCpus}}'
```

This prints `Memory: 536870912 CPUs: 1000000000`.

`NanoCpus` counts billionths of a core, so `1000000000` = 1.0 core. Here's how to read the numbers:

| Container | `Memory` (bytes) | = | `NanoCpus` | = |
|---|---|---|---|---|
| `taskapp-db-1` | 536870912 | 512 MiB | 1000000000 | 1.0 core |
| `taskapp-backend-1` | 268435456 | 256 MiB | 500000000 | 0.5 core |
| `taskapp-frontend-1` | 134217728 | 128 MiB | 250000000 | 0.25 core |

A value of `0` means **no limit**: the setting is missing or wasn't applied.

To check the reservation too, use `{{.HostConfig.MemoryReservation}}`.

## How to test a limit with docker stats

With the app running, run:

```bash
docker stats --no-stream
```

`--no-stream` prints one snapshot and exits. Without it, the numbers update live until you press Ctrl+C. Real output from this project:

```
NAME                 CPU %     MEM USAGE / LIMIT   MEM %
taskapp-frontend-1   0.00%     18.45MiB / 128MiB   14.41%
taskapp-backend-1    0.02%     72.01MiB / 256MiB   28.13%
taskapp-db-1         7.91%     413.9MiB / 512MiB   80.85%
```

How to read the columns:

- **MEM USAGE / LIMIT**: what the container uses now / its `mem_limit`. If the right-hand number is your whole computer's RAM (e.g. `3.5GiB`), **no limit is set**.
- **MEM %**: usage as a share of the limit. Watch anything that stays above about **90 %**, because it's close to being killed.
- **CPU %**: the share of *one* core. `100%` = one full core, so a container with `cpus: 0.25` can't go above about **25 %**. Seeing it sit right at its cap means it's being throttled: working, but slower than it could.

To watch a limit at work, leave `docker stats` running (without `--no-stream`) in one terminal. Then use the app in the browser and see the numbers move.

**A safe experiment** shows what each limit does, using throwaway containers that don't touch taskapp:

```bash
# Memory: allocate forever inside a 64m container → killed
docker run --name oom-demo -m 64m node:20-alpine \
  node -e "const a=[];while(true){a.push(Buffer.alloc(1e6,1))}"
echo $?                                                        # 137
docker inspect oom-demo --format '{{.State.OOMKilled}}'        # true
docker rm oom-demo

# CPU: a busy loop inside a 0.25-core container → capped, still running
docker run -d --rm --name cpu-demo --cpus 0.25 alpine sh -c 'while :; do :; done'
docker stats --no-stream cpu-demo                              # CPU % ≈ 25%
docker stop cpu-demo
```

## What exit code 137 means, and how to fix it

**137 = 128 + 9.** When a program is ended by a signal, its exit code is 128 plus the signal's number. Signal 9 is `SIGKILL`, "stop immediately, no clean-up". When a container goes over its `mem_limit`, the Linux kernel's **OOM killer** (OOM = out of memory) sends exactly that.

**How to recognise it:**

```bash
docker compose ps -a                                        # the service shows "Exited (137)"
docker inspect taskapp-db-1 --format '{{.State.OOMKilled}}' # true = killed for memory
docker compose logs db                                      # the log just stops; no error message
```

The `OOMKilled` check matters, because 137 can also happen when `docker stop` gives up waiting and force-kills a container. `OOMKilled: true` proves it was memory.

**How to fix it:**

1. Look at the real usage with `docker stats` (as above).
2. Raise that service's `mem_limit` in `docker-compose.yml`, for example `512m` → `768m`, and keep `mem_reservation` at about half.
3. Apply the change:
   ```bash
   docker compose up -d
   ```
   Compose recreates only the changed service. Data in the `db-data` volume is kept.
4. If the usage keeps climbing however high the limit goes, it's a **memory leak** in the app. Raising the limit only delays the crash, so fix the code instead.

In this development setup the services have no `restart:` policy, so a killed container **stays stopped** until you start it again.

## Common mistakes

**1. Setting MySQL's limit too low**

MySQL reserves its InnoDB buffer pool (128 MB by default) at startup, and it uses more for connections, caches and performance_schema. Here it idles at about 414 MiB.

With a limit such as `256m`, MySQL may be killed **during startup or its first-time initialisation**. Then `docker compose ps` shows `db` restarting or `Exited (137)`, the healthcheck never passes, and the **backend never starts**, because it waits for `service_healthy`.

Give MySQL at least 512m. If you really must go lower, also shrink the buffer pool (for example `command: --innodb-buffer-pool-size=64M`).

**2. Setting a limit without a reservation**

It works, but you lose the soft target. When the host gets short of memory, Docker has no hint about which containers matter most or how small each could comfortably be. Busy containers can then be squeezed unpredictably, right up to their hard limit, and the first sign of trouble is a **137 crash**, not a slowdown.

Setting `mem_reservation` at about half the limit gives the host a sensible place to reclaim memory from first. The reservation must be **lower** than the limit, or Compose refuses to start the service.

**Other things to watch for:**

- Writing `512` instead of `512m` means 512 **bytes**. The container can't even start.
- Forgetting to run `docker compose up -d` after editing. The old limits stay until the container is recreated.

## Recap

- `mem_limit` is a hard ceiling. Going over it means the container is **killed with exit code 137** (`OOMKilled: true`).
- `cpus` is a speed cap. Going over it means the container is **throttled, made slower, not killed**.
- `mem_reservation` (about half the limit) is a soft target that only matters when the host is short of memory.
- Check the limits with `docker inspect … {{.HostConfig.Memory}}` and `docker stats`. `0`, or your total RAM as the limit, means none is set.
- Fix 137 by measuring with `docker stats`, then raising `mem_limit`. MySQL needs the most; 512m works here, with about 100 MiB to spare.

Related: [Containers keep restarting (exit code 137)](10-troubleshooting.md#out-of-memory) · Back to the [index](README.md)

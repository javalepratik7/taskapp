# backend/Dockerfile: a multi-stage build with three stages: deps, runtime, tools.
#
# Words used below:
#   FROM <image>       Starts a new stage from an existing image. Every FROM begins with a clean
#                      slate: nothing from earlier stages is carried over unless you copy it.
#   FROM <image> AS x  Gives the stage a name ("x"), so other stages and --target can refer to it.
#   COPY --from=x      Copies files out of stage "x" into the current stage, instead of from
#                      your computer. This is how a stage takes only the parts it needs.
#   target             Which stage to build and return as the final image:
#                        docker build --target runtime ./backend
#                      or "target: runtime" in docker-compose.yml. Stages the target doesn't
#                      need are skipped. Without a target, Docker builds the LAST stage (tools).

# ---------- Stage 1: deps (production dependencies only) ----------
# Installs only "dependencies" from package.json (express, mysql2), not devDependencies.
FROM node:20-alpine AS deps
WORKDIR /app
# Copy only the package files, so this layer stays cached until dependencies change
COPY package*.json ./
# npm ci installs exactly what package-lock.json says (repeatable builds);
# --omit=dev leaves out devDependencies such as nodemon
RUN npm ci --omit=dev

# ---------- Stage 2: runtime (what actually runs the API) ----------
# Starts fresh from node:20-alpine, so no npm cache or build leftovers come along
FROM node:20-alpine AS runtime
WORKDIR /app
# Take the ready-made production node_modules from the deps stage
COPY --from=deps /app/node_modules ./node_modules
# Copy the app code from your computer (.dockerignore keeps your local node_modules out)
COPY . .
# The Express app listens on port 3000 (documentation only; ports are published in compose)
EXPOSE 3000
# Start the API. server.js is the backend's entry file.
CMD ["node", "server.js"]

# ---------- Stage 3: tools (everything, including devDependencies) ----------
# For development tasks later (nodemon, tests, linters). Never deploy this stage.
FROM node:20-alpine AS tools
WORKDIR /app
COPY package*.json ./
# Plain npm ci installs devDependencies too (nodemon)
RUN npm ci
COPY . .
# Placeholder command until there are real dev tasks
CMD ["node", "--version"]

# ---------- Stage 1: build the React app ----------
# Use Node.js 20 on Alpine Linux; "AS build" names this stage so stage 2 can refer to it
FROM node:20-alpine AS build

# Work inside /app in the container
WORKDIR /app

# Copy only package.json / package-lock.json first so Docker can cache
# the dependency install and skip it when only source code changes
COPY package*.json ./

# Install all dependencies (including dev ones like Vite, which we need to build)
RUN npm install

# Copy the rest of the frontend source code
COPY . .

# Build the production files into /app/dist
RUN npm run build

# ---------- Stage 2: serve it with nginx ----------
# Start fresh from a tiny nginx image; Node and node_modules are left behind in stage 1
FROM nginx:alpine

# Replace nginx's default site config with ours
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy only the built files from the "build" stage into nginx's web folder
COPY --from=build /app/dist /usr/share/nginx/html

# nginx listens on port 80 (the nginx image already starts nginx for us, so no CMD needed)
EXPOSE 80

# Start from a small official Node.js 20 image (Alpine Linux keeps it lightweight)
FROM node:20-alpine

# All following commands run inside /app in the container
WORKDIR /app

# Copy only package files first, so Docker can cache the npm install step
# and skip it on rebuilds when dependencies haven't changed
COPY package*.json ./
RUN npm install --omit=dev

# Now copy the rest of the source code
COPY . .

# The Express app listens on port 3000
EXPOSE 3000

# Start the server (server.js is the backend's entry file)
CMD ["node", "server.js"]

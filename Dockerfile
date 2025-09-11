# ---- Base deps stage ----
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
# install only production deps
RUN npm ci --omit=dev

# ---- Runtime image ----
FROM node:20-alpine
ENV NODE_ENV=production
WORKDIR /app

# Copy dependencies and app code
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# OpenShift runs containers with a random UID in the root (0) group.
# Make files group-writable and owned by group 0 so the random UID can read/write if needed.
RUN chgrp -R 0 /app && chmod -R g+rwX /app

# (Optional) create a default non-root user; OpenShift may override UID anyway
#RUN addgroup -g 0 -S root && adduser -S -G root -u 1001 appuser

# Expose the app port (use 8080 by default)
EXPOSE 8080
USER 1001

# Start the server
CMD ["node", "server.js"]

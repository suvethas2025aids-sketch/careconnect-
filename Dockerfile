FROM node:20-alpine

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev --ignore-scripts
COPY backend ./
RUN mkdir -p uploads && chown -R node:node /app

EXPOSE 5000
ENV NODE_ENV=production
USER node
CMD ["node", "server.js"]

FROM node:20-alpine

WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend ./ 

EXPOSE 5000
ENV NODE_ENV=production
CMD ["node", "server.js"]

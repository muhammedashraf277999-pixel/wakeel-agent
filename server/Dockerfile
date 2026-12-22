FROM node:22-slim
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --include=dev --no-audit --no-fund
COPY . .
RUN npm run build && mkdir -p /data/files && chown -R node:node /data .next
ENV NODE_ENV=production
USER node
EXPOSE 3000
CMD ["npm", "start"]

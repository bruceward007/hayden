ARG BUILD_FROM
FROM $BUILD_FROM
RUN apk add --no-cache nodejs
WORKDIR /app
COPY package.json server.js ./
COPY lib ./lib
COPY public ./public
ENV PORT=8080 HL_LISTEN=0.0.0.0 HL_DATA=/data/data.json
CMD ["node", "/app/server.js"]

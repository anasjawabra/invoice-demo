FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

# The app needs both the SPA and /api. A static-only Nginx image serves HTML
# for GET /api/* and rejects POST /api/* with 405 after sign-in.
FROM node:20-alpine AS runtime
WORKDIR /app
ENV PORT=8085
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
USER node
EXPOSE 8085
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
    CMD node -e "const base='http://127.0.0.1:'+process.env.PORT; const signal=AbortSignal.timeout(4000); (async()=>{const page=await fetch(base+'/login',{signal}); if(!page.ok||!(page.headers.get('content-type')||'').includes('text/html'))throw Error('login'); const api=await fetch(base+'/api/meta',{signal}); if(api.status!==401||(await api.json()).error!=='unauthenticated')throw Error('api');})().catch(()=>process.exit(1))"
CMD ["node", "dist-server/server.mjs"]

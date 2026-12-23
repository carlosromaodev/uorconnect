FROM uor-connect/backend:git-c2c94c0-exhibitor-pdf-v9 AS live_base
FROM live_base
WORKDIR /app
COPY prisma/schema.prisma prisma/schema.prisma
COPY prisma/migrations/20261223110000_fair_app/ prisma/migrations/20261223110000_fair_app/
COPY src/ src/
RUN DATABASE_PROVIDER=postgresql DATABASE_URL=postgresql://fixture:fixture@127.0.0.1:5432/fixture npm run prisma:generate:postgres
RUN cp src/modules/auth/utils/jwt.ts /tmp/uor-live-jwt.ts && node -e 'const fs=require("fs"),p="src/modules/auth/utils/jwt.ts",s=fs.readFileSync(p,"utf8"),from=" as JwtPayload &",to=" as unknown as JwtPayload &"; if(s.split(from).length!==2) process.exit(1); fs.writeFileSync(p,s.replace(from,to));' && npm run build && mv /tmp/uor-live-jwt.ts src/modules/auth/utils/jwt.ts
COPY --from=live_base /app/dist/src/modules/auth/utils/jwt.js /app/dist/src/modules/auth/utils/jwt.js
COPY --from=live_base /app/src/modules/auth/utils/jwt.ts /app/src/modules/auth/utils/jwt.ts
RUN chmod 775 /app/src/modules
CMD ["node","dist/src/server.js"]

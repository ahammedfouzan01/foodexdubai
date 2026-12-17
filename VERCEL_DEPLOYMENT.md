# Deploy foodexdubai to Vercel

The application can build without a database and shows a read-only starter menu. **Customer sign-in, checkout, catering, admin, and supervisor features require a hosted PostgreSQL database.** The sandbox's `127.0.0.1` database URL is not reachable from Vercel.

## Fix the live deployment

1. Create or connect a hosted PostgreSQL database (for example through Vercel Marketplace or another managed PostgreSQL provider). Copy its connection string; enable SSL if required by the provider.
2. In **Vercel → Project → Settings → Environment Variables**, set these for **Production** (and Preview too, if needed):
   - `DATABASE_URL` **or** `POSTGRES_URL`: hosted PostgreSQL connection string. `POSTGRES_URL_NON_POOLING` is also supported as a fallback.
   - `ADMIN_PASSWORD`: the admin password, server-side only.
   - `CUSTOMER_SESSION_SECRET`: a long random signing secret, e.g. one generated with `openssl rand -hex 32`.
3. From your machine or CI, apply the schema to **that same hosted database**. The environment-driven `drizzle.config.ts` now respects these variables:
   - `DATABASE_URL="your-hosted-postgres-url" npx drizzle-kit push`
   - Or, if your provider uses Vercel's variable: `POSTGRES_URL="your-hosted-postgres-url" npx drizzle-kit push`
4. **Redeploy** from Vercel Deployments after adding variables; previous deployments do not receive new environment values.
5. Open `https://foodexdubai.vercel.app/api/health`. A healthy deployment returns `{ "ok": true, "database": "connected" }`. A 503 response explains whether the URL is missing or unreachable.

Admin is at `/admin`. Supervisors are created by an admin and sign in at `/supervisor`. Keep passwords and database URLs out of source control and do not prefix them with `NEXT_PUBLIC_`.

**Note:** Updating this repository does not automatically redeploy the GitHub project. A push to the connected repository or a redeploy in the Vercel dashboard is required.

# AI Store Manager

A store management web app (MERN + strict TypeScript) with owner analytics, inventory tracking, and safe owner/customer AI assistants.

See [PROJECT.md](./PROJECT.md) for architecture, rules, data models, and build phases.

## Prerequisites

- Node.js 20+ and npm 10+
- MongoDB Atlas (or local MongoDB) connection string

## Setup

1. Install dependencies from the repository root:

   ```bash
   npm install
   ```

2. Create `server/.env` from `server/.env.example` and fill in your values:

   ```bash
   cp server/.env.example server/.env
   ```

   Required in Phase 1:
   - `PORT` (default `4000`)
   - `MONGODB_URI` (your MongoDB Atlas connection string)
   - `JWT_SECRET` (random secret string, at least 16 characters)
   - `CLIENT_URL` (default `http://localhost:5173`)

## Scripts

Run from the root folder:

- `npm run dev:server` — start Express API in watch mode (`http://localhost:4000`)
- `npm run dev:client` — start React + Vite dev server (`http://localhost:5173`)
- `npm run build` — build `server` and `client`
- `npm run typecheck` — run strict TypeScript checks across both workspaces
- `npm run lint` — run ESLint across the repository
- `npm test` — run server unit/integration tests with Vitest

## Health Check

With `server/.env` configured and the server running:

```bash
GET http://localhost:4000/api/health
```

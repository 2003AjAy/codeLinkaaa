# CodeLinka

A collaborative code editor for interviews and teaching.

- **client/** is a React 19 and TypeScript app (Create React App) that uses the Monaco editor. It runs on port 3000.
- **server/** is an Express and TypeScript server with Drizzle ORM on Neon Postgres and Auth0 login. It runs on port 5000.
- **Code execution** uses Docker when it's available. Otherwise it falls back to the public Piston API.

## Prerequisites

- Node.js 20 or newer, with npm
- A [Neon](https://neon.tech) Postgres database
- An [Auth0](https://auth0.com) application of type "Regular Web Application"
- Docker (optional). Without it, code runs on the Piston API.

## Setup

```bash
# 1. Install dependencies for the root, server and client
npm run install:all

# 2. Configure the server
cp server/.env.example server/.env
#    then fill in DATABASE_URL, JWT_SECRET and the AUTH0_* values

# 3. Create the database tables
npm run db:push

# 4. Start the server and client together
npm run dev
```

Then open http://localhost:3000.

### Auth0 settings

In the Auth0 dashboard, set these values for your application:

| Setting               | Value                                      |
| --------------------- | ------------------------------------------ |
| Allowed Callback URLs | `http://localhost:5000/api/auth/callback`  |
| Allowed Logout URLs   | `http://localhost:3000`                    |
| Allowed Web Origins   | `http://localhost:3000`                    |

## Scripts (run from the repo root)

| Command              | What it does                          |
| -------------------- | ------------------------------------- |
| `npm run dev`        | Runs the server and client together   |
| `npm run dev:server` | Runs only the server (port 5000)      |
| `npm run dev:client` | Runs only the client (port 3000)      |
| `npm run build`      | Builds both                           |
| `npm run db:push`    | Pushes the Drizzle schema to the database |
| `npm run db:studio`  | Opens Drizzle Studio                  |

## Notes

- **On macOS, port 5000 is usually taken** by AirPlay Receiver (System Settings → General → AirDrop & Handoff). Either turn it off, or run the server on another port. To use another port, set `PORT=5001` and `AUTH0_CALLBACK_URL=http://localhost:5001/api/auth/callback` in `server/.env`, and set `REACT_APP_API_URL=http://localhost:5001` in `client/.env.local`. Then update the Auth0 callback URL to match.
- The server exits at startup if `AUTH0_CLIENT_ID` and the other Auth0 values aren't set.
- The server exits at startup if `DATABASE_URL` isn't set.
- If Docker is running, the first run in each language pulls its image: `node:20-alpine`, `python:3.12-alpine`, `gcc:13` or `eclipse-temurin:21`. The gcc and Java images are large, so that first run is slow.

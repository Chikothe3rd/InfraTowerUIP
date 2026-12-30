# InfraTower

A dashboard that puts the power, fuel, security and tenants of telecom towers on one screen. Built for the INFRATEL and UNZA iHub Hackathon.

**Live demo:** https://infratower-chikoma.vercel.app (runs on made-up data, no password needed)

![The overview page: readings, a map of sites and recommendations](docs/screenshot.png)

## The problem

Operators who look after telecom towers often watch separate systems for power, security and business data. When a generator starts, a door opens and a cabinet overheats at once, it is hard to see which matters most. InfraTower shows them together, with the most urgent site first.

## What it does

- Maps every site, coloured by status
- Lists alerts that an operator can acknowledge, assign to a technician and resolve
- Flags possible fuel theft when fuel drops while the generator is off
- Tracks uptime against a 99.5% target and works out the penalty at risk
- Reports on uptime, power, fuel and revenue, with CSV download and printing
- Gives operators and administrators different pages, and logs every action

The "Ask about the network" box and the recommendations use fixed rules. There is no language model behind them.

## How it is built

| Part | Technology | Job |
| --- | --- | --- |
| `frontend/` | React, TypeScript, Vite, Recharts, Leaflet | The dashboard |
| `backend/` | Node.js, Express, Socket.IO, Prisma, PostgreSQL | API, live updates, roles and audit log |
| `intelligence/` | Python, SQLAlchemy, APScheduler | Regular checks for fuel loss, wear and missed uptime |

The hosted demo is the frontend only. `frontend/src/services/demo.ts` answers the same requests as the backend, from data in memory, so changes last until you reload the page.

## Run the demo

```bash
cd frontend
npm install
VITE_DEMO=true npm run dev
```

## Run everything

Copy `.env.example` to `.env`, fill in the empty values, then:

```bash
docker-compose up --build
```

The dashboard opens at `http://localhost:5173` and the API at `http://localhost:3001`. Set `VITE_API_URL` when you build the frontend to connect it to a hosted backend.

## Limits

Sign-in uses two fixed accounts with passwords set in `.env`, so it needs real user accounts before anyone relies on it. Readings come from a simulator, not real towers.

## How it was built

The interface was redesigned and bugs were fixed in December 2026 with help from Claude, an AI assistant.

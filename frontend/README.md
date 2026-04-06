# Innoform Frontend

React + Vite frontend for the Innoform AI Interior Design app.

## Setup

1. Install dependencies:

```bash
npm install
```

2. Create `.env` from `.env.example` and ensure backend URL is correct:

```env
VITE_API_BASE_URL=http://localhost:4000/api
```

3. Start development server:

```bash
npm run dev -- --host
```

Frontend runs at `http://localhost:5173`.

## Backend Requirement

This frontend expects the FastAPI backend to be running at `http://localhost:4000`.

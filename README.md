# Innoform

AI Interior Design web app with:

- React + Vite frontend
- FastAPI backend

## Project Structure

- `frontend/` React UI
- `backend/` FastAPI API

## Prerequisites

- Python 3.11+
- Node.js 18+

## Run Backend (FastAPI)

From `backend/`:

```bash
pip install -r requirements.txt
python run.py
```

Backend URL:

- `http://localhost:4000`
- Health: `http://localhost:4000/api/health`

## Run Frontend (React)

From `frontend/`:

```bash
npm install
npm run dev -- --host
```

Frontend URL:

- `http://localhost:5173`

## Environment Variables

Backend (`backend/.env`):

```env
PORT=4000
FRONTEND_URL=http://localhost:5173
```

Frontend (`frontend/.env`):

```env
VITE_API_BASE_URL=http://localhost:4000/api
```
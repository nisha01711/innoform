# Innoform Backend (FastAPI)

This backend is fully implemented with FastAPI.

Do not run `npm start` here. This backend is Python-only.

## Setup

1. Create and activate a Python virtual environment.
2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Start the server:

```bash
python run.py
```

Alternative command:

```bash
uvicorn app.main:app --host 0.0.0.0 --port 4000 --reload
```

The API runs on `http://localhost:4000` by default.

## Endpoints

- `GET /api/health`
- `POST /api/auth/signup`
- `POST /api/auth/login`
- `POST /api/ai/generate`

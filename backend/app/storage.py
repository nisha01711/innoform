import json
from pathlib import Path
from typing import Any

USERS_FILE = Path(__file__).resolve().parent.parent / "data" / "users.json"


def read_users() -> list[dict[str, Any]]:
    if not USERS_FILE.exists():
        USERS_FILE.parent.mkdir(parents=True, exist_ok=True)
        USERS_FILE.write_text("[]\n", encoding="utf-8")
        return []

    raw = USERS_FILE.read_text(encoding="utf-8").strip()
    if not raw:
        return []

    data = json.loads(raw)
    return data if isinstance(data, list) else []


def save_users(users: list[dict[str, Any]]) -> None:
    USERS_FILE.parent.mkdir(parents=True, exist_ok=True)
    USERS_FILE.write_text(f"{json.dumps(users, indent=2)}\n", encoding="utf-8")

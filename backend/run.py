import os
from pathlib import Path

import uvicorn
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent

if __name__ == "__main__":
    os.chdir(BASE_DIR)
    port = 4010
    uvicorn.run("app.main:app", host="0.0.0.0", port=port, reload=False)
 
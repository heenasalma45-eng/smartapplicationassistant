"""Entrypoint to launch ONLY the Smart Application Assistant Frontend web server."""

import os
from frontend.server import run_frontend

if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1")
    port = int(os.environ.get("FRONTEND_PORT", "3000"))
    run_frontend(host=host, port=port)

"""Standalone HTTP static server for the Smart Application Assistant frontend (default port 3000)."""

from __future__ import annotations

import mimetypes
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

ROOT_DIR = Path(__file__).resolve().parent.parent
FRONTEND_DIR = Path(__file__).resolve().parent
SHARED_DIR = ROOT_DIR / "extension" / "content"
EXT_UI_DIR = ROOT_DIR / "extension" / "sidepanel"


class FrontendRequestHandler(BaseHTTPRequestHandler):
    server_version = "SmartApplicationAssistantFrontend/0.1"

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("SAA_QUIET") != "1":
            super().log_message(format, *args)

    def _serve_file(self, file_path: Path) -> None:
        if not file_path.exists() or not file_path.is_file():
            self.send_response(404)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.end_headers()
            self.wfile.write(b"Not found")
            return
        mime, _ = mimetypes.guess_type(str(file_path))
        content = file_path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", f"{mime or 'application/octet-stream'}; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def do_GET(self) -> None:
        path = urlparse(self.path).path

        if path == "/" or path == "/index.html":
            self._serve_file(FRONTEND_DIR / "index.html")
            return

        if path in {"/portal.css", "/portal.js"}:
            self._serve_file(FRONTEND_DIR / path.lstrip("/"))
            return

        if path.startswith("/frontend/"):
            rel = path.removeprefix("/frontend/").lstrip("/")
            candidate = (FRONTEND_DIR / rel).resolve()
            if FRONTEND_DIR.resolve() in candidate.parents:
                self._serve_file(candidate)
                return

        if path == "/shared/redactor.js":
            self._serve_file(SHARED_DIR / "redactor.js")
            return

        if path.startswith("/ext-ui/"):
            rel = path.removeprefix("/ext-ui/").lstrip("/")
            candidate = (EXT_UI_DIR / rel).resolve()
            if EXT_UI_DIR.resolve() in candidate.parents:
                self._serve_file(candidate)
                return

        self.send_response(404)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(f"Unknown frontend route: {path}".encode("utf-8"))


def run_frontend(host: str = "127.0.0.1", port: int = 3000) -> None:
    server = ThreadingHTTPServer((host, port), FrontendRequestHandler)
    print(f"Smart Application Assistant Frontend running at http://{host}:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nShutting down frontend server...")
        server.server_close()


if __name__ == "__main__":
    port = int(os.environ.get("FRONTEND_PORT", "3000"))
    host = os.environ.get("HOST", "127.0.0.1")
    run_frontend(host=host, port=port)

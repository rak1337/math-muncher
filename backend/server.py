"""Loopback-only JSON API for the local Forma workbench. No arbitrary code jobs."""

import argparse
import importlib.metadata
import json
from pathlib import Path
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

WORKER = Path(__file__).resolve().with_name("worker.py")
MAX_BODY = 8192
JOB_TIMEOUT = 5.0
ALLOWED_ORIGINS = {"http://127.0.0.1:5177", "http://localhost:5177"}
JOBS = threading.BoundedSemaphore(2)


def error(code, message, status="error"):
    return {"ok": False, "status": status, "error": {"code": code, "message": message}}


def run_job(data, timeout=JOB_TIMEOUT):
    start = time.monotonic()
    try:
        completed = subprocess.run(
            [sys.executable, "-I", str(WORKER)],
            input=json.dumps(data), text=True, capture_output=True,
            timeout=timeout, cwd=WORKER.parent,
        )
        if completed.returncode != 0:
            result = error("resource_limit", "The isolated calculation stopped before completion. Try a smaller expression.")
        elif len(completed.stdout) > 131072:
            result = error("output_limit", "The calculation produced too much output. Try a smaller expression.")
        else:
            result = json.loads(completed.stdout)
    except subprocess.TimeoutExpired:
        result = error("timeout", "The calculation reached the five-second limit and was stopped. Try a simpler expression or a different operation.", "timeout")
    except (OSError, ValueError):
        result = error("engine_unavailable", "The local computation engine could not start. Check the backend installation.")
    result["durationMs"] = round((time.monotonic() - start) * 1000)
    return result


class Handler(BaseHTTPRequestHandler):
    server_version = "FormaLocal/1"

    def setup(self):
        super().setup()
        self.connection.settimeout(3)

    def log_message(self, format, *args):
        # Deliberately do not log input formulas or request bodies.
        pass

    def send_json(self, status, data):
        body = json.dumps(data, ensure_ascii=True, allow_nan=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def permitted(self):
        port = self.server.server_address[1]
        allowed_hosts = {f"127.0.0.1:{port}", f"localhost:{port}", "127.0.0.1:5177", "localhost:5177"}
        if self.headers.get("Host") not in allowed_hosts:
            self.send_json(403, error("forbidden_host", "Only the local app may use this API."))
            return False
        origin = self.headers.get("Origin")
        if origin is not None and origin not in ALLOWED_ORIGINS:
            self.send_json(403, error("forbidden_origin", "This origin is not permitted to use the local computation engine."))
            return False
        return True

    def do_GET(self):
        if not self.permitted():
            return
        if self.path != "/api/health":
            self.send_json(404, error("not_found", "Unknown API endpoint."))
            return
        try:
            version = importlib.metadata.version("sympy")
        except importlib.metadata.PackageNotFoundError:
            self.send_json(503, error("engine_unavailable", "Install the backend requirements first."))
            return
        self.send_json(200, {"ok": True, "status": "ready", "engine": {"name": "SymPy", "version": version}, "timeoutSeconds": JOB_TIMEOUT, "maxExpressionLength": 400})

    def do_POST(self):
        if not self.permitted():
            return
        if self.path != "/api/symbolic":
            self.send_json(404, error("not_found", "Unknown API endpoint."))
            return
        if self.headers.get_content_type() != "application/json":
            self.send_json(415, error("content_type", "Send application/json."))
            return
        if self.headers.get("Transfer-Encoding"):
            self.send_json(400, error("invalid_body", "Chunked requests are not supported."))
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= MAX_BODY:
                self.send_json(413, error("body_limit", "JSON requests must be between 1 and 8192 bytes."))
                return
            raw = self.rfile.read(length)
            if len(raw) != length:
                raise ValueError("incomplete body")
            data = json.loads(raw)
        except (ValueError, UnicodeError, TimeoutError):
            self.send_json(400, error("invalid_json", "Send a valid JSON request body."))
            return
        if not JOBS.acquire(blocking=False):
            self.send_json(429, error("busy", "The local engine is busy. Retry after the current calculation finishes."))
            return
        try:
            result = run_job(data)
        finally:
            JOBS.release()
        code = result.get("error", {}).get("code")
        status = 200 if result.get("ok") else 504 if code == "timeout" else 400 if code == "invalid_input" else 422
        self.send_json(status, result)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=5178)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), Handler)
    print(f"Forma symbolic engine ready at http://127.0.0.1:{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()


if __name__ == "__main__":
    main()

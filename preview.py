"""Serve the public portfolio on the same subpath used by GitHub Pages."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from mimetypes import guess_type
from pathlib import Path
from urllib.parse import unquote, urlsplit
import argparse
import shutil

ROOT = Path(__file__).resolve().parent
PREFIX = "/my-portfolio/"
PUBLIC = {"index.html", "verification.html", "assets", "hub", "projects"}

class Preview(BaseHTTPRequestHandler):
    def do_HEAD(self):
        self.serve(False)

    def do_GET(self):
        self.serve(True)

    def serve(self, send_body):
        url = unquote(urlsplit(self.path).path)
        if url in ("/", PREFIX.rstrip("/")):
            self.send_response(302)
            self.send_header("Location", PREFIX)
            self.end_headers()
            return
        parts = url.removeprefix(PREFIX).strip("/").split("/") if url.startswith(PREFIX) else []
        if parts == [""]:
            parts = ["index.html"]
        if not parts or parts[0] not in PUBLIC or any(not p or p.startswith(".") or "\\" in p or ":" in p for p in parts):
            self.send_error(404)
            return
        path = ROOT.joinpath(*parts).resolve()
        if path.is_dir():
            if not url.endswith("/"):
                self.send_response(302)
                self.send_header("Location", urlsplit(self.path).path + "/")
                self.end_headers()
                return
            path = (path / "index.html").resolve()
        if not path.is_relative_to(ROOT) or not path.is_file():
            self.send_error(404)
            return
        with path.open("rb") as source:
            self.send_response(200)
            mime = guess_type(path.name)[0] or "application/octet-stream"
            self.send_header("Content-Type", mime + ("; charset=utf-8" if mime.startswith("text/") or path.suffix == ".js" else ""))
            self.send_header("Content-Length", str(path.stat().st_size))
            self.send_header("Cache-Control", "no-store")
            self.end_headers()
            if send_body:
                shutil.copyfileobj(source, self.wfile)

if __name__ == "__main__":
    args = argparse.ArgumentParser()
    args.add_argument("--port", type=int, default=8765)
    port = args.parse_args().port
    with ThreadingHTTPServer(("127.0.0.1", port), Preview) as server:
        print(f"http://127.0.0.1:{server.server_port}{PREFIX}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass

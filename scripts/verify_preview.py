"""Exercise the preview request handler without opening a network socket."""
import importlib.util
import io
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location("portfolio_preview", ROOT / "preview.py")
preview = importlib.util.module_from_spec(spec)
spec.loader.exec_module(preview)


class Connection:
    def __init__(self, method, path):
        self.input = io.BytesIO(f"{method} {path} HTTP/1.0\r\nHost: localhost\r\n\r\n".encode())
        self.output = bytearray()

    def makefile(self, *args, **kwargs):
        return self.input

    def sendall(self, data):
        self.output.extend(data)


class Handler(preview.Preview):
    def log_message(self, *args):
        pass


def request(path, method="GET"):
    connection = Connection(method, path)
    Handler(connection, ("127.0.0.1", 0), object())
    headers, body = bytes(connection.output).split(b"\r\n\r\n", 1)
    lines = headers.decode().split("\r\n")
    return int(lines[0].split()[1]), dict(line.split(": ", 1) for line in lines[1:]), body


class PreviewChecks(unittest.TestCase):
    def test_all_public_assets(self):
        paths = [ROOT / "index.html", ROOT / "verification.html"]
        for folder in ("assets", "hub", "projects"):
            paths.extend(p for p in (ROOT / folder).rglob("*") if p.is_file())
        for path in paths:
            with self.subTest(path=path.relative_to(ROOT).as_posix()):
                status, headers, body = request(preview.PREFIX + path.relative_to(ROOT).as_posix())
                self.assertEqual(status, 200)
                self.assertEqual(body, path.read_bytes())
                self.assertEqual(int(headers["Content-Length"]), len(body))

    def test_repository_and_folder_redirects(self):
        for path, destination in (("/", preview.PREFIX), ("/my-portfolio", preview.PREFIX),
                                  ("/my-portfolio/hub", "/my-portfolio/hub/")):
            status, headers, _ = request(path)
            self.assertEqual(status, 302)
            self.assertEqual(headers["Location"], destination)
        self.assertEqual(request("/my-portfolio/hub/")[0], 200)

    def test_private_files_and_unknown_routes(self):
        for path in (".git/config", "README.md", "preview.py", "scripts/verify.mjs", "missing.html"):
            with self.subTest(path=path):
                self.assertEqual(request(preview.PREFIX + path)[0], 404)

    def test_traversal(self):
        for path in ("../README.md", "assets/../../README.md", "assets/%2e%2e/%2e%2e/.git/config",
                     "assets/%5c..%5cREADME.md", "assets/C:%5cWindows", "assets//mark.svg"):
            with self.subTest(path=path):
                self.assertEqual(request(preview.PREFIX + path)[0], 404)

    def test_head_and_content_type(self):
        status, headers, body = request(preview.PREFIX + "assets/catalog.js", "HEAD")
        self.assertEqual(status, 200)
        self.assertEqual(body, b"")
        self.assertIn("charset=utf-8", headers["Content-Type"])
        self.assertEqual(int(headers["Content-Length"]), (ROOT / "assets/catalog.js").stat().st_size)

    def test_only_portfolio_subpath(self):
        self.assertEqual(request("/projects/career/index.html")[0], 404)
        self.assertEqual(request("/my-portfolio/projects/career/index.html?test=1")[0], 200)


if __name__ == "__main__":
    unittest.main(verbosity=2)

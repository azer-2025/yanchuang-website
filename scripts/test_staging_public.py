"""Synthetic loopback-only regression: no staging credentials or real approvals."""
import json
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread
from unittest.mock import patch
from urllib.parse import urlsplit
import ssl
import subprocess
import os
import unittest

from check_staging_public import DIST, CheckFailed, allowed, config, entry_files, sync_playwright, verify

CASE = "synthetic-1"
MEDIA = "/api/files/00000000-0000-4000-8000-000000000001"
IMAGE = {"src": MEDIA, "id": "sample", "name": "sample", "kind": "image"}
PROJECT = {"id": CASE, "title": "Synthetic case", "status": "published", "major": "test",
           "summary": "Synthetic only", "category": "system", "zone": "software", "stack": "",
           "tags": "", "features": "", "visual": "", "blocks": [], "updated": "", "cover": IMAGE}
SITE = {"version": 1, "categories": [], "cases": [PROJECT],
        "home": {"title": "test", "subtitle": "", "advantages": "", "services": ""},
        "company": {"intro": "", "contact": "", "timeline": "", "process": ""},
        "contact": {"wechat": "sample_123", "qr": IMAGE, "note": "Synthetic only"}}
MIMES = {".js": "text/javascript", ".css": "text/css", ".woff2": "font/woff2", ".png": "image/png",
         ".svg": "image/svg+xml", ".webp": "image/webp", ".jpg": "image/jpeg"}


class Loopback(ThreadingHTTPServer):
    request_queue_size = 128


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        self.server.writes += 1
        self.send_error(405)

    def do_GET(self):
        path = urlsplit(self.path).path
        mime = "application/json"
        if path in {"/", "/cases/" + CASE}:
            mime = "text/html"
            html = (DIST / "index.html").read_text(encoding="utf-8")
            origin = self.server.origin
            head = f'<meta name="yc-origin" content="{origin}"><link rel="canonical" href="{origin}{path}">'
            body = html.replace("</head>", head + "</head>").encode()
        elif path == "/api/showcase":
            body = json.dumps({"revision": 1, "data": SITE}).encode()
        elif path == "/api/projects/" + CASE:
            body = json.dumps({"project": PROJECT}).encode()
        elif path == "/api/inquiries/availability":
            body = json.dumps({"enabled": self.server.enabled}).encode()
        elif path == MEDIA:
            mime = "image/svg+xml"
            body = b'<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18"/>'
        else:
            f = (DIST / path[1:]).resolve()
            if not f.is_relative_to(DIST.resolve()) or not f.is_file():
                return self.send_error(404)
            body = f.read_bytes()
            mime = MIMES.get(f.suffix, "application/octet-stream")
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


class StagingTests(unittest.TestCase):
    def test_input_and_read_scope(self):
        env = dict(YC_STAGING_ORIGIN="https://stage.example.test", YC_STAGE_CASE_ID=CASE,
                   YC_STAGE_INQUIRIES="off", YC_STAGE_WECHAT="both")
        origin = config(env)[0]
        for value in ["", "http://stage.example.test", "https://127.0.0.1", origin + "/#contact"]:
            with self.assertRaises(CheckFailed):
                config(dict(env, YC_STAGING_ORIGIN=value))
        with self.assertRaises(CheckFailed):
            config(dict(env, NODE_TLS_REJECT_UNAUTHORIZED="0"))
        for method in ("POST", "PUT", "PATCH", "DELETE", "OPTIONS"):
            self.assertFalse(allowed(origin, CASE, method, origin + "/api/showcase"))
        for verb, url in [("POST", origin + "/api/inquiries"), ("GET", origin + "/api/admin/content"),
                          ("GET", origin + ".invalid/"), ("GET", origin + "/admin")]:
            self.assertFalse(allowed(origin, CASE, verb, url))

    def test_loopback_https(self):
        with TemporaryDirectory() as folder:
            cert, key = Path(folder) / "cert.pem", Path(folder) / "key.pem"
            cnf = Path(folder) / "local.cnf"
            cnf.write_text("[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=ext\n[dn]\n"
                           "CN=127.0.0.1\n[ext]\nsubjectAltName=IP:127.0.0.1\nextendedKeyUsage=serverAuth\n")
            subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                            "-config", str(cnf), "-keyout", str(key), "-out", str(cert)],
                           capture_output=True, timeout=30, check=True)
            tls = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            tls.load_cert_chain(cert, key)
            with Loopback(("127.0.0.1", 0), Fixture) as server:
                server.socket = tls.wrap_socket(server.socket, server_side=True)
                server.origin = "https://127.0.0.1:" + str(server.server_port)
                server.writes = 0
                thread = Thread(target=server.serve_forever, daemon=True)
                thread.start()
                try:
                    # Only the fixture's driver knows this CA; never disable certificate checks.
                    with patch.dict(os.environ, NODE_EXTRA_CA_CERTS=str(cert)), sync_playwright() as pw:
                        browser = pw.chromium.launch(channel="chrome")
                        entries = entry_files()
                        for width, enabled in ((390, True), (1440, False)):
                            server.enabled = enabled
                            verify(browser, server.origin, CASE, "both", enabled, width, entries)
                        with self.assertRaisesRegex(CheckFailed, "inquiry-configuration"):
                            verify(browser, server.origin, CASE, "both", True, 390, entries)
                        with self.assertRaisesRegex(CheckFailed, "entry-reference"):
                            verify(browser, server.origin, CASE, "both", False, 390,
                                   {"/assets/stale-entry.js": b""})
                        self.assertEqual(server.writes, 0)
                        browser.close()
                finally:
                    server.shutdown()
                    thread.join()


if __name__ == "__main__":
    unittest.main()

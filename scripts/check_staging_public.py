"""Operator-run staging browser smoke. No default target and no launch approval."""
import hashlib
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

DIST = Path(__file__).resolve().parents[1] / "dist"
LABEL = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"


class CheckFailed(Exception):
    """Only fixed, non-sensitive step names go to stdout."""


def require(condition, step):
    if not condition:
        raise CheckFailed(step)


def config(env):
    require(env.get("NODE_TLS_REJECT_UNAUTHORIZED") != "0", "tls-disabled")
    host = env.get("YC_STAGING_ORIGIN", "").removesuffix("/")
    case = env.get("YC_STAGE_CASE_ID", "")
    wechat = env.get("YC_STAGE_WECHAT", "")
    inquiries = env.get("YC_STAGE_INQUIRIES", "")
    require(len(host) <= 261 and re.fullmatch(rf"https://(?:{LABEL}\.)+[a-z]{{2,63}}", host)
            and not host.endswith((".localhost", ".local")), "origin")
    require(re.fullmatch(r"[a-zA-Z0-9_-]{1,120}", case), "case-id")
    require(wechat in {"id", "qr", "both"}, "wechat-mode")
    require(inquiries in {"on", "off"}, "inquiry-mode")
    return host, case, wechat, inquiries == "on"


def entry_files():
    """Match the actual release entry script and stylesheet, not only their URLs."""
    html = (DIST / "index.html").read_text(encoding="utf-8")
    paths = re.findall(r'(?:src|href)="(/assets/[\w-]+\.(?:js|css))"', html)
    require({Path(path).suffix for path in paths} == {".js", ".css"}, "candidate-entry")
    return {path: hashlib.sha256((DIST / path[1:]).read_bytes()).digest() for path in paths}


def allowed(origin, case, method, url):
    if method != "GET" or not url.startswith(origin + "/"):
        return False
    path = urlsplit(url).path
    return (path in {"/", "/cases/" + case, "/api/showcase", "/api/projects/" + case,
                     "/api/inquiries/availability", "/favicon.svg"}
            or re.fullmatch(r"/api/files/[\w-]{1,120}", path) is not None
            or path.startswith(("/assets/", "/media/", "/fonts/", "/ocean/")))


def verify(browser, origin, case, wechat, inquiries, width, entries):
    # Never let the browser follow Location outside the allowlist or submit a form.
    # Fresh context per viewport. No trusted-cookie state or TLS exceptions.
    ctx = browser.new_context(viewport={"width": width, "height": 844},
                              service_workers="block", reduced_motion="reduce",
                              extra_http_headers={"DNT": "1"})
    ctx.route_web_socket("**/*", lambda ws: ws.close())
    failures, loaded = [], set()
    calls = 0

    def serve(route):
        nonlocal calls
        req = route.request
        calls += 1
        if calls > 240:
            failures.append("request-limit")
            return route.abort()
        if not allowed(origin, case, req.method, req.url):
            if req.url != origin + "/api/analytics" or req.method != "POST":
                failures.append("unexpected-request")
            return route.abort()
        if req.resource_type == "media":  # No video playback in this test.
            return route.abort()
        path = urlsplit(req.url).path
        try:
            response = route.fetch(max_redirects=0, timeout=8000)
            require(response.status == 200, "redirect-or-http")
            if path in entries:
                require(hashlib.sha256(response.body()).digest() == entries[path], "entry-hash")
                loaded.add(path)
            if path == "/api/inquiries/availability":
                require(response.json().get("enabled") is inquiries, "inquiry-configuration")
                loaded.add(path)
            if path in ("/api/showcase", "/api/projects/" + case):
                loaded.add(path)
            if req.resource_type == "document":
                body = response.text()
                require(all(f'"{asset}"' in body for asset in entries), "entry-reference")
                require(f'<meta name="yc-origin" content="{origin}">' in body
                        and f'rel="canonical" href="{origin}{path}"' in body, "proxy-origin")
            route.fulfill(response=response)
        except CheckFailed as error:
            failures.append(str(error))
            route.abort()
        except Exception:
            failures.append("transport-or-content")
            route.abort()

    ctx.route("**/*", serve)
    page = ctx.new_page()
    page.on("pageerror", lambda _: failures.append("page-error"))
    page.set_default_timeout(9000)
    step = "home"
    try:
        with page.expect_response(origin + "/api/inquiries/availability"):
            page.goto(origin + "/", wait_until="domcontentloaded")
            page.locator("#home-intro").wait_for()
        require(set(entries) <= loaded and "/api/showcase" in loaded, "entry-or-showcase")
        step = "consultation"
        page.locator('.ocean-sticky-cta[href="#contact"]').first.click()
        page.wait_for_url(origin + "/#contact", wait_until="commit")
        page.locator("#contact .contact-intro").wait_for()
        page.wait_for_function("""() => {
            const box = document.querySelector('#contact').getBoundingClientRect()
            return box.top < innerHeight && box.bottom > 0
        }""")
        if wechat in ("id", "both"):
            page.locator("#contact .contact-wechat button").wait_for()
        if wechat in ("qr", "both"):
            page.locator('#contact a[href="#footer-contact"]').click()
            image = '#footer-contact img[alt="微信咨询二维码"]'
            page.locator(image).wait_for()
            page.locator(image).scroll_into_view_if_needed()
            page.wait_for_function("s => document.querySelector(s)?.naturalWidth > 0", arg=image)
        step = "inquiry-ui"
        form = page.locator("#contact .yc-inquiry")
        if inquiries:
            form.locator("summary").click()
            consent = form.locator('input[name="consent"][required]')
            consent.wait_for()
            require(not consent.is_checked(), "consent-default")
            form.locator('input[name="wechat"][required]').wait_for()
            form.locator('button[type="submit"]').wait_for()
        else:
            require(form.count() == 0, "unexpected-inquiry-form")
        require("/api/inquiries/availability" in loaded, "inquiry-unconfirmed")
        step = "published-case"
        page.goto(origin + "/cases/" + case, wait_until="domcontentloaded")
        page.locator(".kr-preview h1").wait_for()
        require("/api/projects/" + case in loaded, "case-api")
        step = "published-cover"
        image = '.kr-main .kr-art img[src^="/api/files/"]'
        page.locator(image).wait_for()
        page.wait_for_function("s => document.querySelector(s)?.naturalWidth > 0", arg=image)
        if failures:
            raise CheckFailed(failures[0])
    except CheckFailed as error:
        raise CheckFailed(failures[0] if failures else str(error)) from None
    except Exception:
        raise CheckFailed(failures[0] if failures else step) from None
    finally:
        ctx.close()


def main():
    result = {"scope": "public-ui-only", "ok": False, "passedWidths": []}
    try:
        args = config(os.environ)
        entries = entry_files()
    except (CheckFailed, OSError, UnicodeError) as error:
        result["reason"] = str(error) if isinstance(error, CheckFailed) else "candidate-files"
        print(json.dumps(result))
        return 2
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome")
            for width in (390, 1440):
                verify(browser, *args, width, entries)
                result["passedWidths"].append(width)
            browser.close()
        result["ok"] = True
    except CheckFailed as error:
        result["reason"] = str(error)
    except Exception:
        result["reason"] = "browser"
    print(json.dumps(result))
    return 0 if result["ok"] else 1


if __name__ == "__main__":
    sys.exit(main())

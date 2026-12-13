"""Run after npm run build. Chrome, isolated synthetic origin and API. No live data."""
from base64 import b64encode
from pathlib import Path
from time import time
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

dist = Path("dist").resolve()
key = dict(draftScope="a" * 64, secret=b64encode(b"k" * 32).decode(), expires=int(time() * 1000) + 600000)
page_data = dict(revision=1, versions={}, page=1, pages=1, total=0,
                 counts=dict(total=0, draft=0, published=0, featured=0),
                 byZone={}, byCategory={}, data=dict(cases=[], categories=[]))
writes = []


def serve(route):
    url = urlsplit(route.request.url)
    if url.netloc != "drafts.test":
        return route.abort()
    path = url.path
    if path.startswith("/api/"):
        if route.request.method != "GET":
            writes.append((route.request.method, path))
            return route.fulfill(json={"ok": True})
        if path == "/api/admin/session":
            return route.fulfill(json=dict(ok=True, name="admin", role="owner", draftScope=key["draftScope"]))
        if path == "/api/admin/projects":
            return route.fulfill(json=page_data)
        if path == "/api/admin/draft-key":
            return route.fulfill(json=key)
        return route.fulfill(status=404, json={})
    file = (dist / ("index.html" if path == "/admin/cases" else path.lstrip("/"))).resolve()
    if dist not in file.parents or not file.is_file():
        return route.abort()
    return route.fulfill(path=file, content_type="text/javascript" if file.suffix == ".js" else None)


def start(context):
    page = context.new_page()
    page.set_default_timeout(8000)
    page.goto("https://drafts.test/admin/cases", wait_until="domcontentloaded")
    page.get_by_role("button", name="新建项目", exact=True).click()
    return page


with sync_playwright() as p, p.chromium.launch(channel="chrome") as browser:
    context = browser.new_context(reduced_motion="reduce")
    context.route("**/*", serve)
    a, b = start(context), start(context)
    for page in (a, b):
        expect(page.get_by_label("项目名称")).to_be_visible()
    for page, title in ((a, "First private note"), (b, "Second private note")):
        page.get_by_label("项目名称").fill(title)
        expect(page.get_by_text("已加密保存到本机", exact=False)).to_be_visible()
    expect(a.get_by_text("另一个标签页也在编辑", exact=False)).to_be_visible()
    assert "private note" not in a.evaluate("JSON.stringify(localStorage)")
    a.close()
    b.close()
    c = start(context)
    expect(c.get_by_role("button", name="恢复到编辑器")).to_have_count(2)
    c.locator("article", has_text="First private note").get_by_role("button", name="恢复到编辑器").click()
    expect(c.get_by_label("项目名称")).to_have_value("First private note")
    assert not writes, writes
    d = start(context)
    expect(d.get_by_role("button", name="恢复到编辑器")).to_have_count(2)
    d.locator("button[aria-label='退出登录']:visible").first.click()
    d.get_by_role("dialog").get_by_role("button", name="退出登录", exact=True).click()
    for page in (c, d):
        expect(page.get_by_role("heading", name="登录管理中心")).to_be_visible()
        assert not page.evaluate("Object.keys(localStorage).some(k => k.startsWith('yc:editor:v2:'))")
    assert writes == [("POST", "/api/logout")], writes
print("PASS editor: encrypted close/reopen, tab isolation, explicit recovery, no autosubmit, cross-tab logout")

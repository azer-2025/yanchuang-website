"""After npm run build: python scripts/check-public-pagination.py. No live service or DB."""
import json
from pathlib import Path
from subprocess import check_output
from urllib.parse import urlsplit, parse_qsl

from playwright.sync_api import expect, sync_playwright

origin = "https://catalog.test"
dist = Path("dist").resolve()
db = json.loads(check_output(["node", "--input-type=module", "-e", """
import {createServer} from 'vite'
const vite=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true}})
try { console.log(JSON.stringify((await vite.ssrLoadModule('/src/prototype/demoSeed.ts')).seed())) }
finally { await vite.close() }
"""]))
projects = [dict(db["cases"][0], id=f"test-{i}", title=f"Fixture {i}", status="published",
                 stack="C++", category="system", zone="software") for i in range(13)]
images = [f"/api/files/00000000-0000-4000-8000-{i:012d}" for i in range(13)]
for project, image in zip(projects, images):
    project["cover"] = dict(id=image.split("/")[-1], kind="image", src=image, name="Fixture image")
snapshot = dict(revision=1, data=dict(db, cases=projects[:4], publishedByZone={"software": 13}))
requests = []
errors = []
chunks = set()


def check_chunks(*expected):
    names = {"Studio", "OceanHome", "CaseArchive", "ProjectLibrary", "ProjectDetail", "CaseBrowser"}
    assert chunks & names == set(expected), chunks


def serve(route):
    url = urlsplit(route.request.url)
    if url.netloc != "catalog.test":
        return route.abort()
    path = url.path
    if path.startswith("/assets/") and path.endswith(".js"):
        chunks.add(Path(path).name.split("-")[0])
    if path.startswith("/api/"):
        requests.append(path + "?" + url.query)
        if path in images:
            if path == images[2] or (path == images[1] and url.query):
                return route.fulfill(status=404)
            return route.fulfill(content_type="image/svg+xml",
                                 body='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="18"/>')
        if path == "/api/showcase":
            return route.fulfill(json=snapshot)
        if path == "/api/projects":
            params = dict(parse_qsl(url.query))
            assert params.get("limit") == "6"
            q = params.get("q", "")
            if q == "fail":
                return route.fulfill(status=503, json={})
            matches = [p for p in projects if q in p["title"]]
            pages = max(1, (len(matches) + 5) // 6)
            number = min(pages, int(params["page"]))
            data = dict(db, cases=matches[6 * (number-1):6 * number])
            return route.fulfill(json=dict(revision=1, data=data, page=number, pages=pages,
                                           total=len(matches), limit=6, categories=["system"], tags=["C++"]))
        if path.startswith("/api/projects/"):
            return route.fulfill(json={"project": next(p for p in projects if path.endswith("/" + p["id"]))})
        return route.fulfill(status=204)
    file = (dist / path.lstrip("/")).resolve()
    if route.request.resource_type == "document":
        file = dist / "index.html"
    if file.is_relative_to(dist) and file.is_file():
        return route.fulfill(path=file, content_type="text/javascript" if file.suffix == ".js" else None)
    return route.fulfill(status=404)


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="chrome")
    page = browser.new_page(reduced_motion="reduce")
    page.route("**/*", serve)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(origin + "/cases?view=all&zone=software&category=system&tech=C%2B%2B", wait_until="domcontentloaded")
    cards = page.locator(".kr-card")
    expect(cards).to_have_count(6)
    check_chunks("ProjectLibrary")
    for i in range(3):
        cards.nth(i).scroll_into_view_if_needed()
    expect(cards.first.locator(".kr-art img")).to_have_attribute("src", images[0] + "?variant=card")
    expect(cards.nth(1).locator(".kr-art img")).to_have_attribute("src", images[1])
    expect(cards.nth(2).locator(".kr-art img")).to_have_count(0)
    assert images[0] + "?" not in requests
    assert requests.count(images[2] + "?variant=card") == requests.count(images[2] + "?") == 1
    assert any("page=1&limit=6&zone=software&category=system&tech=C%2B%2B" in r for r in requests)
    assert not any(r.startswith("/api/projects/") for r in requests)
    page.locator(".kr-segments button").last.click()
    expect(cards).to_have_count(1)
    expect(cards).to_contain_text("Fixture 12")
    cards.locator("a").first.click()
    expect(page.locator(".kr-preview")).to_be_visible()
    expect(page.locator(".kr-main .kr-art img")).to_have_attribute("src", images[12])
    assert "/api/projects/test-12?" in requests
    check_chunks("ProjectLibrary", "ProjectDetail")
    page.go_back()
    expect(cards).to_have_count(1)
    assert "page=3" in page.url
    search = page.locator('.kr input[type="search"]')
    search.fill("Fixture 7")
    expect(cards).to_contain_text("Fixture 7")
    assert "page=" not in page.url
    search.fill("none")
    expect(page.get_by_text("没有匹配的案例")).to_be_visible()
    search.fill("fail")
    expect(page.locator("#case-results .site-status button")).to_be_visible()
    search.fill("")
    expect(cards).to_have_count(6)
    page.set_viewport_size({"width": 390, "height": 844})
    chunks.clear()
    page.goto(origin + "/other", wait_until="domcontentloaded")
    expect(page.locator(".p-case-grid > *")).to_have_count(6)
    expect(page.locator(".p-case-cover img").first).to_have_attribute("src", images[0] + "?variant=card")
    page.locator(".kr-segments button").last.click()
    expect(page.locator(".p-case-grid > *")).to_have_count(1)
    check_chunks("CaseBrowser")
    page.goto(origin + "/directions/software", wait_until="domcontentloaded")
    expect(page.locator('a[href="#case-results"] span').first).to_have_text("13")
    chunks.clear()
    page.goto(origin + "/", wait_until="domcontentloaded")
    expect(page.locator("#home-intro")).to_be_visible()
    check_chunks("OceanHome")
    assert not errors, errors

    # Simulate a stale document requesting a route removed by a new deploy.
    chunks.clear()
    pattern = "**/assets/CaseArchive-*.js"
    page.route(pattern, lambda route: route.fulfill(status=404))
    page.goto(origin + "/cases", wait_until="domcontentloaded")
    retry = page.get_by_role("button", name="刷新页面")
    expect(retry).to_be_visible()
    page.unroute(pattern)
    retry.click()
    expect(page.locator(".case-archive-layer[data-case-base=true]")).to_be_visible()
    check_chunks("CaseArchive")
    browser.close()
    print("PASS: bounded showcase, pagination, facets, search, error, detail, Back, other, direction, home")

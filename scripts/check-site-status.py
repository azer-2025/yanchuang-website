"""Browser regression checks for P1-05. Requires Python Playwright and Chrome."""
from sys import argv

from playwright.sync_api import expect, sync_playwright


def check(browser, origin, snapshot, project):
    snapshot_api = origin + "/api/showcase"
    detail_route = "/cases/" + project["id"]
    detail_api = origin + "/api/projects" + "/" + project["id"]

    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.set_default_timeout(12000)
    snapshot_requests = []
    page.route(snapshot_api, lambda route: snapshot_requests.append(route))
    page.goto(origin + "/", wait_until="domcontentloaded")
    expect(page.get_by_role("status").filter(has_text="正在加载")).to_be_visible()
    assert snapshot_requests, "initial public snapshot request missing"
    for request in snapshot_requests:
        try:
            request.fulfill(json=snapshot)
        except Exception as error:
            if "Invalid InterceptionId" not in str(error):
                raise
    expect(page.locator("#home-intro")).to_be_visible()
    page.unroute(snapshot_api)
    page.route(snapshot_api, lambda route: route.fulfill(status=503, json={"message": "INTERNAL_ONLY"}))
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#home-intro")).to_be_visible()
    expect(page.get_by_role("button", name="重试", exact=False).first).to_be_visible()
    assert "INTERNAL_ONLY" not in page.locator("body").inner_text()
    page.unroute(snapshot_api)
    page.route(snapshot_api, lambda route: route.fulfill(json=snapshot))
    page.get_by_role("button", name="重试", exact=False).first.click()
    expect(page.get_by_role("button", name="重试", exact=False)).to_have_count(0)

    page.goto(origin + "/p105-route-does-not-exist", wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="没有找到这个页面")).to_be_visible()

    detail_status = 200
    detail_requests = []

    def deliver_detail(route):
        detail_requests.append(detail_status)
        if detail_status == 200:
            route.fulfill(json={"project": project})
        elif detail_status == 404:
            route.fulfill(status=404, json={"message": "INTERNAL_ONLY"})
        else:
            route.fulfill(status=503, json={"message": "INTERNAL_ONLY"})

    page.route(detail_api, deliver_detail)
    page.goto(origin + detail_route, wait_until="domcontentloaded")
    expect(page.locator(".kr-preview")).to_be_visible()
    detail_status = 404
    detail_requests.clear()
    page.reload(wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="没有找到这个项目")).to_be_visible()
    expect(page.locator(".kr-preview")).to_have_count(0)
    # React dev StrictMode can start a request before its first effect cleanup.
    # The unit suite asserts just one attempt for an authoritative response.
    assert detail_requests in ([404], [404, 404]), detail_requests
    detail_status = 503
    page.reload(wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="项目暂时无法加载")).to_be_visible()
    detail_status = 200
    page.get_by_role("button", name="重试", exact=False).first.click()
    expect(page.locator(".kr-preview")).to_be_visible()
    page.close()

    cold = browser.new_page()
    cold.set_default_timeout(12000)
    failures = []

    def fail(route):
        failures.append(route.request.url)
        route.fulfill(status=503, json={"message": "INTERNAL_ONLY"})

    cold.route(snapshot_api, fail)
    cold.goto(origin + "/", wait_until="domcontentloaded")
    expect(cold.get_by_role("button", name="重试", exact=False).first).to_be_visible()
    assert len(failures) in (2, 3), failures  # one extra aborted effect is possible in dev
    assert "INTERNAL_ONLY" not in cold.locator("body").inner_text()
    cold.unroute(snapshot_api)
    cold.route(snapshot_api, lambda route: route.fulfill(json=snapshot))
    cold.get_by_role("button", name="重试", exact=False).first.click()
    expect(cold.locator("#home-intro")).to_be_visible()
    cold.close()

    chunk = browser.new_page()
    chunk.set_default_timeout(12000)
    paths = ("**/src/prototype/App.tsx*", "**/assets/App-*.js")
    for path in paths:
        chunk.route(path, lambda route: route.abort())
    chunk.goto(origin + "/", wait_until="domcontentloaded")
    expect(chunk.get_by_role("heading", name="页面暂时无法显示")).to_be_visible()
    for path in paths:
        chunk.unroute(path)
    chunk.get_by_role("button", name="重试").click()
    expect(chunk.locator("#home-intro")).to_be_visible()
    chunk.close()


if __name__ == "__main__":
    url = argv[1].rstrip("/") if len(argv) > 1 else "http://localhost:5173"
    with sync_playwright() as playwright:
        api = playwright.request.new_context()
        response = api.get(url + "/api/showcase")
        assert response.ok, "local demo API must be running to obtain a public fixture"
        snapshot = response.json()
        project = next(case for case in snapshot["data"]["cases"] if case["status"] == "published")
        response = api.get(url + "/api/projects/" + project["id"])
        assert response.ok
        project = response.json()["project"]
        api.dispose()
        with playwright.chromium.launch(channel="chrome") as chrome:
            check(chrome, url, snapshot, project)
        print("PASS: loading, cached refresh recovery, page/detail 404s, bounded retries and chunk recovery")

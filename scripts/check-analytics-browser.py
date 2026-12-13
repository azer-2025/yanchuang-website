"""P2-02 browser smoke check. All analytics writes are intercepted by the test."""
from sys import argv
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


def check(chromium, origin):
    for private in (False, True):
        page = chromium.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        page.set_default_timeout(10000)
        if private:
            page.add_init_script("Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true})")
        events = []

        def save(route):
            if route.request.method != "POST":
                route.abort()
                return
            events.append(route.request.post_data_json)
            route.fulfill(status=201, json={"ok": True})

        page.route("**/api/analytics", save)
        page.goto(origin + "/cases?view=all", wait_until="domcontentloaded")
        search = page.get_by_role("searchbox", name="搜索案例")
        expect(search).to_be_visible()
        query = "zzzx-identifying-test-13900000000"
        if private:
            search.fill(query)
            page.wait_for_timeout(1100)
            assert not events, "GPC must suppress every analytics event"
        else:
            def event_of(kind):
                return lambda response: response.url.endswith("/api/analytics") and response.request.method == "POST" and response.request.post_data_json.get("kind") == kind

            with page.expect_response(event_of("search")) as captured:
                search.fill(query)
            search_data = captured.value.request.post_data_json
            expect(page.get_by_text("没有匹配的案例", exact=True)).to_be_visible()
            assert search_data["empty"] is True and search_data["topic"] == "其他", search_data
            assert any(event["kind"] == "view" and event["page"] == "library" for event in events), events
            assert all(query not in str(event) and "13900000000" not in str(event) for event in events), events
            with page.expect_response(event_of("click")) as clicked:
                page.locator('footer a[href="/#contact"]').click()
            assert clicked.value.request.post_data_json["page"] == "library"
        page.close()


def check_dashboard(playwright, browser, origin):
    client = playwright.request.new_context()
    response = client.get(origin + "/api/projects")
    assert response.ok, "A local public fixture is required"
    snapshot = response.json()
    client.dispose()
    requests = []
    fixtures = {
        "daily": [{"day": "2026-01-01", "visitors": 2, "views": 5, "details": 1,
                   "clicks": 2, "qr": 1, "searches": 2, "empty": 1}],
        "pages": [{"page": "home", "project": "", "title": None, "views": 5, "clicks": 2,
                   "qr": 1, "visitors": 2, "converted": 1}],
        "terms": [{"topic": "Java", "searches": 2, "empty": 1}],
    }
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(10000)

    def admin(route):
        path = urlsplit(route.request.url)
        assert route.request.method == "GET"
        if path.path.endswith("/analytics"):
            requests.append(parse_qs(path.query)["days"][0])
            route.fulfill(json=fixtures)
        elif path.path.endswith("/session"):
            route.fulfill(json={"ok": True, "role": "owner", "name": "admin", "draftScope": "fixture-admin-scope"})
        else:
            cases = snapshot["data"]["cases"]
            published = sum(row.get("status") == "published" for row in cases)
            page_data = {**snapshot, "data": {**snapshot["data"], "cases": cases[:8]},
                         "page": 1, "pages": max(1, (len(cases) + 7) // 8), "limit": 8,
                         "total": len(cases), "byCategory": {}, "byZone": {},
                         "counts": {"total": len(cases), "published": published,
                                    "draft": len(cases) - published, "featured": 0}}
            route.fulfill(json=page_data)

    page.route("**/api/admin/**", admin)
    page.goto(origin + "/admin/analytics", wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="经营统计")).to_be_visible()
    expect(page.get_by_text("50.0%", exact=True)).to_be_visible()
    assert requests and requests[-1] == "7", requests
    with page.expect_response(lambda response: "/api/admin/analytics?days=30" in response.url):
        page.get_by_role("button", name="近 30 天").click()
    expect(page.get_by_text("50.0%", exact=True)).to_be_visible()
    assert requests[-1] == "30", requests
    page.close()


if __name__ == "__main__":
    url = argv[1].rstrip("/") if len(argv) > 1 else "http://localhost:5173"
    with sync_playwright() as playwright:
        with playwright.chromium.launch(channel="chrome") as chrome:
            check(chrome, url)
            check_dashboard(playwright, chrome, url)
    print("PASS: browser analytics integration, search privacy and privacy-control opt-out and dashboard filters")

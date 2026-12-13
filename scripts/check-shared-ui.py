"""P2-01 smoke check of the shared admin controls; use a mocked admin response."""
from sys import argv

from playwright.sync_api import expect, sync_playwright


def run(playwright, origin):
    api = playwright.request.new_context()
    response = api.get(origin + "/api/projects")
    assert response.ok, "A local public fixture is required"
    snapshot = response.json()
    assert snapshot["data"]["cases"], "A project list is required"
    api.dispose()
    with playwright.chromium.launch(channel="chrome") as browser:
        page = browser.new_page(reduced_motion="reduce")
        page.set_default_timeout(10000)
        writes = []

        def route_admin(route):
            request = route.request
            if request.method not in ("GET", "HEAD"):
                writes.append(request.method)
                route.abort()
            elif request.url.endswith("/api/admin/projects"):
                route.fulfill(json=snapshot)
            else:
                route.fulfill(json={"ok": True})

        page.route("**/api/admin/**", route_admin)
        page.goto(origin + "/admin/cases", wait_until="domcontentloaded")
        expect(page.get_by_role("heading", name="项目管理")).to_be_visible()
        select = page.get_by_role("combobox", name="筛选专业方向")
        select.focus()
        select.press("ArrowDown")
        expect(select).to_have_attribute("aria-expanded", "true")
        expect(page.get_by_role("listbox")).to_be_visible()
        select.press("Escape")
        expect(select).to_have_attribute("aria-expanded", "false")

        delete = page.get_by_role("button", name="删除", exact=False).first
        delete.click()
        dialog = page.get_by_role("dialog", name="删除项目？")
        expect(dialog).to_be_visible()
        expect(dialog.get_by_role("button", name="取消")).to_be_focused()
        page.keyboard.press("Escape")
        expect(dialog).to_have_count(0)
        delete.click()
        expect(dialog).to_be_visible()
        dialog.get_by_role("button", name="取消").click()
        expect(dialog).to_have_count(0)
        assert not writes, writes


if __name__ == "__main__":
    url = argv[1].rstrip("/") if len(argv) > 1 else "http://localhost:5173"
    with sync_playwright() as playwright:
        run(playwright, url)
    print("PASS: shared dropdown keyboard navigation and native confirmation cancellation")

"""P2-01 smoke check of the shared admin controls; use a mocked admin response."""
from sys import argv
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright


def run(playwright, origin):
    projects = [dict(id=str(i), title=f"测试项目{i}", major="工程", updated="2026-01-01",
                     zone="software", category="example", status="draft" if i == 9 else "published")
                for i in range(1, 10)]
    queries = []
    with playwright.chromium.launch(channel="chrome") as browser:
        page = browser.new_page(reduced_motion="reduce")
        page.set_default_timeout(10000)
        writes = []

        def route_admin(route):
            request = route.request
            path = urlsplit(request.url)
            if request.method not in ("GET", "HEAD"):
                writes.append(request.method)
                route.abort()
            elif path.path == "/api/admin/projects":
                query = parse_qs(urlsplit(request.url).query)
                assert query.get("limit") == ["8"], query
                queries.append(query)
                q = query.get("q", [""])[0]
                if q == "异常" and queries.count(query) <= 2:
                    return route.fulfill(status=503, json={"message": "INTERNAL_ONLY"})
                items = [p for p in projects if q in p["title"]]
                draft = sum(p["status"] == "draft" for p in items)
                counts = dict(total=len(items), draft=draft, published=len(items)-draft, featured=0)
                status = query["status"][0]
                matches = [p for p in items if status in ("all", p["status"])]
                pages = max(1, (len(matches)+7)//8)
                current = min(pages, int(query["page"][0]))
                rows = matches[(current-1)*8:current*8]
                route.fulfill(json=dict(revision=1, versions={p["id"]: 1 for p in rows},
                                        page=current, pages=pages, total=len(matches),
                                        counts=counts, byZone={"software": 8}, byCategory={"example": 9},
                                        data=dict(cases=rows, categories=[dict(id="example", name="测试", zone="software")])))
            elif path.path.endswith("/session"):
                route.fulfill(json={"ok": True, "role": "owner", "name": "admin"})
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
        rows = page.locator(".yc-row")
        expect(rows).to_have_count(8)
        checkbox = page.get_by_role("checkbox", name="选择项目：测试项目1", exact=True)
        checkbox.check()
        withdrawal = page.get_by_role("button", name="批量撤下", exact=True)
        withdrawal.click()
        bulk_dialog = page.get_by_role("dialog", name="确认撤下 1 个项目？")
        expect(bulk_dialog).to_be_visible()
        bulk_dialog.get_by_role("button", name="取消", exact=True).click()
        expect(bulk_dialog).to_have_count(0)
        expect(checkbox).to_be_checked()
        page.get_by_role("button", name="下一页").click()
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("测试项目9")
        expect(withdrawal).to_be_disabled()
        expect(page.get_by_role("checkbox", name="选择项目：测试项目9", exact=True)).not_to_be_checked()
        assert queries[-1]["page"] == ["2"]
        search = page.get_by_placeholder("搜索项目、专业或技术")
        search.fill("测试项目1")
        expect(rows.first).to_contain_text("测试项目1")
        assert queries[-1]["page"] == ["1"]
        search.fill("异常")
        expect(page.get_by_role("alert")).to_contain_text("稍后重试")
        assert "INTERNAL_ONLY" not in page.locator("body").inner_text()
        assert queries.count(queries[-1]) == 2
        page.get_by_role("button", name="重试", exact=True).click()
        expect(page.get_by_text("没有匹配的项目")).to_be_visible()
        search.fill("")
        expect(rows).to_have_count(8)
        page.get_by_role("button", name="草稿 1", exact=True).click()
        expect(rows).to_have_count(1)
        expect(rows.first).to_contain_text("测试项目9")
        assert queries[-1]["status"] == ["draft"]
        assert not writes, writes

        # Every write is intercepted and aborted by route_admin. A dropped response
        # cannot tell us whether the batch committed; keep the selection, never replay.
        draft = page.get_by_role("checkbox", name="选择项目：测试项目9", exact=True)
        draft.check()
        page.get_by_role("button", name="批量发布", exact=True).click()
        page.get_by_role("dialog").get_by_role("button", name="确认发布", exact=True).click()
        expect(page.get_by_role("alert")).to_contain_text("避免重复提交")
        expect(draft).to_be_checked()
        assert writes == ["PATCH"], writes


if __name__ == "__main__":
    url = argv[1].rstrip("/") if len(argv) > 1 else "http://localhost:5173"
    with sync_playwright() as playwright:
        run(playwright, url)
    print("PASS: shared dropdown keyboard navigation and confirmation cancellation and bounded admin pagination/search/retry")

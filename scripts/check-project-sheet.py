"""Build first. No live site, user data, Excel installation, or DB required."""
from io import BytesIO
from pathlib import Path
from urllib.parse import urlsplit, parse_qs
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED
from playwright.sync_api import expect, sync_playwright

dist = Path("dist").resolve()
origin = "https://sheets.test"
sheet = "xl/worksheets/sheet1.xml"
category = dict(id="demo", name="分类例子", zone="software")
requests = []
projects = [dict(id=str(i), title=f"=1+{i}", updated="2026-03-01", major="测试", category="demo",
                 stack="Java", tags="a,b", summary="<XML> & 文字", zone="software", features="",
                 featured=False, status="draft") for i in range(27)]


def serve(route):
    req = route.request
    url = urlsplit(req.url)
    if url.netloc != "sheets.test":
        return route.abort()
    if url.path == "/api/admin/session":
        return route.fulfill(json=dict(name="admin", role="owner", ok=True))
    if url.path == "/api/admin/projects":
        query = parse_qs(url.query)
        limit, page = int(query["limit"][0]), int(query["page"][0])
        assert limit in (8, 25)
        rows = projects[(page-1)*limit:page*limit]
        return route.fulfill(json=dict(data=dict(categories=[category], cases=rows), revision=1,
                                       counts=dict(total=27, published=0, draft=27, featured=0),
                                       page=page, total=27, pages=(27+limit-1)//limit,
                                       byZone={"software":27}, byCategory={"demo":27}))
    if url.path == "/api/admin/projects/import":
        body = req.post_data_json
        requests.append(body)
        if body["action"] == "preview":
            return route.fulfill(json=dict(revision=1, rows=body["rows"]))
        return route.fulfill(json=dict(revision=2, created=1))
    path = dist / "index.html" if req.resource_type == "document" else (dist / url.path[1:]).resolve()
    if path.is_relative_to(dist) and path.is_file():
        return route.fulfill(path=path, content_type="text/javascript" if path.suffix == ".js" else None)
    return route.abort()


def modify(template, xml, extra=None):
    data = BytesIO()
    with ZipFile(BytesIO(template)) as src, ZipFile(data, "w", ZIP_DEFLATED) as out:
        for name in src.namelist():
            value = src.read(name)
            if name == sheet:
                value = value.replace(b"</sheetData>", (xml+"</sheetData>").encode())
            out.writestr(name, value)
        if extra:
            out.writestr(*extra)
    return dict(name="projects.xlsx", mimeType="application/octet-stream", buffer=data.getvalue())


with sync_playwright() as p, p.chromium.launch(channel="chrome") as browser:
    page = browser.new_page(reduced_motion="reduce")
    page.set_default_timeout(8000)
    page.route("**/*", serve)
    page.goto(origin + "/admin/cases")
    page.locator("details.yc-sheet > summary").click()

    def get_file(label):
        with page.expect_download() as download:
            page.get_by_role("button", name=label, exact=True).click()
        return download.value.path().read_bytes()

    exported = get_file("导出清单（27）")
    with ZipFile(BytesIO(exported)) as book:
        root = ET.fromstring(book.read(sheet))
        assert len(root.findall(".//{*}row")) == 28
        assert root.find(".//{*}f") is None
        assert root.find(".//{*}c[@r='A28']//{*}t").text == "=1+26"
        assert root.find(".//{*}c[@r='D2']//{*}t").text == "<XML> & 文字"

    template = get_file("下载导入模板")
    with ZipFile(BytesIO(template)) as book:
        assert "分类例子" in book.read("xl/worksheets/sheet2.xml").decode()
    picker = page.locator("input[accept='.xlsx']")
    picker.set_input_files(modify(template, '<row r="2"><c r="A2"><f>1+1</f><v>2</v></c></row>'))
    expect(page.get_by_role("alert")).to_contain_text("公式")
    picker.set_input_files(modify(template, "", ("xl/vbaProject.bin", "unused")))
    expect(page.get_by_role("alert")).to_contain_text("附件")
    picker.set_input_files(modify(template, "", ("xl/sharedStrings.xml", "a" * 4_300_000)))
    expect(page.get_by_role("alert")).to_contain_text("模板")
    assert not requests
    sample = ('<row r="5"><c r="A5" t="s"><v>0</v></c>'
              '<c r="C5" t="inlineStr"><is><t>demo</t></is></c></row>')
    strings = ('<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
               '<si><t>项目示例</t></si></sst>')
    picker.set_input_files(modify(template, sample, ("xl/sharedStrings.xml", strings)))
    expect(page.get_by_text("第 5 行 · 项目示例 · 分类例子")).to_be_visible()
    assert [r["action"] for r in requests] == ["preview"]
    assert requests[0]["rows"][0] == dict(row=5, title="项目示例", major="", category="demo",
                                          summary="", stack="", tags="", features="")
    apply = page.get_by_role("button", name="导入为草稿")
    apply.click()
    page.get_by_role("button", name="取消", exact=True).click()
    assert len(requests) == 1
    apply.click()
    page.get_by_role("button", name="确认导入").click()
    expect(apply).to_have_count(0)
    assert requests[1] == dict(requests[0], action="create-drafts")
    print("PASS workbook download, text safety, multi-page export, validation, preview, cancel and confirm")

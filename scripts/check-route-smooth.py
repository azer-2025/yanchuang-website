"""Run after pnpm build: python scripts/check-route-smooth.py. Offline, real dist UI."""
import asyncio
import json
from pathlib import Path
from subprocess import check_output
from urllib.parse import urlsplit

from playwright.async_api import async_playwright, expect

ORIGIN = "https://routes.test"
LIBRARY = "/cases?view=all"
HOME = "/#home-intro"
DIST = Path("dist").resolve()


def demo():
    return json.loads(check_output(["node", "--input-type=module", "-e", """
import {createServer} from 'vite'
const vite = await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false,ws:false},optimizeDeps:{noDiscovery:true}})
try { console.log(JSON.stringify((await vite.ssrLoadModule('/src/prototype/demoSeed.ts')).seed())) }
finally { await vite.close() }
"""]))


# Sample painted states, not just the eventual destination: a 180 ms curtain
# can cover the entire page and disappear before a normal locator assertion.
WATCH = """
let seen = false;
window.routeStats = {frames:0, locked:0, blank:0, blur:0, minOpacity:1};
function sample() {
  const stage = document.querySelector('.sea-route-stage');
  const content = document.querySelector('.kr, #home-intro, .site-status[role=status]');
  if (content) seen = true;
  if (seen) {
    const stats = window.routeStats;
    stats.frames++;
    if (!content || !content.checkVisibility({opacityProperty:true,visibilityProperty:true})
        || content.getBoundingClientRect().bottom <= 0 || content.getBoundingClientRect().top >= innerHeight) stats.blank++;
    const root = document.querySelector('.prototype-app');
    if ([document.documentElement, document.body, root, stage].some(element => element &&
        (element.inert || getComputedStyle(element).pointerEvents === 'none'
         || (element !== stage && ['hidden','clip'].includes(getComputedStyle(element).overflowY))))) stats.locked++;
    if (stage) stats.minOpacity = Math.min(stats.minOpacity, Number(getComputedStyle(stage).opacity));
    for (const layer of document.querySelectorAll('.prototype-app > *, #root > *')) {
      const style = getComputedStyle(layer);
      if (style.position === 'fixed' && style.backdropFilter.includes('blur(') &&
          layer.offsetHeight >= innerHeight * .9 && layer.offsetWidth >= innerWidth * .9)
        stats.blur = Math.max(stats.blur, Number(style.opacity));
    }
  }
  requestAnimationFrame(sample);
}
requestAnimationFrame(sample);
"""


async def exercise(browser, db, mobile, reduced, direct):
    label = f"{'mobile' if mobile else 'desktop'} {'reduce' if reduced else 'motion'} {'direct' if direct else 'cross'}"
    page = await browser.new_page(
        viewport={"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900},
        is_mobile=mobile, has_touch=mobile, reduced_motion="reduce" if reduced else "no-preference",
        service_workers="block")
    page.set_default_timeout(10000)
    errors, documents = [], []
    requested, release = asyncio.Event(), asyncio.Event()

    async def serve(route):
        request = route.request
        path = urlsplit(request.url).path
        if not request.url.startswith(ORIGIN + "/"):
            return await route.abort()
        if path == "/api/showcase":
            return await route.fulfill(json=dict(revision=1, data=db))
        if path == "/api/projects":
            cases = db["cases"][:6]
            return await route.fulfill(json=dict(revision=1, data=dict(db, cases=cases), page=1,
                                                  pages=1, total=len(cases), limit=6, categories=[], tags=[]))
        if path == "/api/inquiries/availability":
            return await route.fulfill(json={"enabled": False})
        if path.startswith("/api/"):
            return await route.fulfill(status=204)
        if request.resource_type == "document":
            documents.append(path)
            path = "/index.html"
        file = (DIST / path.lstrip("/")).resolve()
        if not file.is_relative_to(DIST) or not file.is_file():
            return await route.fulfill(status=404)
        # CSS arriving after the initial paint used to animate the inactive
        # full-screen curtain from default opacity (1) to 0 on direct entry.
        if file.match("OceanHome-*.css"):
            await asyncio.sleep(.2)
        if file.match("OceanHome-*.js"):
            requested.set()
            await release.wait()
        await route.fulfill(path=file, content_type="text/javascript" if file.suffix == ".js" else None)

    await page.add_init_script(WATCH)
    page.on("pageerror", lambda error: errors.append(str(error)))
    await page.route("**/*", serve)  # Routing also disables the HTTP cache.
    brand = page.locator('.ocean-sticky-nav a[href="/#home-intro"]')
    click = brand.tap if mobile else brand.click

    async def home():
        await expect(page).to_have_url(ORIGIN + HOME)
        await expect(page.locator("#reference-title")).to_be_in_viewport()
        await expect(page.get_by_role("progressbar")).to_have_count(0)
        await page.wait_for_function("() => document.querySelector('.ocean-reference-surface')?.naturalWidth > 0")
        # A native history scroll can start after React has committed the anchor.
        await page.wait_for_timeout(300)
        top = await page.evaluate("scrollY")
        assert top < 2, (label, "home anchor drifted", top)

    try:
        await page.goto(ORIGIN + (HOME if direct else LIBRARY), wait_until="domcontentloaded")
        if not direct:
            await expect(page.locator(".kr-card").first).to_be_visible()
            await page.locator(".kr-card").last.scroll_into_view_if_needed()
            await page.wait_for_function("() => scrollY > 100")
            await page.evaluate("document.fonts.ready")
            scroll = await page.evaluate("scrollY")
            await click()
        await asyncio.wait_for(requested.wait(), 10)
        await page.wait_for_timeout(900)  # Actual route module unavailable for this interval.
        assert not await page.locator("#home-intro").count(), label
        if direct:
            await expect(page.locator(".site-status[role=status]").first).to_be_in_viewport()
        else:
            await expect(brand).to_be_in_viewport()
            await expect(page.get_by_role("progressbar")).to_be_visible()
            pending_scroll = await page.evaluate("scrollY")
            assert abs(pending_scroll - scroll) < 2, (label, "old page shifted", scroll, pending_scroll)
        release.set()
        await home()
        if not direct:
            for again in (page.go_forward, click):
                await page.go_back()
                await expect(page).to_have_url(ORIGIN + LIBRARY)
                await expect(page.locator(".kr-card").first).to_be_visible()
                restored = await page.evaluate("scrollY")
                assert abs(scroll - restored) < 2, (label, "library location lost", scroll, restored)
                await again()
                await home()
        stats = await page.evaluate("window.routeStats")
        print(label, stats, flush=True)
        assert len(documents) == 1 and not errors, (documents, errors)
        assert stats["frames"] > 0 and not stats["blank"] and not stats["locked"], (label, stats)
        assert stats["blur"] < .05 and stats["minOpacity"] >= (.99 if reduced else .5), (label, stats)
    finally:
        release.set()
        await page.close()


async def main():
    assert (DIST / "index.html").is_file(), "Build the site before running this check"
    db = demo()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome")
        for mobile, reduced in [(False, False), (True, False), (True, True), (False, True)]:
            for direct in [False, True]:
                await exercise(browser, db, mobile, reduced, direct)
        await browser.close()


if __name__ == "__main__":
    asyncio.run(main())

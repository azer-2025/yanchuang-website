"""Optional local regression check. Requires Python Playwright and Chrome."""
from collections import defaultdict
from sys import argv

from playwright.sync_api import sync_playwright


def check(browser, origin, width, height, reduced):
    page = browser.new_page(
        viewport={"width": width, "height": height},
        reduced_motion="reduce" if reduced else "no-preference",
    )
    page.set_default_timeout(10000)
    errors, videos = [], set()
    sizes = defaultdict(int)
    page.on("pageerror", lambda error: errors.append(str(error)))

    def record(request):
        if request.url.endswith((".mp4", ".webm")):
            videos.add(request.url.split("/")[-1])

    page.on("request", record)
    session = page.context.new_cdp_session(page)
    session.send("Network.enable")

    def received(event):
        sizes[event["requestId"]] += event["dataLength"]

    session.on("Network.dataReceived", received)
    page.goto(origin + "/", wait_until="domcontentloaded")
    page.wait_for_selector("#home-intro")
    page.wait_for_timeout(5000)
    profile = "portrait" if width < height else "wide"
    print(width, "reduce" if reduced else "animate", sum(sizes.values()), "decoded bytes", videos)
    assert videos == (set() if reduced else {profile + "-surface.mp4"}), videos

    def check_layer(phase):
        page.wait_for_function("""phase => {
          const v = document.querySelector('video[data-ocean-layer=current]');
          return v && v.currentSrc.endsWith('-' + phase + '.mp4') && v.readyState >= 2 &&
            (phase === 'dive' ? !v.seeking && Math.abs(v.currentTime - 3.35) < .05 : !v.paused);
        }""", arg=phase)

    def scroll_to(fraction):
        page.evaluate("""fraction => {
          const section = document.querySelector('#home-intro');
          const distance = section.offsetHeight - section.querySelector('.ocean-reference-view').offsetHeight;
          scrollTo({top: section.getBoundingClientRect().top + scrollY + distance * fraction, behavior: 'instant'});
        }""", fraction)

    if not reduced:
        check_layer("surface")
        scroll_to(.5)
        check_layer("dive")
    scroll_to(.9)
    page.wait_for_function("""() => {
      const image = document.querySelector('.ocean-reference-underwater');
      return image.naturalWidth > 0 && getComputedStyle(image).visibility === 'visible';
    }""")
    if not reduced:
        check_layer("underwater")
        scroll_to(.5)
        check_layer("dive")
        scroll_to(0)
        check_layer("surface")

    page.locator("#about").evaluate("el => el.scrollIntoView({behavior:'instant'})")
    page.wait_for_function("() => document.querySelector('.liquid-glass-orb').poster.endsWith('.webp')")
    page.wait_for_function("() => [...document.querySelectorAll('#home-intro video')].every(v => v.paused)")
    if reduced:
        assert not videos, videos
    else:
        page.wait_for_function("() => document.querySelector('.liquid-glass-orb').currentTime > 0")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    url = argv[1].rstrip("/") if len(argv) > 1 else "http://127.0.0.1:5173"
    with sync_playwright() as playwright:
        chrome = playwright.chromium.launch(channel="chrome")
        for viewport in [(390, 844), (1440, 900)]:
            check(chrome, url, *viewport, reduced=False)
        check(chrome, url, 390, 844, reduced=True)
        chrome.close()
        print("PASS: initial video requests, bidirectional scrubbing, offscreen pause and reduced motion.")

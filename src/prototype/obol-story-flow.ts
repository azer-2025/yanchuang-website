type TextRun = {
  element: HTMLSpanElement;
  left: number;
  right: number;
  shift: number;
  scale: number;
};

type StoryLine = {
  top: number;
  bottom: number;
  split: number;
  left?: TextRun;
  right?: TextRun;
};

const closingPunctuation = /^[，。；：、！？）》」』】]$/u;
const segmenter = typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter('zh-CN', {granularity: 'word'})
  : null;

export function createStoryFlow(story: HTMLElement) {
  const copy = story.querySelector<HTMLElement>('.obol-story-copy')!;
  const layer = story.querySelector<HTMLElement>('.obol-story-motion')!;
  const paragraphs = [...copy.querySelectorAll('p')];
  let lines: StoryLine[] = [];

  function measure() {
    const box = story.getBoundingClientRect();
    if (!box.width) return;
    const documentTop = box.top + window.scrollY;
    const output = document.createDocumentFragment();
    const nextLines: StoryLine[] = [];

    for (const paragraph of paragraphs) {
      const bounds = paragraph.getBoundingClientRect();
      const lineHeight = parseFloat(getComputedStyle(paragraph).lineHeight);
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const glyphs = [];
      const wordStarts = segmenter && new Set([...segmenter.segment(paragraph.textContent ?? '')].map(word => word.index));
      let textOffset = 0;
      let text = walker.nextNode() as Text | null;
      while (text) {
        let offset = 0;
        for (const character of text.data) {
          range.setStart(text, offset);
          offset += character.length;
          range.setEnd(text, offset);
          const rect = range.getBoundingClientRect();
          glyphs.push({character, rect, offset: textOffset, emphasized: text.parentElement !== paragraph});
          textOffset += character.length;
        }
        text = walker.nextNode() as Text | null;
      }

      let lineIndex = 0;
      for (let start = 0; start < glyphs.length;) {
        let end = start + 1;
        while (end < glyphs.length && Math.abs(glyphs[end].rect.top - glyphs[start].rect.top) < 1) end++;
        const row = glyphs.slice(start, end);
        const top = bounds.top - box.top + lineIndex * lineHeight;
        const center = box.left + box.width / 2;
        let cut = 0;
        let distance = Math.abs(row[0].rect.left - center);
        for (let i = 1; i <= row.length; i++) {
          const next = row[i];
          if (next && (closingPunctuation.test(next.character) || (wordStarts && !wordStarts.has(next.offset)))) continue;
          const gap = row[i - 1].rect.right;
          if (Math.abs(gap - center) < distance) {
            cut = i;
            distance = Math.abs(gap - center);
          }
        }

        function run(items: typeof row, side: 'left' | 'right'): TextRun | undefined {
          if (!items.length) return;
          const element = document.createElement('span');
          element.className = 'obol-story-run';
          const left = items[0].rect.left;
          const right = items[items.length - 1].rect.right;
          element.style.left = `${left - box.left}px`;
          element.style.top = `${top}px`;
          element.style.transformOrigin = side === 'left' ? 'right center' : 'left center';
          let group: HTMLSpanElement | null = null;
          for (const item of items) {
            if (!group || group.classList.contains('obol-story-emphasis') !== item.emphasized) {
              group = document.createElement('span');
              if (item.emphasized) group.className = 'obol-story-emphasis';
              element.append(group);
            }
            group.append(item.character);
          }
          output.append(element);
          return {element, left, right, shift: 0, scale: 1};
        }

        nextLines.push({
          top: documentTop + top,
          bottom: documentTop + top + lineHeight,
          split: cut ? row[cut - 1].rect.right : row[0].rect.left,
          left: run(row.slice(0, cut), 'left'),
          right: run(row.slice(cut), 'right'),
        });
        lineIndex++;
        start = end;
      }
    }

    layer.replaceChildren(output);
    lines = nextLines;
    story.toggleAttribute('data-flow-ready', lines.length > 0);
  }

  function shiftRun(run: TextRun, shift: number, room: number) {
    const scale = Math.min(1, room / Math.max(1, run.right - run.left));
    const pixels = Math.round(shift * 10) / 10;
    if (pixels === run.shift && scale === run.scale) return;
    run.shift = pixels;
    run.scale = scale;
    run.element.style.transform = scale === 1 && pixels === 0
      ? ''
      : `translateX(${pixels}px) scaleX(${scale})`;
  }

  function update(x: number, y: number, size: number, viewportWidth: number) {
    // The transparent sprite extends beyond the metal. Use the flange's visible radius plus a small gutter.
    const radius = size * .4 + Math.min(13, size * .065);
    for (const line of lines) {
      const distance = Math.max(line.top - y, y - line.bottom, 0);
      const reach = Math.sqrt(Math.max(0, radius * radius - distance * distance));
      const opening = Math.min(1, reach / (radius * .5));
      const center = line.split + (x - line.split) * opening;
      if (line.left) {
        const shift = Math.min(0, center - reach - line.left.right);
        shiftRun(line.left, shift, Math.max(0, line.left.right + shift - 8));
      }
      if (line.right) {
        const shift = Math.max(0, center + reach - line.right.left);
        shiftRun(line.right, shift, Math.max(0, viewportWidth - 8 - line.right.left - shift));
      }
    }
  }

  function clear() {
    story.removeAttribute('data-flow-ready');
    layer.replaceChildren();
    lines = [];
  }

  return {measure, update, clear};
}

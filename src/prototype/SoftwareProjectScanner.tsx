import {CardImage} from './CardImage'
import {DirectionGuide} from './DirectionGuide';
import {useEffect, useMemo, useRef} from 'react';
import {CodeXml} from 'lucide-react';
import {Art} from '../ProjectArt';
import {mediaSource, split, type Case} from './model';
import {projectImages} from './projectShowcase';
import {mountSoftwareScanner} from './software-scanner-motion';
import './software-project-scanner.css';

const examples: Record<string, {file: string; code: string}> = {
  campus: {file: 'ListingController.java', code: `@RestController
@RequestMapping("/api/listings")
class ListingController {
  private final ListingService listings;

  ListingController(ListingService listings) {
    this.listings = listings;
  }

  @GetMapping
  List<Listing> browse(@RequestParam String category) {
    return listings.findAvailable(category);
  }
}`},
  jobs: {file: 'job_trends.py', code: `import pandas as pd

def job_trends(path):
    jobs = pd.read_csv(path)
    jobs = jobs.dropna(subset=["city", "industry"])
    return (
        jobs.groupby(["city", "industry"])
            .size()
            .rename("openings")
            .reset_index()
            .sort_values("openings", ascending=False)
    )`},
  image: {file: 'classify.py', code: `from PIL import Image
import torch

@torch.inference_mode()
def classify(path, model, transform, labels):
    with Image.open(path) as image:
        sample = transform(image.convert("RGB"))
    model.eval()
    scores = model(sample.unsqueeze(0)).softmax(dim=1)
    confidence, index = scores[0].max(dim=0)
    return labels[index.item()], confidence.item()`},
  mini: {file: 'booking.js', code: `Page({
  data: { slots: [], selected: null },

  async onLoad() {
    const { result } = await wx.cloud.callFunction({
      name: "listBookingSlots",
    });
    this.setData({ slots: result.slots });
  },

  selectSlot({ currentTarget }) {
    this.setData({ selected: currentTarget.dataset.id });
  },
});`},
};

const codeTokens = /(?<comment>\/\/.*|#.*)|(?<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')|(?<keyword>\b(?:as|async|await|class|const|def|export|false|final|from|import|new|null|private|public|return|True|False|None|with)\b)|(?<number>\b\d+(?:\.\d+)?\b)|(?<type>@[\w.]+|\b[A-Z]\w*\b)|(?<name>\b[a-zA-Z_]\w*(?=\s*\())|(?<property>\b[a-zA-Z_]\w*(?=\s*:))/g;

function highlightLine(line: string) {
  const parts = [];
  let offset = 0;

  for (const match of line.matchAll(codeTokens)) {
    const style = Object.keys(match.groups ?? {}).find(name => match.groups?.[name]);
    parts.push(line.slice(offset, match.index));
    parts.push(<span key={match.index} className={`software-code-${style}`}>{match[0]}</span>);
    offset = match.index + match[0].length;
  }

  parts.push(line.slice(offset));
  return parts;
}

function CodePreview({file, code, title}: {file: string; code: string; title: string}) {
  const comment = file.endsWith('.py') ? '#' : '//';
  return (
    <div className="software-scan-source">
      <div className="software-code-header">
        <CodeXml size={15} aria-hidden="true" />
        <span>{file}</span>
      </div>
      <pre><code>
        <span className="software-code-row software-code-comment">{comment} {title}</span>
        {code.split('\n').map((line, index) => (
          <span className="software-code-row" key={index}>
            <span className="software-code-line-number">{index + 1}</span>{highlightLine(line)}
          </span>
        ))}
      </code></pre>
    </div>
  );
}

function toPreview(project: Case) {
  const stack = split(project.stack).slice(0, 3);
  const example = examples[project.id] ?? {
    file: 'project.config.ts',
    code: `export const project = {
  id: ${JSON.stringify(project.id)},
  title: ${JSON.stringify(project.title)},
  stack: ${JSON.stringify(stack)},
  features: [
${split(project.features).slice(0, 3).map(feature => '    ' + JSON.stringify(feature) + ',').join('\n')}
  ],
} as const;`,
  };

  return {
    project,
    stack,
    ...example,
    image: mediaSource(projectImages(project).find(media => media.kind === 'image')),
  };
}

export function SoftwareProjectScanner({cases}: {cases: Case[]}) {
  const previews = useMemo(() => {
    const items = cases.filter(project => project.zone === 'software' && project.status === 'published')
      .sort((a, b) => Number(b.featured) - Number(a.featured))
      .slice(0, 6).map(toPreview);
    return items.length ? Array.from({length: Math.max(3, items.length)}, (_, index) => items[index % items.length]) : [];
  }, [cases]);
  const belt = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (belt.current && previews.length) {
      return mountSoftwareScanner(belt.current);
    }
  }, [previews]);

  return (
    <article className="software-scan" lang="zh-CN" aria-labelledby="software-scan-title">
      <div className="software-scan-heading">
        <h3 id="software-scan-title">软件开发方向</h3>
        <DirectionGuide zone="software" />
      </div>

      {previews.length ? (
        <div ref={belt} className="software-scan-belt" tabIndex={0} role="region"
          aria-label="代码与项目预览对照。左右拖动或按方向键移动，轻点或按空格暂停或继续。">
          <div className="software-scan-source-layer" aria-hidden="true">
            {previews.map(({project, file, code}, index) => (
              <CodePreview key={index} title={project.title} file={file} code={code} />
            ))}
          </div>
          <div className="software-scan-project-layer" aria-hidden="true">
            {previews.map(({project, image, stack}, index) => (
              <div className="software-scan-preview" key={index}>
                <div className="software-scan-project-chrome">
                  <i /><i /><i /><span>{!image || image.startsWith('/demo/') ? '界面示例' : '项目界面'}</span>
                </div>
                <div className="software-scan-project-copy">
                  <strong>{project.title}</strong>
                  <span>{stack.join(' · ')}</span>
                </div>
                <div className="software-scan-project-media">
                  {image ? <CardImage src={image} alt="" fallback={<Art type={project.visual}/>}/> : <Art type={project.visual} />}
                </div>
              </div>
            ))}
          </div>
          <canvas className="software-scan-particles" aria-hidden="true" />
          <span className="software-scan-beam" aria-hidden="true" />
        </div>
      ) : <p className="software-scan-empty">软件项目将在发布后显示在这里。</p>}
    </article>
  );
}

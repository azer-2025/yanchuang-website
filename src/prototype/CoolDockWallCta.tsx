import {useMemo, useState} from 'react';
import qrcode from 'qrcode-generator';
import {Database, mediaSource} from './model';
import './contact-footer.css';

const preparation = [
  ['学校与专业', '告诉我们你的专业和学校的具体要求。'],
  ['题目与任务书', '有题目、任务书或老师的反馈，都可以一起发来。'],
  ['进度与时间', '说明已经完成的部分、遇到的困难和下一次提交时间。'],
] as const;

function WebsiteQr() {
  const {path, size} = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(new URL('/#contact', location.origin).href);
    code.make();
    const count = code.getModuleCount();
    let path = '';
    for (let y = 0; y < count; y++) {
      for (let x = 0; x < count; x++) {
        if (code.isDark(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`;
      }
    }
    return {path, size: count + 8};
  }, []);
  return <svg role="img" aria-label="网页二维码" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges">
    <rect width={size} height={size} fill="white"/>
    <path d={path} fill="#151517"/>
  </svg>;
}

export function CoolDockWallCta({db}: {db: Database}) {
  const [failed, setFailed] = useState<string>();
  const [feedback, setFeedback] = useState('');
  const source = mediaSource(db.contact.qr);
  const image = source && source !== failed ? source : undefined;
  const wechat = db.contact.wechat?.trim();
  const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

  return <footer id="contact" className="contact-footer" aria-labelledby="contact-footer-title">
    <div className="contact-footer-wrap">
      <div className="contact-footer-main">
        <div>
          <h2 id="contact-footer-title">聊聊你的项目。</h2>
          <p className="contact-footer-lead">选题、实现或进度遇到问题，都可以从一次具体的沟通开始。</p>
          <section className="contact-footer-prep" aria-labelledby="contact-prep-title">
            <h3 id="contact-prep-title">咨询前可以准备</h3>
            <dl>{preparation.map(([title, description]) => <div key={title}>
              <dt>{title}</dt><dd>{description}</dd>
            </div>)}</dl>
          </section>
        </div>
        <div className="contact-footer-card">
          <h3>{image ? '微信咨询' : '网页二维码'}</h3>
          <div className="contact-footer-code">
            {image ? <img src={image} alt="微信咨询二维码" onError={() => setFailed(image)}/> : <WebsiteQr/>}
          </div>
          {image ? <p>打开微信扫一扫，添加后发来你的题目和当前进度。</p>
            : <p>{failed ? '微信二维码加载失败。' : '微信二维码待配置。'}{isLocal ? '此码指向本机预览，供调试使用。' : '此码打开当前网页。'}</p>}
          {wechat && <button type="button" onClick={async () => {
            try { await navigator.clipboard.writeText(wechat); setFeedback('微信号已复制'); }
            catch { setFeedback('复制失败，请手动复制微信号。'); }
          }}>复制微信号 · {wechat}</button>}
          {(image || wechat) && db.contact.note && <p>{db.contact.note}</p>}
          {feedback && <p role="status">{feedback}</p>}
        </div>
      </div>
      <div className="contact-footer-bottom">
        <a href="#home-intro">研创亦行</a>
        <nav aria-label="页脚导航">
          <a href="/cases">项目案例</a>
          <a href="#directions">专业方向</a>
          <a href="#service-process">服务流程</a>
        </nav>
      </div>
    </div>
  </footer>;
}

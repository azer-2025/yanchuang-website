import {useId, useMemo, useState} from 'react';
import {ArrowUp, Copy} from 'lucide-react';
import qrcode from 'qrcode-generator';
import {mediaSource, type Database} from './model';
import {businessZones, zonePath} from './business';
import {OceanMark} from './OceanStickyNav';

export function ShipcraftFooter({contact}: {contact: Database['contact']}) {
  const editorPalette = useId();
  const image = mediaSource(contact.qr);
  const [failed, setFailed] = useState<string>();
  const [copyResult, setCopyResult] = useState('');
  const wechat = contact.wechat?.trim();
  const showWechat = !!image && image !== failed;
  const website = useMemo(() => {
    const code = qrcode(0, 'M');
    code.addData(new URL('/#contact', location.origin).href);
    code.make();
    return code.createDataURL(6, 24);
  }, []);

  async function copyWechat() {
    if (!wechat) return;
    try {
      await navigator.clipboard.writeText(wechat);
      setCopyResult('微信号已复制');
    } catch {
      setCopyResult('请长按或选中微信号复制');
    }
  }

  return (
    <footer id="contact" className="home-footer home-section">
      <div className="home-wrap">
        <div className="home-contact" data-cd-reveal="">
          <div className="contact-intro">
            <h2 className="site-section-title">聊聊你的项目。</h2>
            <div className="contact-copy">
              <p className="site-section-copy">刚拿到任务书，还是已经做出了一版？把题目、学校要求和目前最想解决的问题发给我们。手头有代码、图纸、老师反馈或运行截图，也可以一起发来。</p>
              <p className="site-section-copy">我们会先和你确认当前进度、需要解决的问题和截止时间，再一起梳理优先要做的事。</p>
            </div>
            <a className="contact-cta site-action-label" href="#footer-contact">扫码咨询 <span aria-hidden="true">↗</span></a>
            {wechat && <div className="contact-wechat">
              <span>微信号 {wechat}</span>
              <button type="button" className="home-action" onClick={copyWechat}><Copy size={16} />复制微信号</button>
              <span role="status">{copyResult}</span>
            </div>}
          </div>
          <svg width="0" height="0" style={{position: 'absolute'}} aria-hidden="true" focusable="false">
            <defs>
              <filter id={editorPalette} colorInterpolationFilters="sRGB">
                {/* Transfer the warm highlights to blue, preserving the transparent edges. */}
                <feColorMatrix type="matrix" values="
                  .26   .04  .70  0  -.03
                  .12   .72  .16  0   .024
                  .86  -.09  .24  0   .13
                   0     0    0   1    0
                " />
              </filter>
            </defs>
          </svg>
          <img loading="lazy" decoding="async" className="contact-editor" width="912" height="700" alt="蓝色高光的代码编辑器插画"
            style={{filter: `url(#${editorPalette}) drop-shadow(0 12px 30px rgb(2 70 232 / 18%))`}}
            src="/media/shipcraft/editor.png" />
        </div>
        <div className="home-footer-grid">
          <div>
            <a className="ocean-sticky-brand" href="#home-intro"><OceanMark />研创亦行</a>
            <p>毕业设计辅导与技术支持</p>
            <p>武汉研创亦行科技有限公司</p>
          </div>
          <nav aria-label="专业方向"><h3>专业方向</h3>
            {businessZones.map(zone => <a key={zone.id} href={zonePath(zone.id)}>{zone.name.replace(/方向$/, '')}</a>)}
          </nav>
          <nav aria-label="网站导航"><h3>快速入口</h3>
            <a href="/cases">项目案例</a>
            <a href="#service-process">服务流程</a>
            <a href="#about">关于我们</a>
          </nav>
          <div><h3>咨询前可以准备</h3><p>学校与专业</p><p>题目与任务书</p><p>进度与时间</p></div>
          <figure className="contact-code" id="footer-contact">
            <img loading="lazy" decoding="async" width="144" height="144" alt={showWechat ? '微信咨询二维码' : '网页二维码'}
              src={showWechat ? image : website} onError={showWechat ? () => setFailed(image) : undefined} />
            <figcaption>
              <strong>{showWechat ? '微信扫码咨询' : '网页二维码'}</strong>
              <span>{showWechat ? contact.note || '打开微信扫一扫，添加后发来你的题目和进度。'
                : wechat ? '扫码查看网页，咨询请添加微信号。' : '仅打开网页，暂未开通微信咨询。'}</span>
            </figcaption>
          </figure>
          <a className="home-top" href="#home-intro" aria-label="返回顶部"><ArrowUp size={20}/></a>
        </div>
      </div>
    </footer>
  );
}

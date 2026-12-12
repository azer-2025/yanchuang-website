import {ArrowUpRight} from 'lucide-react';
import './ocean-reference-controls.css';

type OceanReferenceControlsProps = {
  title?:string;
  subtitle?:string;
  underwater: boolean;
  paused: boolean;
  canPause: boolean;
  onSurface: () => void;
  onDive: () => void;
  onToggle: () => void;
  onWatch: () => void;
};

export function OceanReferenceControls({
  title,subtitle,underwater,
  paused,
  canPause,
  onSurface,
  onDive,
  onToggle,
}: OceanReferenceControlsProps) {
  return <div className="ocean-reference-ui">
    <div className="ocean-reference-hero">
      <div className="ocean-reference-copy">
        <p className="ocean-reference-eyebrow">毕业设计辅导与技术支持</p>
        <h1 id="reference-title" style={{whiteSpace:"pre-line"}}>{title||<>沉下心来，<br/>把作品做扎实。</>}</h1>
        <p className="ocean-reference-description" style={{whiteSpace:"pre-line"}}>{subtitle||<>从题目梳理、核心实现到材料交付，<br/>让每一份毕业设计都稳稳靠岸。</>}</p>
      </div>
      <div className="ocean-reference-ctas">
        <a className="ocean-reference-primary home-action" href="/cases">
          浏览项目案例 <ArrowUpRight size={17} aria-hidden="true"/>
        </a>
        <button className="ocean-reference-watch" type="button" onClick={underwater ? onSurface : onDive}>
          <span className="ocean-reference-round ocean-reference-dive-icon" aria-hidden="true">
            {underwater ? '↑' : '↓'}
          </span>
          {underwater ? '返回海面视角' : '潜入深海视角'}
        </button>
      </div>
    </div>
    <div className="ocean-reference-bottom">
      {canPause && <button type="button" onClick={onToggle} aria-label={paused ? '继续海面动态' : '暂停海面动态'}>
        <span className={`ocean-reference-round ${paused ? 'ocean-reference-play-icon' : 'ocean-reference-pause-icon'}`} aria-hidden="true"/>
        <span>{paused ? '继续海面动态' : '海面实时动态'}</span>
      </button>}
      <a href="#service-cases">
        {underwater ? '继续浏览精选项目' : '向下滑入正文'} <span aria-hidden="true">↓</span>
      </a>
    </div>
  </div>;
}

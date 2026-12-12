import {DirectionGuide} from './DirectionGuide';
import {useId, useState} from 'react';
import {ChartNoAxesCombined, Footprints, Palette} from 'lucide-react';
import './ascii-folder-card.css';

export function AsciiFolderCard() {
  const id = useId();
  const [open, setOpen] = useState(false);

  return (
    <article className="df-folder-card" lang="zh-CN" aria-label="经管艺术体育方向">
      <h3>经管艺术体育方向</h3>
      <DirectionGuide zone="management" />
      <div className="df-folder-scene">
        <div className="df-folder-details" aria-hidden="true">
          <span className="df-folder-bars"><i/><i/><i/><i/></span>
          <span className="df-folder-fan"><i/><i/><i/></span>
          <span className="df-folder-fitness"><i/><i/><i/></span>
        </div>
        <button
          className="df-folder-toggle"
          type="button"
          aria-label="经管艺术体育方向，展开或收起财务分析、校园视觉设计和体能训练方案"
          aria-pressed={open}
          onClick={() => setOpen(value => !value)}
        >
          <span className="df-folder-back" aria-hidden="true" />
          <span className="df-folder-paper df-folder-paper-business" aria-hidden="true">
            <span className="df-paper-heading"><ChartNoAxesCombined />经管</span>
            <span className="df-paper-topic">财务分析</span>
            <span className="df-paper-gain">+18.6%</span>
            <svg className="df-paper-chart" viewBox="0 0 100 54" fill="none">
              <defs>
                <linearGradient id={id + '-area'} x2="0" y2="1">
                  <stop stopColor="#007aff" stopOpacity=".32" />
                  <stop offset="1" stopColor="#007aff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d="M0 10H100M0 26H100M0 42H100" stroke="#dae2ec" strokeDasharray="2 3" />
              <path d="M0 41L9 36L15 38L24 27L31 31L41 20L50 24L61 10L67 14L78 6L87 10L100 2V54H0Z" fill={`url(#${id}-area)`} />
              <path d="M0 41L9 36L15 38L24 27L31 31L41 20L50 24L61 10L67 14L78 6L87 10L100 2" stroke="#007aff" strokeWidth="2.8" strokeLinejoin="round" />
              <circle cx="61" cy="10" r="3.5" fill="white" stroke="#007aff" strokeWidth="2" />
            </svg>
          </span>
          <span className="df-folder-paper df-folder-paper-arts" aria-hidden="true">
            <span className="df-paper-heading"><Palette />艺术</span>
            <span className="df-paper-topic">校园视觉设计</span>
            <svg className="df-paper-art" viewBox="0 0 100 65" fill="none">
              <defs>
                <linearGradient id={id + '-sky'} x2=".3" y2="1">
                  <stop stopColor="#8076ee" />
                  <stop offset=".58" stopColor="#ffb6a6" />
                  <stop offset="1" stopColor="#ffe193" />
                </linearGradient>
                <linearGradient id={id + '-ridge'} x2="1" y2=".3">
                  <stop stopColor="#4948c7" />
                  <stop offset="1" stopColor="#ee88b7" />
                </linearGradient>
              </defs>
              <path fill={`url(#${id}-sky)`} d="M0 0H100V65H0Z" />
              <circle cx="66" cy="25" r="13" fill="#fff1cc" />
              <path d="M0 45C29 46 29 16 57 36S85 22 100 20V65H0Z" fill={`url(#${id}-ridge)`} />
              <path d="M0 29C35 31 31 62 66 49S83 33 100 36V65H0Z" fill="#5242bc" />
              <path d="M0 60C35 65 49 34 100 52V65H0Z" fill="#302573" />
            </svg>
            <span className="df-paper-swatches"><i /><i /><i /><i /><i /></span>
          </span>
          <span className="df-folder-paper df-folder-paper-sports" aria-hidden="true">
            <span className="df-paper-heading"><Footprints />体育</span>
            <span className="df-paper-topic">体能训练</span>
            <svg className="df-paper-rings" viewBox="0 0 100 100" fill="none" strokeWidth="9.5" strokeLinecap="round">
              {([['#ff315b', 43, 81], ['#82d927', 31, 68], ['#00c7e6', 19, 53]] as const).map(([color, r, progress]) => (
                <g key={color} stroke={color} transform="rotate(-90 50 50)">
                  <circle cx="50" cy="50" r={r} opacity=".16" />
                  <circle cx="50" cy="50" r={r} pathLength="100" strokeDasharray={`${progress} 100`} />
                </g>
              ))}
            </svg>
          </span>
          <span className="df-folder-front" aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}

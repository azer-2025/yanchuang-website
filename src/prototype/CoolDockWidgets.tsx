import {useEffect, useRef, useState, type MouseEvent as ReactMouseEvent} from 'react';
import {visitPage} from './navigation';
import {BusinessZone, ZoneId, zonePath} from './business';
import './directions-bento.css';

/* ============================================================================
   1. ROW 1 · WIDE 4-COL: 嵌入式 / 电子信息方向
   Moody 3D Mechanical Keycaps + 4px White-Sticker Hardware OLED + Tilted #Tags
   ============================================================================ */
const EMB_KEY_PRESETS = [
  {
    key: 'STM32',
    chip: 'STM32H743 · 168MHz',
    metric: 'PWM 76.4%',
    caption: '硬件遥测已锁定：PWM 闭环占空比 76.4% · 零稳态抖动',
    pwmPath: 'M 8 58 L 8 24 L 54 24 L 54 58 L 86 58 L 86 24 L 132 24 L 132 58 L 164 58 L 164 24 L 210 24 L 210 58 L 242 58 L 242 24 L 288 24 L 288 58 L 322 58',
    analogPath: 'M 8 66 C 48 62, 72 34, 118 38 C 164 42, 192 26, 238 32 C 274 36, 296 28, 322 30',
  },
  {
    key: 'SENSOR',
    chip: 'ADC-DMA · 卡尔曼滤波',
    metric: 'SNR +18.6dB',
    caption: '多路传感采样：温湿度 / 姿态角滤波收敛，信噪比 +18.6dB',
    pwmPath: 'M 8 54 L 8 30 L 38 30 L 38 54 L 68 54 L 68 30 L 98 30 L 98 54 L 128 54 L 128 30 L 158 30 L 158 54 L 188 54 L 188 30 L 218 30 L 218 54 L 248 54 L 248 30 L 278 30 L 278 54 L 322 54',
    analogPath: 'M 8 68 C 54 20, 98 72, 148 36 C 198 14, 242 62, 322 28',
  },
  {
    key: 'MATLAB',
    chip: 'Simulink · PID 阶跃仿真',
    metric: '超调 < 1.8%',
    caption: '控制仿真核验：PID 阶跃响应 42ms 快速收敛，超调量 1.8%',
    pwmPath: 'M 8 64 L 46 64 L 46 28 L 322 28',
    analogPath: 'M 8 64 L 46 64 C 72 64, 86 18, 114 25 C 138 31, 156 27, 188 28 L 322 28',
  },
] as const;

function EmbeddedMoodyStage({active}: {active: boolean}) {
  const [idx, setIdx] = useState(0);
  const [userTouched, setUserTouched] = useState(false);

  useEffect(() => {
    if (!active || userTouched) return;
    const timer = window.setInterval(() => {
      setIdx(i => (i + 1) % EMB_KEY_PRESETS.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [active, userTouched]);

  const cur = EMB_KEY_PRESETS[idx];

  const selectKey = (e: ReactMouseEvent, next: number) => {
    e.stopPropagation();
    setUserTouched(true);
    setIdx(next);
  };

  return (
    <div className="mdy-visual mdy-stage-emb">
      <div className="mdy-emb-composition">
        {/* Left Physical 3D Mechanical Keycaps */}
        <div className="mdy-keycap-rack" role="tablist" aria-label="嵌入式调试模式">
          {EMB_KEY_PRESETS.map((item, i) => (
            <button
              key={item.key}
              type="button"
              role="tab"
              aria-selected={idx === i}
              className={'mdy-keycap' + (idx === i ? ' is-pressed' : '')}
              onClick={e => selectKey(e, i)}
            >
              <span>{item.key}</span>
              <i className="mdy-keycap-led" aria-hidden="true" />
            </button>
          ))}
        </div>

        {/* Center-Right 4px White-Sticker Hardware OLED Preview + Floating #Tag Pills */}
        <div className="mdy-oled-sticker-wrap">
          <button
            type="button"
            className="mdy-sticker-tag t-tl"
            onClick={e => selectKey(e, 0)}
          >
            <b>#</b>PCB 原理图
          </button>
          <button
            type="button"
            className="mdy-sticker-tag t-tr"
            onClick={e => selectKey(e, 1)}
          >
            <b>#</b>传感器闭环
          </button>
          <button
            type="button"
            className="mdy-sticker-tag t-br"
            onClick={e => selectKey(e, 2)}
          >
            <b>#</b>MATLAB 仿真
          </button>

          <div className="mdy-oled-shot">
            <div className="mdy-oled-top">
              <span className="mdy-oled-chip">
                <i aria-hidden="true" />
                {cur.chip}
              </span>
              <span className="mdy-oled-metric">{cur.metric}</span>
            </div>

            <svg viewBox="0 0 330 82" className="mdy-oled-wave-svg" aria-hidden="true">
              <path
                d="M 0 22 H 330 M 0 44 H 330 M 0 66 H 330"
                stroke="rgba(148, 163, 184, 0.14)"
                strokeWidth="1"
              />
              <path
                d={cur.pwmPath}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d={cur.analogPath}
                fill="none"
                stroke="#34d399"
                strokeWidth="2.3"
                strokeLinecap="round"
              />
            </svg>
          </div>

          <div className="mdy-caption-bar">
            <span className="mdy-caption-spark" aria-hidden="true">✦</span>
            <span>{cur.caption}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   2. ROW 1 · NARROW 2-COL: 经管艺术体育方向
   Moody 2px Cobalt Focus-Ring Search Capsule + Fanned 3-Card Sticker Stack
   ============================================================================ */
const MGMT_CARDS = [
  {
    query: 'Stata 面板回归与中介检验',
    badge: 'p < 0.01',
    title: '经管实证',
    dot: '#0246e8',
    stat: 'R² 0.93',
    kind: 'econ',
  },
  {
    query: '品牌 VI 视觉与空间导视册',
    badge: '300 DPI',
    title: '艺术空间',
    dot: '#ff5a36',
    stat: 'VI 全案',
    kind: 'art',
  },
  {
    query: '8周体能干预前后测配对检验',
    badge: 'N = 128',
    title: '体育评估',
    dot: '#10b981',
    stat: '+18.4%',
    kind: 'sport',
  },
] as const;

function ManagementMoodyStage({active}: {active: boolean}) {
  const [focusIdx, setFocusIdx] = useState(1);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!active || paused) return;
    const timer = window.setInterval(() => {
      setFocusIdx(i => (i + 1) % MGMT_CARDS.length);
    }, 3400);
    return () => window.clearInterval(timer);
  }, [active, paused]);

  const cur = MGMT_CARDS[focusIdx];

  const getPosClass = (idx: number) => {
    if (idx === focusIdx) return 'pos-center';
    if (idx === (focusIdx + 2) % 3) return 'pos-left';
    return 'pos-right';
  };

  return (
    <div
      className="mdy-visual mdy-stage-mgmt"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Iconic Moody 2px Electric-Cobalt Focus-Ring Input Bar */}
      <div className="mdy-focus-search">
        <div className="mdy-search-left">
          <span className="mdy-search-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 20 20" fill="none">
              <circle cx="9" cy="9" r="6.2" stroke="currentColor" strokeWidth="2.1" />
              <path d="M13.8 13.8L17.5 17.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
            </svg>
          </span>
          <span className="mdy-search-query">
            {cur.query}
            <i className="mdy-caret" aria-hidden="true" />
          </span>
        </div>
        <span className="mdy-search-count">{cur.badge}</span>
      </div>

      {/* Fanned 3-Card Thumbnail Sticker Stack */}
      <div className="mdy-fan-stage">
        {MGMT_CARDS.map((card, idx) => (
          <button
            key={card.title}
            type="button"
            className={`mdy-fan-card ${getPosClass(idx)}`}
            onClick={e => {
              e.stopPropagation();
              setPaused(true);
              setFocusIdx(idx);
            }}
          >
            <span className="mdy-fan-tag">
              <i className="mdy-fan-dot" style={{background: card.dot}} aria-hidden="true" />
              {card.title}
            </span>

            <div className="mdy-fan-art" aria-hidden="true">
              {card.kind === 'econ' && (
                <svg viewBox="0 0 100 54" width="96" height="52">
                  <path d="M 10 44 L 90 12 L 90 24 L 10 50 Z" fill="rgba(2, 70, 232, 0.14)" />
                  <path d="M 10 46 L 90 16" stroke="#0246e8" strokeWidth="2.4" strokeLinecap="round" />
                  <circle cx="28" cy="39" r="2.8" fill="#0246e8" />
                  <circle cx="54" cy="29" r="2.8" fill="#0246e8" />
                  <circle cx="78" cy="21" r="2.8" fill="#0246e8" />
                </svg>
              )}
              {card.kind === 'art' && (
                <svg viewBox="0 0 100 54" width="96" height="52">
                  <rect x="10" y="8" width="36" height="38" rx="6" fill="#0246e8" />
                  <rect x="52" y="8" width="38" height="17" rx="5" fill="#ff5a36" />
                  <rect x="52" y="29" width="17" height="17" rx="5" fill="#10b981" />
                  <rect x="73" y="29" width="17" height="17" rx="5" fill="#fbbf24" />
                </svg>
              )}
              {card.kind === 'sport' && (
                <svg viewBox="0 0 100 54" width="96" height="52">
                  <rect x="16" y="28" width="14" height="18" rx="3.5" fill="#93c5fd" />
                  <rect x="34" y="18" width="14" height="28" rx="3.5" fill="#3b82f6" />
                  <rect x="54" y="22" width="14" height="24" rx="3.5" fill="#6ee7b7" />
                  <rect x="72" y="10" width="14" height="36" rx="3.5" fill="#10b981" />
                </svg>
              )}
            </div>

            <div className="mdy-fan-foot">
              <b>三线表/展板</b>
              <span>{card.stat}</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   3. ROW 2 · NARROW 2-COL: 机械机电方向
   Moody Concentric Dashed Orbital Hub + Glossy 3D Clay Squircle + Orbiting Nodes
   ============================================================================ */
const MECH_NODES = [
  {id: 'IT6', cls: 'n-keycap', label: 'IT6 公差', detail: 'GB/T 尺寸链与公差配合校验'},
  {id: '3D', cls: 'n-bl', label: '3D', detail: 'SolidWorks 三维总成与爆炸装配'},
  {id: 'CAD', cls: 'n-tr', label: 'CAD', detail: '标准二维零件图与装配工程图'},
  {id: 'PLC', cls: 'n-mr', label: 'PLC 闭环', detail: '梯形图控制逻辑与伺服运动时序'},
  {id: 'CAE', cls: 'n-br', label: 'CAE', detail: 'ANSYS 静力学与模态应力云图'},
] as const;

function MechanicalMoodyStage() {
  const [nodeIdx, setNodeIdx] = useState(1);

  return (
    <div className="mdy-visual mdy-stage-mech">
      <div className="mdy-orbit-hub">
        {/* Concentric Dashed Orbital Connectors */}
        <svg viewBox="0 0 300 250" className="mdy-orbit-svg" aria-hidden="true">
          <circle cx="150" cy="122" r="52" fill="rgba(2, 70, 232, 0.06)" />
          <circle
            cx="150"
            cy="122"
            r="64"
            fill="none"
            stroke="rgba(16, 24, 40, 0.14)"
            strokeWidth="1.4"
            strokeDasharray="4 5"
            className="mdy-dash-anim"
          />
          <circle
            cx="150"
            cy="122"
            r="104"
            fill="none"
            stroke="rgba(16, 24, 40, 0.11)"
            strokeWidth="1.4"
            strokeDasharray="4 6"
          />
          <line x1="66" y1="46" x2="122" y2="98" stroke="rgba(16, 24, 40, 0.14)" strokeDasharray="3 4" />
          <line x1="238" y1="46" x2="178" y2="98" stroke="rgba(16, 24, 40, 0.14)" strokeDasharray="3 4" />
          <line x1="52" y1="178" x2="120" y2="142" stroke="rgba(16, 24, 40, 0.14)" strokeDasharray="3 4" />
          <line x1="246" y1="180" x2="180" y2="142" stroke="rgba(16, 24, 40, 0.14)" strokeDasharray="3 4" />
        </svg>

        {/* Moody 4-Layer Glossy Clay Cobalt Squircle */}
        <button
          type="button"
          className="mdy-clay-squircle"
          aria-label="切换机械工程节点"
          onClick={e => {
            e.stopPropagation();
            setNodeIdx(i => (i + 1) % MECH_NODES.length);
          }}
        >
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="3.4" stroke="currentColor" strokeWidth="2.1" />
            <path
              d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M18.5 5.5l-1.7 1.7M7.2 16.8l-1.7 1.7"
              stroke="currentColor"
              strokeWidth="2.1"
              strokeLinecap="round"
            />
          </svg>
        </button>

        {/* Orbiting Tactile Nodes */}
        {MECH_NODES.map((n, idx) => (
          <button
            key={n.id}
            type="button"
            className={`mdy-orbit-node ${n.cls}` + (idx === nodeIdx ? ' is-on' : '')}
            onClick={e => {
              e.stopPropagation();
              setNodeIdx(idx);
            }}
          >
            {n.label}
          </button>
        ))}

        <div className="mdy-mech-pill">{MECH_NODES[nodeIdx].detail}</div>
      </div>
    </div>
  );
}

/* ============================================================================
   4. ROW 2 · WIDE 4-COL: 软件开发方向
   Moody Overlapping Circular Stack Avatars + Flush Dark macOS Agent/Code Window
   ============================================================================ */
const SW_STACKS = [
  {
    badge: 'SB',
    color: 'linear-gradient(145deg, #10b981, #059669)',
    title: 'spring-boot-api — zsh',
    sla: '200 OK · 11ms',
    prompt: '构建多角色权限管理平台 + 订单事务状态机',
    step: '✓ 已联调 Spring Boot 3 + Vue 3 + MySQL 8',
    thumbs: [
      {tag: 'AUTH', name: 'JWT 角色鉴权', pct: '96%'},
      {tag: 'ORM', name: 'MySQL 3NF 表结构', pct: '92%'},
      {tag: 'CACHE', name: 'Redis 热点缓存', pct: '98%'},
      {tag: 'UI', name: 'Vue3 响应式后台', pct: '95%'},
    ],
  },
  {
    badge: 'AI',
    color: 'linear-gradient(145deg, #f97316, #ea580c)',
    title: 'pytorch-vision — python3',
    sla: 'mAP 94.6%',
    prompt: '训练图像识别检测模型 + Web 可视化推理端',
    step: '✓ 已完成数据集清洗、权重训练与混淆矩阵评估',
    thumbs: [
      {tag: 'DATA', name: '样本增强预处理', pct: '94%'},
      {tag: 'TRAIN', name: 'Loss 收敛曲线', pct: '95%'},
      {tag: 'EVAL', name: 'mAP@0.5 评估', pct: '94%'},
      {tag: 'API', name: 'FastAPI 实时推理', pct: '97%'},
    ],
  },
  {
    badge: 'WX',
    color: 'linear-gradient(145deg, #0246e8, #2563eb)',
    title: 'miniapp-service — node',
    sla: 'FPS 60 · 9ms',
    prompt: '开发校园预约微信小程序 + 消息订阅与管理端',
    step: '✓ 已打通微信登录态、预约流转与管理工作台',
    thumbs: [
      {tag: 'MP', name: '小程序原生交互', pct: '96%'},
      {tag: 'SYNC', name: '双端状态实时同步', pct: '93%'},
      {tag: 'PUSH', name: '预约状态通知流', pct: '91%'},
      {tag: 'ADMIN', name: '可视化审核看板', pct: '95%'},
    ],
  },
  {
    badge: 'BI',
    color: 'linear-gradient(145deg, #6366f1, #4f46e5)',
    title: 'data-analytics — pandas',
    sla: '12.4万条样本',
    prompt: '采集清洗行业多维数据 + ECharts 交互预测大屏',
    step: '✓ 已构建 ETL 清洗管线、时序预测与多维钻取图表',
    thumbs: [
      {tag: 'ETL', name: 'Pandas 异常清洗', pct: '97%'},
      {tag: 'MODEL', name: '趋势回归预测', pct: '92%'},
      {tag: 'CHART', name: 'ECharts 联动大屏', pct: '98%'},
      {tag: 'DOC', name: '部署与接口文档', pct: '96%'},
    ],
  },
] as const;

function SoftwareMoodyStage({active}: {active: boolean}) {
  const [stackIdx, setStackIdx] = useState(0);
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!active || touched) return;
    const timer = window.setInterval(() => {
      setStackIdx(i => (i + 1) % SW_STACKS.length);
    }, 3600);
    return () => window.clearInterval(timer);
  }, [active, touched]);

  const cur = SW_STACKS[stackIdx];

  return (
    <div className="mdy-visual is-flush mdy-stage-sw">
      {/* Overlapping Circular Tech-Stack Avatars + Deliverables Pill */}
      <div className="mdy-sw-dock-row">
        <div className="mdy-avatar-stack" role="tablist" aria-label="软件技术栈切换">
          {SW_STACKS.map((s, idx) => (
            <button
              key={s.badge}
              type="button"
              role="tab"
              aria-selected={idx === stackIdx}
              className={'mdy-stack-avatar' + (idx === stackIdx ? ' is-on' : '')}
              style={{background: s.color}}
              onClick={e => {
                e.stopPropagation();
                setTouched(true);
                setStackIdx(idx);
              }}
            >
              {s.badge}
            </button>
          ))}
        </div>

        <span className="mdy-sw-status-pill">
          <i aria-hidden="true" />
          源码工程 · 数据库 ER · 部署说明
        </span>
      </div>

      {/* Flush Dark macOS Terminal / Agent Showcase Window */}
      <div className="mdy-macos-dark">
        <div className="mdy-macos-bar">
          <span className="mdy-traffic" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
          <span className="mdy-macos-title">{cur.title}</span>
          <span className="mdy-macos-sla">{cur.sla}</span>
        </div>

        <div className="mdy-agent-body">
          <div className="mdy-prompt-row">
            <span className="mdy-prompt-bubble">{cur.prompt}</span>
            <span className="mdy-tool-step">{cur.step}</span>
          </div>

          <div className="mdy-result-thumbs">
            {cur.thumbs.map(th => (
              <div className="mdy-thumb-card" key={th.tag}>
                <small>{th.tag}</small>
                <strong>{th.name}</strong>
                <div className="mdy-thumb-bar">
                  <i style={{width: th.pct}} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   MAIN SECTION: Moody x Emil Kowalski 6-Column Asymmetric Bento
   Row 1: [4-col 嵌入式/电子信息] + [2-col 经管艺术体育]
   Row 2: [2-col 机械机电]       + [4-col 软件开发]
   ============================================================================ */
type MoodyCardConfig = {
  id: ZoneId;
  spanClass: 'mdy-col-4' | 'mdy-col-2';
  fallbackTitle: string;
  description: string;
};

const MOODY_CARDS: MoodyCardConfig[] = [
  {
    id: 'embedded',
    spanClass: 'mdy-col-4',
    fallbackTitle: '嵌入式 / 电子信息方向',
    description:
      '涵盖单片机、传感器采集、PCB 电路设计与 MATLAB 控制仿真，兼顾硬件选型、固件调试与实测波形核验。',
  },
  {
    id: 'management',
    spanClass: 'mdy-col-2',
    fallbackTitle: '经管艺术体育方向',
    description:
      '覆盖计量实证分析、视觉空间方案与体育训练评估，让数据检验与图表表达更有依据。',
  },
  {
    id: 'mechanical',
    spanClass: 'mdy-col-2',
    fallbackTitle: '机械机电方向',
    description:
      '连接三维装配建模、GB/T 工程制图、PLC 闭环控制与有限元仿真，结构清晰可查验。',
  },
  {
    id: 'software',
    spanClass: 'mdy-col-4',
    fallbackTitle: '软件开发方向',
    description:
      '涵盖 Web 全栈平台、微信小程序、深度学习算法与数据可视化系统，打通数据库设计、核心代码与运行部署。',
  },
];

export function CoolDockDirections({zones}: {zones: BusinessZone[]}) {
  const sectionRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el || !('IntersectionObserver' in window)) {
      setInView(true);
      return;
    }
    const io = new IntersectionObserver(
      ([entry]) => {
        setInView(entry.isIntersecting);
      },
      {threshold: 0.08}
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const getZoneTitle = (id: ZoneId, fallback: string) =>
    zones.find(z => z.id === id)?.name ?? fallback;

  return (
    <section
      ref={sectionRef}
      className="hx-section"
      id="directions"
      aria-labelledby="home-directions-title"
    >
      <div className="mdy-container">
        {/* Moody Centered Bold Display Header */}
        <header className="mdy-header" data-cd-reveal="">
          <span className="mdy-eyebrow-pill">
            <i className="mdy-eyebrow-dot" aria-hidden="true" />
            专业方向
          </span>
          <h2 id="home-directions-title">四大专业方向，各有扎实落地路径。</h2>
          <p>
            从底层硬件闭环、全栈软件系统，到机械三维总成与实证创意方案，每个方向都围绕真实课题与学校规范稳步推进。
          </p>
          <div className="mdy-header-actions">
            <a className="mdy-primary-pill" href="/cases">
              <span>浏览全部项目案例</span>
              <span aria-hidden="true">↗</span>
            </a>
          </div>
        </header>

        {/* 6-Column Asymmetric Dual-Row Moody Bento Grid */}
        <div className="mdy-bento-grid" data-cd-reveal="" style={{['--cd-delay' as string]: '50ms'}}>
          {MOODY_CARDS.map(item => {
            const href = zonePath(item.id);
            const title = getZoneTitle(item.id, item.fallbackTitle);

            return (
              <article
                key={item.id}
                className={`mdy-card ${item.spanClass}`}
                onClick={e => {
                  if ((e.target as HTMLElement).closest('a, button')) return;
                  visitPage(href);
                  window.scrollTo({top: 0, behavior: 'instant'});
                }}
              >
                {item.id === 'embedded' && <EmbeddedMoodyStage active={inView} />}
                {item.id === 'management' && <ManagementMoodyStage active={inView} />}
                {item.id === 'mechanical' && <MechanicalMoodyStage />}
                {item.id === 'software' && <SoftwareMoodyStage active={inView} />}

                <div className="mdy-card-body">
                  <div className="mdy-title-row">
                    <h3>
                      <a className="mdy-title-link" href={href}>
                        {title}
                      </a>
                    </h3>
                    <span className="mdy-arrow-chip" aria-hidden="true">
                      ↗
                    </span>
                  </div>
                  <p>{item.description}</p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

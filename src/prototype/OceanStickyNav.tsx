import {useId, useEffect, useRef, useState} from 'react';
import {Menu, MessageCircleMore, Moon, Sun, X} from 'lucide-react';
import './ocean-sticky-nav.css';

export function OceanMark() {
  const id = useId();
  return (
    <svg viewBox="0 0 32 32" width="32" height="32" aria-hidden="true">
      <defs>
        <linearGradient id={id} x2=".65" y2="1">
          <stop stopColor="#219aff"/><stop offset=".66" stopColor="#0246e8"/><stop offset="1" stopColor="#122ebb"/>
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="7" fill={`url(#${id})`} />
      <path d="M4 17C9 17 11 9 16 10S23 17 28 13C23 21 19 12 15 13S9 19 4 17Z" fill="white"/>
      <path d="M4 22C9 22 11 14 16 15S23 22 28 18C23 26 19 17 15 18S9 24 4 22Z" fill="#91eaff"/>
    </svg>
  );
}

type Props = {homePath?: string; dark: boolean; toggleTheme: () => void};

export function OceanStickyNav({dark, toggleTheme, homePath=""}: Props) {
  const [menu, setMenu] = useState(false);
  const root = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menu) return;
    const closeOutside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setMenu(false);
    };
    const desktop = matchMedia('(min-width: 921px)');
    const close = () => setMenu(false);
    desktop.addEventListener('change', close);
    document.addEventListener('pointerdown', closeOutside);
    return () => {
      desktop.removeEventListener('change', close);
      document.removeEventListener('pointerdown', closeOutside);
    };
  }, [menu]);

  return (
    <header ref={root} className="ocean-sticky-nav"
      aria-label="主导航"
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false); }}
      onKeyDown={e => {
        if (menu && e.key === 'Escape') {
          setMenu(false);
          trigger.current?.focus();
        }
      }}
      onClick={e => {
        if ((e.target as Element).closest('a')) setMenu(false);
      }}>
      <a className="ocean-sticky-brand" href={homePath+'#home-intro'} aria-label="研创亦行首页">
        <OceanMark />
        <span>研创亦行</span>
      </a>
      <button ref={trigger} type="button" className="ocean-nav-icon ocean-nav-menu"
        aria-controls="ocean-links" aria-expanded={menu} aria-label={menu ? '关闭菜单' : '打开菜单'}
        onClick={() => setMenu(!menu)}>
        {menu ? <X /> : <Menu />}
      </button>
      <nav className="ocean-sticky-links" id="ocean-links" data-open={menu}>
        <a href={homePath+'#service-cases'}>项目案例</a>
        <a href={homePath+'#directions'}>专业方向</a>
        <a href={homePath+'#service-process'}>服务流程</a>
        <a href={homePath+'#about'}>关于我们</a>
      </nav>
      <div className="ocean-nav-actions">
        <button type="button" className="ocean-nav-icon" aria-label="深色模式"
          title={dark ? '切换到浅色模式' : '切换到深色模式'} aria-pressed={dark} onClick={toggleTheme}>
          {dark ? <Moon /> : <Sun />}
        </button>
        <a className="ocean-sticky-cta" href={homePath+'#contact'}>
          <MessageCircleMore size={18} strokeWidth={2.3} aria-hidden="true"/>立即咨询
        </a>
      </div>
    </header>
  );
}

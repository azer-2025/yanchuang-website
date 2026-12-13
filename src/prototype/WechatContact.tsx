import {useState} from 'react';
import {Copy} from 'lucide-react';

// A syntax guard, not proof of account ownership or availability.
export function wechatId(value?: string) {
  const id = value?.trim() || '';
  return /^[A-Za-z][A-Za-z0-9_-]{5,19}$/.test(id) ? id : '';
}

export async function copyWechat(id: string) {
  try {
    await navigator.clipboard.writeText(id);
    return '微信号已复制，请到微信搜索添加。';
  } catch {
    return '无法自动复制，请长按或选中微信号手动复制。';
  }
}

export function WechatContact({id}: {id: string}) {
  const [result, setResult] = useState('');
  const [pending, setPending] = useState(false);
  async function copy() {
    setResult('');
    setPending(true);
    setResult(await copyWechat(id));
    setPending(false);
  }
  return <div className="contact-wechat">
    <span>微信号 <span style={{userSelect: 'all'}}>{id}</span></span>
    <button type="button" className="home-action" disabled={pending} onClick={copy}>
      <Copy size={16} aria-hidden="true" />复制微信号
    </button>
    <span role="status">{result}</span>
  </div>;
}

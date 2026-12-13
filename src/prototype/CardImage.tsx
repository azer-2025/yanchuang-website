import {useState, type ReactNode} from 'react';

const uploadedFile = /^\/api\/files\/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;

type Props = {
  src: string;
  alt: string;
  className?: string;
  fallback?: ReactNode;
};

export function CardImage(props: Props) {
  return <Thumbnail key={props.src} {...props}/>;
}

function Thumbnail({src, alt, className, fallback = null}: Props) {
  // A missing derivative normally returns the original. Retry only on a load/decode error.
  const [url, setUrl] = useState<string | null>(() => uploadedFile.test(src) ? src + '?variant=card' : src);
  if (!url) return fallback;
  return <img key={url} className={className} src={url} alt={alt}
    loading="lazy" decoding="async" draggable={false}
    onError={() => setUrl(url === src ? null : src)}/>;
}

import type {ReactNode} from 'react';

export function HomeHeading({id, label, title, children}: {
  id: string;
  label: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className="home-heading">
      <span className="home-label">
        <svg width="25" height="16" viewBox="0 0 25 16" fill="none" aria-hidden="true">
          <path d="M2 7C6 7 7 1 12 3S18 9 23 5M2 13C6 13 7 7 12 9S18 15 23 11"
            stroke="currentColor" strokeWidth="2.3" strokeLinecap="round"/>
        </svg>
        {label}
      </span>
      <h2 id={id}>{title}</h2>
      {children}
    </div>
  );
}

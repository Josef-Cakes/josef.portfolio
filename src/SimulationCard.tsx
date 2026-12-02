import type { ReactNode } from 'react';
import './simulation-card.css';

export function SimulationCard({title, summary, href, preview, day}: {
  title: string;
  summary: string;
  href: string;
  preview: ReactNode;
  day?: number;
}) {
  return <article className="simulation-card">
    <div className="simulation-card-preview">
      {day !== undefined && <span className="simulation-card-day">Day {day}</span>}
      <div aria-hidden="true">{preview}</div>
    </div>
    <div className="simulation-card-body">
      <h3>{title}</h3>
      <p>{summary}</p>
      <a className="simulation-card-action" href={href} aria-label={`Simulate ${title}`}>
        Simulate
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M5 12h14m-6-6 6 6-6 6"/>
        </svg>
      </a>
    </div>
  </article>;
}

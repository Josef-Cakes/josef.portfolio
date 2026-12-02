import { useId, useState, type RefObject } from 'react';
import offlineEvidence from './assets/poultry-prophet-offline.png';
import './capstone-case.css';

const architecture = [
  {name:'Mobile app', technology:'Next.js PWA', detail:'The mobile app queues supported field updates offline and syncs them when connectivity returns.'},
  {name:'API', technology:'Spring Boot', detail:'I packaged the Spring Boot API with Docker.'},
  {name:'Database', technology:'PostgreSQL', detail:'Supabase / PostgreSQL stores the records used for batch review.'},
];

export const capstone = {
  label: 'Lead developer · Academic capstone',
  title: 'Poultry Prophet',
  summary: 'I led a five-member team building a mobile system to monitor gamefowl batches and review selection decisions.',
  details: `${architecture[0].detail} ${architecture[1].detail}`,
  stack: ['Next.js', 'React', 'TypeScript', 'Java / Spring Boot', 'Supabase / PostgreSQL', 'Docker'],
};

export function CapstoneFlow({interactive = false}: {interactive?: boolean}) {
  const noteId = useId();
  const [active, setActive] = useState(0);

  return <div className={interactive ? 'capstone-walkthrough' : undefined}>
    <ol className="capstone-flow" aria-label="Poultry Prophet architecture" role="list">
      {architecture.map((stage, index) => {
        const label = <><strong>{stage.name}</strong><small>{stage.technology}</small></>;
        return <li key={stage.name}>
          {interactive ? <button type="button" aria-pressed={active === index} aria-controls={noteId} onClick={() => setActive(index)}>{label}</button> : label}
        </li>;
      })}
    </ol>
    {interactive && <p className="capstone-stage-note" id={noteId} aria-live="polite">{architecture[active].detail}</p>}
  </div>;
}

function OfflineWalkthrough() {
  const [synced, setSynced] = useState(false);
  const proofId = useId();

  return <section className="capstone-case-section capstone-offline" aria-labelledby="capstone-offline-title">
    <div className="capstone-offline-copy">
      <h2 id="capstone-offline-title">From offline to synced</h2>
      <p>A handler saves a batch observation without internet. The app queues the record on the phone and attempts delivery when a connection returns.</p>
      <p className="capstone-sync-explanation" role="status">
        <strong>{synced ? 'Delivery confirmed' : 'Pending sync'}</strong>
        <span>{synced ? 'The app confirms the submission was sent. In this test, the manager found one matching event.' : 'The observation stays queued on the phone, even after reloading the app.'}</span>
      </p>
      <button type="button" className="capstone-sync-button" aria-controls={proofId} onClick={() => setSynced(current => !current)}>
        {synced ? 'Show offline state' : 'Show reconnect result'}
      </button>
    </div>
    <figure className="capstone-proof">
      <div className="capstone-proof-window" id={proofId} data-synced={synced}>
        <img src={offlineEvidence} width={1205} height={2060} decoding="async"
          alt={synced ? 'The Android app confirms delivery, and the observation appears in Recent activity.' : 'The Android app is offline and the saved observation shows Pending sync.'}/>
      </div>
      <figcaption>Android PWA test with synthetic records. <a href={offlineEvidence} target="_blank" rel="noreferrer">View full test capture <span aria-hidden="true">↗</span></a></figcaption>
    </figure>
  </section>;
}

export function PoultryProphetCase({mainRef}: {mainRef: RefObject<HTMLElement|null>}) {
  return <main className="capstone-case" id="poultry-prophet" ref={mainRef} tabIndex={-1}>
    <header className="page-entry">
      <div className="container capstone-case-heading">
        <a className="page-back" href="#projects/software"><span aria-hidden="true">←</span> Software projects</a>
        <p className="project-role">{capstone.label}</p>
        <h1 className="page-heading">{capstone.title}<span className="period">.</span></h1>
        <p>{capstone.summary} Handlers record observations on a phone, and managers can review batches remotely.</p>
      </div>
    </header>
    <div className="container">
      <OfflineWalkthrough/>
      <section className="capstone-case-section capstone-case-build" aria-labelledby="capstone-build-title">
        <div>
          <h2 id="capstone-build-title">How we built it</h2>
          <p>We used an installable Next.js PWA to make supported updates available offline. I packaged the Spring Boot API with Docker. The API connects the app to the PostgreSQL records used for batch review.</p>
        </div>
        <div>
          <CapstoneFlow/>
          <ul className="project-stack" aria-label="Technology stack" role="list">
            {capstone.stack.map(tool => <li key={tool}>{tool}</li>)}
          </ul>
        </div>
      </section>
    </div>
  </main>;
}

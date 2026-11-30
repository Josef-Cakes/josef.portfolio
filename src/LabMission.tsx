export type LabMission = {
  title: string;
  scenario: string;
  learn: string;
  source: string;
  destination: string;
  question: string;
  answer: string;
};

export function LabBrief({mission, headingId, onRun, runLabel = 'Run example'}: {
  mission: LabMission;
  headingId: string;
  onRun: () => void;
  runLabel?: string;
}) {
  return <div className="pl-brief">
    <div>
      <span className="pl-brief-label">Lab mission</span>
      <h2 id={headingId}>{mission.title}</h2>
      <p>{mission.scenario}</p>
      <p className="pl-brief-learn"><strong>What you’ll learn</strong> {mission.learn}</p>
    </div>
    <button className="pl-brief-run" type="button" onClick={onRun}>
      {runLabel} <span>{mission.source} → {mission.destination}</span>
    </button>
  </div>;
}

export function LabQuickCheck({mission}: {mission: LabMission}) {
  return <details className="pl-quick-check">
    <summary>
      <strong><small>Quick check</small>{mission.question}</strong>
      <span aria-hidden="true">+</span>
    </summary>
    <p className="pl-check-answer">{mission.answer}</p>
  </details>;
}

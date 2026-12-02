export type LabMission = {
  title: string;
  scenario: string;
  learn: string;
  source: string;
  destination: string;
  question: string;
  answer: string;
};

export function LabQuickCheck({mission}: {mission: LabMission}) {
  return <details className="pl-quick-check">
    <summary>
      <strong><small>Quick check</small>{mission.question}</strong>
      <span aria-hidden="true">+</span>
    </summary>
    <p className="pl-check-answer">{mission.answer}</p>
  </details>;
}

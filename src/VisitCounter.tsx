import { useEffect, useState } from 'react';


const sessionKey = 'josef-portfolio-visit-session';
let sessionId: string | undefined;
let request: Promise<number | undefined> | undefined;

function getSessionId() {
  if (sessionId) return sessionId;
  try {
    sessionId = sessionStorage.getItem(sessionKey) || crypto.randomUUID();
    sessionStorage.setItem(sessionKey, sessionId);
  } catch {
    sessionId = sessionId || crypto.randomUUID();
  }
  return sessionId;
}

function fetchVisitCount() {
  if (!request) request = (async () => {
    try {
      const result = await fetch('/api/visits', {
        method: 'POST',
        headers: {'Content-Type':'application/json'},
        body: JSON.stringify({sessionId:getSessionId()}),
      });
      if (!result.ok) return undefined;
      const {visits} = await result.json();
      return Number.isSafeInteger(visits) && visits >= 0 ? visits as number : undefined;
    } catch { return undefined; }
  })();
  return request;
}

export function VisitCounter() {
  const [count, setCount] = useState<number>();
  useEffect(() => {
    let active = true;
    fetchVisitCount().then(visits => { if (active) setCount(visits); });
    return () => { active = false; };
  }, []);
  const label = count === undefined ? undefined : new Intl.NumberFormat('en-US').format(count);
  return <span className="footer-visits" title={count === undefined ? 'Visit count unavailable until connected' : 'Approximate browsing sessions counted after activation, not unique individual visitors.'}>
    <span className="visit-counter-row">Visits: <strong className="visit-counter-number" aria-label={label ?? 'Unavailable'}>
      {label === undefined ? '—' : <span className="visit-counter-digits" aria-hidden="true">
        {[...label].map((digit,index) => /[0-9]/.test(digit) ? <span className="visit-digit-window" key={index}>
          <span className="visit-digit-reel" style={{animationDelay:`${Math.min(index * 40, 200)}ms`}}>
            <span>{(Number(digit)+9)%10}</span><span>{digit}</span>
          </span>
        </span> : <span key={index}>{digit}</span>)}
      </span>}
    </strong></span>
  </span>;
}

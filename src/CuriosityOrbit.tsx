import { useEffect, useRef, useState } from 'react';
import python from './assets/skills/python.svg';
import typescript from './assets/skills/typescript.svg';
import { NetworkDeviceIcon } from './NetworkSymbols';

const traits = [
  {label:'How things work', symbol:'↗', angle:-145},
  {label:'Systems thinking', symbol:'⌘', angle:-25},
  {label:'Pattern recognition', symbol:'◈', angle:95},
];

// Keep the smaller marks between the three traits throughout each rotation.
const skills = [
  {name:'Nmap', angle:-112, mark:<><circle cx="12" cy="12" r="9"/><path d="M8 15a5 5 0 0 1 6-8m-2 5 5-5"/><circle cx="12" cy="12" r="1" fill="currentColor"/></>},
  {name:'Wireshark', angle:-94, mark:<path d="M2 17c3-1 5-1 8 0 0-4 2-8 6-11-1 4 0 7 2 10l4-1M3 21c3-1 6-1 9 0s6 1 9-1"/>},
  {name:'Python', angle:-76, image:python},
  {name:'Ansible', angle:-58, mark:<><rect x="3" y="3" width="6" height="6" rx="1"/><rect x="15" y="15" width="6" height="6" rx="1"/><path d="M12 6h3a3 3 0 0 1 3 3v3m-3-2 3 2 3-2M12 18H9a3 3 0 0 1-3-3v-3"/></>},
  {name:'Terraform', angle:10, mark:<path d="m12 3 9 5-9 5-9-5 9-5Zm9 9-9 5-9-5m18 4-9 5-9-5"/>},
  {name:'Cisco', angle:35, mark:<g transform="translate(12 12) scale(.66)" strokeWidth="2.3"><NetworkDeviceIcon kind="Router" className="persona-router-icon"/></g>},
  {name:'Docker', angle:60, mark:<><rect x="2.5" y="5" width="19" height="14" rx="2"/><path d="M7 8v8m5-8v8m5-8v8M2.5 12h19"/></>},
  {name:'AWS', angle:130, mark:<path d="M6 18a4 4 0 0 1-1-7.9 6 6 0 0 1 11.4-1.6A4.8 4.8 0 0 1 18 18Z"/>},
  {name:'React', angle:155, mark:<><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/><ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="10" ry="4" transform="rotate(-60 12 12)"/></>},
  {name:'TypeScript', angle:180, image:typescript},
];

function orbitPoint(angle: number) {
  const radians = angle * Math.PI / 180;
  return {left:`${50 + 50 * Math.cos(radians)}%`, top:`${50 + 50 * Math.sin(radians)}%`};
}

export function CuriosityOrbit() {
  const figureRef = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const figure = figureRef.current;
    if (!figure || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting));
    observer.observe(figure);
    return () => observer.disconnect();
  }, []);

  return <figure className="hero-art" ref={figureRef} aria-label="Curiosity and technical skills">
    <div className="persona-map" data-orbit-running={inView && !paused}>
      <div aria-hidden="true">
        <span className="orbit orbit-one"/>
        <span className="orbit orbit-two"/>
        <span className="orbit orbit-three"/>
      </div>
      <div className="art-node persona-core">
        <svg className="persona-core-symbol" viewBox="0 0 40 40" aria-hidden="true">
          <path d="M20 3v34M3 20h34M8 8l24 24M8 32 32 8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
        <strong>Curiosity</strong>
      </div>
      <ul className="persona-track persona-traits" role="list">
        {traits.map(({label,symbol,angle}) => <li key={label} className="persona-point" style={orbitPoint(angle)}>
          <div className="persona-upright"><div className="persona-node">
            <span className="persona-icon" aria-hidden="true">{symbol}</span>
            <span className="persona-label">{label}</span>
          </div></div>
        </li>)}
      </ul>
      <ul className="persona-track persona-skills" role="list" aria-label="Technical skills">
        {skills.map(({name,angle,mark,image}) => <li key={name} className="persona-point" style={orbitPoint(angle)}>
          <div className="persona-upright"><div className="persona-skill" title={name}>
            {image ? <img src={image} alt={name}/> : <svg viewBox="0 0 24 24" role="img" aria-label={name}
              fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">{mark}</svg>}
          </div></div>
        </li>)}
      </ul>
    </div>
    <button className="persona-motion" type="button" aria-label={paused ? 'Resume orbit animation' : 'Pause orbit animation'}
      onClick={() => setPaused(value => !value)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        {paused ? <path d="M9 5.5v13l10-6.5z"/> : <path d="M8 6h2.5v12H8zm5.5 0H16v12h-2.5z"/>}
      </svg>
    </button>
  </figure>;
}

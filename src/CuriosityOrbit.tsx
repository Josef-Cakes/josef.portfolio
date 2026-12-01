import { useEffect, useRef, useState } from 'react';
import bash from './assets/skills/bash.png';
import cisco from './assets/skills/cisco-router.jpg';
import git from './assets/skills/git.svg';
import linux from './assets/skills/linux.png';
import nextjs from './assets/skills/nextjs.svg';
import nmap from './assets/skills/nmap.png';
import python from './assets/skills/python.svg';
import react from './assets/skills/react.svg';
import supabase from './assets/skills/supabase.svg';
import terraform from './assets/skills/terraform.svg';
import typescript from './assets/skills/typescript.svg';
import wireshark from './assets/skills/wireshark.png';

const traits = [
  {label:'How things work', symbol:'↗', angle:-145},
  {label:'Systems thinking', symbol:'⌘', angle:-25},
  {label:'Pattern recognition', symbol:'◈', angle:95},
];

// Radii are percentages of the map width. The shared rotation keeps the marks apart.
const skills: {name: string; radius: number; angle: number; image: string; href?: string}[] = [
  {name:'Bash', radius:23, angle:-97, image:bash},
  {name:'Git', radius:34, angle:-99, image:git},
  {name:'Nmap', radius:46, angle:-109, image:nmap},
  {name:'Wireshark', radius:48, angle:-74, image:wireshark},
  {name:'Terraform', radius:25, angle:47, image:terraform, href:'https://developer.hashicorp.com/terraform'},
  {name:'Supabase', radius:35, angle:21, image:supabase},
  {name:'Cisco topology router', radius:48, angle:27, image:cisco},
  {name:'TypeScript', radius:46, angle:61, image:typescript},
  {name:'Linux', radius:23, angle:143, image:linux},
  {name:'React', radius:37.5, angle:166, image:react},
  {name:'Python', radius:45.5, angle:132, image:python},
  {name:'Next.js', radius:49, angle:166, image:nextjs},
];

function orbitPoint(angle: number, radius: number) {
  const radians = angle * Math.PI / 180;
  return {left:`${50 + radius * Math.cos(radians)}%`, top:`${50 + radius * Math.sin(radians)}%`};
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
      <div className="persona-field">
        <ul className="persona-track persona-traits" role="list">
          {traits.map(({label,symbol,angle}) => <li key={label} className="persona-point" style={orbitPoint(angle, 34)}>
            <div className="persona-upright"><div className="persona-node">
              <span className="persona-icon" aria-hidden="true">{symbol}</span>
              <span className="persona-label">{label}</span>
            </div></div>
          </li>)}
        </ul>
        <ul className="persona-track persona-skills" role="list" aria-label="Technical skills">
          {skills.map(({name,angle,radius,image,href}) => <li key={name} className="persona-point" style={orbitPoint(angle, radius)}>
            <div className="persona-upright">
              {href ? <a className="persona-skill" href={href} title={name}><img src={image} alt={name}/></a>
                : <span className="persona-skill" title={name}><img src={image} alt={name}/></span>}
            </div>
          </li>)}
        </ul>
      </div>
    </div>
    <button className="persona-motion" type="button" aria-label={paused ? 'Resume orbit animation' : 'Pause orbit animation'}
      onClick={() => setPaused(value => !value)}>
      <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor">
        {paused ? <path d="M9 5.5v13l10-6.5z"/> : <path d="M8 6h2.5v12H8zm5.5 0H16v12h-2.5z"/>}
      </svg>
    </button>
  </figure>;
}

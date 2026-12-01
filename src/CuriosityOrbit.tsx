import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import bash from './assets/skills/bash.png';
import chatgpt from './assets/skills/chatgpt.png';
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
import vercel from './assets/skills/vercel.svg';
import wireshark from './assets/skills/wireshark.png';
import './curiosity-interaction.css';

const traits = [
  {label:'How things work', symbol:'↗', angle:-145},
  {label:'Systems thinking', symbol:'⌘', angle:-25},
  {label:'Pattern recognition', symbol:'◈', angle:95},
];

type Skill = {
  name: string;
  example: string;
  radius: number;
  angle: number;
  image?: string;
  project?: {name: string; href: string; image: string};
};

type Inspection = {skill: Skill; trigger: HTMLButtonElement; focusDetail: boolean};

// Radii are percentages of the map width. The shared rotation keeps the marks apart.
const orbitSkills: Skill[] = [
  {name:'Cisco', radius:48.2, angle:20.8, image:cisco,
    example:'My Cisco Packet Tracer labs show how VLANs, routing, and failover work.'},
  {name:'ChatGPT', radius:44.8, angle:150.5, image:chatgpt,
    example:'I explore ChatGPT for breaking technical topics into smaller research questions.'},
  {name:'Claude', radius:41.8, angle:-70.2,
    example:'I explore Claude for organizing notes and comparing explanations while I study.'},
  {name:'Docker', radius:45.2, angle:-99.4,
    example:'I packaged Poultry Prophet’s Spring Boot API with Docker.'},
  {name:'Terraform', radius:41.9, angle:44.6,
    example:'I study how to review infrastructure changes as code.',
    project:{name:'Terraform project', href:'https://developer.hashicorp.com/terraform', image:terraform}},
  {name:'Bash', radius:20.3, angle:-81.5, image:bash,
    example:'I’m learning to turn repeatable Linux commands into small shell scripts.'},
  {name:'Git', radius:28.5, angle:-99.1, image:git,
    example:'I use Git to track changes to this portfolio and its interactive labs.'},
  {name:'Nmap', radius:49.6, angle:-118.7, image:nmap,
    example:'I study network discovery and how to read service listings in a lab.'},
  {name:'Wireshark', radius:49.5, angle:-51.7, image:wireshark,
    example:'I study packet captures to see how a network exchange unfolds.'},
  {name:'Vercel', radius:21.9, angle:49, image:vercel,
    example:'I publish this portfolio on Vercel and check the live site after updates.'},
  {name:'Supabase', radius:35.4, angle:16.3, image:supabase,
    example:'Poultry Prophet uses Supabase to store its capstone data in PostgreSQL.'},
  {name:'TypeScript', radius:49.3, angle:67.7, image:typescript,
    example:'This portfolio uses TypeScript to model network devices and lab interactions.'},
  {name:'Linux', radius:22.7, angle:143.7, image:linux,
    example:'I study Ubuntu for system administration and command-line troubleshooting.'},
  {name:'React', radius:35.7, angle:166.3, image:react,
    example:'React connects taps and selections to the interactive lab diagrams on this site.'},
  {name:'Python', radius:44.7, angle:132.9, image:python,
    example:'I built Noteworking in Python to record lab commands and verification results.'},
  {name:'Next.js', radius:48.1, angle:164, image:nextjs,
    example:'Next.js is part of the mobile web app I led for Poultry Prophet.'},
];

function orbitPoint(angle: number, radius: number) {
  const radians = angle * Math.PI / 180;
  return {left:`${50 + radius * Math.cos(radians)}%`, top:`${50 + radius * Math.sin(radians)}%`};
}

export function CuriosityOrbit({motionEnabled = true}: {motionEnabled?: boolean}) {
  const figureRef = useRef<HTMLElement>(null);
  const detailRef = useRef<HTMLDivElement>(null);
  const detailId = useId();
  const [inView, setInView] = useState(false);
  const [inspection, setInspection] = useState<Inspection | null>(null);
  const selected = inspection?.skill;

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

  useLayoutEffect(() => {
    const panel = detailRef.current;
    if (!inspection || !panel) return;

    const {top, bottom} = panel.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) {
      panel.scrollIntoView({block:'nearest', behavior:'instant'});
    }
    if (inspection.focusDetail) panel.focus({preventScroll:true});
  }, [inspection]);

  useEffect(() => {
    const figure = figureRef.current;
    if (!inspection || !figure) return;

    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !figure.contains(event.target)) setInspection(null);
    };
    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('focusin', dismissOutside);
    };
  }, [inspection]);

  function closeExample() {
    inspection?.trigger.focus({preventScroll:true});
    setInspection(null);
  }

  return <figure className="hero-art curiosity-orbit" ref={figureRef} aria-label="Curiosity and technical skills" onKeyDown={event => {
    if (event.key === 'Escape' && inspection) {
      event.preventDefault();
      event.stopPropagation();
      closeExample();
    }
  }}>
    <div className="persona-map" data-orbit-running={inView && motionEnabled}>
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
          {orbitSkills.map(skill => {
            const button = <button className={skill.image || skill.project ? 'persona-skill' : 'persona-skill persona-skill-name'} type="button"
                aria-label={`Show ${skill.name} example`} aria-expanded={selected === skill} aria-controls={detailId}
                title={`${skill.name} example`}
                onClick={event => {
                  const trigger = event.currentTarget;
                  const focusDetail = event.detail === 0;
                  setInspection(current => current?.skill === skill ? null : {skill, trigger, focusDetail});
                }}>
                {skill.image ? <img src={skill.image} alt="" draggable={false}/>
                  : skill.project ? <span className="persona-skill-info" aria-hidden="true">i</span> : skill.name}
              </button>;
            return <li key={skill.name} className="persona-point" style={orbitPoint(skill.angle, skill.radius)}>
              <div className="persona-upright">
                {skill.project ? <div className="persona-skill-pair">
                  <a className="persona-skill persona-skill-link" href={skill.project.href} target="_blank" rel="noopener noreferrer"
                    aria-label={`Open ${skill.project.name} (new tab)`} title={`Open ${skill.project.name} (new tab)`}>
                    <img src={skill.project.image} alt="" draggable={false}/>
                  </a>
                  {button}
                </div> : button}
              </div>
            </li>;
          })}
        </ul>
      </div>
    </div>
    <figcaption className="persona-caption">
      <div id={detailId} aria-live={inspection?.focusDetail ? 'off' : 'polite'} aria-atomic="true">
        {selected && <div className="persona-detail" ref={detailRef} tabIndex={-1} role="group"
          aria-labelledby={`${detailId}-name`} aria-describedby={`${detailId}-example`}>
          <div>
            <strong id={`${detailId}-name`}>{selected.name}</strong>
            <p id={`${detailId}-example`}>{selected.example}</p>
            {selected.project && <a className="persona-project-link" href={selected.project.href}>
              <img src={selected.project.image} alt=""/> {selected.project.name}
            </a>}
          </div>
          <button className="persona-detail-close" type="button" aria-label="Close skill example" onClick={closeExample}>
            <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
              <path d="m4 4 8 8m0-8-8 8" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
            </svg>
          </button>
        </div>}
      </div>
    </figcaption>
  </figure>;
}

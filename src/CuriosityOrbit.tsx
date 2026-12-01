import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import bash from './assets/skills/bash.png';
import bookOpen from './assets/skills/book-open.svg';
import chatgpt from './assets/skills/chatgpt.png';
import cisco from './assets/skills/cisco-router.jpg';
import git from './assets/skills/git.svg';
import layers from './assets/skills/layers.svg';
import linux from './assets/skills/linux.png';
import nextjs from './assets/skills/nextjs.svg';
import nmap from './assets/skills/nmap.png';
import box from './assets/skills/package.svg';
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
  image: string;
  project?: {name: string; href: string; image: string};
};

type Inspection = {skill: Skill; trigger: HTMLButtonElement; reveal: boolean};

// Radii are percentages of the map width. The shared rotation keeps the marks apart.
const orbitSkills: Skill[] = [
  {name:'Cisco', radius:48, angle:27, image:cisco,
    example:'My Cisco Packet Tracer labs show how VLANs, routing, and failover work.'},
  {name:'ChatGPT', radius:46, angle:149.5, image:chatgpt,
    example:'I explore ChatGPT for breaking technical topics into smaller research questions.'},
  {name:'Claude', radius:33.5, angle:-74.5, image:bookOpen,
    example:'I explore Claude for organizing notes and comparing explanations while I study.'},
  {name:'Docker', radius:46.5, angle:-91, image:box,
    example:'I packaged Poultry Prophet’s Spring Boot API with Docker.'},
  {name:'Terraform', radius:39.5, angle:43, image:layers,
    example:'I study how to review infrastructure changes as code.',
    project:{name:'Terraform project', href:'https://developer.hashicorp.com/terraform', image:terraform}},
  {name:'Bash', radius:23, angle:-97, image:bash,
    example:'I’m learning to turn repeatable Linux commands into small shell scripts.'},
  {name:'Git', radius:34, angle:-99, image:git,
    example:'I use Git to track changes to this portfolio and its interactive labs.'},
  {name:'Nmap', radius:46, angle:-109, image:nmap,
    example:'I study network discovery and how to read service listings in a lab.'},
  {name:'Wireshark', radius:48, angle:-74, image:wireshark,
    example:'I study packet captures to see how a network exchange unfolds.'},
  {name:'Vercel', radius:25, angle:47, image:vercel,
    example:'I publish this portfolio on Vercel and check the live site after updates.'},
  {name:'Supabase', radius:35, angle:21, image:supabase,
    example:'Poultry Prophet uses Supabase to store its capstone data in PostgreSQL.'},
  {name:'TypeScript', radius:46, angle:61, image:typescript,
    example:'This portfolio uses TypeScript to model network devices and lab interactions.'},
  {name:'Linux', radius:23, angle:143, image:linux,
    example:'I study Ubuntu for system administration and command-line troubleshooting.'},
  {name:'React', radius:37.5, angle:166, image:react,
    example:'React connects taps and selections to the interactive lab diagrams on this site.'},
  {name:'Python', radius:45.5, angle:132, image:python,
    example:'I built Noteworking in Python to record lab commands and verification results.'},
  {name:'Next.js', radius:49, angle:166, image:nextjs,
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
    if (inspection?.reveal && panel && panel.getBoundingClientRect().bottom > window.innerHeight) {
      panel.scrollIntoView({block:'nearest', behavior:'instant'});
    }
  }, [inspection]);

  function closeExample() {
    inspection?.trigger.focus({preventScroll:true});
    setInspection(null);
  }

  return <figure className="hero-art" ref={figureRef} aria-label="Curiosity and technical skills" onKeyDown={event => {
    if (event.key === 'Escape' && inspection) {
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
          {orbitSkills.map(skill => <li key={skill.name} className="persona-point" style={orbitPoint(skill.angle, skill.radius)}>
            <div className="persona-upright">
              <button className="persona-skill" type="button"
                aria-label={`Show ${skill.name} example`} aria-expanded={selected === skill} aria-controls={detailId}
                onClick={event => {
                  const trigger = event.currentTarget;
                  const reveal = event.detail > 0;
                  setInspection(current => current?.skill === skill ? null : {skill, trigger, reveal});
                }}>
                <img src={skill.image} alt="" draggable={false}/>
              </button>
            </div>
          </li>)}
        </ul>
      </div>
    </div>
    <figcaption className="persona-caption">
      <div id={detailId} aria-live="polite" aria-atomic="true">
        {selected && <div className="persona-detail" ref={detailRef}>
          <div>
            <strong>{selected.name}</strong>
            <p>{selected.example}</p>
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

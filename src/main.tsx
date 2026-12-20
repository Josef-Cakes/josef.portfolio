import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createRoot } from 'react-dom/client';
import labs from './data/labs.json';
import packetLabs from './data/packet-labs.json';
import citUniversitySeal from './assets/cit-university-seal.png';
import gmailContactIcon from './assets/contact/gmail.png';
import linkedInContactIcon from './assets/contact/linkedin.png';
import { OspfTopology } from './OspfTopology';
import { NetworkDeviceIcon } from './NetworkSymbols';
import { CuriosityOrbit } from './CuriosityOrbit';
import { LabPageHeading, PacketLabCard, PacketLabDetail, type PacketLab } from './PacketLab';
import { LabPanelButton } from './LabPanel';
import { PacketJourneySetup } from './PacketJourney';
import { ProjectCarousel } from './ProjectCarousel';
import { PacketTransition } from './PacketTransition';
import { ScrollMotion } from './ScrollMotion';
import { CapstoneFlow, PoultryProphetCase, capstone } from './PoultryProphet';
import { OwnCase, ownProject } from './OwnCase';
import { VisitCounter } from './VisitCounter';
import { PACKET_TRANSITION_MS, selectPingEndpoint, type PingEndpoints } from './packetJourney';
import { exampleHref, homeNavSectionAt, ownHref, poultryProphetHref, resolvePortfolioRoute, type HomeNavSection, type PortfolioRoute } from './portfolioRoutes';
import './style.css';
import './interactions.css';
import './presentation.css';
import './projects-page.css';
import './portfolio-design.css';
import './lab-workspace.css';

type Lab = typeof labs[number];

function Icon({name, size = 20}: {name: string; size?: number}) {
  const common = {width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.5,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,'aria-hidden':true as const};
  if(name==='arrow') return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6"/></svg>;
  if(name==='up') return <svg {...common}><path d="M7 17 17 7M7 7h10v10"/></svg>;
  if(name==='back') return <svg {...common}><path d="M19 12H5M11 18l-6-6 6-6"/></svg>;
  if(name==='check') return <svg {...common}><path d="m5 12 4 4L19 6"/></svg>;
  if(name==='chevron') return <svg {...common}><path d="m6 9 6 6 6-6"/></svg>;
  if(name==='copy') return <svg {...common}><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>;
  return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 8h18M7 5v3"/></svg>;
}

function Diagram({variant='campus', large=false}: {variant?: string; large?: boolean}) {
  const labels = variant === 'branch' ? ['SITE A','WAN LINK','SITE B'] : variant === 'monitor' ? ['GATEWAY','MONITOR','SERVER'] : ['ADMIN','STUDENTS','FACULTY'];
  return <div className={'diagram '+(large?'diagram-large':'')} role="img" aria-label={`Illustrative ${variant} network topology`}>
    <div className="diagram-top"><span>TOPOLOGY / {variant.toUpperCase()}</span><span>ILLUSTRATIVE</span></div>
    <svg viewBox="0 0 640 300" aria-hidden="true" className="network-svg">
      <defs><pattern id={'grid-'+variant} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--portfolio-line)" strokeWidth=".55"/></pattern></defs>
      <rect width="640" height="300" fill={'url(#grid-'+variant+')'}/>
      <path d="M320 91v55M130 146h380M130 146v53M320 146v53M510 146v53" stroke="var(--lab-wire)" strokeWidth="1.5" fill="none"/>
      <circle cx="320" cy="146" r="3" fill="var(--portfolio-accent)"/>
      <g transform="translate(320 64)"><rect x="-32" y="-27" width="64" height="54" rx="8" fill="var(--portfolio-surface)" stroke="var(--lab-control-border)"/><g transform="scale(1.5)"><NetworkDeviceIcon kind="Switch" className="diagram-device-icon"/></g></g>
      {[130,320,510].map((x,i)=><g key={x} transform={`translate(${x-28} 199)`}><rect width="56" height="42" rx="6" fill="var(--portfolio-surface)" stroke="var(--lab-control-border)"/><rect x="10" y="9" width="36" height="22" rx="2" fill="var(--portfolio-tint)" stroke="var(--lab-wire)"/><path d="M21 36h14M28 31v5" stroke="var(--lab-wire)"/><text x="28" y="62" textAnchor="middle" fill="var(--portfolio-text)" fontSize="9" letterSpacing="1.4">{labels[i]}</text></g>)}
      <text x="320" y="20" textAnchor="middle" fill="var(--portfolio-text)" fontSize="9" letterSpacing="1.4">{variant==='monitor'?'CORE SERVICES':'CORE NETWORK'}</text>
    </svg>
    <div className="diagram-bottom"><span>EXAMPLE NETWORK MAP</span><span>↗</span></div>
  </div>
}

const examplePingSteps = [
  'Assume the destination’s MAC is not cached.',
  'The source sends an ARP broadcast to the switch.',
  'The switch floods the request to the other hosts.',
  'The matching host replies with its MAC address.',
  'The source sends an ICMP echo request.',
  'The destination prepares an echo reply.',
  'The echo reply travels back.',
  'The example exchange is complete.',
];
const exampleHostPositions = [130, 320, 510];

type ExamplePlayback = {status: 'idle' | 'playing' | 'paused' | 'complete'; step: number; run: number};

function InteractiveRoute({lab}: {lab: Lab}) {
  const [selection, setSelection] = useState<PingEndpoints>({sourceId:null, destinationId:null});
  const [playback, setPlayback] = useState<ExamplePlayback>({status:'idle', step:-1, run:0});
  const {sourceId, destinationId} = selection;
  const {status, step, run} = playback;
  const mapId = useId();
  const mapRef = useRef<SVGSVGElement>(null);
  const motionRef = useRef<SVGAnimateMotionElement>(null);
  const floodRefs = useRef<(SVGAnimateMotionElement | null)[]>([]);
  const timer = useRef({key:'', remaining:PACKET_TRANSITION_MS});
  const labels = lab.diagram === 'campus' ? ['ADMIN','STUDENTS','FACULTY'] : lab.diagram === 'branch' ? ['PC 1','PC 2','PC 3'] : ['CLIENT','MONITOR','SERVER'];
  const endpoints = labels.map(label => ({id:label, label}));

  useEffect(() => {
    const key = `${run}:${step}`;
    if (timer.current.key !== key) timer.current = {key, remaining:PACKET_TRANSITION_MS};
    if (status !== 'playing') return;

    const started = performance.now();
    const remaining = timer.current.remaining;
    const timeout = window.setTimeout(() => {
      setPlayback(current => {
        if (current.run !== run || current.step !== step || current.status !== 'playing') return current;
        const nextStep = step + 1;
        return {...current, step:nextStep, status:nextStep >= examplePingSteps.length - 1 ? 'complete' : 'playing'};
      });
    }, remaining);

    return () => {
      window.clearTimeout(timeout);
      if (timer.current.key === key) timer.current.remaining = Math.max(0, remaining - (performance.now() - started));
    };
  }, [run, status, step]);

  useEffect(() => {
    const pauseWhenHidden = () => {
      if (document.hidden) setPlayback(current => current.status === 'playing' ? {...current, status:'paused'} : current);
    };
    document.addEventListener('visibilitychange', pauseWhenHidden);
    return () => document.removeEventListener('visibilitychange', pauseWhenHidden);
  }, []);

  useLayoutEffect(() => {
    if (status === 'paused') mapRef.current?.pauseAnimations?.();
    else mapRef.current?.unpauseAnimations?.();
  }, [status]);

  useLayoutEffect(() => {
    motionRef.current?.beginElement?.();
    floodRefs.current.forEach(motion => motion?.beginElement?.());
  }, [run, step]);

  function selectEndpoints(next: PingEndpoints) {
    const ready = Boolean(next.sourceId && next.destinationId);
    setSelection(next);
    setPlayback(current => ({status:ready ? 'playing' : 'idle', step:ready ? 0 : -1, run:current.run + 1}));
  }

  function choose(host: string | null, role?: keyof PingEndpoints) {
    if (!role && host === sourceId) {
      selectEndpoints({sourceId:null, destinationId:null});
      return;
    }
    const next = selectPingEndpoint(selection, host, role);
    if (next !== selection) selectEndpoints(next);
  }

  function changePlayback() {
    if (status === 'complete') {
      selectEndpoints(selection);
      return;
    }
    setPlayback(current => ({...current, status:current.status === 'playing' ? 'paused' : 'playing'}));
  }

  const sourceX = exampleHostPositions[labels.indexOf(sourceId ?? '')] ?? 130;
  const destinationX = exampleHostPositions[labels.indexOf(destinationId ?? '')] ?? 510;
  const packetPath = step === 1 ? `M ${sourceX} 202 L ${sourceX} 146 L 320 146 L 320 91`
    : step === 3 || step === 6 ? `M ${destinationX} 202 L ${destinationX} 146 L 320 146 L ${sourceX} 146 L ${sourceX} 202`
      : `M ${sourceX} 202 L ${sourceX} 146 L 320 146 L ${destinationX} 146 L ${destinationX} 202`;
  const currentStage = step < 0 ? 0 : step < 4 ? 1 : step < 7 ? 2 : 3;
  const description = examplePingSteps[step] ?? (sourceId ? 'Choose a different device as the destination.' : 'Choose a source device.');

  return <section className="lab-workspace example-workspace" aria-label="Illustrative same-LAN packet walkthrough">
    <div className="lab-toolbar">
      <PacketJourneySetup journey={{selection, endpoints, choose, reset: () => selectEndpoints({sourceId:null, destinationId:null})}}/>
    </div>
    <div className="lab-stage example-lab-stage" id={mapId}>
      <svg ref={mapRef} viewBox="30 24 580 264" className="interactive-network-svg" role="group" aria-label="Illustrative same-LAN topology with three hosts connected to a switch">
        <defs><pattern id="interactive-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="var(--portfolio-line)" strokeWidth=".55"/></pattern></defs>
        <rect width="640" height="300" fill="url(#interactive-grid)"/>
        <path d="M320 91v55M130 146h380M130 146v53M320 146v53M510 146v53" stroke="var(--lab-wire)" strokeWidth="1.5" fill="none"/>
        <circle cx="320" cy="146" r="3" fill="var(--portfolio-accent)"/>
        <g transform="translate(320 64)"><rect x="-32" y="-27" width="64" height="54" rx="8" fill="var(--portfolio-surface)" stroke="var(--lab-control-border)"/><g transform="scale(1.5)"><NetworkDeviceIcon kind="Switch" className="diagram-device-icon"/></g></g>
        {labels.map((label,index)=><g key={label} transform={`translate(${exampleHostPositions[index]-28} 199)`} className={`interactive-pc ${sourceId===label?'source-pc':''} ${destinationId===label?'destination-pc':''}`} role="button" tabIndex={0} aria-label={`Select ${label} ${sourceId?'as ping destination':'as ping source'}`} aria-pressed={sourceId === label || destinationId === label} onClick={()=>choose(label)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(label)}}}>
          <rect className="pc-hitarea" x="-19" y="-16" width="94" height="103" rx="10" fill="transparent"/><rect className="pc-frame" width="56" height="42" rx="6" fill="var(--portfolio-surface)" stroke="var(--lab-control-border)"/><rect x="10" y="9" width="36" height="22" rx="2" fill="var(--portfolio-tint)" stroke="var(--lab-wire)"/><path d="M21 36h14M28 31v5" stroke="var(--lab-wire)"/><text x="28" y="72" textAnchor="middle" fill="var(--portfolio-text)" fontSize="20" fontWeight="700">{label}</text>
        </g>)}
        {[1,3,4,6].includes(step)&&<g key={`${run}:${step}`} className="moving-envelope" aria-hidden="true"><rect x="-9" y="-6" width="18" height="12" rx="1.5"/><path d="m-8-5 8 6 8-6"/><animateMotion ref={motionRef} begin="indefinite" dur={`${PACKET_TRANSITION_MS}ms`} fill="freeze" path={packetPath}/></g>}
        {step === 2 && labels.map((label, index) => label === sourceId ? null : <g key={`${run}:flood:${label}`} className="moving-envelope" aria-hidden="true">
          <rect x="-9" y="-6" width="18" height="12" rx="1.5"/><path d="m-8-5 8 6 8-6"/>
          <animateMotion ref={element => { floodRefs.current[index] = element as SVGAnimateMotionElement | null; }} begin="indefinite" dur={`${PACKET_TRANSITION_MS}ms`} fill="freeze" path={`M 320 91 L 320 146 L ${exampleHostPositions[index]} 146 L ${exampleHostPositions[index]} 202`}/>
        </g>)}
      </svg>
    </div>
    <div className="lab-feedback">
      <section className="packet-playback" aria-label="Ping process">
        <div className="packet-playback-top">
          <span className="packet-journey-kicker">Same-LAN ping example</span>
          <span className="packet-playback-state">{{idle:'Ready', playing:'Playing', paused:'Paused', complete:'Complete'}[status]}</span>
        </div>
        <ol role="list" aria-label="Packet stages" className="packet-process">{['Select','ARP','Ping','Finish'].map((stage,index)=><li key={stage} aria-current={index===currentStage?'step':undefined} className={index<currentStage?'is-done':undefined}><span>{stage}</span></li>)}</ol>
        <div className="packet-playback-detail">
          <p aria-live={status === 'playing' ? 'off' : 'polite'}>{description}</p>
          {status !== 'idle' && <button type="button" onClick={changePlayback}>{status === 'complete' ? 'Replay' : status === 'paused' ? 'Resume' : 'Pause'}</button>}
        </div>
        <aside className="packet-context"><p>This animation illustrates a ping between hosts on one LAN.</p></aside>
      </section>
    </div>
    <div className="lab-tools">
      <button type="button" className="pl-brief-run" aria-controls={mapId} onClick={() => selectEndpoints({sourceId:labels[0], destinationId:labels[1]})}>Run example</button>
      <LabPanelButton label="Notes" title="About this example">
        <p>{lab.summary}</p>
        <p><strong>Goal.</strong> {lab.goal}</p>
        <p>Illustrative same-LAN exchange. No packets are sent.</p>
      </LabPanelButton>
    </div>
  </section>;
}

function revealContent(element: HTMLElement | null, heading = false) {
  if (!element?.animate || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
  const frames = heading
    ? [{opacity:.35, transform:'translateY(12px)'}, {opacity:1, transform:'none'}]
    : [{opacity:.75}, {opacity:1}];
  return element.animate(frames, {
    duration:heading ? 500 : 150,
    easing:heading ? 'cubic-bezier(.22, .65, .3, 1)' : getComputedStyle(element).getPropertyValue('--portfolio-ease-out').trim() || 'ease-out',
  });
}

function SoftwareProject({label, title, summary, details, stack, capstoneProject = false, caseHref}: {
  label: string;
  title: string;
  summary: string;
  details: string;
  stack: string[];
  capstoneProject?: boolean;
  caseHref?: string;
}) {
  const id = useId();
  const [{expanded, fade}, setDisclosure] = useState({expanded:false, fade:false});
  const detailsRef = useRef<HTMLDivElement>(null);
  const titleId = `${id}-title`;
  const detailsId = `${id}-details`;

  useLayoutEffect(() => {
    if (!expanded || !fade) return;
    const animation = revealContent(detailsRef.current);
    return () => animation?.cancel();
  }, [expanded, fade]);

  return <article className={capstoneProject ? 'software-project software-capstone' : 'software-project'} aria-labelledby={titleId}>
    <div className="software-project-copy">
      <span className="project-role">{label}</span>
      <h3 id={titleId}>{title}</h3>
      <p>{summary}</p>
    </div>
    <div className="software-project-actions">
      {(capstoneProject || caseHref) && <a className="software-case-link" href={caseHref ?? poultryProphetHref} aria-label={`View ${title} case study`}>
        View case study <Icon name="arrow" size={16}/>
      </a>}
      <button className="software-project-toggle" type="button" aria-expanded={expanded} aria-controls={detailsId}
        aria-label={`Details & tech stack for ${title}`} onClick={event => {
          const fromPointer = event.detail > 0;
          setDisclosure(current => ({expanded:!current.expanded, fade:fromPointer}));
        }}>
        Details &amp; tech stack <Icon name="chevron" size={17}/>
      </button>
    </div>
    <div className="software-project-details" id={detailsId} ref={detailsRef} hidden={!expanded}>
      <p>{details}</p>
      {capstoneProject && <CapstoneFlow/>}
      <ul className="project-stack" aria-label="Technology stack" role="list">{stack.map(tool => <li key={tool}>{tool}</li>)}</ul>
    </div>
  </article>;
}

const projectSections = [
  {id:'projects/networking', title:'Networking labs'},
  {id:'projects/software', title:'Software projects'},
];

function ProjectsPage({mainRef}: {mainRef: RefObject<HTMLElement|null>}) {
  const sectionNav = useRef<HTMLElement>(null);
  const [currentSection, setCurrentSection] = useState<string>();

  useEffect(() => {
    const sections = [...projectSections].reverse().map(section => document.getElementById(section.id));
    let frame = 0;
    const markSection = () => {
      frame = 0;
      const marker = (sectionNav.current?.getBoundingClientRect().bottom ?? 0) + 18;
      setCurrentSection(sections.find(section => section && section.getBoundingClientRect().top <= marker)?.id);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(markSection); };
    markSection();
    window.addEventListener('scroll', schedule, {passive:true});
    window.addEventListener('resize', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
    };
  }, []);

  return <main id="projects" className="projects-page" ref={mainRef} tabIndex={-1}>
    <header className="page-entry">
      <div className="container projects-intro">
        <h1 className="page-heading">Projects &amp; labs<span className="period">.</span></h1>
        <p>Follow a packet through a network or explore how our team built an offline-capable mobile app.</p>
      </div>
    </header>
    <div className="container">
      <nav className="project-jump" ref={sectionNav} aria-label="Project sections">
        {projectSections.map(section => <a key={section.id} href={`#${section.id}`} aria-current={currentSection === section.id ? 'location' : undefined}>
          {section.title} <Icon name="chevron" size={16}/>
        </a>)}
      </nav>
      <section className="project-collection" id="projects/networking" tabIndex={-1} aria-labelledby="networking-labs-title">
        <div className="projects-section-heading">
          <h2 id="networking-labs-title">Networking labs<span className="period">.</span></h2>
          <p>Five interactive walkthroughs based on saved Packet Tracer labs.</p>
        </div>
        <ProjectCarousel label="Networking lab cards">{packetLabs.map(lab => <PacketLabCard key={lab.id} lab={lab}/>)}</ProjectCarousel>
      </section>
      <section className="software-collection" id="projects/software" tabIndex={-1} aria-labelledby="other-projects-title">
        <div className="projects-section-heading"><h2 id="other-projects-title">Software projects<span className="period">.</span></h2></div>
        <ProjectCarousel label="Software project cards">
          <SoftwareProject {...capstone} capstoneProject/>
          <SoftwareProject {...ownProject} caseHref={ownHref}/>
          <SoftwareProject label="Personal project" title="Noteworking"
            summary="A desktop prototype for documenting networking labs."
            details="Records lab objectives, commands, verification results, and troubleshooting notes."
            stack={['Python', 'CustomTkinter', 'JSON']}/>
          <SoftwareProject label="Individual academic project" title="Systems Integration and Architecture"
            summary="Connected a web frontend, REST API, and PostgreSQL database."
            details="Packaged with Docker and added access controls, audit logging, and a health check."
            stack={['Web frontend', 'REST API', 'PostgreSQL', 'Docker']}/>
        </ProjectCarousel>
      </section>
    </div>
  </main>;
}

const contactEmail = 'josefcajes777@gmail.com';
const contactLinkedIn = 'https://www.linkedin.com/in/cajes-josef';
const contactGitHub = 'https://github.com/Josef-Cakes';

function ContactLinks() {
  const [copyStatus, setCopyStatus] = useState('');

  useEffect(() => {
    if (!copyStatus) return;
    const clear = window.setTimeout(() => setCopyStatus(''), 3000);
    return () => window.clearTimeout(clear);
  }, [copyStatus]);

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(contactEmail);
      setCopyStatus('Email copied');
    } catch {
      setCopyStatus('Copy unavailable');
    }
  }

  return <div className="contact-side">
    <p>I’m looking for opportunities in networking, infrastructure, or IT support.</p>
    <div className="contact-email-row">
      <a className="contact-placeholder" href={`mailto:${contactEmail}`}>{contactEmail} <Icon name="up" size={18}/></a>
      <button className="contact-copy" type="button" onClick={copyEmail} aria-label="Copy email address" title="Copy email address">
        <Icon name={copyStatus === 'Email copied' ? 'check' : 'copy'} size={19}/>
      </button>
      <span className="contact-copy-status" role="status">{copyStatus}</span>
    </div>
    <a className="contact-placeholder linkedin-link" href={contactLinkedIn} target="_blank" rel="noreferrer">LinkedIn profile <Icon name="up" size={18}/></a>
    <a className="contact-placeholder linkedin-link" href={contactGitHub} target="_blank" rel="noreferrer">GitHub profile <Icon name="up" size={18}/></a>
  </div>;
}

function Landing({mainRef, motionEnabled}: {mainRef: RefObject<HTMLElement|null>; motionEnabled: boolean}) {
  return <main id="top" ref={mainRef} tabIndex={-1}>
    <section className="home-hero" aria-labelledby="home-title">
      <div className="hero container">
        <div className="hero-copy">
          <h1 id="home-title">Josef <span><em>Cajes</em><span className="period">.</span></span></h1>
          <p className="hero-focus">Networking &amp; infrastructure.</p>
          <p>I am a BSIT student from Cebu Institute of Technology–University, focused on networking, infrastructure, and IT support.</p>
          <div className="hero-actions"><a className="button dark" href="#projects">Explore my work <Icon name="arrow" size={18}/></a><a className="text-link" href="#contact">Get in touch</a></div>
        </div>
        <CuriosityOrbit motionEnabled={motionEnabled}/>
      </div>
    </section>
    <section className="projects-section home-work" id="selected-work" aria-labelledby="selected-work-title">
      <div className="container">
        <div className="section-top home-work-heading"><h2 className="section-heading" id="selected-work-title">Selected <em>work</em><span className="period">.</span></h2><a className="collection-link" href="#projects">All projects <Icon name="arrow" size={18}/></a></div>
        <div className="home-showcase">
          <article className="capstone-preview" aria-labelledby="capstone-preview-title">
            <div>
              <span className="project-role">{capstone.label}</span>
              <h3 id="capstone-preview-title">{capstone.title}</h3>
              <p>{capstone.summary}</p>
            </div>
            <CapstoneFlow interactive/>
            <a className="capstone-action" href={poultryProphetHref}>Explore the capstone <Icon name="arrow" size={18}/></a>
          </article>
          <PacketLabCard lab={packetLabs[1]} featured/>
        </div>
      </div>
    </section>
    <section className="about container" id="about" tabIndex={-1} aria-labelledby="about-title">
      <div className="about-profile">
        <div className="about-left">
          <span className="eyebrow">ABOUT ME</span>
          <h2 className="section-heading" id="about-title">Hands-on IT <em>experience</em><span className="period">.</span></h2>
          <p>I’ve maintained computer labs, built network simulations in Packet Tracer, and led a capstone team. In my labs, I trace what happens when a link fails, a gateway goes offline, or an access rule blocks traffic.</p>
          <a className="collection-link" href="#background">Education and training <Icon name="arrow" size={18}/></a>
        </div>
        <article className="about-experience" aria-labelledby="about-experience-title">
          <span className="eyebrow">PRACTICAL EXPERIENCE</span>
          <p className="about-hours">300 hours</p>
          <h3 id="about-experience-title">Computer &amp; network support</h3>
          <p>I helped maintain computer labs and troubleshoot everyday IT issues during my senior high school on-the-job training.</p>
          <p className="about-placement">Trinidad Municipal College · 2020</p>
        </article>
      </div>
      <section className="about-background" id="background" tabIndex={-1} aria-labelledby="background-title">
        <h3 id="background-title">Background &amp; training</h3>
        <div className="background-grid">
          <article>
            <h4>Education</h4>
            <div className="qualification-profile">
              <img src={citUniversitySeal} width={52} height={52} alt="" decoding="async"/>
              <p><strong>BS Information Technology</strong><br/>Cebu Institute of Technology–University<br/>Expected June 2027</p>
            </div>
            <section className="education-skills" aria-labelledby="technical-skills-title">
              <h5 id="technical-skills-title">Technical skills</h5>
              <dl>
                <div><dt>Software development</dt><dd>Python, Java, Spring Boot, React, Next.js, TypeScript, Node.js, Git</dd></div>
                <div><dt>Databases</dt><dd>PostgreSQL, Supabase, MySQL</dd></div>
                <div><dt>Infrastructure &amp; systems</dt><dd>Linux (Ubuntu), Bash, Docker, Ansible, Terraform, AWS, Active Directory, Windows</dd></div>
                <div><dt>Networking &amp; security</dt><dd>IPv4 and subnetting, VLANs, routing and switching, Cisco IOS, Packet Tracer, Wireshark, Nmap, information security</dd></div>
                <div><dt>AI &amp; automation</dt><dd>Generative AI fundamentals, prompt design, AI-assisted software development, AI-generated output review and testing</dd></div>
                <div><dt>Research &amp; learning</dt><dd>Academic and technical research · Google Search</dd></div>
              </dl>
            </section>
          </article>
          <article>
            <h4>Credentials &amp; study</h4>
            <div className="credential-group">
              <h5>Earned credentials</h5>
              <div className="qualification-profile">
                <span className="qualification-level" aria-hidden="true">NC II</span>
                <p><strong>Computer Systems Servicing NC II</strong><br/>TESDA</p>
              </div>
              <p className="credential-explanation">NC II stands for National Certificate II. It confirms assessed skills in computer and network setup, maintenance, and repair.</p>
              <ul>
                <li>Google Cybersecurity Professional Certificate (Google / Coursera)</li>
                <li>Cisco Networking Basics badge</li>
                <li>AWS Academy Graduate – Cloud Architecting (Training Badge)</li>
                <li>AWS Academy Graduate – Generative AI Foundations (Training Badge)</li>
              </ul>
            </div>
            <div className="credential-group">
              <h5>Coursework &amp; study</h5>
              <ul>
                <li>AWS Cloud Foundations coursework completed</li>
                <li>CCNA study in progress</li>
              </ul>
            </div>
          </article>
        </div>
      </section>
    </section>
    <section className="contact" id="contact" tabIndex={-1} aria-labelledby="contact-title"><div className="container contact-inner"><div><h2 className="section-heading" id="contact-title">Open to IT<br/><em>internships</em><span className="period">.</span></h2></div><ContactLinks/></div></section>
  </main>;
}

function Header({route}: {route: PortfolioRoute}) {
  const headerRef = useRef<HTMLElement>(null);
  const [readingSection, setReadingSection] = useState<HomeNavSection>();
  useEffect(() => {
    if (route.page !== 'home') return;
    const sections = {
      projects: document.getElementById('selected-work'),
      about: document.getElementById('about'),
      contact: document.getElementById('contact'),
    };
    let frame = 0;
    const mark = () => {
      frame = 0;
      const marker = (headerRef.current?.getBoundingClientRect().bottom ?? 0) + 36;
      const tops: Partial<Record<HomeNavSection, number>> = {};
      (Object.keys(sections) as HomeNavSection[]).forEach(section => {
        const element = sections[section];
        if (element) tops[section] = element.getBoundingClientRect().top;
      });
      const atBottom = window.scrollY > 0 &&
        window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 3;
      const next = homeNavSectionAt(tops, marker, atBottom);
      setReadingSection(current => current === next ? current : next);
    };
    const schedule = () => { if (!frame) frame = window.requestAnimationFrame(mark); };
    mark();
    window.addEventListener('scroll', schedule, {passive:true});
    window.addEventListener('resize', schedule);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : undefined;
    const main = document.getElementById('top');
    if (main) observer?.observe(main);
    if (headerRef.current) observer?.observe(headerRef.current);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [route]);
  const projectState = route.page === 'home' ? readingSection === 'projects' ? 'location' : undefined
    : route.page === 'projects' ? 'page' : 'location';
  return <header ref={headerRef} className={route.page === 'lab' || route.page === 'example' ? 'header lab-site-header' : 'header'}>
    <div className="header-inner">
      <a className="brand" href="#top" aria-label="Josef Cajes / Portfolio">
        <picture className="brand-picture">
          <source media="(max-width: 350px)" srcSet="/favicon.svg?v=josef-1"/>
          <img className="brand-wordmark" src="/josef-wordmark.svg?v=josef-1" width={1172} height={214} alt="" aria-hidden="true"/>
        </picture>
      </a>
      <nav aria-label="Main navigation">
        <a href="#projects" aria-current={projectState}>Projects</a>
        <a href="#about" aria-current={route.page === 'home' && readingSection === 'about' ? 'location' : undefined}>About</a>
        <a href="#contact" aria-current={route.page === 'home' && readingSection === 'contact' ? 'location' : undefined}>Contact</a>
      </nav>
      <a className="header-lab-link" href="#projects/networking">Try a lab <Icon name="arrow" size={16}/></a>
      <div className="contact-shortcuts" role="group" aria-label="Quick contact">
        <a href={contactLinkedIn} target="_blank" rel="noreferrer" aria-label="LinkedIn profile (opens in a new tab)" title="LinkedIn">
          <img src={linkedInContactIcon} alt="" width={20} height={20}/>
        </a>
        <a href={`mailto:${contactEmail}`} aria-label="Email Josef" title="Email">
          <img src={gmailContactIcon} alt="" width={24} height={24}/>
        </a>
      </div>
    </div>
  </header>;
}

function ExampleDetail({lab, nextLab, mainRef}: {lab: Lab; nextLab: Lab; mainRef: RefObject<HTMLElement|null>}) {
  return <main className="detail-page" ref={mainRef} tabIndex={-1}>
    <LabPageHeading title={lab.shortTitle} category={lab.category}
      source={`${lab.diagram === 'ospf' ? 'Diagram-based simulation' : 'Illustrative example'} · ${lab.number}`}/>
    <div className="container lab-example-content">
      {lab.diagram==='ospf'?<OspfTopology key={lab.id}/>:<InteractiveRoute key={lab.id} lab={lab}/>}
      <div className="story-grid">
        <div className="story-intro">
          <span className="eyebrow">THE WALKTHROUGH</span>
          <h2>{lab.diagram==='ospf'?<>From diagram<br/>to understanding</>:<>From problem<br/>to approach</>}<span className="period">.</span></h2>
          {lab.diagram === 'ospf' && <p>{lab.summary}</p>}
        </div>
        <div className="story-content">
          <article><span>01 / PROBLEM</span><h3>What needed attention</h3><p>{lab.problem}</p></article>
          <article><span>02 / SOLUTION</span><h3>The approach</h3><p>{lab.solution}</p></article>
          <article><span>{lab.diagram==='ospf'?'03 / REFERENCE':'03 / EXAMPLE'}</span><h3>{lab.diagram==='ospf'?'What the diagram shows':'Example outcome'}</h3><p>{lab.result}</p></article>
          <div className="takeaway"><span><Icon name="check" size={17}/> KEY TAKEAWAY</span><p>{lab.takeaway}</p></div>
          <details><summary>Technical details <span>+</span></summary><p>{lab.details}</p></details>
        </div>
      </div>
      <nav className="pl-lab-pagination" aria-label="Example navigation">
        <a href={exampleHref(nextLab.id)} aria-label={`Open ${nextLab.shortTitle}`}>
          <span><small>Next example</small><strong>{nextLab.shortTitle}</strong></span>
          <span className="lab-next-action">Open example <Icon name="arrow"/></span>
        </a>
      </nav>
    </div>
  </main>;
}

function MissingProject({mainRef}: {mainRef: RefObject<HTMLElement|null>}) {
  return <main className="missing-project" ref={mainRef} tabIndex={-1}><div className="container"><h1 className="page-heading">Project not found<span className="period">.</span></h1><p>That project link may have changed.</p><a className="collection-link" href="#projects">View all projects <Icon name="arrow" size={18}/></a></div></main>;
}

function pageSection(route: PortfolioRoute) {
  if (route.page === 'home' && route.section !== 'top') return route.section;
  if (route.page === 'projects' && route.section) return `projects/${route.section}`;
}

function pageIdentity(route: PortfolioRoute) {
  return 'id' in route ? `${route.page}/${route.id}` : route.page;
}

function App(){
  const [navigation, setNavigation] = useState<{hash:string; entryId:string; restorePosition:number|undefined; transition:'none'|'page'|'section'|'arrival'}>(() => ({hash:window.location.hash, entryId:typeof window.history.state?.portfolioEntry === 'string' ? window.history.state.portfolioEntry as string : `portfolio-${Date.now()}-${Math.random().toString(36).slice(2)}`, restorePosition:typeof window.history.state?.portfolioScroll === 'number' ? window.history.state.portfolioScroll as number : undefined, transition:'none'}));
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [pendingPacket, setPendingPacket] = useState<{id:number; hash:string}|null>(null);
  const pendingPacketRef = useRef<{id:number; hash:string}|null>(null);
  const packetCounter = useRef(0);
  const completePacketRef = useRef<(id:number) => void>(() => {});
  const hash = navigation.hash;
  const route = useMemo(() => resolvePortfolioRoute(hash), [hash]);
  const mainRef = useRef<HTMLElement>(null);
  const activeHash = useRef(hash);
  const activeEntry = useRef(navigation.entryId);
  const entryPrefix = useRef(navigation.entryId);
  const entryCounter = useRef(0);
  const lastProjectsEntry = useRef<string|null>(null);
  const navigateRef = useRef<(nextHash:string, fromPointer?:boolean) => void>(nextHash => {window.location.hash = nextHash;});
  const scrollPositions = useRef(new Map<string, number>());
  const focusTargets = useRef(new Map<string, string>(typeof window.history.state?.portfolioFocus === 'string' ? [[navigation.entryId, window.history.state.portfolioFocus]] : []));
  const selectedLab: PacketLab | undefined = route.page === 'lab' ? packetLabs.find(lab => lab.id === route.id) : undefined;
  const selectedExample = route.page === 'example' ? labs.find(lab => lab.id === route.id) : undefined;
  const missing = route.page === 'not-found' || (route.page === 'lab' && !selectedLab) || (route.page === 'example' && !selectedExample);

  useEffect(() => {
    const previousRestoration = window.history.scrollRestoration;
    window.history.scrollRestoration = 'manual';
    const nextEntryId = () => `${entryPrefix.current}-${++entryCounter.current}`;
    const stateFor = (entryId: string, preserveView = false) => {
      const state = {...(window.history.state && typeof window.history.state === 'object' ? window.history.state : {}), portfolioEntry:entryId};
      if (!preserveView) {
        delete state.portfolioScroll;
        delete state.portfolioFocus;
        delete state.portfolioExamplesOpen;
      }
      return state;
    };
    window.history.replaceState(stateFor(activeEntry.current, true), '', window.location.href);
    if (resolvePortfolioRoute(activeHash.current).page === 'projects') lastProjectsEntry.current = activeEntry.current;

    const saveScroll = () => {
      scrollPositions.current.set(activeEntry.current, window.scrollY);
      if (resolvePortfolioRoute(activeHash.current).page === 'projects') lastProjectsEntry.current = activeEntry.current;
    };
    const saveViewToHistory = () => {
      if (window.history.state?.portfolioEntry !== activeEntry.current) return;
      window.history.replaceState({...stateFor(activeEntry.current, true), portfolioScroll:window.scrollY, portfolioFocus:focusTargets.current.get(activeEntry.current)}, '', window.location.href);
    };
    let scrollSaveTimer: number|undefined;
    const cancelScrollSave = () => {
      if (scrollSaveTimer !== undefined) window.clearTimeout(scrollSaveTimer);
      scrollSaveTimer = undefined;
    };
    const onScroll = () => {
      saveScroll();
      if (scrollSaveTimer !== undefined) return;
      saveViewToHistory();
      scrollSaveTimer = window.setTimeout(() => {
        scrollSaveTimer = undefined;
        saveViewToHistory();
      }, 200);
    };
    const cancelPacket = () => {
      if (!pendingPacketRef.current) return;
      pendingPacketRef.current = null;
      setPendingPacket(null);
    };
    const navigate = (nextHash: string, fromPointer = false, afterPacket = false) => {
      cancelPacket();
      if (nextHash === activeHash.current) {
        const targetSection = pageSection(resolvePortfolioRoute(nextHash));
        if (targetSection) document.getElementById(targetSection)?.scrollIntoView({block:'start', behavior:'instant'});
        else {mainRef.current?.focus({preventScroll:true}); window.scrollTo({top:0, behavior:'instant'});}
        return;
      }
      const previous = resolvePortfolioRoute(activeHash.current);
      const next = resolvePortfolioRoute(nextHash);
      const isPacketRoute = pageIdentity(previous) !== pageIdentity(next) ||
        (previous.page === 'home' && next.page === 'home' && previous.section !== next.section);
      if (fromPointer && !afterPacket && isPacketRoute &&
          window.matchMedia('(prefers-reduced-motion: no-preference)').matches) {
        const pending = {id:++packetCounter.current, hash:nextHash};
        pendingPacketRef.current = pending;
        setPendingPacket(pending);
        return;
      }
      cancelScrollSave();
      saveScroll();
      saveViewToHistory();
      const returningToProjects = next.page === 'projects' && !next.section && (previous.page === 'lab' || previous.page === 'example');
      const restorePosition = returningToProjects && lastProjectsEntry.current ? scrollPositions.current.get(lastProjectsEntry.current) : undefined;
      const restoreFocus = returningToProjects && lastProjectsEntry.current ? focusTargets.current.get(lastProjectsEntry.current) : undefined;
      const entryId = nextEntryId();
      if (restoreFocus) focusTargets.current.set(entryId, restoreFocus);
      window.history.pushState(stateFor(entryId), '', nextHash);
      activeHash.current = nextHash;
      activeEntry.current = entryId;
      if (next.page === 'projects') lastProjectsEntry.current = entryId;
      const transition = afterPacket ? 'arrival' : !fromPointer ? 'none' :
        pageIdentity(previous) !== pageIdentity(next) ? 'page' : 'section';
      setNavigation({hash:nextHash, entryId, restorePosition, transition});
    };
    navigateRef.current = navigate;
    completePacketRef.current = id => {
      const pending = pendingPacketRef.current;
      if (pending?.id === id) navigate(pending.hash, false, true);
    };

    const followInternalLink = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target instanceof Element ? event.target.closest('a') : null;
      const href = target?.getAttribute('href');
      if (!target || !href?.startsWith('#') || target.hasAttribute('download') || (target.target && target.target !== '_self')) return;
      event.preventDefault();
      if (resolvePortfolioRoute(activeHash.current).page === 'projects' && target.closest('main')) focusTargets.current.set(activeEntry.current, href);
      navigate(href, event.detail > 0);
    };
    const restoreHistory = (event: PopStateEvent) => {
      cancelPacket();
      cancelScrollSave();
      saveScroll();
      let entryId = event.state?.portfolioEntry;
      if (typeof entryId !== 'string' || entryId === activeEntry.current) {
        entryId = nextEntryId();
        window.history.replaceState(stateFor(entryId, true), '', window.location.href);
      }
      const nextHash = window.location.hash;
      if (typeof event.state?.portfolioFocus === 'string') focusTargets.current.set(entryId, event.state.portfolioFocus);
      activeHash.current = nextHash;
      activeEntry.current = entryId;
      if (resolvePortfolioRoute(nextHash).page === 'projects') lastProjectsEntry.current = entryId;
      const storedPosition = typeof event.state?.portfolioScroll === 'number' ? event.state.portfolioScroll as number : undefined;
      setNavigation({hash:nextHash, entryId, restorePosition:scrollPositions.current.get(entryId) ?? storedPosition, transition:'none'});
    };
    const followExternalHash = () => {
      cancelPacket();
      const nextHash = window.location.hash;
      if (nextHash === activeHash.current) return;
      cancelScrollSave();
      saveScroll();
      const entryId = nextEntryId();
      window.history.replaceState(stateFor(entryId), '', window.location.href);
      activeHash.current = nextHash;
      activeEntry.current = entryId;
      if (resolvePortfolioRoute(nextHash).page === 'projects') lastProjectsEntry.current = entryId;
      setNavigation({hash:nextHash, entryId, restorePosition:undefined, transition:'none'});
    };

    const onPageHide = () => { cancelPacket(); saveViewToHistory(); };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' || event.key === 'Tab') cancelPacket();
    };
    window.addEventListener('scroll', onScroll, {passive:true});
    window.addEventListener('pagehide', onPageHide);
    window.addEventListener('popstate', restoreHistory);
    window.addEventListener('hashchange', followExternalHash);
    document.addEventListener('click', followInternalLink);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      pendingPacketRef.current = null;
      window.history.scrollRestoration = previousRestoration;
      cancelScrollSave();
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', onPageHide);
      window.removeEventListener('popstate', restoreHistory);
      window.removeEventListener('hashchange', followExternalHash);
      document.removeEventListener('click', followInternalLink);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useLayoutEffect(() => {
    document.title = missing ? 'Project not found — Josef Cajes' : selectedLab ? `${selectedLab.title} — Josef Cajes` : selectedExample ? `${selectedExample.shortTitle} — Josef Cajes` : route.page === 'case-study' ? `${capstone.title} — Josef Cajes` : route.page === 'own-case-study' ? 'OWN. — Josef Cajes' : route.page === 'projects' ? 'Projects & labs — Josef Cajes' : 'Josef Cajes — Networking & Infrastructure';
    const savedPosition = navigation.restorePosition;
    const sectionId = pageSection(route);
    if (savedPosition !== undefined) {
      const focusHref = focusTargets.current.get(navigation.entryId);
      const focusTarget = focusHref ? Array.from(mainRef.current?.querySelectorAll<HTMLAnchorElement>('a[href]') ?? []).find(link => link.getAttribute('href') === focusHref) : undefined;
      const section = sectionId ? document.getElementById(sectionId) : null;
      (focusTarget ?? section ?? mainRef.current)?.focus({preventScroll:true});
      window.scrollTo({top:savedPosition, behavior:'instant'});
    } else if (sectionId) {
      const section = document.getElementById(sectionId);
      section?.focus({preventScroll:true});
      section?.scrollIntoView({block:'start', behavior:'instant'});
    } else {
      mainRef.current?.focus({preventScroll:true});
      window.scrollTo({top:0, behavior:'instant'});
    }
    if (navigation.transition === 'none' || !window.matchMedia('(prefers-reduced-motion: no-preference)').matches) return;
    const destination = (navigation.transition === 'section' || navigation.transition === 'arrival') && sectionId
      ? document.getElementById(sectionId) : mainRef.current;
    if (!destination) return;
    if (navigation.transition === 'arrival') {
      const arrival = destination.animate?.([{opacity:.7}, {opacity:1}], {duration:150, easing:'ease-out'});
      return () => arrival?.cancel();
    }

    // Animate the incoming page without delaying focus, scrolling, or interaction.
    const pageAnimation = navigation.transition === 'page'
      ? destination.animate?.(
        [{opacity:.35}, {opacity:1}],
        {duration:500, easing:'cubic-bezier(.22, .65, .3, 1)'}
      ) : undefined;
    const heading = destination.querySelector<HTMLElement>('h1, h2, h3');
    const headingAnimation = revealContent(heading, true);
    return () => {
      pageAnimation?.cancel();
      headingAnimation?.cancel();
    };
  }, [route, navigation, missing, selectedLab, selectedExample]);

  let page;
  if (missing) page = <MissingProject mainRef={mainRef}/>;
  else if (selectedLab) page = <PacketLabDetail key={selectedLab.id} lab={selectedLab} nextLab={packetLabs[(packetLabs.findIndex(lab => lab.id === selectedLab.id)+1)%packetLabs.length]} mainRef={mainRef}/>;
  else if (selectedExample) page = <ExampleDetail key={selectedExample.id} lab={selectedExample} nextLab={labs[(labs.findIndex(lab => lab.id === selectedExample.id)+1)%labs.length]} mainRef={mainRef}/>;
  else if (route.page === 'case-study') page = <PoultryProphetCase mainRef={mainRef}/>;
  else if (route.page === 'own-case-study') page = <OwnCase mainRef={mainRef}/>;
  else if (route.page === 'projects') page = <ProjectsPage mainRef={mainRef}/>;
  else page = <Landing mainRef={mainRef} motionEnabled={motionEnabled}/>;

  const backToTop = () => {
    if (route.page === 'home' && route.section !== 'top') navigateRef.current('#top');
    else {mainRef.current?.focus({preventScroll:true}); window.scrollTo({top:0,behavior:'instant'});}
  };

  return <>
    <button type="button" className="skip-content" onClick={() => mainRef.current?.focus()}>Skip to content</button>
    <Header route={route}/>
    {page}
    <ScrollMotion mainRef={mainRef} pageKey={pageIdentity(route)}/>
    {pendingPacket && <PacketTransition key={pendingPacket.id} onComplete={() => completePacketRef.current(pendingPacket.id)}/>}
    <footer>
      <div className="container footer-inner">
        <div className="footer-identity"><strong>Josef Cajes</strong><span>Lab walkthroughs are simulated.</span><VisitCounter/></div>
        <div className="footer-actions">
          <a className="footer-credits" href="/skill-icon-credits.txt">Icon credits</a>
          <details className="footer-motion">
            <summary>Motion settings</summary>
            <label><input type="checkbox" checked={!motionEnabled} onChange={event => setMotionEnabled(!event.currentTarget.checked)}/> Keep the orbit still</label>
          </details>
          <button type="button" className="footer-top" onClick={backToTop}>Back to top <Icon name="arrow" size={14}/></button>
        </div>
      </div>
    </footer>
  </>;
}

createRoot(document.getElementById('root')!).render(<App/>);

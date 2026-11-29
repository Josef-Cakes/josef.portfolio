import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import labs from './data/labs.json';
import './style.css';
import './interactions.css';

type Lab = typeof labs[number];

function Icon({name, size = 20}: {name: string; size?: number}) {
  const common = {width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.5,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,'aria-hidden':true as const};
  if(name==='arrow') return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6"/></svg>;
  if(name==='up') return <svg {...common}><path d="M7 17 17 7M7 7h10v10"/></svg>;
  if(name==='back') return <svg {...common}><path d="M19 12H5M11 18l-6-6 6-6"/></svg>;
  if(name==='check') return <svg {...common}><path d="m5 12 4 4L19 6"/></svg>;
  return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 8h18M7 5v3"/></svg>;
}

function Diagram({variant='campus', large=false}: {variant?: string; large?: boolean}) {
  const labels = variant === 'branch' ? ['SITE A','WAN LINK','SITE B'] : variant === 'monitor' ? ['GATEWAY','MONITOR','SERVER'] : ['ADMIN','STUDENTS','FACULTY'];
  return <div className={'diagram '+(large?'diagram-large':'')} role="img" aria-label={`Illustrative ${variant} network topology placeholder`}>
    <div className="diagram-top"><span>TOPOLOGY / {variant.toUpperCase()}</span><span>ILLUSTRATIVE</span></div>
    <svg viewBox="0 0 640 300" aria-hidden="true" className="network-svg">
      <defs><pattern id={'grid-'+variant} width="24" height="24" patternUnits="userSpaceOnUse"><path d="M 24 0 L 0 0 0 24" fill="none" stroke="#cad9ce" strokeWidth=".55"/></pattern></defs>
      <rect width="640" height="300" fill={'url(#grid-'+variant+')'}/>
      <path d="M320 91v55M130 146h380M130 146v53M320 146v53M510 146v53" stroke="#6d9482" strokeWidth="1.5" fill="none"/>
      <circle cx="320" cy="146" r="3" fill="#4e816a"/>
      <g transform="translate(288 37)"><rect width="64" height="54" rx="8" fill="#f8faf6" stroke="#769888"/><path d="M15 23h34M15 31h34M20 18v18M44 18v18" stroke="#436e5a" strokeWidth="1.5"/><circle cx="32" cy="27" r="5" fill="#d8e8dc" stroke="#436e5a"/></g>
      {[130,320,510].map((x,i)=><g key={x} transform={`translate(${x-28} 199)`}><rect width="56" height="42" rx="6" fill="#f8faf6" stroke="#769888"/><rect x="10" y="9" width="36" height="22" rx="2" fill="#e4eee5" stroke="#6d9482"/><path d="M21 36h14M28 31v5" stroke="#6d9482"/><text x="28" y="62" textAnchor="middle" fill="#516f60" fontSize="9" letterSpacing="1.4">{labels[i]}</text></g>)}
      <text x="320" y="20" textAnchor="middle" fill="#516f60" fontSize="9" letterSpacing="1.4">{variant==='monitor'?'CORE SERVICES':'CORE NETWORK'}</text>
    </svg>
    <div className="diagram-bottom"><span>EXAMPLE NETWORK MAP</span><span>↗</span></div>
  </div>
}

function InteractiveRoute({lab}: {lab: Lab}) {
  const [source,setSource]=useState<number|null>(null);
  const [destination,setDestination]=useState<number|null>(null);
  const [active,setActive]=useState<number>(-1);
  const [running,setRunning]=useState(false);
  const [status,setStatus]=useState('Click a PC to choose the source, then click another PC to ping it.');
  const labels=lab.diagram==='campus'?['ADMIN','STUDENTS','FACULTY']:lab.diagram==='branch'?['PC 1','PC 2','PC 3']:['CLIENT','MONITOR','SERVER'];
  const steps=['Source checks its ARP cache for the destination MAC address.','An ARP request is broadcast in an Ethernet frame; the switch floods it to the other ports.','The destination replies with its MAC address; the switch forwards the reply to the source.','The source sends an ICMP Echo Request inside an Ethernet frame; the switch forwards it to the destination.','Destination receives the Echo Request and prepares an ICMP Echo Reply.','The Echo Reply travels back through the switch to the source.','Ping succeeds: the source receives the ICMP Echo Reply.'];
  const timers=useRef<number[]>([]);
  useEffect(()=>()=>timers.current.forEach(window.clearTimeout),[]);
  const runPing=(from:number,to:number)=>{
    timers.current.forEach(window.clearTimeout);timers.current=[];setDestination(to);setActive(-1);setRunning(true);setStatus(`Simulating ping: ${labels[from]} → ${labels[to]}`);
    steps.forEach((step,index)=>{const id=window.setTimeout(()=>{setActive(index);setStatus(step);if(index===steps.length-1)setRunning(false);},index*2400);timers.current.push(id);});
  };
  const choose=(host:number)=>{
    if(running)return;
    if(source===null){setSource(host);setDestination(null);setActive(-1);setStatus(`Source selected: ${labels[host]}. Choose a different PC as the ping destination.`);return;}
    if(host===source){setSource(null);setDestination(null);setActive(-1);setStatus('Selection cleared. Click a source PC, then another PC.');return;}
    runPing(source,host);
  };
  const sourceX=source===null?130:[130,320,510][source];
  const destinationX=destination===null?510:[130,320,510][destination];
  const packetPath=active===1?`M ${sourceX} 202 L ${sourceX} 146 L 320 146 L 320 91`:active===2||active===5?`M ${destinationX} 202 L ${destinationX} 146 L 320 146 L ${sourceX} 146 L ${sourceX} 202`:`M ${sourceX} 202 L ${sourceX} 146 L 320 146 L ${destinationX} 146 L ${destinationX} 202`;
  return <section className="packet-demo" aria-label="Interactive packet walkthrough">
    <div className="packet-demo-head"><div><span className="eyebrow">TRY THE TOPOLOGY</span><h2>Follow a packet<span className="period">.</span></h2></div><span className="local-badge">RUNS IN YOUR BROWSER · NOT SAVED</span></div>
    <p className="packet-instructions" aria-live="polite">{status}</p>
    <div className="interactive-topology">
      <div className="diagram-top"><span>TOPOLOGY / {lab.diagram.toUpperCase()}</span><span>CLICK ANY TWO PCS</span></div>
      <svg viewBox="0 0 640 300" className="interactive-network-svg" role="group" aria-label="Interactive three-PC topology connected to a central switch">
        <defs><pattern id="interactive-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#cad9ce" strokeWidth=".55"/></pattern></defs>
        <rect width="640" height="300" fill="url(#interactive-grid)"/>
        <path d="M320 91v55M130 146h380M130 146v53M320 146v53M510 146v53" stroke="#6d9482" strokeWidth="1.5" fill="none"/>
        <circle cx="320" cy="146" r="3" fill="#4e816a"/>
        <g transform="translate(288 37)"><rect width="64" height="54" rx="8" fill="#f8faf6" stroke="#769888"/><path d="M15 23h34M15 31h34M20 18v18M44 18v18" stroke="#436e5a" strokeWidth="1.5"/><circle cx="32" cy="27" r="5" fill="#d8e8dc" stroke="#436e5a"/></g>
        {[130,320,510].map((x,index)=><g key={x} transform={`translate(${x-28} 199)`} className={`interactive-pc ${source===index?'source-pc':''} ${destination===index?'destination-pc':''}`} role="button" tabIndex={running?-1:0} aria-label={`Select ${labels[index]} ${source===null?'as ping source':'as ping destination'}`} onClick={()=>choose(index)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();choose(index)}}}>
          <rect className="pc-hitarea" x="-8" y="-8" width="72" height="87" rx="10" fill="transparent"/><rect className="pc-frame" width="56" height="42" rx="6" fill="#f8faf6" stroke="#769888"/><rect x="10" y="9" width="36" height="22" rx="2" fill="#e4eee5" stroke="#6d9482"/><path d="M21 36h14M28 31v5" stroke="#6d9482"/><text x="28" y="62" textAnchor="middle" fill="#516f60" fontSize="9" letterSpacing="1.4">{labels[index]}</text>
        </g>)}
        {[1,2,3,5].includes(active)&&<g className="moving-envelope"><rect x="-9" y="-6" width="18" height="12" rx="1.5"/><path d="m-8-5 8 6 8-6"/><animateMotion key={active} dur="2.05s" fill="freeze" path={packetPath}/></g>}
        <text x="320" y="20" textAnchor="middle" fill="#516f60" fontSize="9" letterSpacing="1.4">CORE NETWORK / SWITCH</text>
      </svg>
      <div className="diagram-bottom"><span>SIMPLIFIED SAME-LAN PING</span><span>↗</span></div>
    </div>
    <div className="ping-state"><span className={running?'ping-led active':active===steps.length-1?'ping-led success':'ping-led'}/>{active===steps.length-1?'PING SUCCESSFUL':running?'PING IN PROGRESS':'READY'}</div>
    {source!==null&&destination!==null&&<div className="workflow-controls"><span>WORKFLOW / STEP {String(Math.max(0,active+1)).padStart(2,'0')} OF 07</span><button onClick={()=>{timers.current.forEach(window.clearTimeout);timers.current=[];setSource(null);setDestination(null);setActive(-1);setRunning(false);setStatus('Click a PC to choose the source, then click another PC to ping it.')}}>Reset</button>{!running&&active===steps.length-1&&<button onClick={()=>runPing(source,destination)}>Replay ping</button>}</div>}
    <ol className="packet-steps workflow-list">{steps.map((step,index)=><li key={step} className={active===index?'is-current':active>index?'is-done':''}><span>{String(index+1).padStart(2,'0')}</span><div><strong>{['Check ARP cache','Resolve destination MAC','Return ARP reply','Send ICMP Echo Request','Build Echo Reply','Return ICMP Echo Reply','Ping complete'][index]}</strong><p>{step}</p></div></li>)}</ol>
    <p className="packet-footnote">This is an educational animation, not a live network simulation. It models ARP resolution followed by an ICMP echo request and reply on one switched LAN. The interaction runs locally and is never saved.</p>
  </section>;
}

function Header({onHome}: {onHome:()=>void}) { return <header className="header"><div className="header-inner"><a className="brand" href="#top" onClick={onHome}><span className="brand-mark"><span></span><span></span><span></span><span></span></span><span>JOSEF CAJES<span className="brand-light"> / PORTFOLIO</span></span></a><nav aria-label="Main navigation"><a href="#projects" onClick={onHome}>Projects</a><a href="#about" onClick={onHome}>About</a><a href="#background" onClick={onHome}>Background</a><a className="nav-availability" href="#contact" onClick={onHome}><span></span> Internship focused</a></nav></div></header> }

function App(){
  const [selected,setSelected]=useState<Lab|null>(null); const detailRef=useRef<HTMLElement>(null);
  useEffect(()=>{ if(selected){detailRef.current?.focus(); window.scrollTo({top:0,behavior:'smooth'});} },[selected]);
  const home=()=>setSelected(null);
  return <><Header onHome={home}/>{selected ? <main className="detail-page" ref={detailRef} tabIndex={-1}>
    <div className="container"><button className="back" onClick={()=>{setSelected(null); setTimeout(()=>document.getElementById('projects')?.scrollIntoView(),0)}}><Icon name="back" size={17}/> All projects</button>
      <div className="detail-heading"><div><div className="eyebrow"><span className="dot"/> SIMULATED LAB / {selected.number}</div><h1>{selected.shortTitle}<span className="period">.</span></h1><p>{selected.summary}</p></div><div className="detail-meta"><span>FOCUS AREA</span><strong>{selected.category}</strong><span>PROJECT TYPE</span><strong>Illustrative example</strong></div></div>
      <div className="detail-goal"><span>THE GOAL</span><p>{selected.goal}</p></div>
      <InteractiveRoute key={selected.id} lab={selected}/>
      <div className="story-grid"><div className="story-intro"><span className="eyebrow">THE WALKTHROUGH</span><h2>From problem<br/>to proof<span className="period">.</span></h2><p>A concise look at the thinking behind the example.</p></div><div className="story-content"><article><span>01 / PROBLEM</span><h3>What needed attention</h3><p>{selected.problem}</p></article><article><span>02 / SOLUTION</span><h3>The approach</h3><p>{selected.solution}</p></article><article><span>03 / TEST RESULT</span><h3>Checking the outcome</h3><p>{selected.result}</p></article><div className="takeaway"><span><Icon name="check" size={17}/> KEY TAKEAWAY</span><p>{selected.takeaway}</p></div><details><summary>Technical details <span>+</span></summary><p>{selected.details}</p></details></div></div>
      <div className="next-project"><div><span>KEEP EXPLORING</span><h2>Another lab, another idea.</h2></div><button onClick={()=>setSelected(labs[(labs.findIndex(l=>l.id===selected.id)+1)%labs.length])}>Next project <Icon name="arrow"/></button></div>
    </div></main> : <main id="top"><section className="hero container"><div className="hero-copy"><div className="eyebrow"><span className="dot"/> JOSEF VILLANUEVA CAJES / IT STUDENT</div><h1>Building connections<span className="hero-break"> that <em>work.</em></span></h1><p>Fourth-year BSIT student exploring networking, infrastructure, and practical IT support in Cebu City.</p><div className="hero-actions"><a className="button dark" href="#projects">Explore the work <Icon name="arrow" size={18}/></a><a className="text-link" href="#about">A little about me <span>↘</span></a></div><div className="hero-note"><span className="note-icon">✳</span><span><strong>A NOTE ON THE LAB GALLERY</strong><br/>The three lab walkthroughs below are simulated examples.</span></div></div><div className="hero-art"><div className="art-header"><span>PORTFOLIO / 2026</span><span>FIG. 01</span></div><div className="art-center"><div className="orbit orbit-one"></div><div className="orbit orbit-two"></div><div className="orbit orbit-three"></div><div className="art-node central"><span>✳</span></div><div className="art-node node-a"><span>↗</span></div><div className="art-node node-b"><span>⌘</span></div><div className="art-node node-c"><span>◈</span></div><div className="art-label label-a">NETWORKS</div><div className="art-label label-b">SYSTEMS</div><div className="art-label label-c">LEARNING</div></div><div className="art-footer"><span>THOUGHTFUL SYSTEMS<br/>START WITH CURIOSITY.</span><span>01 — 03</span></div></div></section>
    <section className="projects-section" id="projects"><div className="container"><div className="section-top"><div><div className="eyebrow"><span className="dot"/> NETWORKING &amp; PACKET TRACER / EXAMPLES</div><h2>Learning, put into practice<span className="period">.</span></h2></div><p>Explore simulated example labs through the problem, approach, and outcome. Replace these with real work when ready.</p></div><div className="project-grid">{labs.map(lab=><button className="project-card" key={lab.id} onClick={()=>setSelected(lab)}><Diagram variant={lab.diagram}/><div className="card-info"><div className="card-kicker"><span>{lab.number} / {lab.category}</span><span>SIMULATED LAB</span></div><div className="card-title"><h3>{lab.shortTitle}</h3><span className="card-arrow"><Icon name="up" size={18}/></span></div><p>{lab.summary}</p><div className="tags">{lab.tags.map(tag=><span key={tag}>{tag}</span>)}</div></div></button>)}</div><div className="section-foot"><span>CURIOUS BY DESIGN. BUILT TO LEARN.</span><span>SCROLL TO DISCOVER ↓</span></div></div></section>
    <section className="about container" id="about"><div className="about-left"><div className="eyebrow"><span className="dot"/> A LITTLE ABOUT ME</div><h2>Always learning.<br/><em>Always connecting.</em></h2></div><div className="about-right"><p>I'm Josef, a BS Information Technology student interested in enterprise connectivity, infrastructure, and helping people solve everyday technical problems.</p><div className="about-line"><span>AREAS OF INTEREST</span><div><span>Networking</span><span>Infrastructure</span><span>IT support</span></div></div></div></section>
    <section className="background-section" id="background"><div className="container"><div className="section-top"><div><div className="eyebrow"><span className="dot"/> BACKGROUND &amp; CREDENTIALS</div><h2>The person behind the work<span className="period">.</span></h2></div><p>Education, experience, and ongoing learning from Josef's résumé.</p></div><div className="background-grid"><article><span>01 / EDUCATION</span><h3>BS Information Technology</h3><p>Cebu Institute of Technology–University<br/>Expected June 2027</p></article><article><span>02 / SKILLS</span><h3>Networking &amp; support</h3><p>IPv4, subnetting, VLANs, routing and switching; Cisco IOS, Packet Tracer, Wireshark, Windows and Ubuntu.</p></article><article><span>03 / EXPERIENCE</span><h3>Computer &amp; network support</h3><p>Trinidad Municipal College · 2020<br/>300-hour senior high school OJT supporting lab upkeep and basic troubleshooting.</p></article><article><span>04 / CREDENTIALS</span><h3>Certifications &amp; learning</h3><p>TESDA Computer Systems Servicing NC II · Cisco Networking Basics badge · AWS Generative AI Foundations training badge.</p><p>AWS Cloud Foundations coursework completed; badge not issued. CCNA study in progress; not certified.</p></article></div></div></section>
    <section className="real-projects container"><div className="section-top"><div><div className="eyebrow"><span className="dot"/> PROJECTS &amp; PRACTICAL WORK</div><h2>Beyond the network<span className="period">.</span></h2></div><p>Selected projects from Josef's résumé, with room to add visuals and links.</p></div><div className="real-grid"><article><span>PERSONAL PROJECT / PYTHON</span><h3>Noteworking</h3><p>A desktop prototype for recording lab objectives, commands, verification results, and troubleshooting notes.</p><small>Python · CustomTkinter · JSON</small></article><article><span>INDIVIDUAL ACADEMIC PROJECT</span><h3>Systems Integration and Architecture</h3><p>Connected a web frontend, REST API, and PostgreSQL database, with Docker, access controls, audit logging, and a health check.</p><small>Web · REST API · PostgreSQL · Docker</small></article><article><span>ACADEMIC TEAM CAPSTONE</span><h3>Smart Game Farm Batch Monitoring</h3><p>Led a five-member team developing a web system for gamefowl batch monitoring and reporting.</p><small>Team leadership · Monitoring · Reports</small></article></div></section>
    <section className="contact" id="contact"><div className="container contact-inner"><div><div className="eyebrow"><span className="dot"/> WHAT'S NEXT</div><h2>Let's build something<br/><em>connected.</em></h2></div><div className="contact-side"><p>Seeking an IT internship in networking, infrastructure, or support.</p><a className="contact-placeholder" href="mailto:josefcajes777@gmail.com">josefcajes777@gmail.com <Icon name="up" size={18}/></a><a className="contact-placeholder linkedin-link" href="https://www.linkedin.com/in/cajes-josef" target="_blank" rel="noreferrer">LinkedIn profile <Icon name="up" size={18}/></a></div></div></section></main>}
    <footer><div className="container footer-inner"><span>JOSEF CAJES / PORTFOLIO</span><span>PROTOTYPE · LAB EXAMPLES ARE SIMULATED</span><a href="#top" onClick={home}>BACK TO TOP ↑</a></div></footer></>
}

createRoot(document.getElementById('root')!).render(<App/>);

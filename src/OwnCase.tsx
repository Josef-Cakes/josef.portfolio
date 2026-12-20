import { useState, type RefObject } from 'react';
import dashboard from './assets/own/dashboard.png';
import setup from './assets/own/session-setup.png';
import session from './assets/own/session.png';
import welcomeMotion from './assets/own/welcome-motion.gif';
import welcomePoster from './assets/own/welcome-motion-poster.webp';
import startMotion from './assets/own/session-start-motion.gif';
import startPoster from './assets/own/session-start-motion-poster.webp';
import './own-case.css';

export const ownProject = {
  label:'Personal product · Android',
  title:'OWN.',
  summary:'An intentional Android home launcher that keeps useful apps close and interrupts the automatic scroll.',
  details:'Kotlin app with timed or untimed focus sessions, Morning Protection, session-only app access, and private on-device Thoughts. Built and tested on a Samsung Galaxy A16.',
  stack:['Kotlin','Android SDK','Native Views / XML','SQLite','ADB'],
};

const screens = [
  {title:'01 · A quieter home', image:dashboard, alt:'OWN home dashboard with allowed apps, Thoughts, and a Start a session button', caption:'Latest installed dashboard: everyday essentials without a feed.'},
  {title:'02 · Choose your apps', image:setup, alt:'Development build showing selected apps and timed or untimed session options', caption:'Device QA capture: choose useful apps and an optional timer in one screen.'},
  {title:'03 · Stay intentional', image:session, alt:'Development build of the active session with six selected app shortcuts and elapsed minutes', caption:'Earlier device QA capture: six app shortcuts per page and a quiet elapsed-time label. The Thoughts placement was refined later.'},
];

function OwnMotion({title,gif,poster}:{title:string;gif:string;poster:string}) {
  const [play,setPlay] = useState(0);
  return <figure className="own-motion-example">
    <img key={play} src={play ? `${gif}?replay=${play}` : poster} width={360} height={408} alt={`${title}: OWN, WON, NOW`} loading="lazy" decoding="async"/>
    <figcaption><strong>{title}</strong><button className="own-motion-button" type="button" onClick={()=>setPlay(current=>current+1)}>{play ? 'Replay transition' : 'Play transition'}</button></figcaption>
  </figure>;
}

export function OwnCase({mainRef}:{mainRef:RefObject<HTMLElement|null>}) {
  return <main className="capstone-case own-case" id="own-project" ref={mainRef} tabIndex={-1}>
    <header className="page-entry">
      <div className="container capstone-case-heading">
        <a className="page-back" href="#projects/software"><span aria-hidden="true">←</span> Software projects</a>
        <p className="project-role">{ownProject.label} · Working private test build</p>
        <h1 className="page-heading">OWN<span className="period">.</span></h1>
        <p>Live intentionally. A simpler phone experience built around the principle that technology should support intentional living, not demand attention.</p>
      </div>
    </header>
    <div className="container">
      <section className="capstone-case-section own-concept" aria-labelledby="own-concept-title">
        <div><span className="eyebrow">THE CONCEPT</span><h2 id="own-concept-title">Your time is yours.</h2><p>Opening a phone for a specific task can easily become a detour into a feed. Inspired by simpler phones, OWN is designed to preserve that original intention: make calls, send messages, listen to music, take photos, or capture a thought, then get on with life.</p></div>
        <aside className="own-principle"><strong>Friction for distraction, not for useful action.</strong><p>OWN does not require a daily task list, scores, or streaks. It is a launcher, not a replacement operating system.</p></aside>
      </section>
      <section className="capstone-case-section" aria-labelledby="own-welcome-title">
        <h2 id="own-welcome-title">Own the moment.</h2>
        <p>The first-run welcome introduces the calmer home with a sunrise illustration and the brief OWN → WON → NOW wordmark. Starting a session reuses the same 1.39-second letter motion, respecting the device's motion settings.</p>
        <div className="own-motion-grid">
          <OwnMotion title="Welcome wordmark" gif={welcomeMotion} poster={welcomePoster}/>
          <OwnMotion title="Starting a session" gif={startMotion} poster={startPoster}/>
        </div>
        <p className="own-animation-note">Short, replayable GIFs rendered from OWN's original artwork and native letter-path timing. No video downloads or automatic playback.</p>
      </section>
      <section className="capstone-case-section" aria-labelledby="own-screens-title">
        <h2 id="own-screens-title">From home to a session</h2>
        <p>Real Android development and device-testing captures from different iterations of the interface.</p>
        <div className="own-screen-grid">{screens.map(screen=><figure key={screen.title} className="own-screen">
          <a href={screen.image} target="_blank" rel="noreferrer" aria-label={`View full screenshot: ${screen.title}`}><img src={screen.image} alt={screen.alt} width={1080} height={2340} loading="lazy" decoding="async"/></a>
          <figcaption><strong>{screen.title}</strong><span>{screen.caption}</span></figcaption>
        </figure>)}</div>
      </section>
      <section className="capstone-case-section" aria-labelledby="own-features-title">
        <h2 id="own-features-title">Designed for everyday use</h2>
        <div className="own-feature-grid">
          <article><h3>Morning Protection</h3><p>A configurable morning window keeps essential apps accessible, adding a deliberate pause when opening distracting apps through OWN.</p></article>
          <article><h3>Intentional sessions</h3><p>Select apps and optionally set a timer. Long-press to add or remove an app for the current session without changing usual choices.</p></article>
          <article><h3>Thoughts</h3><p>Capture, revisit, and delete private notes on the phone. Optional speech input uses the device's on-device recognizer when supported.</p></article>
          <article><h3>User control</h3><p>Emergency access and ordinary phone functions remain reachable. Users can end sessions or restore their previous Home launcher.</p></article>
        </div>
      </section>
      <section className="capstone-case-section capstone-case-build" aria-labelledby="own-build-title">
        <div><h2 id="own-build-title">How it works</h2><p>A small, native Android launcher built with Kotlin, XML Views and private SQLite storage. It does not request network access or track activity in other apps. Its restrictions apply to launches through OWN, not every Android entry point; Recents, notifications and other apps can still open apps outside the launcher.</p></div>
        <div><ol className="capstone-flow" role="list" aria-label="OWN local architecture"><li><strong>Home role</strong><small>Android launcher</small></li><li><strong>Session rules</strong><small>Kotlin</small></li><li><strong>Local state</strong><small>SQLite</small></li></ol>
        <ul className="project-stack" aria-label="Technology stack" role="list">{ownProject.stack.map(tool=><li key={tool}>{tool}</li>)}</ul></div>
      </section>
      <section className="capstone-case-section" aria-labelledby="own-testing-title">
        <h2 id="own-testing-title">Engineering and testing</h2><p>Real-device testing revealed lag while scrolling All Apps. Icons are now decoded on background workers and held in a bounded memory cache, keeping costly image loading away from the interface thread.</p>
        <div className="own-metrics"><div><strong>46</strong><span>Unit tests passed</span></div><div><strong>3.0 MB</strong><span>Test APK size</span></div><div><strong>14 ms</strong><span>95th percentile frame time</span></div></div>
        <p className="own-test-note">Samsung Galaxy A16, one verified All Apps scroll run: 1 janky frame out of 1,224. Results are device-specific; not a guarantee of identical performance elsewhere. The app is an active private test build, not a published Play Store release.</p>
      </section>
    </div>
  </main>;
}

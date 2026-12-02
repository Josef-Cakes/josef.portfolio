import { useEffect, useRef, type AnimationEvent } from 'react';
import './packet-transition.css';

export function PacketTransition({onComplete}: {onComplete:() => void}) {
  const complete = useRef(onComplete);
  complete.current = onComplete;

  useEffect(() => {
    const timeout = window.setTimeout(() => complete.current(), 1100);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onMotionChange = (event: MediaQueryListEvent) => {
      if (event.matches) complete.current();
    };
    motion.addEventListener('change', onMotionChange);
    return () => {
      window.clearTimeout(timeout);
      motion.removeEventListener('change', onMotionChange);
    };
  }, []);

  function finish(event: AnimationEvent<HTMLDivElement>) {
    if (event.target === event.currentTarget && event.animationName === 'packet-transition-life') {
      complete.current();
    }
  }

  return <>
    <span className="packet-transition-status" role="status">Opening page</span>
    <div className="packet-transition" aria-hidden="true" onAnimationEnd={finish}>
      <div className="packet-transition-packet">
        <div className="packet-layer packet-layer-ethernet"><span>Ethernet</span><span className="packet-layer-fcs">FCS</span></div>
        <div className="packet-layer packet-layer-ip"><span>IP</span></div>
        <div className="packet-layer packet-layer-tcp"><span>TCP</span></div>
        <div className="packet-layer packet-layer-data"><span>Data</span></div>
      </div>
    </div>
  </>;
}

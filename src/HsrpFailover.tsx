import { useState } from 'react';
import { HSRP_POWER_DEVICES, type buildHsrpScenario, type HsrpPowerDevice } from './hsrpScenario';

type Scenario = ReturnType<typeof buildHsrpScenario>;

export function HsrpFailover({scenario, client, poweredOff, onToggle}: {
  scenario: Scenario;
  client: string;
  poweredOff: ReadonlySet<string>;
  onToggle: (device: HsrpPowerDevice) => void;
}) {
  const [device, setDevice] = useState<HsrpPowerDevice>('R1');
  const gatewayStatus = scenario.activeRouter
    ? `${scenario.activeRouter} is active for ${client}.`
    : `${client} has no reachable gateway.`;
  const gatewayDetails = [scenario.standbyRouter ? `Standby ${scenario.standbyRouter}` : 'No standby available',
    scenario.gateway && `Shared IP ${scenario.gateway}`, scenario.rootSwitch && `VLAN 1 root ${scenario.rootSwitch}`].filter(Boolean);
  const [, accessSwitch, uplink] = scenario.path?.nodes ?? [];
  const alternate = scenario.alternateLinks.find(link => link.from === accessSwitch || link.to === accessSwitch);
  const alternatePeer = alternate && (alternate.from === accessSwitch ? alternate.to : alternate.from);
  const hasAlternates = scenario.alternateLinks.length > 0;
  let switchNote: string | undefined;
  if (alternatePeer) {
    switchNote = `Spanning tree blocks ${accessSwitch} ↔ ${alternatePeer}. ${accessSwitch} forwards via ${uplink}.`;
  } else if (hasAlternates) {
    switchNote = 'Amber dashes mark links blocked by spanning tree.';
  } else if (uplink && uplink === scenario.rootSwitch) {
    switchNote = `${accessSwitch} now forwards directly to ${uplink}, the VLAN 1 root.`;
  }

  return <section className="pl-failover" aria-labelledby="pl-failover-title">
    <h3 id="pl-failover-title">Simulate an outage</h3>
    <div className="pl-failover-controls">
      <label>Device
        <select value={device} onChange={event => setDevice(event.currentTarget.value as HsrpPowerDevice)}>
          {HSRP_POWER_DEVICES.map(id => <option key={id} value={id}>{id}{poweredOff.has(id) ? ' · Off' : ''}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => onToggle(device)}>Turn {poweredOff.has(device) ? 'on' : 'off'} {device}</button>
    </div>
    <p className="pl-failover-analogy">Think of HSRP as two dispatchers sharing a number, with spanning tree controlling the hallways. PC2 reaches R2 through SW1 when only R1 is off and takes the SW4 → SW2 shortcut when only SW1 is off.</p>
    <div className="pl-failover-status" role="status">
      <strong>{gatewayStatus}</strong>
      <p>{gatewayDetails.join(' · ')}</p>
      {switchNote && <p className="pl-stp-note">{hasAlternates && <span className="pl-stp-swatch" aria-hidden="true"/>}{switchNote}</p>}
    </div>
  </section>;
}

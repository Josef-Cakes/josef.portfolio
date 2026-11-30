import { useState } from 'react';
import { buildHsrpScenario, HSRP_POWER_DEVICES, type HsrpPowerDevice } from './hsrpScenario';

type Scenario = ReturnType<typeof buildHsrpScenario>;

export function HsrpFailover({scenario, poweredOff, onToggle}: {
  scenario: Scenario;
  poweredOff: ReadonlySet<string>;
  onToggle: (device: HsrpPowerDevice) => void;
}) {
  const [device, setDevice] = useState<HsrpPowerDevice>('R1');
  const gatewayStatus = scenario.activeRouter
    ? scenario.activeRouter === 'R1' ? 'R1 is serving PC1.' : 'R2 takes over as PC1’s gateway.'
    : 'PC1 has no reachable gateway in this scenario.';

  return <section className="pl-failover" aria-labelledby="pl-failover-title">
    <div>
      <h3 id="pl-failover-title">Simulate an outage</h3>
      <p>Try turning off R1 or SW1 to see the backup path.</p>
    </div>
    <div className="pl-failover-controls">
      <label>Device
        <select value={device} onChange={event => setDevice(event.currentTarget.value as HsrpPowerDevice)}>
          {HSRP_POWER_DEVICES.map(id => <option key={id} value={id}>{id}{poweredOff.has(id) ? ' · Off' : ''}</option>)}
        </select>
      </label>
      <button type="button" onClick={() => onToggle(device)}>Turn {poweredOff.has(device) ? 'on' : 'off'} {device}</button>
    </div>
    <div className="pl-failover-status" role="status">
      <strong>{gatewayStatus}</strong>
      <p>{scenario.gateway && `Shared IP ${scenario.gateway}`}{scenario.rootSwitch && ` · Switch root ${scenario.rootSwitch}`}</p>
    </div>
  </section>;
}

import React from 'react';
import SystemIcon from '../finance/components/SystemIcon';
import '../styles/agent-activity.css';

// The same breathing star and satellites as Finance; motion never advances work.
export default function AgentGlow() {
  return <div className="iim-agent-glow" aria-hidden="true"><SystemIcon name="activitySpark" className="iim-agent-star" size={45}/>{[1, 2, 3, 4, 5].map(n => <SystemIcon key={n} name="activitySpark" className={`iim-agent-satellite iim-agent-satellite-${n}`} />)}</div>;
}

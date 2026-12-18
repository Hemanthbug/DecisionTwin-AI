import {useState} from "react";
import type {SimulationSummary} from "../../engine/monteCarlo";
import {formatNumber,formatPercent} from "../../utils/format";
import ChartPanel from "./ChartPanel";
import {stockShares} from "./visualizationData";

export function Progress({summary}:{summary:SimulationSummary}) {
  const metrics=[
    {label:"Inventory utilization",pct:stockShares(summary)[0].share,color:"var(--primary)"},
    {label:"Expected fill rate",pct:summary.expected_fill_rate_pct,color:"var(--success)"},
    {label:"Loss probability",pct:summary.probability_of_loss_pct,color:"var(--danger)"},
  ];
  return <ChartPanel title="Scenario performance" description="Weighted outcomes for the current assumptions"
    exportData={metrics} visualRole="group" ariaLabel="Scenario percentages">
    <div className="progress-list">{metrics.map(({label,pct,color})=>
      <div key={label} title={label+" · "+formatPercent(pct)}>
        <svg width="68" height="68" viewBox="0 0 80 80" aria-hidden="true">
          <circle cx="40" cy="40" r="31" fill="none" stroke="var(--border)" strokeWidth="8"/>
          {pct!=null && <circle cx="40" cy="40" r="31" fill="none" stroke={color} strokeWidth="8"
            pathLength="100" strokeDasharray={pct+" 100"} transform="rotate(-90 40 40)"/>}
        </svg>
        {label}<strong>{pct==null?"Unavailable":formatPercent(pct)}</strong>
      </div>)}</div>
  </ChartPanel>;
}

export default function InventoryDemandChart({summary}:{summary:SimulationSummary}) {
  const [demand,setDemand]=useState(false);
  const item=stockShares(summary)[demand?1:0];
  const {name,first,second,sold,other,share}=item;
  return <ChartPanel title={name} description={"Expected units · "+(demand?"Total demand":"Available inventory")+" "+formatNumber(sold+other,2)}
    ariaLabel={name+" · "+first+" "+sold+" · "+second+" "+other}
    exportData={item} reset={()=>setDemand(false)}
    actions={<select aria-label="Donut metric" value={Number(demand)} onChange={e=>setDemand(e.target.value==="1")}>
      <option value="0">Inventory utilization</option><option value="1">Demand fulfillment</option>
    </select>}
    emptyMessage={share===null?(demand?"No expected demand.":"No available inventory."):undefined}>
    <div className="stock-ring">
      <svg viewBox="0 0 160 160" width="160" height="160">
        {[other,sold].map((n,i)=><circle key={i} cx="80" cy="80" r="64" fill="none" strokeWidth="21"
          stroke={i?"var(--primary)":demand?"var(--danger)":"#b9cbe6"} pathLength="100"
          strokeDasharray={i?share+" 100":undefined} transform="rotate(-90 80 80)">
          <title>{i?first:second} · {formatNumber(n,2)} units</title>
        </circle>)}
        <text x="80" y="86" textAnchor="middle" fill="var(--text-primary)">{formatPercent(share)}</text>
      </svg>
      <div><p><i className="legend-swatch blue"/> {first} · {formatNumber(sold,2)}</p>
        <p><i className="legend-swatch" style={{background:demand?"var(--danger)":"#b9cbe6"}}/> {second} · {formatNumber(other,2)}</p></div>
    </div>
  </ChartPanel>;
}

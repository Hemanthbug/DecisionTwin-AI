import { useMemo, useState } from "react";
import type { WeightedOutcome } from "../../engine/monteCarlo";
import {formatCurrency as money, formatNumber, formatPercent} from "../../utils/format";
import ChartPanel from "./ChartPanel";
import { buildProfitHistogram, buildProfitAxisDomain, empiricalCDF } from "./visualizationData";

export function ProfitHistogramChart({rows,defaultTarget}:{rows:WeightedOutcome[];defaultTarget:number}) {
  const [count,setCount]=useState(12);
  const initialTarget=Number.isFinite(defaultTarget)?String(defaultTarget):"";
  const [target,setTarget]=useState(initialTarget);
  const [show,setShow]=useState(true);
  const bins=useMemo(()=>buildProfitHistogram(rows,count),[rows,count]);
  const cdf=useMemo(()=>empiricalCDF(rows),[rows]);
  const total=bins.reduce((sum,b)=>sum+b.count,0);
  const peak=4*Math.ceil(Math.max(1,...bins.map(b=>b.count))/4);
  const valid=target.trim()!=="" && Number.isFinite(Number(target));
  const [low,high]=buildProfitAxisDomain(bins);
  const start=valid?Math.min(low,Number(target)):low;
  const end=valid?Math.max(high,Number(target)):high;
  const x=(v:number)=>68+(v-start)/(end-start)*610;
  const y=(pct:number)=>240-pct*2;
  const path="M68 240 "+cdf.map(p=>"H"+x(p.profit)+" V"+y(p.percentage)).join(" ")+" H678";
  const atTarget=cdf.filter(p=>p.profit<=Number(target)).at(-1)?.percentage ?? 0;
  return <ChartPanel title="Weighted profit distribution"
    description={formatNumber(total)+" weighted draws · Operating profit (£) · Frequency on left, cumulative probability on right"}
    ariaLabel={"Histogram of weighted Monte Carlo operating profit outcomes across "+bins.length+" bins"}
    exportData={{bins,cdf,target:valid?Number(target):null}}
    reset={()=>{setCount(12);setTarget(initialTarget);setShow(true);}}
    emptyMessage={!total?"No bootstrap draws available.":undefined}
    actions={<div className="viz-controls">
      <label>Histogram bins<select value={count} onChange={e=>setCount(Number(e.target.value))}>
        {[6,12,18,24,36].map(n=><option key={n}>{n}</option>)}
      </select></label>
      <label>Profit target (£)<input type="number" step="any" value={target} onChange={e=>setTarget(e.target.value)}/></label>
      <label><input type="checkbox" checked={show} onChange={e=>setShow(e.target.checked)}/> Cumulative probability</label>
      {!valid && <span role="alert">Enter a numeric target.</span>}
    </div>}>
    <div className="distribution">
      <svg viewBox="0 0 745 280" width="100%" fontSize="12" fill="var(--muted)">
        {[0,25,50,75,100].map(p=><g key={p}>
          <path d={"M68 "+y(p)+"h610"} stroke="var(--border)"/>
          <text x="62" y={y(p)+4} textAnchor="end">{formatNumber(peak*p/100,2)}</text>
          {show && <text x="687" y={y(p)+4}>{p}%</text>}
          <text x={x(start+(end-start)*p/100)} y="262" textAnchor="middle">{money(start+(end-start)*p/100,2)}</text>
        </g>)}
        {bins.map(bin=>{
          const width=x(bin.upper)-x(bin.lower);
          const height=200*bin.count/peak;
          return <rect key={bin.center} x={x(bin.center)-(width||12)*0.48} y={240-height}
            width={(width||12)*0.96} height={height} fill="var(--primary)" opacity=".78">
            <title>{money(bin.lower)} to {money(bin.upper)} · {bin.count} draws · {formatPercent(bin.sharePct)}</title>
          </rect>;
        })}
        {show && <path d={path} fill="none" stroke="var(--success)" strokeWidth="2.4"/>}
        {[0,...(valid?[Number(target)]:[])].map((v,i)=><g key={i}>
          <path d={"M"+x(v)+" 38V240"} stroke={i?"var(--warning)":"var(--danger)"} strokeWidth="2" strokeDasharray={i?"5 4":"2 2"}/>
          <text x={x(v)} y={i?29:13} textAnchor="middle">{i?"Target":"Break-even"}</text>
        </g>)}
        {show && cdf.map((p,i)=><rect key={p.profit} x={x(p.profit)} y={y(p.percentage)-5}
          width={Math.max(1,x(cdf[i+1]?.profit??end)-x(p.profit))} height="10" fill="transparent">
          <title>Profit ≤ {money(p.profit)} · {formatPercent(p.percentage)}</title></rect>)}
      </svg>
    </div>
    <div className="chart-legend"><span><i className="legend-swatch blue"/> Draw frequency</span>
      {show && <span><i className="legend-swatch green"/> Empirical CDF</span>}
      {valid && <span>Probability of profit ≤ {money(Number(target))} · {formatPercent(atTarget)}</span>}
    </div>
  </ChartPanel>;
}

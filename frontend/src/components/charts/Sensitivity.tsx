import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { variables, metrics, type Request, type Variable, type Metric, type Exploration } from "../../engine/exploration";
import { useExploration } from "../../hooks/useExploration";
import ChartPanel, {chartColors} from "./ChartPanel";
import {formatCurrency,formatPercent} from "../../utils/format";

type Props = Omit<Request,"x"|"y"> & {apply:(scenario:Request["scenario"]) => void};
type Cell = Exploration["cells"][number];
const keys = Object.keys(variables) as Variable[];
const compact = new Intl.NumberFormat("en-GB",{maximumSignificantDigits:5});
const display = (value:number|null, metric:Metric) => value == null ? "Unavailable"
  : metric.endsWith("_pct") ? formatPercent(value) : formatCurrency(value);

export default function Sensitivity({scenario,baseline,bootstrap,constraints,apply}:Props) {
  const [curve,setCurve] = useState(false);
  const [x,setX] = useState<Variable>("selling_price");
  const [y,setY] = useState<Variable>("reorder_quantity");
  const [metric,setMetric] = useState<Metric>("expected_profit");
  const [selection,select] = useState<Cell>();
  const request = useMemo(() => ({scenario,baseline,bootstrap,constraints,x,y:curve?null:y}),
    [scenario,baseline,bootstrap,constraints,x,y,curve]);
  const reply = useExploration(request);
  const data = reply?.result;
  const preview = selection && data?.cells.includes(selection) ? selection : undefined;
  const value = (cell:Cell) => cell.values?.[metric] ?? null;
  const numbers = data?.cells.map(value).filter((n):n is number => n !== null) ?? [];
  const [filter, setFilter] = useState<{grid: Exploration; visible: number[]}>();
  const visible = data && filter?.grid === data ? filter.visible :
    data?.ys.filter((v,i,all) => i === 0 || i === all.length-1 || v === scenario[y] ||
      (i === Math.floor(all.length/2) && [all[0],all.at(-1)].includes(scenario[y]))) ?? [];
  const describe = (c:Cell) => [variables[x]+" "+c.inputs[x], curve ? "" : variables[y]+" "+c.inputs[y],
    metrics[metric]+" "+display(value(c),metric),c.status,c.reason.replaceAll("_"," ")].filter(Boolean).join(" · ");

  return <ChartPanel title={curve ? "Sensitivity curve" : "Multi-series sensitivity"}
    description="Other inputs stay at current values. All scenarios share the same weighted demand draws."
    visualRole="group" ariaLabel={metrics[metric]+" sensitivity"}
    exportData={data && {x,y:request.y,metric,constraints,visibleSeries:curve ? undefined : visible,...data}}
    reset={() => {setFilter(undefined);setCurve(false);setX("selling_price");setY("reorder_quantity");setMetric("expected_profit");select(undefined);}}
    actions={<div className="viz-controls">
      <label>View<select value={curve?"curve":"grid"} onChange={e=>setCurve(e.target.value==="curve")}>
        <option value="grid">Multiple series</option><option value="curve">Curve</option>
      </select></label>
      <label>Horizontal variable<select value={x} onChange={e=>{
        const next=e.target.value as Variable;
        if(next===y) setY(x);
        setX(next);
      }}>{keys.map(k=><option key={k} value={k}>{variables[k]}</option>)}</select></label>
      {!curve && <label>Series variable<select value={y} onChange={e=>setY(e.target.value as Variable)}>
        {keys.filter(k=>k!==x).map(k=><option key={k} value={k}>{variables[k]}</option>)}
      </select></label>}
      <label>Outcome metric<select value={metric} onChange={e=>setMetric(e.target.value as Metric)}>
        {Object.entries(metrics).map(([k,name])=><option key={k} value={k}>{name}</option>)}
      </select></label>
    </div>}>
    {reply?.error ? <p role="alert">{reply.error}</p> : !data ? <p role="status">Evaluating scenarios…</p> :
      curve ? <>
        {numbers.length ? <ResponsiveContainer width="100%" height={275}>
          <LineChart data={data.cells.map(c=>({input:c.inputs[x],result:value(c)}))} margin={{left:12,right:22,top:15,bottom:15}}>
            <CartesianGrid stroke={chartColors.grid} vertical={false}/>
            <XAxis type="number" dataKey="input" domain={["dataMin","dataMax"]} fontSize={11}
              label={{value:variables[x],position:"insideBottom",offset:-10}}/>
            <YAxis domain={["auto","auto"]} fontSize={11} width={65} tickFormatter={v=>compact.format(v)}/>
            <Tooltip labelFormatter={v=>variables[x]+" "+v} formatter={v=>[display(Number(v),metric),metrics[metric]]}/>
            <Line dataKey="result" stroke={chartColors.blue} strokeWidth={2} dot={false} isAnimationActive={false}/>
            {[data.baseline,data.current].map((c,i)=>value(c)!==null &&
              <ReferenceDot key={i} x={c.inputs[x]} y={value(c)!} r={i?5:9} ifOverflow="extendDomain"
                stroke="white" fill={i?chartColors.green:chartColors.violet}/>)}
          </LineChart>
        </ResponsiveContainer> : <p>No available values for this metric.</p>}
        <div className="chart-legend">
          <span><i className="legend-swatch violet"/> Original baseline · {baseline[x]} → {display(value(data.baseline),metric)}</span>
          <span><i className="legend-swatch green"/> Current · {scenario[x]} → {display(value(data.current),metric)}</span>
        </div>
      </> : <>
        <SeriesPlot {...{data,x,y,metric,visible,preview,select,describe}}
          onChange={next => {
            setFilter({grid:data,visible:next});
            if (preview && !next.includes(preview.inputs[y])) select(undefined);
          }}/>
        {preview ? <div className="preview">
          <div><strong>Scenario preview</strong><p>{describe(preview)}</p>
            {preview.values && <p>Expected profit {formatCurrency(preview.values.expected_profit)} · Fill rate {formatPercent(preview.values.expected_fill_rate_pct)} · Loss {formatPercent(preview.values.probability_of_loss_pct)}</p>}
          </div>
          <button className="primary-button" disabled={!preview.values} onClick={()=>apply(preview.inputs)}>Apply scenario</button>
        </div> : <p className="small-text">Select a point to preview changes before applying them.</p>}
      </>}
  </ChartPanel>;
}

const palette = ["#245fda","#ad5312","#00786c","#7947bc","#bb3569","#08769d","#5e6732"];

interface PlotProps {
  data: Exploration;
  x: Variable;
  y: Variable;
  metric: Metric;
  visible: number[];
  preview?: Cell;
  select: (cell?: Cell) => void;
  describe: (cell: Cell) => string;
  onChange: (values: number[]) => void;
}

function SeriesPlot({data,x,y,metric,visible,preview,select,describe,onChange}: PlotProps) {
  const [hover,setHover] = useState<{cell: Cell; left: number; top: number}>();
  const {xs,ys,cells,current,baseline} = data;
  // The worker returns one complete row of x samples per series.
  const rows = useMemo(() => xs.map((input,i) => ({
    input,
    ...Object.fromEntries(ys.map((_,j) => [
      "series"+j, cells[j*xs.length+i].values?.[metric] ?? null
    ]))
  })), [cells,xs,ys,metric]);
  const shown = cells.filter(c => visible.includes(c.inputs[y]));
  const assumptions = (c: Cell) =>
    variables[x]+" "+c.inputs[x]+" · "+variables[y]+" "+c.inputs[y];
  const tip = hover && shown.includes(hover.cell) ? hover : undefined;

  return <div className="series-plot">
    <div className="series-picker" role="group" aria-label="Visible series">
      <strong>{variables[y]}</strong>
      {ys.map((v,j) => {
        const checked = visible.includes(v);
        return <label key={v}>
          <input type="checkbox" checked={checked} disabled={checked && visible.length===1}
            onChange={() => onChange(checked ? visible.filter(n=>n!==v) : [...visible,v])}/>
          <i style={{background:palette[j]}}/>{v}{v===current.inputs[y] && " (current)"}
        </label>;
      })}
    </div>
    <div className="series-key">
      <strong>{metrics[metric]}</strong>
      <span>● Feasible</span><span>◇ Infeasible</span>
    </div>
    <div className="series-canvas">
      {shown.some(c=>c.values?.[metric]!=null) ?
        <ResponsiveContainer width="100%" height={305}>
          <LineChart data={rows} margin={{top:18,right:28,bottom:22,left:0}}>
            <CartesianGrid vertical={false} stroke={chartColors.grid}/>
            <XAxis type="number" dataKey="input" domain={["dataMin","dataMax"]}
              ticks={xs} minTickGap={14} fontSize={11} tickLine={false}
              label={{value:variables[x],position:"insideBottom",offset:-14,fontSize:12}}/>
            <YAxis domain={["auto","auto"]} fontSize={11} width={64}
              tickLine={false} axisLine={false} tickFormatter={v=>compact.format(v)}/>
            {ys.map((v,j) => visible.includes(v) &&
              <Line key={v} dataKey={"series"+j} stroke={palette[j]} strokeWidth={2.3}
                isAnimationActive={false} activeDot={false} connectNulls={false}
                dot={<ScenarioPoint data={data} series={j} metric={metric} select={select}
                  preview={preview} describe={describe} setHover={setHover}/>}/>)}
            {[baseline,current].map((c,i) => c.values?.[metric]!=null &&
              <ReferenceDot key={i} x={c.inputs[x]} y={c.values[metric]!} r={i?9:13}
                ifOverflow="extendDomain" fill="none" stroke={i?chartColors.green:chartColors.violet}
                strokeDasharray={i?undefined:"4 2"} strokeWidth={2.5} pointerEvents="none"/>)}
          </LineChart>
        </ResponsiveContainer> : <p className="chart-empty">No available outcomes for these series.</p>}
      {tip && <div role="tooltip" className="series-tip"
        style={{left:"clamp(0px, "+(tip.left-130)+"px, 100% - 260px)",
          top:tip.top>150?tip.top-10:tip.top+10,
          transform:tip.top>150?"translateY(-100%)":undefined}}>
        <strong>{assumptions(tip.cell)}</strong>
        <div>{metrics[metric]} · {tip.cell.values?.[metric]}</div>
        <div>{tip.cell.status}{tip.cell.reason && " · "+tip.cell.reason.replaceAll("_"," ")}</div>
      </div>}
    </div>
    <div className="chart-legend">
      {[baseline,current].map((c,i)=><span key={i} title={describe(c)}>
        <i className={"legend-swatch "+(i?"green":"violet")}/>
        {i?"Current":"Original baseline"} · {assumptions(c)} → {display(c.values?.[metric]??null,metric)}
      </span>)}
    </div>
    <label className="series-choice">Preview point
      <select value={preview ? cells.indexOf(preview) : ""}
        onChange={e=>select(e.target.value===""?undefined:cells[Number(e.target.value)])}>
        <option value="">Choose a scenario</option>
        {shown.map(c=><option key={cells.indexOf(c)} value={cells.indexOf(c)}>{describe(c)}</option>)}
      </select>
    </label>
  </div>;
}

interface PointProps extends Pick<PlotProps,"data"|"metric"|"preview"|"select"|"describe"> {
  series: number;
  cx?: number;
  cy?: number;
  index?: number;
  setHover: (tip?: {cell: Cell; left:number; top:number}) => void;
}

function ScenarioPoint({cx,cy,index,series,data,metric,preview,describe,select,setHover}: PointProps) {
  if (index == null || cx == null || cy == null) return null;
  const cell = data.cells[series * data.xs.length + index];
  if (cell.values?.[metric] == null) return null;
  const show = () => setHover({cell,left:cx,top:cy});
  return <g transform={`translate(${cx},${cy})`} role="button"
    tabIndex={0} aria-label={describe(cell)} aria-pressed={preview===cell}
    onFocus={show} onBlur={()=>setHover(undefined)}
    onMouseEnter={show} onMouseLeave={()=>setHover(undefined)}
    onPointerDown={event=>{
      if (event.button===0) select(cell);
    }}
    onClick={()=>select(cell)}
    onKeyDown={e=>{
      if (e.key==="Enter" || e.key===" ") {
        e.preventDefault();
        select(cell);
      }
      if (e.key==="Escape") setHover(undefined);
    }}>
    <circle r={9} fill="transparent" stroke={preview===cell?"#152e51":"none"}/>
    {cell.values.feasible ?
      <circle r={5} fill={palette[series]} stroke="white" strokeWidth={1.5}/> :
      <path d="M0 -5 L5 0 L0 5 L-5 0 Z" fill="white" stroke={palette[series]} strokeWidth={2}/>}
  </g>;
}

import {useState} from "react";
import {Bar,Brush,CartesianGrid,ComposedChart,Line,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import type {HistoricalObservation} from "../../types";
import {formatDate,formatCurrency,formatNumber} from "../../utils/format";
import ChartPanel,{chartColors} from "./ChartPanel";
import {aggregateSales} from "./visualizationData";

interface Props {
  history:HistoricalObservation[];
  productName:string;
  period:"daily"|"weekly";
  onPeriodChange:(period:"daily"|"weekly")=>void;
}

export default function SalesHistoryChart({history,productName,period,onPeriodChange}:Props) {
  const [revenue,setRevenue]=useState(false);
  const [average,setAverage]=useState(true);
  const [reset,setReset]=useState(0);
  const length=period==="daily"?7:4;
  const label=period==="daily"?"Daily":"Weekly";
  const key=revenue?"revenue":"unitsSold";
  const data=aggregateSales(history,period).map((row,i,all)=>({
    ...row,average:i+1<length?null:all.slice(i+1-length,i+1).reduce((sum,r)=>sum+r[key],0)/length,
  }));
  const unit=revenue?"Gross sales (£)":"Units sold";
  return <ChartPanel title="Historical sales activity"
    description={unit+" · "+length+"-period trailing average · "+productName}
    ariaLabel={label+" recorded "+unit.toLowerCase()+" chart across "+data.length+" periods"}
    emptyMessage={!data.length?"No historical sales in this range.":undefined}
    exportData={{productName,period,unit,data}}
    reset={()=>{setRevenue(false);setAverage(true);onPeriodChange("daily");setReset(reset+1);}}
    actions={<div className="viz-controls">
      <div className="chart-toggle">{(["daily","weekly"] as const).map(p=>
        <button key={p} aria-pressed={period===p} className={period===p?"active":""}
          onClick={()=>onPeriodChange(p)}>{p==="daily"?"Daily":"Weekly"}</button>)}</div>
      <select aria-label="Sales metric" value={key} onChange={e=>setRevenue(e.target.value==="revenue")}>
        <option value="unitsSold">Units sold</option><option value="revenue">Gross sales (£)</option>
      </select>
      <label><input type="checkbox" checked={average} onChange={e=>setAverage(e.target.checked)}/> Moving average</label>
    </div>}>
    <ResponsiveContainer width="100%" height={245}>
      <ComposedChart key={period+reset+history.length+history[0]?.date} data={data} margin={{right:12,top:8}}>
        <CartesianGrid vertical={false} stroke={chartColors.grid}/>
        <XAxis dataKey="periodStart" fontSize={10} tickFormatter={v=>String(v).slice(5)} minTickGap={16}/>
        <YAxis fontSize={11} width={52} tickFormatter={v=>revenue?formatCurrency(v,0):formatNumber(v)}/>
        <Tooltip labelFormatter={v=>(period==="weekly"?"Week of ":"")+formatDate(String(v))}
          formatter={(v,name,item)=>[revenue?formatCurrency(Number(v)):formatNumber(Number(v),2),
            name===unit?unit+" · "+item.payload.days+" observed days":name]}/>
        <Bar dataKey={key} name={unit} fill={chartColors.blue} maxBarSize={26} isAnimationActive={false}/>
        {average && <Line dataKey="average" name="Moving average" stroke={chartColors.green} strokeWidth={2.5} dot={false} isAnimationActive={false}/>}
        {data.length>7 && <Brush dataKey="periodStart" height={22} stroke={chartColors.blue} travellerWidth={9}/>}
      </ComposedChart>
    </ResponsiveContainer>
    <div className="chart-legend"><span><i className="legend-swatch blue"/>{unit}</span>
      {average && <span><i className="legend-swatch green"/>Trailing mean · {length} {period==="daily"?"days":"calendar weeks"}</span>}
      {period==="weekly" && <span>Boundary weeks may be partial.</span>}
    </div>
  </ChartPanel>;
}

import {expect,it} from "vitest";
import demo from "../../public/data/decisiontwin-demo.json";
import type {DemoData} from "../types";
import {explore, range, variables, type Request, type Variable} from "../engine/exploration";
import {validateScenario} from "../engine/business";
import {evaluateCandidate} from "../engine/optimizer";
import {simulateMonteCarlo} from "../engine/monteCarlo";
import {buildProfitHistogram,empiricalCDF,stockShares} from "../components/charts/visualizationData";

const product=(demo as unknown as DemoData).products[0];
const baseline=product.default_scenario;
const bootstrap=product.uncertainty.bootstrap;
const request:Request={baseline,scenario:{...baseline},constraints:product.default_constraints,
  bootstrap,x:"selling_price",y:"reorder_quantity"};

it("conserves weighted mass and computes the right-continuous CDF independently of bins",()=>{
  const rows=[{operating_profit:3,count:7,loss:false},{operating_profit:-2,count:2,loss:true},
    {operating_profit:3,count:1,loss:false}];
  expect(empiricalCDF(rows)).toEqual([{profit:-2,count:2,percentage:20},{profit:3,count:8,percentage:100}]);
  for(const n of [6,12,18,24,36]) {
    const bins=buildProfitHistogram(rows,n);
    expect(bins.reduce((sum,b)=>sum+b.count,0)).toBe(10);
    expect(bins.reduce((sum,b)=>sum+b.sharePct,0)).toBeCloseTo(100);
  }
  expect(()=>buildProfitHistogram(rows,0)).toThrow();
  expect(()=>empiricalCDF([{operating_profit:1,count:-1}])).toThrow();
});
it("uses available inventory and demand as different denominators",()=>{
  const {summary}=simulateMonteCarlo(baseline,bootstrap);
  const shares=stockShares(summary);
  expect(shares[0].share).toBeCloseTo(summary.expected_units_sold/(baseline.opening_inventory+baseline.reorder_quantity)*100);
  expect(shares[1].share).toBeCloseTo(summary.expected_fill_rate_pct!);
  expect(stockShares({...summary,expected_units_sold:0,expected_remaining_inventory:0,expected_missed_sales:0})
    .map(s=>s.share)).toEqual([null,null]);
});
it("evaluates every cell with common draws and preserves the baseline",()=>{
  const before={...baseline};
  const result=explore(request);
  expect(result.cells.length).toBe(result.xs.length*result.ys.length);
  for(const cell of result.cells){
    const candidate=evaluateCandidate(cell.inputs,bootstrap,request.constraints);
    expect(cell.values).toMatchObject(candidate);
    expect(cell.status).toBe(candidate.feasible?"Feasible":"Infeasible");
  }
  expect(baseline).toEqual(before);
  expect(()=>explore({...request,y:request.x})).toThrow();
  expect(explore({...request,scenario:{...baseline,unit_cost:-1}}).cells.every(c=>c.status==="Invalid")).toBe(true);
});
it("generates valid ranges for all seven curve inputs with both markers",()=>{
  for(const key of Object.keys(variables) as Variable[]){
    const current={...baseline,[key]:key==="selling_price"?baseline[key]+0.01:0};
    const values=range(key,current,baseline,31);
    expect(values).toContain(current[key]);
    expect(values).toContain(baseline[key]);
    values.forEach(v=>validateScenario({...current,[key]:v}));
  }
});

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import type { HistoricalObservation } from "../../types";

interface Props {
  history: HistoricalObservation[];
}

export default function SalesHistoryChart({
  history,
}: Props) {

  return (
    <section className="panel">

      <div className="panel-heading">
        <div>
          <h2>Historical sales activity</h2>
          <p>Recorded daily merchandise sales</p>
        </div>

        <span className="subtle-badge">
          Last 90 days
        </span>
      </div>

      <div
        style={{ width: "100%", height: 320 }}
        role="img"
        aria-label="Chart of daily recorded product sales"
      >

        <ResponsiveContainer width="100%" height="100%">

          <AreaChart data={history}>

            <defs>
              <linearGradient
                id="salesGradient"
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop
                  offset="0%"
                  stopColor="#60a5fa"
                  stopOpacity={0.45}
                />

                <stop
                  offset="100%"
                  stopColor="#60a5fa"
                  stopOpacity={0}
                />
              </linearGradient>
            </defs>

            <CartesianGrid
              strokeDasharray="3 3"
              stroke="#253249"
              vertical={false}
            />

            <XAxis
              dataKey="date"
              tickFormatter={date => date.slice(5)}
              stroke="#94a3b8"
              minTickGap={30}
              fontSize={11}
              tickLine={false}
            />

            <YAxis
              stroke="#94a3b8"
              fontSize={11}
              tickLine={false}
              width={55}
            />

            <Tooltip
              contentStyle={{
                background: "#172235",
                border: "1px solid #334155",
                borderRadius: "10px",
                color: "#f8fafc",
              }}
              labelStyle={{
                color: "#cbd5e1",
              }}
            />

            <Area
              type="linear"
              dataKey="units_sold"
              name="Units sold"
              stroke="#60a5fa"
              strokeWidth={2}
              fill="url(#salesGradient)"
              isAnimationActive={false}
            />

          </AreaChart>

        </ResponsiveContainer>

      </div>

    </section>
  );
}

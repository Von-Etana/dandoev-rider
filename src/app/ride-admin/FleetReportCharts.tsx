'use client';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ComposedChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

type Day = {
  day: string;
  rides: number;
  distanceKm: number;
  swaps: number | null;
  revenueKobo: number | null;
  commands: number;
  commandsApplied: number;
};

export default function FleetReportCharts({ days }: { days: Day[] }) {
  const chart = days.map((day) => ({
    ...day,
    label: day.day.slice(5),
    distanceRounded: Number(day.distanceKm.toFixed(1)),
    revenueNaira: day.revenueKobo === null ? null : Math.round(day.revenueKobo / 100),
    successRate: day.commands > 0 ? Math.round((day.commandsApplied / day.commands) * 100) : 0,
  }));

  return (
    <div className="fleetReportCharts">
      <section>
        <h3>Rides and paid swaps</h3>
        <p>Daily verified trips and completed battery swaps</p>
        <div className="fleetChartCanvas">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2" />
              <XAxis dataKey="label" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="rides"
                name="Completed rides"
                stroke="#0b815f"
                fill="#d5f0e5"
              />
              <Area
                type="monotone"
                dataKey="swaps"
                name="Paid swaps"
                stroke="#4273c3"
                fill="#dce9fc"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h3>Device commands</h3>
        <p>Requested commands vs device-confirmed applied outcomes</p>
        <div className="fleetChartCanvas">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2" />
              <XAxis dataKey="label" />
              <YAxis allowDecimals={false} />
              <Tooltip />
              <Legend />
              <Bar dataKey="commands" name="Requested" fill="#a9c6df" radius={[4, 4, 0, 0]} />
              <Bar dataKey="commandsApplied" name="Applied" fill="#0b815f" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h3>Distance &amp; swap revenue (₦)</h3>
        <p>Daily verified distance ridden alongside swap revenue</p>
        <div className="fleetChartCanvas">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2" />
              <XAxis dataKey="label" />
              <YAxis yAxisId="left" />
              <YAxis yAxisId="right" orientation="right" />
              <Tooltip />
              <Legend />
              <Bar
                yAxisId="right"
                dataKey="revenueNaira"
                name="Swap revenue (₦)"
                fill="#6558d9"
                radius={[4, 4, 0, 0]}
              />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="distanceRounded"
                name="Distance (km)"
                stroke="#0b815f"
                strokeWidth={2.5}
                dot={{ r: 3 }}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section>
        <h3>Command confirmation rate (%)</h3>
        <p>Daily OMNI device acknowledgment &amp; lock/unlock completion rate</p>
        <div className="fleetChartCanvas">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chart}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e8edf2" />
              <XAxis dataKey="label" />
              <YAxis domain={[0, 100]} unit="%" />
              <Tooltip />
              <Legend />
              <Area
                type="monotone"
                dataKey="successRate"
                name="Success rate (%)"
                stroke="#6558d9"
                fill="#ebe8fc"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}

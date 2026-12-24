'use client';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';

const STATUS_COLORS: Record<string, string> = {
  Active: '#10b981',
  Pending: '#f59e0b',
  Completed: '#3b82f6',
  Defaulted: '#ef4444',
  Rejected: '#9ca3af',
};

export function AdminRevenueChart({
  data,
}: {
  data: { month: string; revenue: number; loans: number }[];
}) {
  if (!data.length) {
    return <div style={{ color: 'var(--gray-500)', padding: '2rem 0' }}>No payments yet.</div>;
  }

  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="month" tick={{ fontSize: 12 }} />
          <YAxis
            tick={{ fontSize: 12 }}
            tickFormatter={(v) =>
              v >= 1_000_000 ? `₦${(v / 1_000_000).toFixed(1)}M` : v >= 1000 ? `₦${Math.round(v / 1000)}K` : `₦${v}`
            }
          />
          <Tooltip
            formatter={(value: unknown, name: unknown) => [
              name === 'Revenue' ? `₦${Number(value || 0).toLocaleString()}` : String(value ?? 0),
              String(name ?? ''),
            ]}
          />
          <Legend />
          <Area
            type="monotone"
            dataKey="revenue"
            name="Revenue"
            stroke="#2E3192"
            fill="#d9dcf8"
            strokeWidth={2.5}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AdminLoansStatusChart({
  data,
}: {
  data: { status: string; count: number }[];
}) {
  const nonZero = data.filter((d) => d.count > 0);
  if (!nonZero.length) {
    return <div style={{ color: 'var(--gray-500)', padding: '2rem 0' }}>No loan records yet.</div>;
  }

  return (
    <div style={{ width: '100%', height: 240 }}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={nonZero}
            dataKey="count"
            nameKey="status"
            cx="50%"
            cy="50%"
            innerRadius={52}
            outerRadius={82}
            paddingAngle={3}
          >
            {nonZero.map((entry) => (
              <Cell
                key={entry.status}
                fill={STATUS_COLORS[entry.status] ?? '#6366f1'}
              />
            ))}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function AdminTopBikesChart({
  data,
}: {
  data: { name: string; sales: number }[];
}) {
  if (!data.length) {
    return <div style={{ color: 'var(--gray-500)', padding: '1.5rem 0' }}>No bikes sold yet.</div>;
  }

  return (
    <div style={{ width: '100%', height: 230 }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
          <XAxis dataKey="name" tick={{ fontSize: 12 }} />
          <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
          <Tooltip />
          <Bar dataKey="sales" name="Units sold" fill="#2E3192" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

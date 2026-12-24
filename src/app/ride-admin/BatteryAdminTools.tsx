'use client';
import { useEffect, useState } from 'react';

type StationOption = { id: string; name: string };

export default function BatteryAdminTools({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [stations, setStations] = useState<StationOption[]>([]);

  const [serialNumber, setSerialNumber] = useState('');
  const [model, setModel] = useState('DandoEv 48V 30Ah');
  const [capacityAh, setCapacityAh] = useState('30');
  const [voltageV, setVoltageV] = useState('48');
  const [stateOfCharge, setStateOfCharge] = useState('100');
  const [cycleCount, setCycleCount] = useState('0');
  const [healthStatus, setHealthStatus] = useState<'healthy' | 'low' | 'warning' | 'maintenance'>('healthy');
  const [status, setStatus] = useState<'in_station' | 'charging' | 'in_use' | 'maintenance'>('in_station');
  const [cabinetId, setCabinetId] = useState('');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    fetch('/api/fleet/stations?size=100', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (Array.isArray(res?.data)) setStations(res.data);
      })
      .catch(() => {});
  }, [open]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/fleet/batteries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          serialNumber,
          model,
          capacityAh: Number(capacityAh) || 30,
          voltageV: Number(voltageV) || 48,
          stateOfCharge: Math.max(0, Math.min(100, Number(stateOfCharge) || 0)),
          cycleCount: Math.max(0, Number(cycleCount) || 0),
          healthStatus,
          status,
          cabinetId: cabinetId || null,
          notes,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not register battery pack');
      setMessage(`Battery ${result.data.serialNumber} registered in inventory.`);
      setSerialNumber('');
      setNotes('');
      setOpen(false);
      onSaved();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not register battery pack');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="stationAdminTools">
      <div className="stationAdminActions">
        <button
          className="uiButton primary"
          onClick={() => {
            setOpen((v) => !v);
            setMessage('');
          }}
        >
          {open ? 'Close form' : '+ Add battery pack'}
        </button>
      </div>
      <p>
        Register physical battery packs, assign them to swap stations, and track state of charge,
        health status, and cycle counts.
      </p>
      {message && (
        <p role="status" className="opsStatus">
          {message}
        </p>
      )}
      {open && (
        <form className="stationAdminForm" onSubmit={save}>
          <label>
            Battery serial number
            <input
              required
              minLength={3}
              maxLength={80}
              value={serialNumber}
              onChange={(e) => setSerialNumber(e.target.value)}
              placeholder="e.g. DNV-BAT-2026-001"
            />
          </label>
          <label>
            Pack model
            <input
              required
              minLength={2}
              maxLength={100}
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </label>
          <label>
            Capacity (Ah)
            <input
              type="number"
              min={5}
              max={300}
              value={capacityAh}
              onChange={(e) => setCapacityAh(e.target.value)}
            />
          </label>
          <label>
            Voltage (V)
            <input
              type="number"
              min={12}
              max={120}
              value={voltageV}
              onChange={(e) => setVoltageV(e.target.value)}
            />
          </label>
          <label>
            Initial charge (%)
            <input
              type="number"
              min={0}
              max={100}
              value={stateOfCharge}
              onChange={(e) => setStateOfCharge(e.target.value)}
            />
          </label>
          <label>
            Cycle count
            <input
              type="number"
              min={0}
              max={10000}
              value={cycleCount}
              onChange={(e) => setCycleCount(e.target.value)}
            />
          </label>
          <label>
            Health status
            <select
              value={healthStatus}
              onChange={(e) =>
                setHealthStatus(e.target.value as 'healthy' | 'low' | 'warning' | 'maintenance')
              }
            >
              <option value="healthy">Healthy / Full</option>
              <option value="low">Low</option>
              <option value="warning">Warning</option>
              <option value="maintenance">Maintenance</option>
            </select>
          </label>
          <label>
            Placement status
            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as 'in_station' | 'charging' | 'in_use' | 'maintenance')
              }
            >
              <option value="in_station">In station (ready)</option>
              <option value="charging">Charging</option>
              <option value="in_use">In use on bike</option>
              <option value="maintenance">In maintenance</option>
            </select>
          </label>
          <label>
            Assign to station
            <select value={cabinetId} onChange={(e) => setCabinetId(e.target.value)}>
              <option value="">Unassigned / Warehouse</option>
              {stations.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Notes
            <input
              maxLength={500}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional inspection note"
            />
          </label>
          <button className="uiButton primary" type="submit" disabled={busy}>
            {busy ? 'Registering…' : 'Register battery'}
          </button>
          <button
            className="uiButton secondary"
            type="button"
            onClick={() => setOpen(false)}
          >
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}

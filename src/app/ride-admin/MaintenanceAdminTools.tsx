'use client';
import { useEffect, useState } from 'react';

type VehicleOption = { id: string; serialNumber: string; bike?: { name: string } };

export default function MaintenanceAdminTools({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);

  const [assetId, setAssetId] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    fetch('/api/fleet/live', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((res) => {
        if (Array.isArray(res?.data)) setVehicles(res.data);
      })
      .catch(() => {});
  }, [open]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/fleet/maintenance', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ assetId, title, description }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not log maintenance case');
      setMessage('Maintenance case logged.');
      setAssetId('');
      setTitle('');
      setDescription('');
      setOpen(false);
      onSaved();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not log maintenance case');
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
          {open ? 'Close form' : '+ Log maintenance case'}
        </button>
        <a className="uiButton secondary" href="/fleet/tasks">
          Staff work queue →
        </a>
      </div>
      <p>
        Create vehicle maintenance cases, track workshop progress from Open to Resolved, and record
        technician resolution notes.
      </p>
      {message && (
        <p role="status" className="opsStatus">
          {message}
        </p>
      )}
      {open && (
        <form className="stationAdminForm" onSubmit={save}>
          <label>
            Bike
            <select required value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">Select bike</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.serialNumber} {v.bike?.name ? `· ${v.bike.name}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label>
            Issue title
            <input
              required
              minLength={3}
              maxLength={160}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Rear brake pad replacement"
            />
          </label>
          <label>
            Details / symptoms
            <input
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Inspection findings or rider report"
            />
          </label>
          <button className="uiButton primary" type="submit" disabled={busy || !assetId}>
            {busy ? 'Saving…' : 'Create case'}
          </button>
          <button className="uiButton secondary" type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}

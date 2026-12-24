'use client';
import { useEffect, useState } from 'react';

type VehicleOption = { id: string; serialNumber: string; bike?: { name: string } };

export default function RiderAdminTools({ onSaved }: { onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [vehicles, setVehicles] = useState<VehicleOption[]>([]);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [assetId, setAssetId] = useState('');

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
      const response = await fetch('/api/fleet/riders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ firstName, lastName, phone, email, assetId }),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not register rider');
      setMessage(`Rider ${result.data.firstName} ${result.data.lastName} registered.`);
      setFirstName('');
      setLastName('');
      setPhone('');
      setEmail('');
      setAssetId('');
      setOpen(false);
      onSaved();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not register rider');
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
          {open ? 'Close form' : '+ Add rider'}
        </button>
      </div>
      <p>
        Register new riders, assign connected bikes, inspect trip &amp; swap histories, and suspend or
        restore app access with full audit logging.
      </p>
      {message && (
        <p role="status" className="opsStatus">
          {message}
        </p>
      )}
      {open && (
        <form className="stationAdminForm" onSubmit={save}>
          <label>
            First name
            <input
              required
              minLength={2}
              maxLength={80}
              value={firstName}
              onChange={(e) => setFirstName(e.target.value)}
              placeholder="Stephen"
            />
          </label>
          <label>
            Last name
            <input
              required
              minLength={2}
              maxLength={80}
              value={lastName}
              onChange={(e) => setLastName(e.target.value)}
              placeholder="Okafor"
            />
          </label>
          <label>
            Phone number
            <input
              required
              minLength={7}
              maxLength={30}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0803 123 4567"
            />
          </label>
          <label>
            Email
            <input
              required
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="rider@dandoev.com"
            />
          </label>
          <label>
            Assign bike (optional)
            <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
              <option value="">Unassigned</option>
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.serialNumber} {v.bike?.name ? `· ${v.bike.name}` : ''}
                </option>
              ))}
            </select>
          </label>
          <button className="uiButton primary" type="submit" disabled={busy}>
            {busy ? 'Creating…' : 'Create rider'}
          </button>
          <button className="uiButton secondary" type="button" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}

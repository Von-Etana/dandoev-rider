'use client';
import { useEffect, useState } from 'react';

type Station = { id: string; name: string };

const ABUJA_PRESETS = [
  { label: 'Wuse II', lat: '9.0765', lng: '7.3986' },
  { label: 'Garki', lat: '9.0302', lng: '7.4860' },
  { label: 'Maitama', lat: '9.1021', lng: '7.4935' },
];

export default function StationAdminTools({
  stations,
  onSaved,
}: {
  stations: Station[];
  onSaved: () => void;
}) {
  const [open, setOpen] = useState<'station' | 'pricing' | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const [deviceCode, setDeviceCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [hours, setHours] = useState('07:00 – 21:00');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');

  const [cabinetId, setCabinetId] = useState('');
  const [categoryId, setCategoryId] = useState('1');
  const [low, setLow] = useState('');
  const [high, setHigh] = useState('');
  const [tiers, setTiers] = useState<
    { cabinetId: string; categoryId: number; minSoc: number; maxSoc: number; priceKobo: number }[]
  >([]);

  useEffect(() => {
    fetch('/api/fleet/pricing', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => {
        if (Array.isArray(v?.data)) setTiers(v.data);
      })
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    const selected = tiers.filter(
      (t) => t.cabinetId === cabinetId && t.categoryId === Number(categoryId),
    );
    const lowTier = selected.find((t) => t.minSoc === 0 && t.maxSoc === 23);
    const highTier = selected.find((t) => t.minSoc === 24 && t.maxSoc === 100);
    setLow(lowTier?.priceKobo ? String(lowTier.priceKobo / 100) : '');
    setHigh(highTier?.priceKobo ? String(highTier.priceKobo / 100) : '');
  }, [cabinetId, categoryId, tiers]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!open) return;
    setBusy(true);
    setMessage('');
    try {
      const pricing = open === 'pricing';
      const latNum = latitude.trim() ? Number(latitude) : null;
      const lngNum = longitude.trim() ? Number(longitude) : null;
      const payload = pricing
        ? {
            cabinetId,
            categoryId: Number(categoryId),
            lowPriceKobo: Math.round(Number(low) * 100),
            highPriceKobo: Math.round(Number(high) * 100),
          }
        : {
            deviceCode,
            name,
            address,
            hours,
            latitude: Number.isFinite(latNum) ? latNum : null,
            longitude: Number.isFinite(lngNum) ? lngNum : null,
          };

      const response = await fetch(`/api/fleet/${pricing ? 'pricing' : 'stations'}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw Error(result.error || 'Could not save record');
      setMessage(
        pricing
          ? 'Pricing tiers saved for 0–23% and 24–100%.'
          : 'Station registered! Use the Publish toggle in the table below when ready.',
      );
      if (!pricing) {
        setDeviceCode('');
        setName('');
        setAddress('');
        setLatitude('');
        setLongitude('');
      }
      setOpen(null);
      onSaved();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'Could not save record');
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
            setOpen(open === 'station' ? null : 'station');
            setMessage('');
          }}
        >
          + Add swap station
        </button>
        <button
          className="uiButton secondary"
          onClick={() => {
            setOpen(open === 'pricing' ? null : 'pricing');
            setMessage('');
          }}
        >
          Configure price tiers
        </button>
      </div>
      <p>
        Register new battery swap cabinets with coordinates, set SoC-based pricing tiers, and
        toggle station visibility for riders.
      </p>
      {message && (
        <p role="status" className="opsStatus">
          {message}
        </p>
      )}
      {open && (
        <form className="stationAdminForm" onSubmit={save}>
          {open === 'station' ? (
            <>
              <label>
                Yunku device code
                <input
                  required
                  minLength={3}
                  maxLength={100}
                  value={deviceCode}
                  onChange={(e) => setDeviceCode(e.target.value)}
                  placeholder="e.g. YK-ABJ-004"
                />
              </label>
              <label>
                Station name
                <input
                  required
                  minLength={3}
                  maxLength={120}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. DandoEv Care · Wuse II"
                />
              </label>
              <label>
                Address
                <input
                  required
                  minLength={5}
                  maxLength={300}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="12 Aminu Kano Crescent, Abuja"
                />
              </label>
              <label>
                Opening hours
                <input
                  maxLength={120}
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  placeholder="07:00 – 21:00"
                />
              </label>
              <label>
                Latitude
                <input
                  type="number"
                  step="any"
                  value={latitude}
                  onChange={(e) => setLatitude(e.target.value)}
                  placeholder="9.0765"
                />
              </label>
              <label>
                Longitude
                <input
                  type="number"
                  step="any"
                  value={longitude}
                  onChange={(e) => setLongitude(e.target.value)}
                  placeholder="7.3986"
                />
              </label>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: '#64736d' }}>Quick coords:</span>
                {ABUJA_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    className="uiButton secondary"
                    style={{ minHeight: 30, padding: '4px 10px', fontSize: 12 }}
                    onClick={() => {
                      setLatitude(p.lat);
                      setLongitude(p.lng);
                    }}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <label>
                Station
                <select
                  required
                  value={cabinetId}
                  onChange={(e) => setCabinetId(e.target.value)}
                >
                  <option value="">Select station</option>
                  {stations.map((station) => (
                    <option key={station.id} value={station.id}>
                      {station.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Battery category ID
                <input
                  required
                  inputMode="numeric"
                  type="number"
                  min="0"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                />
              </label>
              <label>
                0–23% price (₦)
                <input
                  required
                  inputMode="decimal"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={low}
                  onChange={(e) => setLow(e.target.value)}
                />
              </label>
              <label>
                24–100% price (₦)
                <input
                  required
                  inputMode="decimal"
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={high}
                  onChange={(e) => setHigh(e.target.value)}
                />
              </label>
            </>
          )}
          <button className="uiButton primary" type="submit" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button
            className="uiButton secondary"
            type="button"
            onClick={() => setOpen(null)}
          >
            Cancel
          </button>
        </form>
      )}
    </section>
  );
}

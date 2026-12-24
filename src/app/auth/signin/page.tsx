'use client';

import { useState, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { APP_NAME } from '@/lib/constants';
import { isStaffRole } from '@/lib/admin-access';
import { ShieldCheck, Eye, EyeOff, ArrowRight, AlertCircle, Zap } from 'lucide-react';

function isSafeAdminRedirect(path: string | null): path is string {
  return (
    !!path &&
    (path.startsWith('/admin') || path.startsWith('/ride-admin') || path.startsWith('/fleet')) &&
    !path.startsWith('//')
  );
}

function SignInPageContent() {
  const searchParams = useSearchParams();
  const rawRedirect = searchParams.get('redirect');

  const [form, setForm] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          email: form.email.trim(),
          password: form.password,
        }),
      });

      const data = await res.json().catch(() => null);
      if (res.ok && data?.success) {
        const role = data.user?.role as string | undefined;
        if (!isStaffRole(role)) {
          await fetch('/api/auth/signout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
          setError('Access restricted. Only authorized DandoEv admin and staff accounts can sign in to this portal.');
          setLoading(false);
          return;
        }
        const target = isSafeAdminRedirect(rawRedirect) ? rawRedirect : '/admin';
        // Full navigation ensures HttpOnly session cookies are sent immediately to proxy & server layouts.
        window.location.assign(target);
        return;
      }

      setError(data?.error || 'Invalid email or password.');
    } catch {
      setError('Network error. Please check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 55%, #111827 100%)',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Top Bar */}
      <div
        style={{
          padding: '1.25rem 1.75rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.625rem' }}>
          <img
            src="/logo.png"
            alt={APP_NAME}
            style={{ height: '36px', width: 'auto', borderRadius: '8px', background: '#fff', padding: '2px' }}
          />
          <span
            style={{
              fontWeight: 800,
              fontSize: '1.05rem',
              letterSpacing: '0.06em',
              color: '#ffffff',
            }}
          >
            {APP_NAME.toUpperCase()} ADMIN
          </span>
        </div>

        <Link
          href="/ride-admin"
          style={{
            fontSize: '0.8rem',
            fontWeight: 600,
            color: '#c7d2fe',
            textDecoration: 'none',
            padding: '0.45rem 0.85rem',
            borderRadius: '999px',
            border: '1px solid rgba(199, 210, 254, 0.28)',
            background: 'rgba(255,255,255,0.06)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}
        >
          <Zap size={14} /> Fleet Ops Preview
        </Link>
      </div>

      {/* Centered Card */}
      <div
        style={{
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem 1rem 3rem',
        }}
      >
        <div className="animate-fade-in-up" style={{ maxWidth: '420px', width: '100%' }}>
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <div
              style={{
                width: '56px',
                height: '56px',
                borderRadius: '16px',
                margin: '0 auto 1rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                background: 'rgba(99,102,241,0.22)',
                color: '#a5b4fc',
                border: '1px solid rgba(165,180,252,0.28)',
              }}
            >
              <ShieldCheck size={28} />
            </div>
            <h1
              style={{
                fontSize: '1.85rem',
                fontWeight: 800,
                marginBottom: '0.4rem',
                color: '#ffffff',
              }}
            >
              Admin Sign-In
            </h1>
            <p style={{ fontSize: '0.92rem', color: '#94a3b8' }}>
              DandoEv Operations, Fleet, Stations, Batteries &amp; Riders
            </p>
          </div>

          <div
            className="card card-elevated"
            style={{
              padding: '2rem',
              borderRadius: '1.25rem',
              background: '#ffffff',
              border: '1px solid rgba(148,163,184,0.2)',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
            }}
          >
            {error && (
              <div
                role="alert"
                style={{
                  display: 'flex',
                  alignItems: 'flex-start',
                  gap: '0.5rem',
                  padding: '0.75rem 0.9rem',
                  background: '#FEE2E2',
                  color: '#991B1B',
                  border: '1px solid #FECACA',
                  borderRadius: '0.75rem',
                  fontSize: '0.85rem',
                  lineHeight: 1.45,
                  marginBottom: '1.1rem',
                }}
              >
                <AlertCircle size={17} style={{ flexShrink: 0, marginTop: '2px' }} />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <div className="form-group">
                <label className="form-label" htmlFor="signin-email">
                  Staff Email Address
                </label>
                <input
                  id="signin-email"
                  className="form-input"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="admin@dandoev.com"
                  value={form.email}
                  onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>

              <div className="form-group">
                <label className="form-label" htmlFor="signin-password">
                  Password
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    id="signin-password"
                    className="form-input"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    placeholder="Enter your password"
                    value={form.password}
                    onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
                    style={{ paddingRight: '2.75rem' }}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                    style={{
                      position: 'absolute',
                      right: '0.85rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      color: 'var(--gray-500)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      display: 'flex',
                    }}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary btn-full btn-lg"
                style={{
                  marginTop: '0.35rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  background: '#2E3192',
                }}
                disabled={loading}
              >
                {loading ? 'Signing In…' : 'Sign in to Admin Dashboard'}
                {!loading && <ArrowRight size={17} />}
              </button>
            </form>

            <div
              style={{
                marginTop: '1.25rem',
                paddingTop: '1rem',
                borderTop: '1px solid var(--gray-100)',
                fontSize: '0.78rem',
                color: 'var(--gray-500)',
                textAlign: 'center',
                lineHeight: 1.5,
              }}
            >
              Authorized staff only: Super admin · Finance · Compliance · Logistics
            </div>
          </div>

          <div
            className="text-center"
            style={{
              marginTop: '1.75rem',
              display: 'flex',
              justifyContent: 'center',
              gap: '1rem',
              fontSize: 'var(--text-xs)',
              color: '#94a3b8',
            }}
          >
            <Link href="/terms" style={{ color: 'inherit' }}>
              Terms
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function SignInPage() {
  return (
    <Suspense fallback={null}>
      <SignInPageContent />
    </Suspense>
  );
}

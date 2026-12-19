import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { getErrorMessage } from '../api/client.js';
import { ErrorBanner } from '../components/Feedback.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { AuthShell } from '../components/AuthShell.jsx';

// Seeded demo account (see server/src/scripts/seedData.js). Set VITE_SHOW_DEMO_LOGIN=false to hide the button.
export const DEMO_CREDENTIALS = { email: 'demo@opspulse.dev', password: 'Password123!' };
const SHOW_DEMO_LOGIN = import.meta.env.VITE_SHOW_DEMO_LOGIN !== 'false';

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (user) return <Navigate to="/" replace />;

  const handleChange = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  async function signIn(credentials) {
    setSubmitting(true);
    setError('');
    try {
      await login(credentials);
      navigate(location.state?.from || '/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
      setSubmitting(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    if (!form.email.trim() || !form.password) {
      setError('Enter your email and password');
      return;
    }
    signIn({ email: form.email.trim(), password: form.password });
  }

  // One click for evaluators: fill the form visibly, then log in.
  function handleDemoLogin() {
    setForm(DEMO_CREDENTIALS);
    signIn(DEMO_CREDENTIALS);
  }

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Log in to see what needs your attention."
      footer={
        <>
          New here? <Link to="/register">Create an account</Link>
        </>
      }
    >
      <form className="form" onSubmit={handleSubmit} noValidate>
        <ErrorBanner message={error} />
        <div className="field">
          <label htmlFor="email">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" value={form.email} onChange={handleChange} autoFocus />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            value={form.password}
            onChange={handleChange}
          />
        </div>
        <button type="submit" className="btn btn--primary btn--block" disabled={submitting}>
          {submitting ? 'Logging in…' : 'Log in'}
        </button>
        {SHOW_DEMO_LOGIN && (
          <button type="button" className="btn btn--secondary btn--block" onClick={handleDemoLogin} disabled={submitting}>
            Use Demo Account
          </button>
        )}
      </form>
      {SHOW_DEMO_LOGIN && (
        <p className="demo-hint">
          Signs in as <code>{DEMO_CREDENTIALS.email}</code> / <code>{DEMO_CREDENTIALS.password}</code> with seeded demo data.
        </p>
      )}
    </AuthShell>
  );
}

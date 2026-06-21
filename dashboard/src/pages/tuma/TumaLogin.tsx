import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { tenantAuthApi, setJwtToken } from '../../services/tuma-api';

type Mode = 'login' | 'register';

export function TumaLogin() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password.trim()) {
      setError('Email and password are required');
      return;
    }
    if (mode === 'register' && !name.trim()) {
      setError('Name is required');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      let result: { access_token: string };
      if (mode === 'login') {
        result = await tenantAuthApi.login({ email, password });
      } else {
        result = await tenantAuthApi.register({
          email,
          password,
          name,
          ...(company.trim() ? { company } : {}),
        });
      }
      setJwtToken(result.access_token);
      navigate('/tuma');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="tuma-login-container">
      <div className="tuma-login-card">
        <div className="tuma-login-logo">
          <h1>Tuma</h1>
          <p>WhatsApp API Platform</p>
        </div>

        <div className="tuma-login-toggle">
          <button
            type="button"
            className={mode === 'login' ? 'active' : ''}
            onClick={() => { setMode('login'); setError(''); }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={mode === 'register' ? 'active' : ''}
            onClick={() => { setMode('register'); setError(''); }}
          >
            Register
          </button>
        </div>

        <form onSubmit={handleSubmit} className="tuma-form">
          {mode === 'register' && (
            <>
              <div className="tuma-form-group">
                <label htmlFor="tuma-name">Name</label>
                <input
                  id="tuma-name"
                  type="text"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Your name"
                />
              </div>
              <div className="tuma-form-group">
                <label htmlFor="tuma-company">Company (optional)</label>
                <input
                  id="tuma-company"
                  type="text"
                  value={company}
                  onChange={e => setCompany(e.target.value)}
                  placeholder="Company name"
                />
              </div>
            </>
          )}

          <div className="tuma-form-group">
            <label htmlFor="tuma-email">Email</label>
            <input
              id="tuma-email"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="tuma-form-group">
            <label htmlFor="tuma-password">Password</label>
            <input
              id="tuma-password"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder="Enter password"
            />
          </div>

          {error && <p className="tuma-error-msg">{error}</p>}

          <button type="submit" className="tuma-btn-primary" disabled={isLoading}>
            {isLoading
              ? 'Please wait...'
              : mode === 'login'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
}

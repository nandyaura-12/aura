import React, { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock } from 'lucide-react';
import {
  completeAdminLogin,
  getAdminEmail,
  isAdminLoggedIn,
  showAdminLoginHint,
} from '../data/adminAuth';
import { adminLoginApi } from '../services/api';
import { stripPasswordSpaces } from '../lib/passwordValidation';
import loginHero from '../assets/auth/login-hero.jpg';
import '../styles/pages/UserAuth.css';
import '../styles/pages/AdminLogin.css';

const AdminLogin = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const adminEmail = getAdminEmail();

  if (isAdminLoggedIn()) return <Navigate to="/admin" replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const res = await adminLoginApi(email, password);
      const token = res.data?.token;
      if (!token) {
        setError('Login failed. Please try again.');
        return;
      }
      completeAdminLogin(token, res.data?.email || email);
      navigate(location.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err?.response?.data?.message || 'Invalid email or password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="admin-login">
      <div className="auth-shell">
        <aside className="auth-hero">
          <img src={loginHero} alt="Nandys Aura jewellery" className="auth-hero__img" />
          <div className="auth-hero__overlay">
            <p className="auth-hero__brand">NANDYS AURA</p>
            <h2 className="auth-hero__tagline">
              The studio,
              <br />
              behind the store.
            </h2>
            <p className="auth-hero__trust">
              ORDERS <span>|</span> INVENTORY <span>|</span> COLLECTIONS
            </p>
          </div>
        </aside>

        <section className="auth-panel">
          <div className="auth-panel__intro">
            <p className="auth-eyebrow">ADMIN</p>
            <h1>Sign in</h1>
            <p className="auth-sub">Access the Nandys Aura admin panel.</p>
          </div>

          <form className="auth-form" onSubmit={handleSubmit}>
            <label className="auth-field">
              <span>Email address</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={adminEmail}
                autoComplete="username"
                required
              />
            </label>

            <label className="auth-field">
              <span>Password</span>
              <span className="auth-password">
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(stripPasswordSpaces(e.target.value))}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  className="admin-login__eye"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={16} strokeWidth={1.75} /> : <Eye size={16} strokeWidth={1.75} />}
                </button>
              </span>
            </label>

            {error && <p className="admin-login__error">{error}</p>}

            <button type="submit" className="auth-submit" disabled={submitting}>
              {submitting ? 'SIGNING IN…' : 'SIGN IN'}
            </button>
          </form>

          {showAdminLoginHint() && (
            <p className="admin-login__hint">
              Dev only: configure backend <code>ADMIN_EMAIL</code> / <code>ADMIN_PASSWORD</code>.
              {adminEmail ? (
                <>
                  <br />
                  Email placeholder: <strong>{adminEmail}</strong>
                </>
              ) : null}
              <br />
              Never embed production passwords in the frontend bundle.
            </p>
          )}

          <div className="auth-footer">
            <span className="auth-footer__secure">
              <Lock size={12} strokeWidth={2} /> Admin access only
            </span>
            <Link to="/">Back to store</Link>
          </div>
        </section>
      </div>
    </div>
  );
};

export default AdminLogin;

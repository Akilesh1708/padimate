import React, { useState } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { authAPI } from '../services/api';

function ForgotPassword() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(searchParams.get('token') || '');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState(searchParams.get('token') ? 'verify' : 'request'); // request | verify
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [devToken, setDevToken] = useState('');
  const [devOtp, setDevOtp] = useState('');
  const [done, setDone] = useState(false);

  const inputStyle = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 };
  const iconStyle = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' };

  const handleRequest = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setMessage('');
    try {
      const res = await authAPI.forgotPassword({ email });
      setMessage(res.data.message || 'If an account exists for this email, a password reset OTP has been sent.');
      if (res.data.dev_otp) {
        setDevOtp(res.data.dev_otp);
        setOtp(res.data.dev_otp);
      }
      if (res.data.dev_reset_token) {
        setDevToken(res.data.dev_reset_token);
      }
      setStep('verify');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not send the OTP. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    const otpClean = otp.replace(/\D/g, '');
    const useOtp = step !== 'token' && otpClean.length === 6 && email.trim();
    if (!useOtp && !token.trim()) { setError('Please enter the OTP from your email.'); return; }
    if (password.length < 8) { setError('Password must be at least 8 characters'); return; }
    if (password !== confirmPassword) { setError('Passwords do not match'); return; }
    setLoading(true);
    try {
      const payload = useOtp
        ? { email: email.trim(), otp: otpClean, password }
        : { token: token.trim(), password };
      const res = await authAPI.resetPassword(payload);
      setMessage(res.data.message || 'Password reset successful. Please sign in.');
      setDone(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.response?.data?.error || 'Could not reset your password. The code may have expired.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex position-relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)' }}>
      <div className="container-fluid position-relative" style={{ zIndex: 1 }}>
        <div className="row min-vh-100 align-items-center justify-content-center">
          <div className="col-lg-4 d-flex align-items-center justify-content-center p-4">
            <div className="p-4 p-xl-5" style={{ width: 420, maxWidth: '100%', background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(20px)', borderRadius: 24, border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 25px 60px rgba(0,0,0,0.3)' }}>
              <div className="text-center mb-4">
                <img src="/assets/padimate-logo.png" alt="PadiMate Logo" style={{ width: 56, height: 'auto', borderRadius: 14, objectFit: 'contain', margin: '0 auto 14px', display: 'block', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }} />
                <h4 className="fw-bold text-white mb-1" style={{ fontSize: 22 }}>Forgot Password?</h4>
                <p className="text-white-50 mb-0" style={{ fontSize: 14 }}>
                  {step === 'request'
                    ? 'Enter your registered email and we will send you an OTP code.'
                    : 'Enter the 6-digit OTP from your email, then set a new password.'}
                </p>
              </div>

              {message && (
                <div className="alert d-flex align-items-center gap-2 mb-4" style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 12, color: '#86efac', padding: '12px 16px', fontSize: 13 }}>
                  <i className="bi bi-check-circle"></i><span>{message}</span>
                </div>
              )}
              {error && (
                <div className="alert d-flex align-items-center gap-2 mb-4" style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, color: '#fca5a5', padding: '12px 16px', fontSize: 13 }}>
                  <i className="bi bi-exclamation-circle"></i><span>{error}</span>
                </div>
              )}
              {(devOtp || devToken) && !done && (
                <div className="alert mb-4" style={{ background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.35)', borderRadius: 12, color: '#fcd34d', padding: '12px 16px', fontSize: 12.5 }}>
                  <div className="fw-semibold mb-1"><i className="bi bi-hdd-network me-1"></i>Dev mode (no email delivered) — your OTP:</div>
                  {devOtp && <code style={{ color: '#fde68a', fontSize: 16, fontWeight: 700 }}>{devOtp}</code>}
                  {devToken && <div style={{ marginTop: 4, fontSize: 11.5 }}>Reset link token: <code style={{ wordBreak: 'break-all', color: '#fde68a' }}>{devToken}</code></div>}
                </div>
              )}

              {step === 'request' && (
                <form onSubmit={handleRequest}>
                  <div className="mb-3">
                    <label className="form-label text-white-50 small fw-medium mb-1">Registered Email Address</label>
                    <div className="input-group">
                      <span className="input-group-text" style={iconStyle}><i className="bi bi-envelope"></i></span>
                      <input type="email" className="form-control" value={email} onChange={(e) => setEmail(e.target.value)} required placeholder="Enter your registered email" style={inputStyle} />
                    </div>
                  </div>
                  <button type="submit" className="btn w-100 py-2 fw-bold" disabled={loading}
                    style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, color: '#fff', fontSize: 15, padding: '12px', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
                    {loading ? <span className="spinner-border spinner-border-sm me-2"></span> : null}
                    {loading ? 'Sending OTP...' : 'Send OTP'}
                  </button>
                  <button type="button" className="btn btn-link w-100 mt-2" style={{ color: '#A78BFA', fontSize: 13, textDecoration: 'none' }}
                    onClick={() => setStep('token')}>
                    Have a reset link token instead?
                  </button>
                </form>
              )}

              {step === 'verify' && (
                <div className="text-center mb-3" style={{ fontSize: 13, color: '#86efac' }}>
                  <i className="bi bi-envelope-check me-1"></i>OTP sent to <strong>{email}</strong> — check your inbox (valid 10 minutes)
                </div>
              )}

              {(step === 'verify' || step === 'token') && (
              <form onSubmit={handleReset}>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">OTP (from your email)</label>
                  <div className="input-group">
                    <span className="input-group-text" style={iconStyle}><i className="bi bi-key"></i></span>
                    <input type="text" inputMode="numeric" maxLength={6} className="form-control" value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="Enter 6-digit OTP" style={{ ...inputStyle, letterSpacing: 4, fontWeight: 700 }} />
                  </div>
                </div>
                {step === 'token' && (
                  <div className="mb-3">
                    <label className="form-label text-white-50 small fw-medium mb-1">Reset Token (from your email link)</label>
                    <div className="input-group">
                      <span className="input-group-text" style={iconStyle}><i className="bi bi-link-45deg"></i></span>
                      <input type="text" className="form-control" value={token} onChange={(e) => setToken(e.target.value)} placeholder="Paste the reset token" style={inputStyle} />
                    </div>
                  </div>
                )}
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">New Password</label>
                  <div className="input-group">
                    <span className="input-group-text" style={iconStyle}><i className="bi bi-lock"></i></span>
                    <input type="password" className="form-control" value={password} onChange={(e) => setPassword(e.target.value)} required placeholder="Min 8 characters" style={inputStyle} />
                  </div>
                </div>
                <div className="mb-4">
                  <label className="form-label text-white-50 small fw-medium mb-1">Confirm New Password</label>
                  <div className="input-group">
                    <span className="input-group-text" style={iconStyle}><i className="bi bi-lock-fill"></i></span>
                    <input type="password" className="form-control" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required placeholder="Confirm your new password" style={inputStyle} />
                  </div>
                </div>
                <button type="submit" className="btn w-100 py-2 fw-bold" disabled={loading || done}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, color: '#fff', fontSize: 15, padding: '12px', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
                  {loading ? <span className="spinner-border spinner-border-sm me-2"></span> : null}
                  {done ? 'Password Reset' : 'Reset Password'}
                </button>
                {step === 'verify' && (
                  <button type="button" className="btn btn-link w-100 mt-2" style={{ color: '#A78BFA', fontSize: 13, textDecoration: 'none' }}
                    disabled={loading} onClick={() => email && handleRequest({ preventDefault: () => {} })}>
                    Didn’t get it? Resend OTP
                  </button>
                )}
              </form>
              )}

              <div className="text-center mt-4">
                <Link to="/login" style={{ color: '#A78BFA', textDecoration: 'none', fontSize: 14 }}>
                  <i className="bi bi-arrow-left me-1"></i>Back to Login
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default ForgotPassword;

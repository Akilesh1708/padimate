import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import { authAPI } from '../services/api';
import { setAuth } from '../services/auth';

function ParticleBg() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let anim;
    const particles = [];
    const w = () => canvas.width = window.innerWidth;
    const h = () => canvas.height = window.innerHeight;
    w(); h();
    for (let i = 0; i < 80; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.8,
        vy: (Math.random() - 0.5) * 0.8,
        r: Math.random() * 2.5 + 1,
        a: Math.random() * 0.5 + 0.2,
      });
    }
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of particles) {
        p.x += p.vx; p.y += p.vy;
        if (p.x < 0 || p.x > canvas.width) p.vx *= -1;
        if (p.y < 0 || p.y > canvas.height) p.vy *= -1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${p.a})`;
        ctx.fill();
      }
      for (let i = 0; i < particles.length; i++) {
        for (let j = i + 1; j < particles.length; j++) {
          const dx = particles[i].x - particles[j].x;
          const dy = particles[i].y - particles[j].y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < 160) {
            ctx.beginPath();
            ctx.moveTo(particles[i].x, particles[i].y);
            ctx.lineTo(particles[j].x, particles[j].y);
            ctx.strokeStyle = `rgba(255,255,255,${0.12 * (1 - dist / 160)})`;
            ctx.lineWidth = 0.6;
            ctx.stroke();
          }
        }
      }
      anim = requestAnimationFrame(draw);
    };
    draw();
    const rs = () => { w(); h(); };
    window.addEventListener('resize', rs);
    return () => { cancelAnimationFrame(anim); window.removeEventListener('resize', rs); };
  }, []);
  return <canvas ref={canvasRef} style={{ position: 'fixed', top: 0, left: 0, zIndex: 0 }} />;
}

function Login() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await authAPI.login({ ...form, remember_me: rememberMe });
      setAuth(res.data.token, { ...res.data.student, role: 'student' }, rememberMe);
      // Return to the page the user originally wanted (e.g. /codearena),
      // falling back to the dashboard. Only internal paths are honored.
      let redirect = searchParams.get('redirect');
      if (!redirect) {
        try { redirect = sessionStorage.getItem('redirect_after_login'); } catch (e) { redirect = null; }
      }
      try { sessionStorage.removeItem('redirect_after_login'); } catch (e) { /* ignore */ }
      if (redirect && redirect.startsWith('/') && !redirect.startsWith('//') && redirect !== '/login') {
        navigate(redirect);
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      // No response at all usually means the backend server is not
      // running/reachable - say so instead of blaming the credentials.
      setError(err.response?.data?.error
        || 'Cannot connect to the server. Please make sure PADIMATE backend is running, then try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-vh-100 d-flex position-relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)' }}>
      <ParticleBg />
      <div className="container-fluid position-relative" style={{ zIndex: 1 }}>
        <div className="row min-vh-100 align-items-center justify-content-center">
          <div className="col-lg-4 d-flex align-items-center justify-content-center p-4" style={{ animation: 'scaleIn 0.6s ease-out' }}>
            <div className="p-4 p-xl-5" style={{ width: 420, maxWidth: '100%', background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(20px)', borderRadius: 24, border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 25px 60px rgba(0,0,0,0.3)' }}>
              <div className="text-center mb-4">
                <img src="/assets/padimate-logo.png" alt="PadiMate Logo" style={{ width: 56, height: 'auto', borderRadius: 14, objectFit: 'contain', margin: '0 auto 14px', display: 'block', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }} />
                <h4 className="fw-bold text-white mb-1" style={{ fontSize: 22 }}>Welcome Back</h4>
                <p className="text-white-50 mb-0" style={{ fontSize: 14 }}>Sign in to continue your learning journey</p>
              </div>

              {error && (
                <div className="alert d-flex align-items-center gap-2 mb-4" style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, color: '#fca5a5', padding: '12px 16px', fontSize: 13 }}>
                  <i className="bi bi-exclamation-circle"></i>
                  <span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">Email Address</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-envelope"></i>
                    </span>
                    <input type="email" name="email" className="form-control" value={form.email} onChange={handleChange} required placeholder="Enter your email"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">Password</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-lock"></i>
                    </span>
                    <input type={showPwd ? 'text' : 'password'} name="password" className="form-control" value={form.password} onChange={handleChange} required placeholder="Enter your password"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                    <button type="button" onClick={() => setShowPwd(!showPwd)} className="btn" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#A78BFA', padding: '12px 16px' }}>
                      <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                    </button>
                  </div>
                </div>
                <div className="d-flex justify-content-between align-items-center mb-4">
                  <div className="form-check">
                    <input type="checkbox" className="form-check-input" id="rememberMe" checked={rememberMe} onChange={() => setRememberMe(!rememberMe)}
                      style={{ cursor: 'pointer' }} />
                    <label className="form-check-label text-white-50" htmlFor="rememberMe" style={{ fontSize: 13, cursor: 'pointer' }}>Remember me</label>
                  </div>
                  <Link to="/forgot-password" className="text-decoration-none" style={{ color: '#A78BFA', fontSize: 13 }}>Forgot Password?</Link>
                </div>
                <button type="submit" className="btn w-100 py-2 fw-bold" disabled={loading}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, color: '#fff', fontSize: 15, padding: '12px', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
                  {loading ? (
                    <span className="d-flex align-items-center justify-content-center gap-2">
                      <span className="spinner-border spinner-border-sm"></span> Signing in...
                    </span>
                  ) : 'Sign In'}
                </button>
              </form>

              <div className="text-center mt-4">
                <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 14 }}>New to Padimate? </span>
                <Link to="/register" style={{ color: '#A78BFA', textDecoration: 'none', fontSize: 14 }}>
                  <strong>Create New Account</strong>
                </Link>
              </div>
              <div className="text-center mt-2">
                <Link to="/college-admin/login" style={{ color: 'rgba(255,255,255,0.45)', textDecoration: 'none', fontSize: 13 }}>
                  <i className="bi bi-bank me-1"></i>College Admin Login
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Login;

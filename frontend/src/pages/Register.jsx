import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authAPI, collegeAPI } from '../services/api';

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

function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', register_number: '', college_id: '', department: '', year: '', section: '', password: '', confirmPassword: '' });
  const [colleges, setColleges] = useState([]);

  useEffect(() => {
    collegeAPI.publicColleges()
      .then((res) => setColleges(res.data.colleges || []))
      .catch(() => setColleges([]));
  }, []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [showPwd, setShowPwd] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const handleChange = (e) => {
    if (e.target.name === 'college_id') {
      // Department choices belong to the selected college - reset on change.
      setForm({ ...form, college_id: e.target.value, department: '' });
    } else {
      setForm({ ...form, [e.target.name]: e.target.value });
    }
  };

  const selectedCollege = colleges.find((c) => String(c.id) === String(form.college_id));
  const departmentOptions = selectedCollege?.departments?.length ? selectedCollege.departments : [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }
    if (form.password.length < 8) {
      setError('Password must be at least 8 characters');
      setLoading(false);
      return;
    }
    if (!form.first_name.trim() || !form.last_name.trim()) {
      setError('Please enter your first name and last name');
      setLoading(false);
      return;
    }
    if (!form.college_id) {
      setError('Please select your college');
      setLoading(false);
      return;
    }
    if (!form.department) {
      setError('Please select your department');
      setLoading(false);
      return;
    }
    try {
      await authAPI.register({
        first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email,
        password: form.password,
        college_id: Number(form.college_id),
        department: form.department.trim(),
        register_number: form.register_number.trim() || undefined,
        year: form.year.trim() || undefined,
        section: form.section.trim() || undefined,
      });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 2500);
    } catch (err) {
      setError(err.response?.data?.error || 'Registration failed');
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
                <h4 className="fw-bold text-white mb-1" style={{ fontSize: 22 }}>Create Account</h4>
                <p className="text-white-50 mb-0" style={{ fontSize: 14 }}>Start your learning journey</p>
              </div>

              {success && (
                <div className="alert d-flex align-items-center gap-2 mb-4" style={{ background: 'rgba(34,197,94,0.15)', border: '1px solid rgba(34,197,94,0.3)', borderRadius: 12, color: '#86efac', padding: '12px 16px', fontSize: 13 }}>
                  <i className="bi bi-check-circle"></i>
                  <span>Registration Successful! Redirecting to login...</span>
                </div>
              )}

              {error && (
                <div className="alert d-flex align-items-center gap-2 mb-4" style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, color: '#fca5a5', padding: '12px 16px', fontSize: 13 }}>
                  <i className="bi bi-exclamation-circle"></i>
                  <span>
                    {error}
                    {error.toLowerCase().includes('already registered') && (
                      <> — please <Link to="/login" style={{ color: '#fda4af', fontWeight: 700 }}>Sign In</Link> instead, or <Link to="/forgot-password" style={{ color: '#fda4af', fontWeight: 700 }}>reset your password</Link> if you forgot it.</>
                    )}
                  </span>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">First Name</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-person"></i>
                    </span>
                    <input type="text" name="first_name" className="form-control" value={form.first_name} onChange={handleChange} required placeholder="Enter your first name"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">Last Name</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-person"></i>
                    </span>
                    <input type="text" name="last_name" className="form-control" value={form.last_name} onChange={handleChange} required placeholder="Enter your last name"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                  </div>
                </div>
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
                  <label className="form-label text-white-50 small fw-medium mb-1">Register Number <span style={{ color: 'rgba(255,255,255,0.45)' }}>(optional)</span></label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-card-text"></i>
                    </span>
                    <input type="text" name="register_number" className="form-control" value={form.register_number} onChange={handleChange} placeholder="e.g. REG001"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">College Name</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-bank"></i>
                    </span>
                    <select name="college_id" className="form-select" value={form.college_id} onChange={handleChange}
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }}>
                      <option value="" style={{ color: '#111827' }}>Select Your College</option>
                      {colleges.map((c) => <option key={c.id} value={c.id} style={{ color: '#111827' }}>{c.name}</option>)}
                    </select>
                  </div>
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-12 col-sm-4">
                    <label className="form-label text-white-50 small fw-medium mb-1">Department</label>
                    <select name="department" className="form-select" value={form.department} onChange={handleChange} disabled={!form.college_id}
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#fff', padding: '12px 16px', fontSize: 14 }}>
                      <option value="" style={{ color: '#111827' }}>{form.college_id ? 'Select Your Department' : 'Select Your College'}</option>
                      {departmentOptions.map((d) => <option key={d} value={d} style={{ color: '#111827' }}>{d}</option>)}
                    </select>
                    {!form.college_id && <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 4 }}>Select your college above first</div>}
                  </div>
                  <div className="col-6 col-sm-4">
                    <label className="form-label text-white-50 small fw-medium mb-1">Year</label>
                    <input type="text" name="year" className="form-control" value={form.year} onChange={handleChange} placeholder="e.g. 3"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                  </div>
                  <div className="col-6 col-sm-4">
                    <label className="form-label text-white-50 small fw-medium mb-1">Section</label>
                    <input type="text" name="section" className="form-control" value={form.section} onChange={handleChange} placeholder="e.g. A"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">Password</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-lock"></i>
                    </span>
                    <input type={showPwd ? 'text' : 'password'} name="password" className="form-control" value={form.password} onChange={handleChange} required placeholder="Min 8 characters"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                    <button type="button" onClick={() => setShowPwd(!showPwd)} className="btn" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#A78BFA', padding: '12px 16px' }}>
                      <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                    </button>
                  </div>
                </div>
                <div className="mb-4">
                  <label className="form-label text-white-50 small fw-medium mb-1">Confirm Password</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-lock-fill"></i>
                    </span>
                    <input type={showConfirm ? 'text' : 'password'} name="confirmPassword" className="form-control" value={form.confirmPassword} onChange={handleChange} required placeholder="Confirm your password"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                    <button type="button" onClick={() => setShowConfirm(!showConfirm)} className="btn" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#A78BFA', padding: '12px 16px' }}>
                      <i className={`bi ${showConfirm ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn w-100 py-2 fw-bold" disabled={loading || success}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, color: '#fff', fontSize: 15, padding: '12px', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
                  {loading ? (
                    <span className="d-flex align-items-center justify-content-center gap-2">
                      <span className="spinner-border spinner-border-sm"></span> Creating Account...
                    </span>
                  ) : 'Create Account'}
                </button>
              </form>

              <div className="text-center mt-4">
                <Link to="/login" style={{ color: '#A78BFA', textDecoration: 'none', fontSize: 14 }} className="hover-link">
                  Already have an account? <strong>Sign In</strong>
                </Link>
              </div>
              <div className="text-center mt-2">
                <Link to="/admin/login" style={{ color: 'rgba(255,255,255,0.4)', textDecoration: 'none', fontSize: 13 }}>
                  <i className="bi bi-shield-lock me-1"></i>Admin Login
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default Register;
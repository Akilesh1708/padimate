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
  const [form, setForm] = useState({ first_name: '', last_name: '', email: '', register_number: '', college_id: '', college_name: '', department: '', department_id: '', year: '', section: '', password: '', confirmPassword: '' });
  const [colleges, setColleges] = useState([]);
  const [collegeQuery, setCollegeQuery] = useState('');
  const [collegeOpen, setCollegeOpen] = useState(false);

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
    if (e.target.name === 'register_number') {
      // Roll numbers are uppercase letters/digits only.
      const v = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 50);
      setForm({ ...form, register_number: v });
    } else {
      setForm({ ...form, [e.target.name]: e.target.value });
    }
  };

  const selectedCollege = colleges.find((c) => String(c.id) === String(form.college_id));
  const departmentOptions = selectedCollege?.departments?.length ? selectedCollege.departments : [];

  // Searchable college selection: case-insensitive partial match on the
  // typed query. Nothing is auto-selected - the student must click a result.
  const collegeQueryNorm = collegeQuery.trim().toLowerCase();
  const collegeMatches = !collegeQueryNorm || form.college_id
    ? []
    : colleges.filter((c) => (c.name || '').toLowerCase().includes(collegeQueryNorm));
  const showCollegeResults = collegeOpen && !form.college_id && collegeQueryNorm.length > 0;

  const pickCollege = (c) => {
    // Selecting/changing college resets the department (it belongs to the college).
    setForm((prev) => ({ ...prev, college_id: c.id, college_name: c.name, department: '', department_id: '' }));
    setCollegeQuery(c.name);
    setCollegeOpen(false);
  };

  const handleCollegeSearchChange = (e) => {
    const v = e.target.value;
    setCollegeQuery(v);
    setCollegeOpen(true);
    if (form.college_id) {
      // Editing the search text after a pick clears the selection.
      setForm((prev) => ({ ...prev, college_id: '', college_name: '', department: '', department_id: '' }));
    }
  };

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
      setError('Please search and select your college');
      setLoading(false);
      return;
    }
    if (!form.department) {
      setError('Please select your department');
      setLoading(false);
      return;
    }
    if (!form.year) {
      setError('Please select your year');
      setLoading(false);
      return;
    }
    if (!form.section) {
      setError('Please select your section');
      setLoading(false);
      return;
    }
    if (!form.register_number.trim()) {
      setError('Please enter your roll number / register number');
      setLoading(false);
      return;
    }
    if (!/^[A-Z0-9]+$/.test(form.register_number.trim()) || form.register_number.trim().length < 3) {
      setError('Roll number must be at least 3 characters using only uppercase letters and numbers');
      setLoading(false);
      return;
    }
    try {
      await authAPI.register({
        first_name: form.first_name.trim(), last_name: form.last_name.trim(), email: form.email,
        password: form.password,
        college_id: Number(form.college_id),
        department: form.department.trim(),
        department_id: form.department_id ? Number(form.department_id) : undefined,
        register_number: form.register_number.trim().toUpperCase(),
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
                <div className="mb-3" style={{ position: 'relative' }}>
                  <label className="form-label text-white-50 small fw-medium mb-1">College Name</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-bank"></i>
                    </span>
                    <input type="text" name="college_search" className="form-control" autoComplete="off"
                      value={collegeQuery} onChange={handleCollegeSearchChange}
                      onFocus={() => setCollegeOpen(true)}
                      onBlur={() => setTimeout(() => setCollegeOpen(false), 180)}
                      placeholder="Search your college..."
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 }} />
                    {form.college_id && <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#A78BFA' }}><i className="bi bi-check-lg"></i></span>}
                  </div>
                  {showCollegeResults && (
                    <div style={{
                      position: 'absolute', top: 'calc(100% + 4px)', left: 0, right: 0, zIndex: 50,
                      background: '#252535', border: '1px solid #45475a', borderRadius: 10,
                      maxHeight: 220, overflowY: 'auto', boxShadow: '0 16px 40px rgba(0,0,0,.5)',
                    }}>
                      {collegeMatches.length === 0 ? (
                        <div className="p-3" style={{ color: '#c9d1e3', fontSize: 13 }}>No colleges found</div>
                      ) : collegeMatches.map((c) => (
                        <button key={c.id} type="button"
                          onMouseDown={(e) => { e.preventDefault(); pickCollege(c); }}
                          className="w-100 text-start"
                          style={{ background: 'transparent', color: '#e6edf3', border: 'none', padding: '10px 14px', fontSize: 14, cursor: 'pointer' }}>
                          <i className="bi bi-bank me-2" style={{ color: '#A78BFA' }}></i>{c.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">Roll Number / Register Number</label>
                  <div className="input-group">
                    <span className="input-group-text" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' }}>
                      <i className="bi bi-card-text"></i>
                    </span>
                    <input type="text" name="register_number" className="form-control" value={form.register_number} onChange={handleChange} placeholder="e.g. 24CB004"
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14, textTransform: 'uppercase' }} />
                  </div>
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-12 col-sm-4">
                    <label className="form-label text-white-50 small fw-medium mb-1">Department</label>
                    <select name="department" className="form-select" value={form.department} disabled={!form.college_id}
                      onChange={(e) => {
                        const idx = departmentOptions.indexOf(e.target.value);
                        setForm({ ...form, department: e.target.value, department_id: idx >= 0 ? String(idx + 1) : '' });
                      }}
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#fff', padding: '12px 16px', fontSize: 14 }}>
                      <option value="" style={{ color: '#111827' }}>{form.college_id ? 'Select Your Department' : 'Search your college...'}</option>
                      {departmentOptions.map((d) => <option key={d} value={d} style={{ color: '#111827' }}>{d}</option>)}
                    </select>
                    {!form.college_id && <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 4 }}>Search and select your college above first</div>}
                  </div>
                  <div className="col-6 col-sm-4">
                    <label className="form-label text-white-50 small fw-medium mb-1">Year</label>
                    <select name="year" className="form-select" value={form.year} onChange={handleChange} required
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#fff', padding: '12px 16px', fontSize: 14 }}>
                      <option value="" style={{ color: '#111827' }}>Select Your Year</option>
                      {['Year 1', 'Year 2', 'Year 3', 'Year 4'].map((y) => (
                        <option key={y} value={y} style={{ color: '#111827' }}>{y}</option>
                      ))}
                    </select>
                  </div>
                  <div className="col-6 col-sm-4">
                    <label className="form-label text-white-50 small fw-medium mb-1">Section</label>
                    <select name="section" className="form-select" value={form.section} onChange={handleChange} required
                      style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 12, color: '#fff', padding: '12px 16px', fontSize: 14 }}>
                      <option value="" style={{ color: '#111827' }}>Select Your Section</option>
                      {['A', 'B', 'C'].map((s) => (
                        <option key={s} value={s} style={{ color: '#111827' }}>Section {s}</option>
                      ))}
                    </select>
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
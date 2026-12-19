import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authAPI } from '../../services/api';
import { setAuth } from '../../services/auth';

// College Admin / Faculty / Super Admin login. Uses the same backend
// admin-login endpoint as the platform Admin Login; the returned role
// (superadmin | college_admin | faculty) drives the dashboard.
function CollegeAdminLogin() {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showPwd, setShowPwd] = useState(false);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await authAPI.adminLogin(form);
      const role = res.data.admin.role || 'superadmin';
      const tokenRole = role === 'superadmin' ? 'admin' : role;
      setAuth(res.data.token, { ...res.data.admin, role: tokenRole }, true);
      navigate('/college-admin');
    } catch (err) {
      setError(err.response?.data?.error || 'Cannot connect to the server. Please make sure PADIMATE backend is running, then try again.');
    } finally {
      setLoading(false);
    }
  };

  const inputStyle = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#fff', padding: '12px 16px', fontSize: 14 };
  const iconStyle = { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderRight: 'none', borderRadius: '12px 0 0 12px', color: '#A78BFA' };

  return (
    <div className="min-vh-100 d-flex position-relative overflow-hidden" style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)' }}>
      <div className="container-fluid position-relative" style={{ zIndex: 1 }}>
        <div className="row min-vh-100 align-items-center justify-content-center">
          <div className="col-lg-4 d-flex align-items-center justify-content-center p-4">
            <div className="p-4 p-xl-5" style={{ width: 420, maxWidth: '100%', background: 'rgba(255,255,255,0.05)', backdropFilter: 'blur(20px)', borderRadius: 24, border: '1px solid rgba(255,255,255,0.1)', boxShadow: '0 25px 60px rgba(0,0,0,0.3)' }}>
              <div className="text-center mb-4">
                <div style={{ width: 56, height: 56, borderRadius: 14, background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 14px', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
                  <i className="bi bi-bank text-white" style={{ fontSize: 26 }}></i>
                </div>
                <h4 className="fw-bold text-white mb-1" style={{ fontSize: 22 }}>College Admin Login</h4>
                <p className="text-white-50 mb-0" style={{ fontSize: 14 }}>College admins, faculty and super admin</p>
              </div>

              {error && (
                <div className="alert d-flex align-items-center gap-2 mb-4" style={{ background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', borderRadius: 12, color: '#fca5a5', padding: '12px 16px', fontSize: 13 }}>
                  <i className="bi bi-exclamation-circle"></i><span>{error}</span>
                </div>
              )}

              <form onSubmit={handleSubmit}>
                <div className="mb-3">
                  <label className="form-label text-white-50 small fw-medium mb-1">Email Address</label>
                  <div className="input-group">
                    <span className="input-group-text" style={iconStyle}><i className="bi bi-envelope"></i></span>
                    <input type="email" name="email" className="form-control" value={form.email} onChange={handleChange} required placeholder="Enter your college admin email" style={inputStyle} />
                  </div>
                </div>
                <div className="mb-4">
                  <label className="form-label text-white-50 small fw-medium mb-1">Password</label>
                  <div className="input-group">
                    <span className="input-group-text" style={iconStyle}><i className="bi bi-key"></i></span>
                    <input type={showPwd ? 'text' : 'password'} name="password" className="form-control" value={form.password} onChange={handleChange} required placeholder="Enter password" style={inputStyle} />
                    <button type="button" onClick={() => setShowPwd(!showPwd)} className="btn" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.12)', borderLeft: 'none', borderRadius: '0 12px 12px 0', color: '#A78BFA', padding: '12px 16px' }}>
                      <i className={`bi ${showPwd ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                    </button>
                  </div>
                </div>
                <button type="submit" className="btn w-100 py-2 fw-bold" disabled={loading}
                  style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none', borderRadius: 12, color: '#fff', fontSize: 15, padding: '12px', boxShadow: '0 8px 24px rgba(79,70,229,0.3)' }}>
                  {loading ? <span className="spinner-border spinner-border-sm me-2"></span> : null}
                  {loading ? 'Signing in...' : 'Sign In to College Admin'}
                </button>
              </form>

              <div className="text-center mt-4">
                <Link to="/login" style={{ color: '#A78BFA', textDecoration: 'none', fontSize: 14 }}>
                  <strong>Back to Student Login</strong>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default CollegeAdminLogin;

import React, { useState, useEffect } from 'react';
import { Navigate } from 'react-router-dom';
import { collegeAPI } from '../../services/api';
import { getUser, logout } from '../../services/auth';

// College Admin Dashboard shell.
// NOTE: Assessment/question management modules were removed from this
// dashboard UI per requirement. Backend APIs, database records, and the
// Student Assessment module remain fully intact and unaffected.
function CollegeAdminDashboard() {
  const user = getUser();
  const role = user?.role === 'admin' ? 'superadmin' : user?.role;
  const [colleges, setColleges] = useState([]);

  useEffect(() => {
    collegeAPI.listColleges()
      .then((res) => setColleges(res.data.colleges || []))
      .catch(() => {});
  }, []);

  if (!user || !['admin', 'college_admin', 'faculty'].includes(user.role)) {
    return <Navigate to="/college-admin/login" replace />;
  }

  const collegeName = colleges.find((c) => c.id === user.college_id)?.name || 'College Admin Dashboard';

  return (
    <div style={{ background: '#f0f2f5', minHeight: '100vh' }}>
      <div style={{ background: 'linear-gradient(135deg, #0f0c29 0%, #302b63 50%, #24243e 100%)', color: '#fff' }}>
        <div className="container py-3 d-flex align-items-center gap-3 flex-wrap">
          <img src="/assets/padimate-logo.png" alt="PadiMate Logo" style={{ width: 40, height: 'auto', borderRadius: 10 }} />
          <div className="flex-grow-1" style={{ minWidth: 180 }}>
            <div className="fw-bold" style={{ fontSize: 18 }}>College Admin Dashboard</div>
            <div style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.65)' }}>{collegeName} · {user.email}</div>
          </div>
          <span className="badge" style={{ background: '#4F46E5', fontSize: 12 }}>
            {role === 'superadmin' ? 'Super Admin' : role === 'college_admin' ? 'College Admin' : 'Faculty'}
          </span>
          <button type="button" className="btn btn-sm btn-outline-light" onClick={() => logout()}>
            <i className="bi bi-box-arrow-right me-1"></i>Logout
          </button>
        </div>
      </div>

      <div className="container py-4">
        <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
          <i className="bi bi-grid" style={{ fontSize: 40, color: '#c7d2fe', display: 'block', marginBottom: 12 }}></i>
          <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>No modules are available on this dashboard.</p>
        </div>
      </div>
    </div>
  );
}

export default CollegeAdminDashboard;

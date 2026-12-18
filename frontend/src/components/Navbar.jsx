import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { isAuthenticated, isAdmin, getUser, logout } from '../services/auth';

function Navbar() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = getUser();
  const authenticated = isAuthenticated();
  const admin = isAdmin();
  const isLoginPage = location.pathname === '/login';

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-dark" style={{ background: 'linear-gradient(135deg, #4F46E5 0%, #7C3AED 100%)' }}>
      <div className="container">
        <Link className="navbar-brand fw-bold" to={admin ? '/admin/dashboard' : '/dashboard'} style={{ fontFamily: "'Poppins',sans-serif", fontSize: 18 }}>
          <i className="bi bi-brain me-2"></i>PadiMate
        </Link>
        <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#navbarNav">
          <span className="navbar-toggler-icon"></span>
        </button>
        <div className="collapse navbar-collapse" id="navbarNav">
          <ul className="navbar-nav me-auto">
            {authenticated && !admin && !isLoginPage && (
              <>
                <li className="nav-item"><Link className="nav-link" to="/dashboard"><i className="bi bi-speedometer2 me-1"></i>Dashboard</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/videos"><i className="bi bi-youtube me-1"></i>Study Videos</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/quizzes"><i className="bi bi-pencil-square me-1"></i>Quizzes</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/tutor"><i className="bi bi-robot me-1"></i>AI Tutor</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/report"><i className="bi bi-file-text me-1"></i>Report</Link></li>
              </>
            )}
            {authenticated && admin && (
              <>
                <li className="nav-item"><Link className="nav-link" to="/admin/dashboard"><i className="bi bi-speedometer2 me-1"></i>Dashboard</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/admin/students"><i className="bi bi-people me-1"></i>Students</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/admin/quizzes"><i className="bi bi-journal-text me-1"></i>Quizzes</Link></li>
              </>
            )}
          </ul>
          <ul className="navbar-nav">
            {authenticated && (
              <>
                <li className="nav-item d-flex align-items-center">
                  <i className="bi bi-person-circle me-1 text-white-50" style={{ fontSize: 18 }}></i>
                  <span className="nav-link text-white-50" style={{ padding: '8px 4px' }}>
                    {user?.name || user?.username}
                  </span>
                </li>
                <li className="nav-item">
                  <button className="btn btn-outline-light btn-sm ms-2" onClick={handleLogout} style={{ borderRadius: 8, fontSize: 13 }}>
                    <i className="bi bi-box-arrow-right me-1"></i>Logout
                  </button>
                </li>
              </>
            )}
            {!authenticated && (
              <>
                <li className="nav-item"><Link className="nav-link" to="/login">Login</Link></li>
                <li className="nav-item"><Link className="nav-link" to="/register">Register</Link></li>
              </>
            )}
          </ul>
        </div>
      </div>
    </nav>
  );
}

export default Navbar;

import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { getUser, logout } from '../services/auth';

const links = [
  { to: '/dashboard', icon: 'bi-speedometer2', emoji: '📊', label: 'Dashboard' },
  { to: '/study-videos', icon: 'bi-play-circle', emoji: '🎥', label: 'Study Videos' },
  { to: '/quizzes', icon: 'bi-pencil-square', emoji: '📝', label: 'Quizzes' },
  { to: '/tutor', icon: 'bi-robot', emoji: '🧠', label: 'AI Tutor' },
  { to: '/codearena', icon: 'bi-code-square', emoji: '💻', label: 'Code Arena' },
  { to: '/studyverse', icon: 'bi-rocket-takeoff', emoji: '🚀', label: 'StudyVerse' },
  { to: '/communication-coach', icon: 'bi-mic', emoji: '🎤', label: 'Communication Coach' },
  { to: '/studyverse/translate', icon: 'bi-globe2', emoji: '🌐', label: 'Language' },
  { to: '/college-assessments', icon: 'bi-mortarboard', emoji: '🎓', label: 'Assessment' },
  { to: '/settings', icon: 'bi-gear', emoji: '⚙️', label: 'Settings' },
];

function Sidebar() {
  const location = useLocation();
  const navigate = useNavigate();
  const user = getUser();
  const [collapsed, setCollapsed] = useState(false);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const w = collapsed ? 72 : 240;

  return (
    <div className="padimate-sidebar" style={{
      width: w, minHeight: '100vh',
      background: 'linear-gradient(180deg, #0f0c29 0%, #302b63 50%, #24243e 100%)',
      display: 'flex', flexDirection: 'column', flexShrink: 0,
      borderRight: '1px solid rgba(255,255,255,0.06)',
      transition: 'width 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
      overflow: 'hidden',
    }}>
      <div style={{ padding: collapsed ? '16px 12px' : '20px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'space-between' }}>
        <Link to="/dashboard" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 10 }}>
          <img src="/assets/padimate-logo.png" alt="PadiMate Logo" style={{ width: collapsed ? 32 : 40, height: 'auto', borderRadius: 10, flexShrink: 0, objectFit: 'contain' }} />
          {!collapsed && <span className="fw-bold text-white" style={{ fontSize: 15, whiteSpace: 'nowrap' }}>PadiMate</span>}
        </Link>
        {!collapsed && (
          <button onClick={() => setCollapsed(true)} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.3)', cursor: 'pointer', fontSize: 14, padding: 4 }}>
            <i className="bi bi-chevron-left"></i>
          </button>
        )}
      </div>
      {collapsed && (
        <button onClick={() => setCollapsed(false)} style={{ background: 'transparent', border: 'none', color: 'rgba(255,255,255,0.3)', cursor: 'pointer', fontSize: 14, padding: '8px 0', textAlign: 'center' }}>
          <i className="bi bi-chevron-right"></i>
        </button>
      )}
      <div className="padimate-nav-scroll" style={{ flex: 1, display: 'flex' }}>
      <nav className="padimate-nav" style={{ padding: collapsed ? '8px 8px' : '12px 12px', flex: 1 }}>
        {links.map((link) => {
          const isStudyVerse = link.to === '/studyverse';
          const active = isStudyVerse ? location.pathname.startsWith('/studyverse') : location.pathname === link.to;
          return (
            <div key={link.to} className="sv-nav-item">
              <Link to={link.to} title={collapsed ? link.label : undefined} className="padimate-nav-link" style={{
                display: 'flex', alignItems: 'center', justifyContent: collapsed ? 'center' : 'flex-start', gap: 12,
                padding: collapsed ? '12px' : '12px 16px', borderRadius: 10,
                textDecoration: 'none', fontSize: 14, marginBottom: 4,
                background: active ? (isStudyVerse ? 'linear-gradient(135deg, rgba(79,70,229,0.35), rgba(124,58,237,0.35))' : 'rgba(79,70,229,0.25)') : 'transparent',
                color: active ? '#fff' : 'rgba(255,255,255,0.55)',
                fontWeight: active ? 600 : 400,
                transition: 'all 0.2s',
                whiteSpace: 'nowrap',
              }}
                onMouseEnter={(e) => { if (!active) { e.currentTarget.style.background = 'rgba(255,255,255,0.06)'; e.currentTarget.style.color = '#fff'; } }}
                onMouseLeave={(e) => { if (!active) { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.55)'; } }}
              >
                <i className={`bi ${link.icon}`} style={{ fontSize: collapsed ? 18 : 16, width: 20, textAlign: 'center' }}></i>
                {!collapsed && <span>{link.emoji} {link.label}</span>}
              </Link>
            </div>
          );
        })}
      </nav>
      </div>
      <div style={{ padding: collapsed ? '12px 8px' : '16px 20px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
          {collapsed ? (
          <div style={{ textAlign: 'center' }}>
            <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, color: '#fff', fontWeight: 600, margin: '0 auto 8px' }}>
              {(user?.name || user?.username || 'U')[0].toUpperCase()}
            </div>
            <button onClick={handleLogout} title="Logout" style={{ width: 36, height: 36, borderRadius: 8, border: 'none', background: 'transparent', color: 'rgba(255,255,255,0.4)', cursor: 'pointer', fontSize: 16, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.15)'; e.currentTarget.style.color = '#fca5a5'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'rgba(255,255,255,0.4)'; }}>
              <i className="bi bi-box-arrow-right"></i>
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, color: '#fff', fontWeight: 600, flexShrink: 0 }}>
                {(user?.name || user?.username || 'U')[0].toUpperCase()}
              </div>
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#fff', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.name || user?.username}</div>
                <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.4)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{user?.email || ''}</div>
              </div>
            </div>
            <button onClick={handleLogout} style={{
              width: '100%', padding: '10px', borderRadius: 8, border: '1px solid rgba(255,255,255,0.1)',
              background: 'rgba(255,255,255,0.04)', color: 'rgba(255,255,255,0.55)', cursor: 'pointer',
              fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
              transition: 'all 0.2s',
            }}
              onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(239,68,68,0.15)'; e.currentTarget.style.color = '#fca5a5'; e.currentTarget.style.borderColor = 'rgba(239,68,68,0.3)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'rgba(255,255,255,0.04)'; e.currentTarget.style.color = 'rgba(255,255,255,0.55)'; e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'; }}
            >
              <i className="bi bi-box-arrow-right"></i> Logout
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export default Sidebar;

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { studentAPI } from '../services/api';
import { getUser } from '../services/auth';
import { LoadingSpinner } from '../pages/studyverse/StudyVersePage';

const CATEGORY_FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'programming', label: 'Programming' },
  { key: 'java', label: 'Java' },
  { key: 'python', label: 'Python' },
  { key: 'cpp', label: 'C and C++' },
  { key: 'javascript', label: 'JavaScript' },
  { key: 'react', label: 'React.js' },
  { key: 'web', label: 'Web Development' },
  { key: 'database', label: 'DBMS and SQL' },
  { key: 'os', label: 'Operating Systems' },
  { key: 'networks', label: 'Computer Networks' },
  { key: 'dsa', label: 'Data Structures & Algorithms' },
  { key: 'ai', label: 'Artificial Intelligence' },
  { key: 'ml', label: 'Machine Learning' },
  { key: 'math', label: 'Mathematics' },
  { key: 'aptitude', label: 'Aptitude' },
  { key: 'english', label: 'English' },
  { key: 'exams', label: 'Exam Preparation' },
  { key: 'interview', label: 'Interview Preparation' },
  { key: 'placement', label: 'Placement Training' },
];

const CATEGORY_QUERIES = {
  programming: 'Java Python C C++ JavaScript programming tutorial',
  java: 'Java programming tutorial',
  python: 'Python full course tutorial',
  cpp: 'C C++ programming tutorial',
  javascript: 'JavaScript programming tutorial',
  react: 'React JS project tutorial',
  web: 'React HTML CSS web development tutorial',
  database: 'DBMS SQL database tutorial',
  os: 'operating system tutorial',
  networks: 'computer networks tutorial',
  dsa: 'data structures algorithms DSA tutorial',
  ai: 'artificial intelligence tutorial',
  ml: 'machine learning tutorial',
  math: 'mathematics tutorial',
  aptitude: 'aptitude for placements tutorial',
  english: 'English speaking tutorial',
  exams: 'competitive exams preparation tutorial',
  interview: 'interview preparation tutorial',
  placement: 'placement training tutorial',
};

const STORAGE_PREFIX = 'padimate_study_videos';

const getStorageKey = (suffix) => {
  const user = getUser();
  const id = user && user.id ? `_${user.id}` : '';
  return `${STORAGE_PREFIX}${id}_${suffix}`;
};

const loadList = (key) => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch (e) { return []; }
};

const saveList = (key, list) => {
  try { localStorage.setItem(key, JSON.stringify(list)); } catch (e) { /* ignore */ }
};

const addUnique = (list, item, keyProp = 'videoId') => {
  if (list.some((i) => i[keyProp] === item[keyProp])) {
    return list.filter((i) => i[keyProp] !== item[keyProp]);
  }
  return [item, ...list].slice(0, 100);
};

const removeItem = (list, id, keyProp = 'videoId') => list.filter((i) => i[keyProp] !== id);

const parseDuration = (iso) => {
  if (!iso) return '';
  const m = iso.match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return '';
  const parts = [];
  if (m[1]) parts.push(`${m[1]}h`);
  if (m[2]) parts.push(`${m[2]}m`);
  if (m[3]) parts.push(`${m[3]}s`);
  return parts.join(' ') || '';
};

const formatViews = (n) => {
  if (!n) return '';
  if (n >= 1000000) return `${(n / 1000000).toFixed(1)}M views`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K views`;
  return `${n} views`;
};

function StudyVideos() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [videos, setVideos] = useState([]);
  const [nextPageToken, setNextPageToken] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeCat, setActiveCat] = useState('all');
  const [tab, setTab] = useState('all');
  const [searchHistory, setSearchHistory] = useState([]);
  const [favorites, setFavorites] = useState([]);
  const [watchLater, setWatchLater] = useState([]);
  const [recentlyWatched, setRecentlyWatched] = useState([]);
  const [initialLoaded, setInitialLoaded] = useState(false);

  const loadUserData = useCallback(() => {
    setSearchHistory(loadList(getStorageKey('history')));
    setFavorites(loadList(getStorageKey('fav')));
    setWatchLater(loadList(getStorageKey('watchlater')));
    setRecentlyWatched(loadList(getStorageKey('recent')));
  }, []);

  useEffect(() => {
    loadUserData();
    if (!initialLoaded) {
      setInitialLoaded(true);
      handleSearch(CATEGORY_QUERIES.programming);
    }
  }, [loadUserData, initialLoaded]);

  const saveSearchHistory = useCallback((q) => {
    if (!q.trim()) return;
    const next = addUnique(searchHistory, { query: q, at: Date.now() }, 'query');
    setSearchHistory(next);
    saveList(getStorageKey('history'), next);
  }, [searchHistory]);

  const handleSearch = async (q, append = false, pageToken = null) => {
    const term = (q || query).trim();
    if (!term) { setError('Please enter a topic to search.'); return; }
    setLoading(true);
    setError('');
    setQuery(term);
    setActiveCat('all');
    setTab('all');
    if (!append) setNextPageToken(null);
    saveSearchHistory(term);
    try {
      const res = await studentAPI.youtubeSearch({ query: term, pageToken: pageToken });
      if (res.data.error) {
        setError(res.data.error);
        setVideos(append ? videos : []);
      } else {
        const newVideos = res.data.videos || [];
        if (append) {
          setVideos([...videos, ...newVideos]);
        } else {
          setVideos(newVideos);
        }
        setNextPageToken(res.data.nextPageToken || null);
        if (!append && newVideos.length === 0 && res.data.message) {
          setError(res.data.message);
        }
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load videos. Please check your connection and try again.');
      setVideos([]);
    } finally {
      setLoading(false);
    }
  };

  const loadMore = async () => {
    if (!nextPageToken || loading) return;
    const term = query.trim();
    if (!term) return;
    setLoading(true);
    try {
      const res = await studentAPI.youtubeSearch({ query: term, pageToken: nextPageToken });
      if (res.data.error) {
        setError(res.data.error);
      } else {
        const newVideos = res.data.videos || [];
        setVideos([...videos, ...newVideos]);
        setNextPageToken(res.data.nextPageToken || null);
      }
    } catch (err) {
      setError(err.response?.data?.error || 'Failed to load more videos. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCat = (catKey) => {
    setActiveCat(catKey);
    setTab('all');
    const q = CATEGORY_QUERIES[catKey] || catKey;
    handleSearch(q);
  };

  const openVideo = (video) => {
    const recentItem = {
      videoId: video.videoId,
      title: video.title,
      channelName: video.channelName,
      thumbnail: video.thumbnail,
      description: video.description || '',
      category: activeCat,
      watchedAt: new Date().toISOString(),
    };
    // Ensure-present (move to front), never toggle-remove on re-watch.
    const next = [recentItem, ...recentlyWatched.filter((r) => r.videoId !== video.videoId)].slice(0, 100);
    setRecentlyWatched(next);
    saveList(getStorageKey('recent'), next);
    // Pass the selected video to the embedded player so it renders
    // immediately without a reload or a redundant search by video ID.
    navigate(`/study-videos/watch/${video.videoId}`, { state: { video: recentItem } });
  };

  const toggleFavorite = (video) => {
    const next = favorites.some((f) => f.videoId === video.videoId)
      ? removeItem(favorites, video.videoId)
      : addUnique(favorites, video);
    setFavorites(next);
    saveList(getStorageKey('fav'), next);
  };

  const toggleWatchLater = (video) => {
    const next = watchLater.some((w) => w.videoId === video.videoId)
      ? removeItem(watchLater, video.videoId)
      : addUnique(watchLater, video);
    setWatchLater(next);
    saveList(getStorageKey('watchlater'), next);
  };

  const clearHistory = () => {
    if (!window.confirm('Clear all search history?')) return;
    setSearchHistory([]);
    saveList(getStorageKey('history'), []);
  };

  const getByTab = () => {
    if (tab === 'history') return searchHistory;
    if (tab === 'favorites') return favorites;
    if (tab === 'watchlater') return watchLater;
    if (tab === 'recent') return recentlyWatched;
    return videos;
  };

  const current = getByTab();
  const showEmpty = loading ? false : current.length === 0 && !error;

  return (
    <div className="min-vh-100" style={{ background: '#f0f2f5' }}>
      {/* Top search bar (YouTube style) */}
      <div className="sv-video-topbar">
        <div className="container">
          <div className="d-flex align-items-center gap-2">
            <Link to="/dashboard" style={{ textDecoration: 'none', color: '#4F46E5', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
              <i className="bi bi-arrow-left"></i> Dashboard
            </Link>
          </div>
          <div className="d-flex align-items-center gap-2 flex-grow-1 mx-3">
            <input
              type="text"
              className="form-control sv-video-search"
              value={query}
              placeholder="Search educational videos (Python, Java, React, DBMS, AI/ML...)"
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
              disabled={loading}
            />
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => handleSearch()}
              disabled={loading || !query.trim()}
              style={{
                background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
                border: 'none',
                borderRadius: '8px',
                fontSize: 13,
                padding: '0 20px',
                height: '40px',
              }}
            >
              {loading ? (<span className="d-flex align-items-center gap-1"><LoadingSpinner small /> Searching...</span>) : <><i className="bi bi-search me-1"></i>Search</>}
            </button>
          </div>
          <span className="badge gradient-badge" style={{ fontSize: 11 }}>
            <i className="bi bi-stars me-1"></i>AI Powered
          </span>
        </div>
      </div>

      <div className="container py-4">
        {error && <div className="alert alert-danger py-2 mb-3" style={{ fontSize: 13 }}>
          <i className="bi bi-exclamation-triangle me-2"></i>{error}
        </div>}

        <div className="row g-4">
          {/* Left Category Navigation */}
          <div className="col-lg-2">
            <div className="card mb-4" style={{ borderRadius: 16, border: 'none', position: 'sticky', top: '20px' }}>
              <div className="card-body p-3">
                <h6 className="fw-bold mb-3" style={{ fontSize: 14, color: '#4F46E5' }}>Categories</h6>
                {CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    className={`w-100 text-start mb-2 btn ${activeCat === cat.key ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => handleCat(cat.key)}
                    style={{
                      borderRadius: 10,
                      fontSize: 13,
                      padding: '8px 12px',
                      justifyContent: 'space-between',
                      background: activeCat === cat.key
                        ? 'linear-gradient(135deg, rgba(79,70,229,0.15), rgba(124,58,237,0.15))'
                        : 'transparent',
                      border: activeCat === cat.key ? '1px solid #4F46E5' : '1px solid rgba(79,70,229,0.2)',
                    }}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Quick stats / tips */}
            <div className="card" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-3">
                <h6 className="fw-bold mb-2" style={{ fontSize: 13 }}>Tips</h6>
                <ul className="list-unstyled small" style={{ color: '#6b7280', lineHeight: 1.6 }}>
                  <li className="mb-2">🔍 Search any educational topic</li>
                  <li className="mb-2">📂 Browse by category</li>
                  <li className="mb-2">⭐ Save favourites</li>
                  <li className="mb-2">⏰ Add to Watch Later</li>
                  <li className="mb-2">📺 Watch embedded videos</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Main Content Area */}
          <div className="col-lg-10">
            {/* Tabs */}
            <div className="d-flex align-items-center justify-content-between mb-3 flex-wrap gap-2">
              <div className="d-flex gap-2">
                <button type="button" className={`btn ${tab === 'all' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTab('all')} style={{ borderRadius: 10, fontSize: 13, padding: '6px 16px' }}>
                  <i className="bi bi-play me-1"></i> Search Results
                </button>
                <button type="button" className={`btn ${tab === 'history' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTab('history')} style={{ borderRadius: 10, fontSize: 13, padding: '6px 16px' }}>
                  <i className="bi bi-clock-history me-1"></i> Search History
                </button>
                <button type="button" className={`btn ${tab === 'favorites' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTab('favorites')} style={{ borderRadius: 10, fontSize: 13, padding: '6px 16px' }}>
                  <i className="bi bi-star me-1"></i> Favourites
                </button>
                <button type="button" className={`btn ${tab === 'watchlater' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTab('watchlater')} style={{ borderRadius: 10, fontSize: 13, padding: '6px 16px' }}>
                  <i className="bi bi-clock me-1"></i> Watch Later
                </button>
                <button type="button" className={`btn ${tab === 'recent' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTab('recent')} style={{ borderRadius: 10, fontSize: 13, padding: '6px 16px' }}>
                  <i className="bi bi-card-list me-1"></i> Recently Watched
                </button>
              </div>
              {tab === 'history' && searchHistory.length > 0 && (
                <button type="button" className="btn btn-outline-danger" onClick={clearHistory}
                  style={{ borderRadius: 10, fontSize: 13, padding: '6px 16px' }}>
                  <i className="bi bi-trash3 me-1"></i> Clear History
                </button>
              )}
            </div>

            {/* Results */}
            {loading && <div className="text-center py-5"><LoadingSpinner /></div>}
            {!loading && showEmpty && (
              <div className="card text-center py-5" style={{ borderRadius: 16, border: 'none' }}>
                <i className="bi bi-play-circle" style={{ fontSize: 48, color: '#c7d2fe', display: 'block', marginBottom: 12 }}></i>
                <p className="mb-0" style={{ color: '#9ca3af', fontSize: 13 }}>
                  {tab === 'all' ? 'Search for a topic or choose a category to see educational videos.' :
                    tab === 'history' ? 'No search history yet.' :
                    tab === 'favorites' ? 'No favourite videos saved yet.' :
                    tab === 'watchlater' ? 'No Watch Later videos saved yet.' :
                    'No recently watched videos.'}
                </p>
              </div>
            )}
            {!loading && current.length > 0 && (
              <>
                <div className="row g-3">
                  {current.map((video) => {
                    const isFav = favorites.some((f) => f.videoId === video.videoId);
                    const isWatch = watchLater.some((w) => w.videoId === video.videoId);
                    const isRecent = recentlyWatched.some((r) => r.videoId === video.videoId);
                    const queryItem = tab === 'history' ? video : null;
                    return (
                      <div key={video.videoId} className="col-12 col-sm-6 col-lg-4 col-xl-3">
                        <div className="card h-100 sv-video-card" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.1)', background: isFav ? 'rgba(79,70,229,0.03)' : '#fff', cursor: 'pointer' }}
                          onClick={() => openVideo(video)}>
                          <div className="position-relative" style={{ aspectRatio: '16 / 9', background: '#eef1f7', borderRadius: '12px 12px 0 0', overflow: 'hidden' }}>
                            <img src={video.thumbnail || 'https://via.placeholder.com/320x180?text=Video'}
                              alt={video.title} className="w-100 h-100" style={{ objectFit: 'cover' }} />
                            <div className="position-absolute bottom-0 end-0 m-2 d-flex align-items-center justify-content-center"
                              style={{ width: 34, height: 34, background: 'rgba(0,0,0,0.75)', borderRadius: 50, color: '#fff', fontSize: 11 }}>
                              <i className="bi bi-play-fill"></i>
                            </div>
                            <div className="position-absolute top-0 end-0 m-2"
                              style={{ background: 'rgba(0,0,0,0.7)', color: '#fff', fontSize: 10.5, padding: '2px 6px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.4)' }}>
                              {parseDuration(video.durationISO || video.duration || '')}
                            </div>
                            <button type="button" className="position-absolute top-0 start-0 m-2 btn btn-sm btn-light"
                              onClick={(e) => { e.stopPropagation(); toggleFavorite(video); }}
                              style={{ borderRadius: 8, padding: 2, color: isFav ? '#4F46E5' : '#6b7280' }}>
                              <i className={`bi ${isFav ? 'bi-star-fill' : 'bi-star'}`}></i>
                            </button>
                            <button type="button" className="position-absolute bottom-0 start-0 m-2 btn btn-sm btn-light"
                              onClick={(e) => { e.stopPropagation(); toggleWatchLater(video); }}
                              style={{ borderRadius: 8, padding: 2, color: isWatch ? '#4F46E5' : '#6b7280' }}>
                              <i className={`bi ${isWatch ? 'bi-clock-fill' : 'bi-clock'}`}></i>
                            </button>
                          </div>
                          <div className="card-body p-3">
                            <div className="d-flex justify-content-between align-items-start mb-1">
                              {queryItem && (
                                <span className="badge bg-primary text-wrap" style={{ fontSize: 10, maxWidth: '45%' }}>{queryItem.query}</span>
                              )}
                              {queryItem && (
                                <span className="text-muted small" style={{ fontSize: 11 }}>{new Date(queryItem.at || 0).toLocaleDateString()}</span>
                              )}
                            </div>
                            <h6 className="fw-bold mb-1" style={{ fontSize: 13.5, lineHeight: 1.35 }} title={video.title}>
                              {video.title}
                            </h6>
                            <p className="mb-2" style={{ fontSize: 12, color: '#6b7280', lineHeight: 1.4 }}>{video.channelName || 'Unknown channel'}</p>
                            <div className="d-flex align-items-center gap-1 mb-2">
                              {video.duration && <span className="badge bg-light text-dark" style={{ fontSize: 10.5 }}>{video.duration}</span>}
                              {video.viewCount && <span className="badge bg-light text-dark" style={{ fontSize: 10.5 }}>{formatViews(video.viewCount)}</span>}
                            </div>
                            <button type="button" className="btn btn-primary w-100" onClick={(e) => { e.stopPropagation(); openVideo(video); }}
                              style={{
                                background: 'linear-gradient(135deg, #4F46E5, #7C3AED)',
                                border: 'none',
                                borderRadius: 10,
                                fontSize: 12,
                                padding: '7px',
                                fontWeight: 600,
                              }}>
                              <i className="bi bi-youtube me-1"></i> Watch
                            </button>
                          </div>
                          <div className="card-footer border-0 d-flex justify-content-between align-items-center p-3" style={{ background: '#f8f9fc' }}>
                            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={(e) => { e.stopPropagation(); toggleFavorite(video); }}
                              style={{ borderRadius: 8, padding: '4px 10px', fontSize: 11 }}>
                              <i className={`bi ${isFav ? 'bi-star-fill text-warning' : 'bi-star text-muted'}`}></i>
                              {isFav ? ' Saved' : ' Save'}
                            </button>
                            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={(e) => { e.stopPropagation(); toggleWatchLater(video); }}
                              style={{ borderRadius: 8, padding: '4px 10px', fontSize: 11 }}>
                              <i className={`bi ${isWatch ? 'bi-clock-fill text-primary' : 'bi-clock text-muted'}`}></i>
                              {isWatch ? ' Later' : ' Later'}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
                {nextPageToken && !loading && (
                  <div className="text-center mt-3">
                    <button type="button" className="btn btn-outline-primary" onClick={loadMore}
                      style={{ borderRadius: 10, padding: '8px 24px', fontSize: 13 }}>
                      <i className="bi bi-plus-lg me-1"></i> Load More
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudyVideos;

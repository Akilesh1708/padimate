import React, { useState, useEffect, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { studentAPI } from '../services/api';
import { getUser } from '../services/auth';
import { LoadingSpinner } from '../pages/studyverse/StudyVersePage';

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

function StudyVideoWatch() {
  const { videoId } = useParams();
  const navigate = useNavigate();
  const [video, setVideo] = useState(null);
  const [related, setRelated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [favorites, setFavorites] = useState([]);
  const [watchLater, setWatchLater] = useState([]);
  const [recentlyWatched, setRecentlyWatched] = useState([]);

  useEffect(() => {
    setFavorites(loadList(getStorageKey('fav')));
    setWatchLater(loadList(getStorageKey('watchlater')));
    setRecentlyWatched(loadList(getStorageKey('recent')));
  }, []);

  useEffect(() => {
    if (!videoId) return;
    setLoading(true);
    setError('');
    // Fetch video details from YouTube API
    studentAPI.youtubeSearch({ query: videoId })
      .then((res) => {
        if (res.data.error) {
          setError(res.data.error);
          setVideo({ videoId, title: 'Video', channelName: 'Unknown', thumbnail: '', duration: '', viewCount: 0 });
          return null;
        }
        const vids = res.data.videos || [];
        const found = vids.find((v) => v.videoId === videoId);
        if (found) {
          setVideo(found);
          // Save to recently watched
          const recentItem = {
            videoId: found.videoId,
            title: found.title,
            channelName: found.channelName,
            thumbnail: found.thumbnail,
            category: found.category || '',
            watchedAt: new Date().toISOString(),
          };
          const nextRecent = addUnique(recentlyWatched, recentItem);
          setRecentlyWatched(nextRecent);
          saveList(getStorageKey('recent'), nextRecent);
          // Fetch related videos using the video title
          return found.title;
        }
        setVideo({ videoId, title: 'Video', channelName: 'Unknown', thumbnail: '', duration: '', viewCount: 0 });
        return null;
      })
      .then((searchQuery) => {
        if (searchQuery) {
          return studentAPI.youtubeSearch({ query: searchQuery });
        }
        return null;
      })
      .then((res) => {
        if (res && res.data && res.data.videos) {
          const rel = res.data.videos.filter((v) => v.videoId !== videoId).slice(0, 12);
          setRelated(rel);
        }
      })
      .catch(() => {
        setError('Failed to load video details. Please check your connection.');
        setVideo({ videoId, title: 'Video', channelName: 'Unknown', thumbnail: '', duration: '', viewCount: 0 });
      })
      .finally(() => setLoading(false));
  }, [videoId, recentlyWatched]);

  const isFav = favorites.some((f) => f.videoId === videoId);
  const isWatch = watchLater.some((w) => w.videoId === videoId);

  const toggleFavorite = () => {
    if (!video) return;
    const next = isFav ? removeItem(favorites, videoId) : addUnique(favorites, video);
    setFavorites(next);
    saveList(getStorageKey('fav'), next);
  };

  const toggleWatchLater = () => {
    if (!video) return;
    const next = isWatch ? removeItem(watchLater, videoId) : addUnique(watchLater, video);
    setWatchLater(next);
    saveList(getStorageKey('watchlater'), next);
  };

  const openRelated = (v) => {
    navigate(`/study-videos/watch/${v.videoId}`);
  };

  if (loading) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: '#f0f2f5' }}>
        <LoadingSpinner />
      </div>
    );
  }

  if (error && !video) {
    return (
      <div className="min-vh-100 d-flex align-items-center justify-content-center" style={{ background: '#f0f2f5' }}>
        <div className="card text-center p-4" style={{ borderRadius: 16, border: 'none' }}>
          <i className="bi bi-exclamation-circle" style={{ fontSize: 40, color: '#dc3545', display: 'block', marginBottom: 12 }}></i>
          <h5 className="fw-bold mb-2">{error}</h5>
          <Link to="/study-videos" className="btn btn-primary" style={{ background: 'linear-gradient(135deg, #4F46E5, #7C3AED)', border: 'none' }}>
            <i className="bi bi-arrow-left me-1"></i> Back to Videos
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-vh-100" style={{ background: '#f0f2f5' }}>
      <div className="container py-4">
        <Link to="/study-videos" style={{ textDecoration: 'none', color: '#4F46E5', fontSize: 13, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6, marginBottom: 20 }}>
          <i className="bi bi-arrow-left"></i> Back to Videos
        </Link>

        <div className="row g-4">
          {/* Video Player Column */}
          <div className="col-lg-8">
            <div className="card mb-4" style={{ borderRadius: 20, border: 'none', overflow: 'hidden' }}>
              <div className="ratio ratio-16x9" style={{ background: '#000' }}>
                <iframe
                  src={`https://www.youtube.com/embed/${videoId}?rel=0`}
                  title={video ? video.title : 'Video'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  style={{ borderRadius: '20px 20px 0 0' }}
                />
              </div>
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-start mb-3">
                  <div>
                    <h1 className="fw-bold mb-1" style={{ fontSize: 20 }}>{video ? video.title : 'Video'}</h1>
                    <p className="mb-0" style={{ fontSize: 13, color: '#6b7280' }}>{video ? video.channelName : 'Unknown channel'}</p>
                  <div className="d-flex align-items-center gap-1">
                    {video && video.duration && <span className="badge bg-light text-dark" style={{ fontSize: 10.5 }}>{video.duration}</span>}
                    {video && video.viewCount && <span className="badge bg-light text-dark" style={{ fontSize: 10.5 }}>{formatViews(video.viewCount)}</span>}
                  </div>
                  </div>
                  <div className="d-flex gap-2">
                    <button type="button" className={`btn btn-sm ${isFav ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={toggleFavorite}
                      style={{ borderRadius: 10, padding: '6px 14px', fontSize: 12 }}>
                      <i className={`bi ${isFav ? 'bi-star-fill' : 'bi-star'}`}></i>
                      {isFav ? ' Saved' : ' Save'}
                    </button>
                    <button type="button" className={`btn btn-sm ${isWatch ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={toggleWatchLater}
                      style={{ borderRadius: 10, padding: '6px 14px', fontSize: 12 }}>
                      <i className={`bi ${isWatch ? 'bi-clock-fill' : 'bi-clock'}`}></i>
                      {isWatch ? ' Later' : ' Later'}
                    </button>
                    <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener noreferrer"
                      className="btn btn-sm btn-outline-danger" style={{ borderRadius: 10, padding: '6px 16px', fontSize: 12 }}>
                      <i className="bi bi-youtube me-1"></i> YouTube
                    </a>
                  </div>
                </div>
                {video && video.description && (
                  <div className="mt-3">
                    <h6 className="fw-bold mb-1">Description</h6>
                    <p style={{ fontSize: 14, color: '#374151', lineHeight: 1.6, whiteSpace: 'pre-wrap' }}>{video.description}</p>
                  </div>
                )}
              </div>
            </div>

            {/* Recently Watched / Continue Watching */}
            <div className="card mb-4" style={{ borderRadius: 16, border: 'none' }}>
              <div className="card-body p-3">
                <div className="d-flex justify-content-between align-items-center mb-3">
                  <h6 className="fw-bold mb-0" style={{ fontSize: 15 }}>Continue Watching</h6>
                  <Link to="/study-videos" className="text-decoration-none" style={{ fontSize: 12, color: '#4F46E5' }}>
                    View all <i className="bi bi-arrow-right me-1"></i>
                  </Link>
                </div>
                {recentlyWatched.length === 0 ? (
                  <p className="text-muted small mb-0">No recently watched videos.</p>
                ) : (
                  <div className="row g-3">
                    {recentlyWatched.slice(0, 6).map((v) => (
                      <div key={v.videoId} className="col-6 col-lg-2">
                        <div className="d-flex flex-column" onClick={() => openRelated(v)} style={{ cursor: 'pointer' }}>
                          <div className="position-relative" style={{ aspectRatio: '16 / 9', background: '#eef1f7', borderRadius: 10, overflow: 'hidden', marginBottom: 8 }}>
                            <img src={v.thumbnail || 'https://via.placeholder.com/160x90?text=Video'} alt={v.title} className="w-100 h-100" style={{ objectFit: 'cover' }} />
                          </div>
                          <div className="fw-bold small" style={{ lineHeight: 1.3, display: '-webkit-box', overflow: 'hidden' }}>{v.title}</div>
                          <div className="text-muted" style={{ fontSize: 11.5 }}>{v.channelName || ''}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Sidebar - Related Videos */}
          <div className="col-lg-4">
            <div className="d-flex align-items-center mb-3">
              <h6 className="fw-bold mb-0" style={{ fontSize: 16 }}>Related Videos</h6>
            </div>
            {related.length === 0 ? (
              <div className="card p-3 text-center" style={{ borderRadius: 16, border: 'none', background: '#f8f9fc' }}>
                <p className="mb-0 text-muted small">No related videos found.</p>
              </div>
            ) : (
              <div className="list-group list-group-flush">
                {related.map((v, idx) => {
                  const f = favorites.some((f) => f.videoId === v.videoId);
                  const w = watchLater.some((w) => w.videoId === v.videoId);
                  return (
                    <div key={v.videoId} className="list-group-item list-group-item-action d-flex align-items-start" style={{ borderRadius: 12, marginBottom: 10, border: '1px solid rgba(79,70,229,0.1)', background: '#fff', cursor: 'pointer' }} onClick={() => openRelated(v)}>
                      <div className="position-relative flex-shrink-0 me-3" style={{ width: 160, height: 90, borderRadius: 10, overflow: 'hidden', background: '#eef1f7' }}>
                        <img src={v.thumbnail || 'https://via.placeholder.com/160x90?text=Video'} alt={v.title} className="w-100 h-100" style={{ objectFit: 'cover' }} />
                        <div className="position-absolute bottom-0 end-0 m-1 d-flex align-items-center justify-content-center"
                          style={{ width: 26, height: 26, background: 'rgba(0,0,0,0.75)', borderRadius: 50, color: '#fff', fontSize: 9.5 }}>
                          <i className="bi bi-play-fill"></i>
                        </div>
                      </div>
                      <div className="flex-grow-1 d-flex flex-column">
                        <div className="fw-bold small" style={{ lineHeight: 1.35 }} title={v.title}>{v.title}</div>
                        <div className="text-muted small mt-1" style={{ fontSize: 11.5 }}>{v.channelName || 'Unknown channel'}</div>
                        <div className="d-flex align-items-center gap-1 mt-1">
                          {v.duration && <span className="badge bg-light text-dark" style={{ fontSize: 10 }}>{v.duration}</span>}
                          {v.viewCount && <span className="badge bg-light text-dark" style={{ fontSize: 10 }}>{formatViews(v.viewCount)}</span>}
                        </div>
                      </div>
                      <div className="d-flex align-items-center ms-2">
                        <button type="button" className="btn btn-sm btn-light" onClick={(e) => { e.stopPropagation(); if (!f) { const next = addUnique(favorites, v); setFavorites(next); saveList(getStorageKey('fav'), next); } }}
                          style={{ borderRadius: 6, padding: 2, color: f ? '#4F46E5' : '#6b7280', marginRight: 6 }}>
                          <i className={`bi ${f ? 'bi-star-fill' : 'bi-star'}`}></i>
                        </button>
                        <button type="button" className="btn btn-sm btn-light" onClick={(e) => { e.stopPropagation(); if (!w) { const next = addUnique(watchLater, v); setWatchLater(next); saveList(getStorageKey('watchlater'), next); } }}
                          style={{ borderRadius: 6, padding: 2, color: w ? '#4F46E5' : '#6b7280' }}>
                          <i className={`bi ${w ? 'bi-clock-fill' : 'bi-clock'}`}></i>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudyVideoWatch;

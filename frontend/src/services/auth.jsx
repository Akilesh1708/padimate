export const getToken = () => localStorage.getItem('token') || sessionStorage.getItem('token');
export const getUser = () => {
  const user = localStorage.getItem('user') || sessionStorage.getItem('user');
  return user ? JSON.parse(user) : null;
};
export const isAuthenticated = () => !!getToken();
export const isAdmin = () => {
  const user = getUser();
  return user && user.role === 'admin';
};
export const logout = () => {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  sessionStorage.removeItem('token');
  sessionStorage.removeItem('user');
  // Do not leak a previous account's in-progress assessment context
  // into the next login on this browser.
  localStorage.removeItem('padimate_current_assessment_id');
  localStorage.removeItem('padimate_qb_view');
  sessionStorage.removeItem('padimate_current_assessment_id');
  sessionStorage.removeItem('padimate_qb_view');
  window.location.href = '/login';
};
// remember=true: persistent localStorage (long-lived token from backend).
// remember=false: sessionStorage only, cleared when the tab closes.
export const setAuth = (token, user, remember = false) => {
  const store = remember ? localStorage : sessionStorage;
  const other = remember ? sessionStorage : localStorage;
  other.removeItem('token');
  other.removeItem('user');
  store.setItem('token', token);
  store.setItem('user', JSON.stringify(user));
};

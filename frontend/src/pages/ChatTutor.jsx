import React, { useState, useEffect, useRef, useCallback } from 'react';
import { studentAPI } from '../services/api';
import { getUser } from '../services/auth';
import MarkdownRenderer from '../components/MarkdownRenderer';

const API_BASE = import.meta.env.VITE_API_URL || 'http://127.0.0.1:5000/api';

const THEMES = {
  dark: { main: '#212121', side: '#171717', text: '#ececec', muted: 'rgba(255,255,255,0.55)', faint: 'rgba(255,255,255,0.35)', border: 'rgba(255,255,255,0.08)', input: 'rgba(255,255,255,0.06)', hover: 'rgba(255,255,255,0.07)', card: 'rgba(255,255,255,0.04)' },
  light: { main: '#ffffff', side: '#f9f9f9', text: '#111827', muted: '#6b7280', faint: '#9ca3af', border: '#e5e7eb', input: '#f4f4f5', hover: '#f0f0f0', card: '#f9fafb' },
};

const SUGGESTIONS = [
  { icon: 'bi-diagram-3', title: 'Explain a concept', sub: 'Explain the OSI model layer by layer', prompt: 'Explain the OSI model layer by layer in simple English with a real-life example for each layer.' },
  { icon: 'bi-calculator', title: 'Solve a maths problem', sub: 'Step-by-step aptitude solutions', prompt: 'A dealer marks his goods 40% above the cost price and allows a discount of 25%. Find the net profit percentage.' },
  { icon: 'bi-code-slash', title: 'Learn programming', sub: 'Java inheritance with code', prompt: 'Explain Java inheritance with a simple example program and explain the code line by line.' },
  { icon: 'bi-image', title: 'Generate an image', sub: 'Describe anything — logo, poster, portrait, city…', prompt: '', focusInput: true },
  { icon: 'bi-pencil-square', title: 'Generate MCQs', sub: 'Practice questions with answers', prompt: 'Generate 5 MCQs on photosythesis with answers and explanations' },
  { icon: 'bi-file-text', title: 'Exam answers', sub: '2, 8 and 16-mark answers', prompt: 'Write a 16-mark exam answer on the working principle of a transformer with a diagram description.' },
];

function stripForSpeech(text) {
  return String(text || '')
    .replace(/```[\s\S]*?```/g, ' code ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, 'image')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function imageInfoFromContent(content) {
  const m = String(content || '').match(/!\[([^\]]*)\]\(([^)]+)\)/);
  if (!m) return null;
  const url = m[2];
  return { alt: m[1], url, filename: url.split('/').pop() };
}

function ChatTutor() {
  const user = getUser();
  const [sessions, setSessions] = useState([]);
  const [activeSession, setActiveSession] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia('(max-width: 860px)').matches);
  const [searchTerm, setSearchTerm] = useState('');
  const [renamingId, setRenamingId] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const [view, setView] = useState('chat'); // chat | images | library | plugins
  const [moreOpen, setMoreOpen] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [projects, setProjects] = useState([]);
  const [activeProjectId, setActiveProjectId] = useState(null);
  const [images, setImages] = useState([]);
  const [libraryItems, setLibraryItems] = useState([]);
  const [librarySearch, setLibrarySearch] = useState('');
  const [attachedImage, setAttachedImage] = useState(null); // {dataUrl, name}
  const [listening, setListening] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [previewImage, setPreviewImage] = useState(null);
  const [imagePrompt, setImagePrompt] = useState('');
  const [generatingImage, setGeneratingImage] = useState(false);
  const [lastGenerated, setLastGenerated] = useState(null);
  const [toast, setToast] = useState('');
  const [theme, setTheme] = useState(() => localStorage.getItem('tutor_theme') || 'dark');
  const [language, setLanguage] = useState(() => localStorage.getItem('tutor_lang') || 'auto');
  const [level, setLevel] = useState(() => localStorage.getItem('tutor_level') || 'beginner');
  const [pluginInputs, setPluginInputs] = useState({});
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const abortRef = useRef(null);
  const imageInputRef = useRef(null);
  const docInputRef = useRef(null);
  const recognitionRef = useRef(null);

  const C = THEMES[theme] || THEMES.dark;

  const showToast = useCallback((msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  }, []);

  useEffect(() => { localStorage.setItem('tutor_theme', theme); }, [theme]);
  useEffect(() => { localStorage.setItem('tutor_lang', language); }, [language]);
  useEffect(() => { localStorage.setItem('tutor_level', level); }, [level]);

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 860px)');
    const onChange = (e) => setIsMobile(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  useEffect(scrollToBottom, [messages, view]);

  const loadSessions = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await studentAPI.listChats(user.id);
      setSessions(res.data.chats || []);
    } catch { /* ignore */ }
  }, [user?.id]);

  const loadProjects = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await studentAPI.listTutorProjects(user.id);
      setProjects(res.data.projects || []);
    } catch { /* ignore */ }
  }, [user?.id]);

  const loadImages = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await studentAPI.listTutorImages(user.id);
      setImages(res.data.images || []);
    } catch { /* ignore */ }
  }, [user?.id]);

  const loadLibrary = useCallback(async () => {
    if (!user?.id) return;
    try {
      const res = await studentAPI.listTutorLibrary(user.id);
      setLibraryItems(res.data.items || []);
    } catch { /* ignore */ }
  }, [user?.id]);

  useEffect(() => { loadSessions(); loadProjects(); }, [loadSessions, loadProjects]);
  useEffect(() => { if (view === 'images') loadImages(); }, [view, loadImages]);
  useEffect(() => { if (view === 'library') { loadLibrary(); loadImages(); loadSessions(); } }, [view, loadLibrary, loadImages, loadSessions]);

  const loadSession = useCallback(async (sessionId) => {
    try {
      const res = await studentAPI.getChat(sessionId);
      setActiveSession(res.data);
      setMessages(res.data.messages || []);
      setView('chat');
      if (isMobile) setMobileOpen(false);
    } catch { /* ignore */ }
  }, [isMobile]);

  const ensureSession = async () => {
    let sessionId = activeSession?.id;
    if (!sessionId) {
      const res = await studentAPI.createChat({ student_id: user.id, title: 'New Chat', project_id: activeProjectId || undefined });
      sessionId = res.data.id;
      setActiveSession({ id: sessionId, title: 'New Chat', messages: [] });
      loadSessions();
    }
    return sessionId;
  };

  const handleNewChat = async (projectId) => {
    if (!user?.id) return;
    try {
      const res = await studentAPI.createChat({ student_id: user.id, title: 'New Chat', project_id: projectId ?? activeProjectId ?? undefined });
      setActiveSession({ id: res.data.id, title: 'New Chat', messages: [], project_id: projectId ?? activeProjectId });
      setMessages([]);
      setInput('');
      setAttachedImage(null);
      setView('chat');
      loadSessions();
      if (isMobile) setMobileOpen(false);
      setTimeout(() => inputRef.current?.focus(), 100);
    } catch { showToast('Could not create a new chat. Please try again.'); }
  };

  const sendText = async (rawText, imageDataUrl) => {
    const msg = (rawText || '').trim();
    if ((!msg && !imageDataUrl) || loading) return;
    let sessionId;
    try {
      sessionId = await ensureSession();
    } catch {
      showToast('Could not start the chat. Please try again.');
      return;
    }
    setMessages((prev) => [...prev, { role: 'user', content: msg || 'Explain this image', id: 'temp-' + Date.now() }]);
    setLoading(true);
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const token = localStorage.getItem('token') || sessionStorage.getItem('token');
      const res = await fetch(`${API_BASE}/student/chats/${sessionId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ message: msg, image_data_url: imageDataUrl || undefined, language, level }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');
      setMessages((prev) => [...prev.slice(0, -1), data.user_message, data.ai_message]);
      setActiveSession((prev) => prev ? { ...prev, title: data.session_title } : prev);
      loadSessions();
    } catch (err) {
      if (controller.signal.aborted) {
        setMessages((prev) => [...prev, { role: 'assistant', content: '⏹ Generation stopped. You can send a new message anytime.', id: 'stopped-' + Date.now() }]);
      } else {
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', content: 'Sorry, I had trouble responding. Please try again.', id: 'error-' + Date.now() },
        ]);
      }
    } finally {
      abortRef.current = null;
      setLoading(false);
      setAttachedImage(null);
    }
  };

  const handleSend = () => {
    if (loading) return;
    const msg = input.trim();
    if (!msg && !attachedImage) return;
    setInput('');
    sendText(msg, attachedImage?.dataUrl);
  };

  const stopGenerating = () => {
    if (abortRef.current) abortRef.current.abort();
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const handleRenameStart = (session) => {
    setRenamingId(session.id);
    setRenameValue(session.title);
  };

  const handleRenameSave = async (sessionId) => {
    if (renameValue.trim()) {
      await studentAPI.updateChat(sessionId, { title: renameValue.trim() });
      setActiveSession((prev) => prev?.id === sessionId ? { ...prev, title: renameValue.trim() } : prev);
      loadSessions();
    }
    setRenamingId(null);
  };

  const handleTogglePin = async (session) => {
    await studentAPI.updateChat(session.id, { is_pinned: !session.is_pinned });
    loadSessions();
  };

  const handleDeleteChat = async (sessionId) => {
    await studentAPI.deleteChat(sessionId);
    if (activeSession?.id === sessionId) {
      setActiveSession(null);
      setMessages([]);
    }
    loadSessions();
  };

  const handleDeleteAllChats = async () => {
    if (!window.confirm('Are you sure you want to delete all chats?')) return;
    await studentAPI.deleteAllChats(user.id);
    setActiveSession(null);
    setMessages([]);
    loadSessions();
  };

  const handleCopyMessage = (content) => {
    navigator.clipboard.writeText(content);
    showToast('Copied to clipboard');
  };

  const handleRegenerate = async () => {
    if (!activeSession?.id || messages.length < 2) return;
    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user');
    if (!lastUserMsg) return;

    setMessages((prev) => prev.slice(0, -1));
    setLoading(true);

    try {
      const res = await studentAPI.sendMessage(activeSession.id, lastUserMsg.content);
      setMessages((prev) => [
        ...prev.slice(0, -1),
        res.data.ai_message,
      ]);
      loadSessions();
    } catch {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: 'Sorry, I had trouble responding.', id: 'error-' + Date.now() },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleClearChat = async () => {
    if (!activeSession?.id) return;
    if (!window.confirm('Clear all messages in this chat?')) return;
    const msgs = messages.filter((m) => m.id && !m.id.toString().startsWith('temp-'));
    for (const m of msgs) {
      try { await studentAPI.deleteMessage(activeSession.id, m.id); } catch { /* ignore */ }
    }
    setMessages([]);
  };

  // ---------- Voice ----------
  // Primary path: record audio with MediaRecorder and transcribe it with
  // the backend Whisper service (works in Chromium browsers that expose a
  // microphone but no built-in SpeechRecognition). The transcript is placed
  // in the input box for the user to verify/edit - never auto-sent.
  const discardRecordingRef = useRef(false);
  const mediaRecorderRef = useRef(null);
  const mediaChunksRef = useRef([]);
  const mediaStreamRef = useRef(null);
  const recordTimerRef = useRef(null);
  const [recordingSec, setRecordingSec] = useState(0);

  const stopMicTracks = () => {
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    if (recordTimerRef.current) { clearInterval(recordTimerRef.current); recordTimerRef.current = null; }
    setRecordingSec(0);
  };

  const startSpeechRecognitionFallback = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      showToast('Voice input is not supported in this browser. Please try Chrome on desktop or Android.');
      return;
    }
    const rec = new SR();
    rec.lang = (language === 'tamil' || language === 'tanglish') ? 'ta-IN' : 'en-IN';
    rec.interimResults = false;
    rec.onresult = (e) => {
      const transcript = e.results[0][0].transcript;
      if (transcript && transcript.trim()) {
        setInput((prev) => (prev ? prev + ' ' : '') + transcript.trim());
        showToast('Voice captured — review the text, then press Send.');
      } else {
        showToast('I could not hear that clearly. Please try again in a quieter place.');
      }
    };
    rec.onend = () => setListening(false);
    rec.onerror = (e) => {
      setListening(false);
      if (e.error === 'not-allowed') showToast('Microphone permission denied. Please allow microphone access in your browser settings.');
      else if (e.error === 'no-speech') showToast('No speech was detected. Please speak closer to the microphone and try again.');
      else showToast('Microphone input failed. Please try again.');
    };
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const toggleListening = async () => {
    if (listening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop(); // onstop handles transcription + cleanup
      } else {
        recognitionRef.current?.stop();
        setListening(false);
      }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      startSpeechRecognitionFallback();
      return;
    }
    let stream;
    const gumPromise = navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    let timeoutId;
    const timeoutPromise = new Promise((_, reject) => {
      timeoutId = setTimeout(() => reject(Object.assign(new Error('permission timeout'), { name: 'TimeoutError' })), 12000);
    });
    try {
      stream = await Promise.race([gumPromise, timeoutPromise]);
      clearTimeout(timeoutId);
    } catch (err) {
      clearTimeout(timeoutId);
      // If permission arrives late after the timeout, release the mic.
      gumPromise.then((s) => s.getTracks().forEach((t) => t.stop())).catch(() => {});
      if (err?.name === 'TimeoutError') {
        showToast('Microphone permission request timed out. Please look for the permission prompt near your browser address bar, allow microphone access, and try again.');
      } else if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        showToast('Microphone permission denied. Please allow microphone access in your browser settings, then try again.');
      } else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
        showToast('No microphone was found on this device.');
      } else {
        showToast('Could not access the microphone. Please check your device and browser settings.');
      }
      return;
    }
    mediaStreamRef.current = stream;
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'].find((m) => { try { return MediaRecorder.isTypeSupported(m); } catch { return false; } });
    const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    mediaRecorderRef.current = recorder;
    mediaChunksRef.current = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) mediaChunksRef.current.push(e.data); };
    discardRecordingRef.current = false;
    recorder.onstop = async () => {
      setListening(false);
      stopMicTracks();
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        mediaChunksRef.current = [];
        showToast('Recording cancelled.');
        return;
      }
      const type = recorder.mimeType || 'audio/webm';
      const ext = type.includes('mp4') ? 'mp4' : type.includes('ogg') ? 'ogg' : 'webm';
      const blob = new Blob(mediaChunksRef.current, { type });
      mediaChunksRef.current = [];
      if (!blob.size || blob.size < 1000) {
        showToast('Recording was too short to recognize. Please hold the mic and speak for a moment.');
        return;
      }
      showToast('Transcribing your voice...');
      try {
        const form = new FormData();
        form.append('file', blob, `speech.${ext}`);
        form.append('language', language);
        const res = await studentAPI.transcribeAudio(form);
        const text = (res.data?.text || '').trim();
        const meaningful = text.replace(/[^\p{L}\p{N}]/gu, '');
        if (!meaningful) {
          showToast('I could not hear that clearly. Please try again — closer to the microphone, with less background noise.');
          return;
        }
        setInput((prev) => (prev ? prev + ' ' : '') + text);
        showToast('Voice transcribed — review/edit the text, then press Send.');
        setTimeout(() => inputRef.current?.focus(), 100);
      } catch (err) {
        showToast(err?.response?.data?.error || 'Speech recognition failed. Please try again.');
      }
    };
    recorder.start();
    setListening(true);
    setRecordingSec(0);
    recordTimerRef.current = setInterval(() => setRecordingSec((s) => s + 1), 1000);
  };

  const toggleSpeak = (msg) => {
    if (speakingId === msg.id) {
      window.speechSynthesis?.cancel();
      setSpeakingId(null);
      return;
    }
    if (!('speechSynthesis' in window)) {
      showToast('Text-to-speech is not supported in this browser.');
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(stripForSpeech(msg.content));
    utter.lang = (language === 'tamil' || language === 'tanglish') ? 'ta-IN' : 'en-IN';
    utter.onend = () => setSpeakingId(null);
    utter.onerror = () => setSpeakingId(null);
    setSpeakingId(msg.id);
    window.speechSynthesis.speak(utter);
  };

  // ---------- Attachments ----------
  // Read an image file to a data URL, downscaling very large screenshots
  // (max 1568px JPEG) so the vision API request stays small and reliable.
  const imageFileToDataUrl = (file) => new Promise((resolve, reject) => {
    if (file.size <= 3 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 1568;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch (err) {
        reject(err);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = reject;
    img.src = url;
  });

  const handleImageFile = async (file) => {
    if (!file) return false;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    const lowerName = (file.name || '').toLowerCase();
    if (!allowedTypes.includes(file.type) && !/\.(jpe?g|png|webp)$/.test(lowerName)) {
      showToast('Only JPG, JPEG, PNG or WEBP images are supported.');
      return false;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast('Image is too large. Please upload an image smaller than 10 MB.');
      return false;
    }
    try {
      const dataUrl = await imageFileToDataUrl(file);
      setAttachedImage({ dataUrl, name: file.name });
      return true;
    } catch {
      showToast('Could not read that image. Please try another file.');
      return false;
    }
  };

  const onPickImage = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) handleImageFile(file);
  };

  const [dragOver, setDragOver] = useState(false);
  const onDropImage = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = [...(e.dataTransfer?.files || [])].find((f) => f.type.startsWith('image/'));
    if (!file) {
      showToast('Please drop an image file (JPG, PNG or WEBP).');
      return;
    }
    handleImageFile(file);
  };

  const onPickDocument = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    showToast(`Reading ${file.name}...`);
    try {
      const res = await studentAPI.extractTutorDocument(form);
      const note = res.data.truncated ? '\n[Document is long; only the first part was taken.]' : '';
      setInput((prev) => `${prev ? prev + '\n\n' : ''}Please explain / summarize this document in simple steps:\n\n[Document: ${res.data.filename}]${note}\n${res.data.text}`);
      showToast('Document added to your message — press Send.');
    } catch (err) {
      showToast(err?.response?.data?.error || 'Could not read this document.');
    }
  };

  // ---------- Projects / Library / Images ----------
  const handleCreateProject = async () => {
    const name = window.prompt('Project name (e.g. Java Lab, Maths Practice):');
    if (!name || !name.trim()) return;
    try {
      await studentAPI.createTutorProject({ student_id: user.id, name: name.trim() });
      loadProjects();
      showToast('Project created');
    } catch { showToast('Could not create the project.'); }
  };

  const handleDeleteProject = async (project) => {
    if (!window.confirm(`Delete project "${project.name}"? Its chats will move back to Recent.`)) return;
    try {
      await studentAPI.deleteTutorProject(project.id);
      if (activeProjectId === project.id) setActiveProjectId(null);
      loadProjects();
      loadSessions();
    } catch { showToast('Could not delete the project.'); }
  };

  const handleSaveToLibrary = async (msg) => {
    const info = imageInfoFromContent(msg.content);
    try {
      if (info) {
        await studentAPI.saveTutorLibraryItem({ student_id: user.id, kind: 'image', title: info.alt || 'Generated image', content: msg.content, image_filename: info.filename });
      } else {
        const firstLine = stripForSpeech(msg.content).slice(0, 80);
        await studentAPI.saveTutorLibraryItem({ student_id: user.id, kind: 'note', title: firstLine || 'Saved note', content: msg.content });
      }
      showToast('Saved to Library');
      loadLibrary();
    } catch { showToast('Could not save to the Library.'); }
  };

  const handleRegenerateImage = async (prompt, sessionId) => {
    showToast('Generating a new image... this can take a moment.');
    try {
      const res = await studentAPI.generateImage({ student_id: user.id, prompt, session_id: sessionId || undefined });
      if (res.data.ai_message) {
        setMessages((prev) => [...prev, res.data.ai_message]);
        setView('chat');
      }
      loadImages();
      showToast('New image generated');
    } catch (err) {
      showToast(err?.response?.data?.error || 'Image generation failed. Please try again.');
    }
  };

  const handleGenerateFromImages = async () => {
    const prompt = imagePrompt.trim();
    if (!prompt || generatingImage) return;
    setGeneratingImage(true);
    try {
      const res = await studentAPI.generateImage({ student_id: user.id, prompt });
      setLastGenerated(res.data.image);
      setImagePrompt('');
      loadImages();
      showToast('Image generated from your prompt');
    } catch (err) {
      showToast(err?.response?.data?.error || 'Image generation failed. Please try again in a minute.');
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleDeleteImage = async (image) => {
    if (!window.confirm('Delete this generated image?')) return;
    try {
      await studentAPI.deleteTutorImage(image.id);
      loadImages();
      loadLibrary();
    } catch { showToast('Could not delete the image.'); }
  };

  // ---------- Session grouping ----------
  const pinnedSessions = sessions.filter((s) => s.is_pinned);
  const visibleSessions = sessions.filter((s) => !activeProjectId || s.project_id === activeProjectId);
  const filteredSessions = visibleSessions.filter((s) => {
    if (!searchTerm) return true;
    return s.title.toLowerCase().includes(searchTerm.toLowerCase());
  });

  const today = new Date().toDateString();
  const yesterday = new Date(Date.now() - 86400000).toDateString();
  const groupOf = (s) => {
    const date = s.updated_at ? new Date(s.updated_at).toDateString() : '';
    if (date === today) return 'Today';
    if (date === yesterday) return 'Yesterday';
    return 'Older';
  };
  const groupedSessions = filteredSessions.reduce((acc, s) => {
    const group = groupOf(s);
    acc[group] = acc[group] || [];
    acc[group].push(s);
    return acc;
  }, {});

  const chatItemProps = (s) => ({
    session: s, active: activeSession?.id === s.id,
    onClick: () => loadSession(s.id),
    onRename: () => handleRenameStart(s),
    onTogglePin: () => handleTogglePin(s),
    onDelete: () => handleDeleteChat(s.id),
    isRenaming: renamingId === s.id,
    renameValue, setRenameValue,
    onRenameSave: () => handleRenameSave(s.id),
    onRenameCancel: () => setRenamingId(null),
    C,
  });

  const renderChatList = (list) => list.map((s) => <ChatItem key={s.id} {...chatItemProps(s)} />);

  const navBtnStyle = (active) => ({
    width: '100%', display: 'flex', alignItems: 'center', gap: 10, padding: '9px 12px',
    borderRadius: 8, border: 'none', cursor: 'pointer', fontSize: 13.5, textAlign: 'left',
    background: active ? C.hover : 'transparent', color: C.text,
  });

  const filteredLibrary = libraryItems.filter((it) => {
    if (!librarySearch) return true;
    const q = librarySearch.toLowerCase();
    return (it.title || '').toLowerCase().includes(q) || (it.content || '').toLowerCase().includes(q);
  });
  const filteredImages = images.filter((im) => {
    if (!librarySearch) return true;
    return (im.prompt || '').toLowerCase().includes(librarySearch.toLowerCase());
  });

  const sidebarVisible = isMobile ? mobileOpen : sidebarOpen;

  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user');
  const loadingLabel = lastUserMessage && (lastUserMessage.content || '').includes('/tutor-images/up_')
    ? 'AI Tutor is analyzing your image...'
    : lastUserMessage && /\b(draw|generate|create|design|make)\b.*\b(image|diagram|illustration|drawing|poster|wallpaper|landscape|painting|character)\b|\b(another version|more realistic|background)\b/i.test(lastUserMessage.content || '')
      ? 'AI Tutor is generating your image... (this can take up to a minute)'
      : 'AI Tutor is thinking...';

  return (
    <div style={{ display: 'flex', height: '100vh', background: C.main, color: C.text, fontFamily: "'Segoe UI',sans-serif", position: 'relative' }}>
      {/* ===== Sidebar ===== */}
      {sidebarVisible && (
        <div style={{
          display: 'flex', flexDirection: 'column', background: C.side,
          ...(isMobile
            ? { position: 'fixed', left: 0, top: 0, height: '100vh', width: 270, zIndex: 1100, boxShadow: '0 0 40px rgba(0,0,0,0.45)' }
            : { width: 260, minWidth: 260 }),
          borderRight: `1px solid ${C.border}`,
        }}>
          <div style={{ padding: '12px 12px 4px', display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{ width: 28, height: 28, borderRadius: 7, background: 'linear-gradient(135deg, #667eea, #764ba2)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <i className="bi bi-robot text-white" style={{ fontSize: 14 }}></i>
            </div>
            <div style={{ fontSize: 13.5, fontWeight: 700, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>PadiMate AI Tutor</div>
            <button onClick={() => { if (isMobile) setMobileOpen(false); else setSidebarOpen(false); }} title="Close sidebar"
              style={{ background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 15, padding: 4 }}>
              <i className="bi bi-layout-sidebar-inset-reverse"></i>
            </button>
          </div>

          <div style={{ padding: '10px 12px 4px' }}>
            <button onClick={() => handleNewChat(activeProjectId)} style={{
              width: '100%', padding: '10px 12px', borderRadius: 999, border: `1px solid ${C.border}`,
              background: 'transparent', color: C.text, cursor: 'pointer', fontSize: 13.5,
              display: 'flex', alignItems: 'center', gap: 10,
            }}
              onMouseEnter={(e) => { e.currentTarget.style.background = C.hover; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
              <i className="bi bi-pencil-square"></i> New chat
            </button>
          </div>

          <div style={{ padding: '8px 8px 4px', display: 'flex', flexDirection: 'column', gap: 2 }}>
            <button style={navBtnStyle(view === 'images')} onClick={() => { setView('images'); if (isMobile) setMobileOpen(false); }}>
              <i className="bi bi-image"></i> Images
            </button>
            <button style={navBtnStyle(view === 'library')} onClick={() => { setView('library'); if (isMobile) setMobileOpen(false); }}>
              <i className="bi bi-collection"></i> Library
            </button>
            <button style={navBtnStyle(view === 'plugins')} onClick={() => { setView('plugins'); if (isMobile) setMobileOpen(false); }}>
              <i className="bi bi-grid"></i> Plugins
            </button>
            <div style={{ position: 'relative' }}>
              <button style={navBtnStyle(false)} onClick={() => setMoreOpen((v) => !v)}>
                <i className="bi bi-three-dots"></i> More
                <i className={`bi ${moreOpen ? 'bi-chevron-up' : 'bi-chevron-down'} ms-auto`} style={{ fontSize: 11 }}></i>
              </button>
              {moreOpen && (
                <div style={{ margin: '4px 4px 4px 34px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <button style={navBtnStyle(false)} onClick={() => { setShowSettings(true); setMoreOpen(false); }}>
                    <i className="bi bi-gear"></i> Settings
                  </button>
                  <button style={navBtnStyle(false)} onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>
                    <i className={`bi ${theme === 'dark' ? 'bi-sun' : 'bi-moon'}`}></i> {theme === 'dark' ? 'Light theme' : 'Dark theme'}
                  </button>
                </div>
              )}
            </div>
          </div>

          <div style={{ padding: '0 12px 8px' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: 6, background: C.input,
              borderRadius: 8, padding: '6px 10px',
            }}>
              <i className="bi bi-search" style={{ color: C.faint, fontSize: 13 }}></i>
              <input
                type="text" placeholder="Search chats..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{ flex: 1, background: 'transparent', border: 'none', outline: 'none', color: C.text, fontSize: 13, minWidth: 0 }}
              />
            </div>
          </div>

          <div style={{ flex: 1, overflow: 'auto', padding: '0 8px' }}>
            {pinnedSessions.length > 0 && !activeProjectId && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ fontSize: 11, color: C.faint, padding: '4px 8px', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>Pinned</div>
                {pinnedSessions.filter((s) => !searchTerm || s.title.toLowerCase().includes(searchTerm.toLowerCase())).map((s) => <ChatItem key={s.id} {...chatItemProps(s)} />)}
              </div>
            )}

            <div style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', padding: '4px 8px' }}>
                <span style={{ fontSize: 11, color: C.faint, textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600, flex: 1 }}>Projects</span>
                <button onClick={handleCreateProject} title="New project" style={{ background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 13, padding: 2 }}>
                  <i className="bi bi-plus-lg"></i>
                </button>
              </div>
              {projects.length === 0 && <div style={{ fontSize: 12, color: C.faint, padding: '0 8px 4px' }}>No projects yet — group chats by subject.</div>}
              {projects.map((p) => {
                const count = sessions.filter((s) => s.project_id === p.id).length;
                return (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                    <button onClick={() => { setActiveProjectId(activeProjectId === p.id ? null : p.id); setView('chat'); if (isMobile) setMobileOpen(false); }}
                      style={{ ...navBtnStyle(activeProjectId === p.id), flex: 1, minWidth: 0 }}>
                      <i className="bi bi-folder"></i>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>{p.name}</span>
                      <span style={{ fontSize: 11, color: C.faint }}>{count}</span>
                    </button>
                    <button onClick={() => handleDeleteProject(p)} title="Delete project" style={{ background: 'transparent', border: 'none', color: C.faint, cursor: 'pointer', fontSize: 12, padding: 4 }}>
                      <i className="bi bi-x-lg"></i>
                    </button>
                  </div>
                );
              })}
              {activeProjectId && (
                <button onClick={() => setActiveProjectId(null)} style={{ ...navBtnStyle(false), fontSize: 12, color: C.muted }}>
                  <i className="bi bi-arrow-left"></i> All chats
                </button>
              )}
            </div>

            {['Today', 'Yesterday', 'Older'].map((group) => {
              const items = groupedSessions[group] || [];
              if (!items.length) return null;
              return (
                <div key={group} style={{ marginBottom: 12 }}>
                  <div style={{ fontSize: 11, color: C.faint, padding: '4px 8px', textTransform: 'uppercase', letterSpacing: 0.5, fontWeight: 600 }}>
                    {activeProjectId ? 'Recent in project' : group}
                  </div>
                  {renderChatList(items)}
                </div>
              );
            })}

            {filteredSessions.length === 0 && (
              <div style={{ textAlign: 'center', padding: 24, color: C.faint, fontSize: 13 }}>
                {searchTerm ? 'No chats found' : activeProjectId ? 'No chats in this project yet' : 'No conversations yet'}
              </div>
            )}
          </div>

          <div style={{ padding: '8px', borderTop: `1px solid ${C.border}` }}>
            <button onClick={handleDeleteAllChats} style={{
              width: '100%', padding: '8px', borderRadius: 6, border: 'none',
              background: 'transparent', color: 'rgba(239,68,68,0.8)', cursor: 'pointer', fontSize: 12,
              display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6,
            }}
              onMouseEnter={(e) => { e.currentTarget.style.background = C.hover; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}>
              <i className="bi bi-trash3"></i> Delete all chats
            </button>
          </div>
        </div>
      )}
      {isMobile && mobileOpen && (
        <div onClick={() => setMobileOpen(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1090 }}></div>
      )}

      {/* ===== Main area ===== */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
        <div style={{ padding: '8px 16px', borderBottom: `1px solid ${C.border}`, display: 'flex', alignItems: 'center', gap: 10 }}>
          <button onClick={() => { if (isMobile) setMobileOpen(!mobileOpen); else setSidebarOpen(!sidebarOpen); }} style={{
            background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 18, padding: 4,
          }}>
            <i className={`bi ${(!isMobile && sidebarOpen) || (isMobile && mobileOpen) ? 'bi-layout-sidebar-inset-reverse' : 'bi-layout-sidebar-inset'}`}></i>
          </button>
          <div style={{ flex: 1, fontSize: 14, fontWeight: 600, color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {view === 'chat' ? (activeSession?.title || 'AI Tutor') : view === 'images' ? 'Generated Images' : view === 'library' ? 'Library' : 'Plugins'}
          </div>
          {view === 'chat' && activeSession && messages.length > 0 && (
            <button onClick={handleClearChat} title="Clear chat" style={{ background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 14, padding: 4 }}>
              <i className="bi bi-eraser"></i>
            </button>
          )}
        </div>

        {view === 'chat' && (
          <>
            <div style={{ flex: 1, overflow: 'auto', padding: '0' }}>
              {messages.length === 0 && !loading && (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '100%', textAlign: 'center', padding: 24 }}>
                  <div style={{ width: 48, height: 48, borderRadius: 12, background: 'linear-gradient(135deg, #667eea, #764ba2)', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
                    <i className="bi bi-robot text-white" style={{ fontSize: 22 }}></i>
                  </div>
                  <h4 style={{ fontWeight: 600, marginBottom: 4, color: C.text, fontSize: 20 }}>How can I help you learn today?</h4>
                  <p style={{ color: C.muted, fontSize: 13, maxWidth: 460, marginBottom: 20 }}>
                    Ask in English, Tamil or Tanglish — concepts, maths steps, code with line-by-line explanation, MCQs, exam answers, or generate an image.
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 10, width: '100%', maxWidth: 700 }}>
                    {SUGGESTIONS.map((s) => (
                      <button key={s.title} onClick={() => { if (s.focusInput) { setInput('Create a '); setTimeout(() => inputRef.current?.focus(), 100); } else { sendText(s.prompt); } }}
                        style={{ textAlign: 'left', padding: '12px 14px', borderRadius: 12, border: `1px solid ${C.border}`, background: C.card, color: C.text, cursor: 'pointer' }}
                        onMouseEnter={(e) => { e.currentTarget.style.background = C.hover; }}
                        onMouseLeave={(e) => { e.currentTarget.style.background = C.card; }}>
                        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 2 }}><i className={`bi ${s.icon} me-2`} style={{ color: '#818CF8' }}></i>{s.title}</div>
                        <div style={{ fontSize: 12, color: C.muted }}>{s.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div style={{ maxWidth: 800, margin: '0 auto', padding: '24px 16px' }}>
                {messages.map((msg, i) => {
                  const imgInfo = msg.role === 'assistant' ? imageInfoFromContent(msg.content) : null;
                  return (
                    <div key={msg.id || i} style={{ marginBottom: 20 }}>
                      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                        <div style={{
                          width: 30, height: 30, borderRadius: 4, flexShrink: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14,
                          background: msg.role === 'assistant' ? 'linear-gradient(135deg, #667eea, #764ba2)' : C.input,
                          color: '#fff',
                        }}>
                          <i className={`bi ${msg.role === 'assistant' ? 'bi-robot' : 'bi-person'}`}></i>
                        </div>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 4, color: C.muted }}>
                            {msg.role === 'assistant' ? 'AI Tutor' : 'You'}
                          </div>
                          <div style={{ fontSize: 14, lineHeight: 1.6, color: C.text }}>
                            <MarkdownRenderer content={msg.content} />
                          </div>
                          {msg.role === 'assistant' && (
                            <div style={{ marginTop: 8, display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                              <button onClick={() => handleCopyMessage(msg.content)} title="Copy response" style={iconBtnStyle(C)}>
                                <i className="bi bi-clipboard"></i>
                              </button>
                              <button onClick={() => toggleSpeak(msg)} title={speakingId === msg.id ? 'Stop reading' : 'Read aloud'} style={{ ...iconBtnStyle(C), color: speakingId === msg.id ? '#ef4444' : undefined }}>
                                <i className={`bi ${speakingId === msg.id ? 'bi-stop-fill' : 'bi-volume-up'}`}></i>
                              </button>
                              <button onClick={() => handleSaveToLibrary(msg)} title="Save to Library" style={iconBtnStyle(C)}>
                                <i className="bi bi-bookmark"></i>
                              </button>
                              {imgInfo && (
                                <>
                                  <button onClick={() => setPreviewImage({ url: imgInfo.url, prompt: imgInfo.alt })} title="Preview image" style={iconBtnStyle(C)}>
                                    <i className="bi bi-eye"></i>
                                  </button>
                                  <a href={imgInfo.url} download={imgInfo.filename} target="_blank" rel="noopener noreferrer" title="Download image" style={{ ...iconBtnStyle(C), display: 'inline-flex', alignItems: 'center' }}>
                                    <i className="bi bi-download"></i>
                                  </a>
                                  <button onClick={() => handleRegenerateImage(imgInfo.alt, activeSession?.id)} title="Regenerate image" style={iconBtnStyle(C)}>
                                    <i className="bi bi-arrow-clockwise"></i>
                                  </button>
                                </>
                              )}
                              {i === messages.length - 1 && (
                                <button onClick={handleRegenerate} disabled={loading} title="Regenerate response" style={iconBtnStyle(C)}>
                                  <i className="bi bi-arrow-repeat"></i>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
                {loading && (
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', marginBottom: 20 }}>
                    <div style={{ width: 30, height: 30, borderRadius: 4, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'linear-gradient(135deg, #667eea, #764ba2)', color: '#fff', fontSize: 14 }}>
                      <i className="bi bi-robot"></i>
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8, color: C.muted }}>{loadingLabel}</div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <span className="spinner-grow spinner-grow-sm" style={{ width: 8, height: 8, color: '#667eea', animationDuration: '0.6s' }}></span>
                        <span className="spinner-grow spinner-grow-sm" style={{ width: 8, height: 8, color: '#667eea', animationDuration: '0.6s', animationDelay: '0.15s' }}></span>
                        <span className="spinner-grow spinner-grow-sm" style={{ width: 8, height: 8, color: '#667eea', animationDuration: '0.6s', animationDelay: '0.3s' }}></span>
                      </div>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>
            </div>

            <div style={{ padding: '12px 16px 20px', borderTop: `1px solid ${C.border}`, borderRadius: dragOver ? 0 : 0, outline: dragOver ? '2px dashed #818CF8' : 'none', outlineOffset: -6 }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={onDropImage}>
              <div style={{ maxWidth: 800, margin: '0 auto' }}>
                {attachedImage && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                    <img src={attachedImage.dataUrl} alt="" style={{ width: 44, height: 44, objectFit: 'cover', borderRadius: 8, border: `1px solid ${C.border}` }} />
                    <span style={{ fontSize: 12, color: C.muted }}>{attachedImage.name}</span>
                    <button onClick={() => setAttachedImage(null)} title="Remove image" style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer', fontSize: 14 }}>
                      <i className="bi bi-x-circle"></i>
                    </button>
                  </div>
                )}
                {listening && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, fontSize: 12.5, color: '#ef4444' }}>
                    <span className="spinner-grow spinner-grow-sm" style={{ width: 9, height: 9, color: '#ef4444' }}></span>
                    Recording… {Math.floor(recordingSec / 60)}:{String(recordingSec % 60).padStart(2, '0')} — tap the microphone to stop and transcribe
                    <button type="button" onClick={() => { discardRecordingRef.current = true; if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') mediaRecorderRef.current.stop(); else { setListening(false); stopMicTracks(); } }}
                      style={{ background: 'transparent', border: `1px solid ${C.border}`, color: C.text, borderRadius: 999, fontSize: 11.5, padding: '3px 12px', cursor: 'pointer', marginLeft: 6 }}>
                      <i className="bi bi-x-lg me-1"></i>Cancel recording
                    </button>
                  </div>
                )}
                <div style={{
                  display: 'flex', alignItems: 'flex-end', gap: 4, background: C.input,
                  borderRadius: 24, border: `1px solid ${C.border}`, padding: '6px 8px',
                }}>
                  <input ref={imageInputRef} type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={onPickImage} style={{ display: 'none' }} />
                  <input ref={docInputRef} type="file" accept=".pdf,.txt,.md" onChange={onPickDocument} style={{ display: 'none' }} />
                  <button onClick={() => imageInputRef.current?.click()} title="Upload image" style={iconBtnStyle(C)}>
                    <i className="bi bi-image"></i>
                  </button>
                  <button onClick={() => docInputRef.current?.click()} title="Upload document (PDF/TXT)" style={iconBtnStyle(C)}>
                    <i className="bi bi-paperclip"></i>
                  </button>
                  <button onClick={toggleListening} title="Voice input" style={{ ...iconBtnStyle(C), color: listening ? '#ef4444' : undefined }}>
                    <i className={`bi ${listening ? 'bi-mic-fill' : 'bi-mic'}`}></i>
                  </button>
                  <input
                    ref={inputRef}
                    type="text"
                    placeholder={listening ? 'Listening... speak now' : 'Message AI Tutor... (try: Draw OSI model diagram)'}
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    onKeyDown={handleKeyDown}
                    style={{
                      flex: 1, background: 'transparent', border: 'none', outline: 'none',
                      color: C.text, fontSize: 14, padding: '10px 4px', minWidth: 0,
                    }}
                  />
                  {loading ? (
                    <button onClick={stopGenerating} title="Stop generating" style={{
                      background: '#ef4444', border: 'none', color: '#fff', cursor: 'pointer',
                      fontSize: 14, width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <i className="bi bi-stop-fill"></i>
                    </button>
                  ) : (
                    <button onClick={handleSend} disabled={!input.trim() && !attachedImage} title="Send" style={{
                      background: (!input.trim() && !attachedImage) ? 'transparent' : 'linear-gradient(135deg, #667eea, #764ba2)',
                      border: 'none', color: (!input.trim() && !attachedImage) ? C.faint : '#fff',
                      cursor: (!input.trim() && !attachedImage) ? 'default' : 'pointer', fontSize: 15,
                      width: 36, height: 36, borderRadius: '50%', flexShrink: 0,
                      display: 'flex', alignItems: 'center', justifyContent: 'center',
                    }}>
                      <i className="bi bi-arrow-up"></i>
                    </button>
                  )}
                </div>
                <div style={{ fontSize: 11, color: C.faint, textAlign: 'center', marginTop: 8 }}>
                  AI Tutor can make mistakes. Verify important answers — {level} level · {language === 'auto' ? 'Auto language' : language}
                </div>
              </div>
            </div>
          </>
        )}

        {view === 'images' && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px 16px' }}>
            <div style={{ maxWidth: 1000, margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                <h5 style={{ margin: 0, fontWeight: 700 }}>Generated Images</h5>
                <input value={librarySearch} onChange={(e) => setLibrarySearch(e.target.value)} placeholder="Search images..."
                  style={{ background: C.input, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 13, padding: '7px 12px', width: 230 }} />
                <button onClick={loadImages} style={smallBtnStyle(C)}><i className="bi bi-arrow-clockwise me-1"></i>Refresh</button>
              </div>

              {/* Free-prompt image generator: uses the student's own words */}
              <div style={{ border: `1px solid ${C.border}`, borderRadius: 16, background: C.card, padding: 16, marginBottom: 20 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, marginBottom: 4 }}><i className="bi bi-stars me-2" style={{ color: '#818CF8' }}></i>Generate any image</div>
                <p style={{ fontSize: 12.5, color: C.muted, margin: '0 0 10px' }}>
                  Describe anything in your own words — a logo, a portrait, a city, a diagram, a poster. The image is generated from your exact prompt.
                </p>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <input value={imagePrompt} onChange={(e) => setImagePrompt(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter') handleGenerateFromImages(); }}
                    placeholder="e.g. A futuristic city skyline at night, cinematic lighting"
                    style={{ flex: 1, minWidth: 240, background: C.input, border: `1px solid ${C.border}`, borderRadius: 10, color: C.text, fontSize: 13.5, padding: '10px 14px', outline: 'none' }} />
                  <button onClick={handleGenerateFromImages} disabled={generatingImage || !imagePrompt.trim()}
                    className="btn btn-sm" style={{ background: 'linear-gradient(135deg, #667eea, #764ba2)', border: 'none', color: '#fff', borderRadius: 10, fontSize: 13, padding: '9px 18px', opacity: (!imagePrompt.trim() || generatingImage) ? 0.55 : 1 }}>
                    {generatingImage ? <span><span className="spinner-border spinner-border-sm me-2"></span>Generating...</span> : <span><i className="bi bi-magic-wand me-1"></i>Generate Image</span>}
                  </button>
                </div>
                {generatingImage && <div style={{ fontSize: 12, color: C.muted, marginTop: 8 }}>Generating from your prompt (this can take up to a minute)...</div>}
                {lastGenerated && (
                  <div style={{ marginTop: 14 }}>
                    <img src={lastGenerated.url} alt={lastGenerated.prompt} onClick={() => setPreviewImage({ url: lastGenerated.url, prompt: lastGenerated.prompt })}
                      style={{ maxWidth: '100%', maxHeight: 380, borderRadius: 12, cursor: 'pointer', display: 'block', border: `1px solid ${C.border}` }} />
                    <div style={{ fontSize: 12, color: C.muted, marginTop: 6 }}>Prompt: {lastGenerated.prompt}</div>
                  </div>
                )}
              </div>

              {images.length === 0 ? (
                <div style={{ textAlign: 'center', color: C.muted, padding: 40 }}>
                  <i className="bi bi-image" style={{ fontSize: 40, color: C.faint }}></i>
                  <p style={{ marginTop: 12 }}>No images yet. Describe any image above, or ask in chat — for example "Create a professional logo for a bakery".</p>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14 }}>
                  {filteredImages.map((im) => (
                    <div key={im.id} style={{ border: `1px solid ${C.border}`, borderRadius: 12, overflow: 'hidden', background: C.card }}>
                      <img src={im.url} alt={im.prompt} onClick={() => setPreviewImage({ url: im.url, prompt: im.prompt })}
                        style={{ width: '100%', height: 180, objectFit: 'cover', cursor: 'pointer', display: 'block' }} />
                      <div style={{ padding: '8px 10px' }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={im.prompt}>{im.prompt}</div>
                        <div style={{ fontSize: 11, color: C.faint }}>{im.created_at ? new Date(im.created_at).toLocaleString() : ''}</div>
                        <div style={{ display: 'flex', gap: 4, marginTop: 6 }}>
                          <a href={im.url} download={im.filename} target="_blank" rel="noopener noreferrer" title="Download" style={iconBtnStyle(C)}><i className="bi bi-download"></i></a>
                          <button onClick={() => handleRegenerateImage(im.prompt, im.session_id || activeSession?.id)} title="Regenerate" style={iconBtnStyle(C)}><i className="bi bi-arrow-clockwise"></i></button>
                          <button onClick={() => handleDeleteImage(im)} title="Delete" style={{ ...iconBtnStyle(C), color: '#ef4444' }}><i className="bi bi-trash"></i></button>
                        </div>
                      </div>
                    </div>
                  ))}
                  {filteredImages.length === 0 && <p style={{ color: C.muted }}>No images match your search.</p>}
                </div>
              )}
            </div>
          </div>
        )}

        {view === 'library' && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px 16px' }}>
            <div style={{ maxWidth: 900, margin: '0 auto' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
                <h5 style={{ margin: 0, fontWeight: 700 }}>Library</h5>
                <input value={librarySearch} onChange={(e) => setLibrarySearch(e.target.value)} placeholder="Search library..."
                  style={{ background: C.input, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 13, padding: '7px 12px', width: 230 }} />
                <button onClick={() => { loadLibrary(); loadImages(); loadSessions(); }} style={smallBtnStyle(C)}><i className="bi bi-arrow-clockwise me-1"></i>Refresh</button>
              </div>

              <h6 style={{ color: C.muted, fontWeight: 700, margin: '8px 0 10px' }}>Saved notes &amp; images</h6>
              {filteredLibrary.length === 0 ? (
                <p style={{ color: C.muted, fontSize: 13 }}>Nothing saved yet — use the bookmark button on any AI Tutor reply to save it here.</p>
              ) : filteredLibrary.map((it) => (
                <div key={it.id} style={{ border: `1px solid ${C.border}`, borderRadius: 12, background: C.card, padding: '12px 14px', marginBottom: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                    <span className="badge" style={{ background: it.kind === 'image' ? '#7c3aed' : '#2563eb', fontSize: 10 }}>{it.kind}</span>
                    <span style={{ fontSize: 13, fontWeight: 600, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.title || 'Saved item'}</span>
                    <button onClick={async () => { await studentAPI.deleteTutorLibraryItem(it.id); loadLibrary(); }} title="Delete" style={{ ...iconBtnStyle(C), color: '#ef4444' }}><i className="bi bi-trash"></i></button>
                  </div>
                  {it.image_url && <img src={it.image_url} alt={it.title} onClick={() => setPreviewImage({ url: it.image_url, prompt: it.title })} style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 10, cursor: 'pointer', display: 'block', marginBottom: 6 }} />}
                  <div style={{ fontSize: 12.5, color: C.muted, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{stripForSpeech(it.content)}</div>
                </div>
              ))}

              <h6 style={{ color: C.muted, fontWeight: 700, margin: '20px 0 10px' }}>Generated images</h6>
              {images.length === 0 ? <p style={{ color: C.muted, fontSize: 13 }}>No generated images yet.</p> : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
                  {images.slice(0, 8).map((im) => (
                    <img key={im.id} src={im.url} alt={im.prompt} title={im.prompt} onClick={() => setPreviewImage({ url: im.url, prompt: im.prompt })}
                      style={{ width: '100%', height: 140, objectFit: 'cover', borderRadius: 12, cursor: 'pointer', border: `1px solid ${C.border}` }} />
                  ))}
                </div>
              )}

              <h6 style={{ color: C.muted, fontWeight: 700, margin: '20px 0 10px' }}>Conversations</h6>
              {sessions.filter((s) => !librarySearch || s.title.toLowerCase().includes(librarySearch.toLowerCase())).slice(0, 20).map((s) => (
                <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 8, border: `1px solid ${C.border}`, background: C.card, marginBottom: 8 }}>
                  <i className="bi bi-chat-dots" style={{ color: C.faint }}></i>
                  <span style={{ flex: 1, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.title}</span>
                  <button onClick={() => loadSession(s.id)} style={smallBtnStyle(C)}>Open</button>
                  <button onClick={() => handleDeleteChat(s.id)} title="Delete chat" style={{ ...iconBtnStyle(C), color: '#ef4444' }}><i className="bi bi-trash"></i></button>
                </div>
              ))}
            </div>
          </div>
        )}

        {view === 'plugins' && (
          <div style={{ flex: 1, overflow: 'auto', padding: '20px 16px' }}>
            <div style={{ maxWidth: 1000, margin: '0 auto' }}>
              <h5 style={{ fontWeight: 700, marginBottom: 4 }}>Plugins</h5>
              <p style={{ color: C.muted, fontSize: 13, marginBottom: 18 }}>Each plugin runs a real task through the AI Tutor and opens it in your chat.</p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 14 }}>
                <PluginCard C={C} icon="bi-filetype-pdf" title="PDF Summarizer" desc="Upload a PDF or TXT document and get a simple step-by-step summary.">
                  <input type="file" accept=".pdf,.txt,.md" onChange={onPickDocument} style={{ fontSize: 12, color: C.muted, width: '100%' }} />
                  <div style={{ fontSize: 11.5, color: C.faint }}>The extracted text is added to your chat input — press Send to summarize.</div>
                </PluginCard>

                <PluginCard C={C} icon="bi-question-circle" title="Quiz Generator" desc="Generate MCQs with an answer key.">
                  <input value={pluginInputs.topic || ''} onChange={(e) => setPluginInputs((p) => ({ ...p, topic: e.target.value }))} placeholder="Topic (e.g. Photosynthesis)"
                    style={pluginInputStyle(C)} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select value={pluginInputs.count || '5'} onChange={(e) => setPluginInputs((p) => ({ ...p, count: e.target.value }))} style={{ ...pluginInputStyle(C), width: 90 }}>
                      {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} MCQs</option>)}
                    </select>
                    <button style={smallBtnStyle(C)} onClick={() => {
                      const topic = (pluginInputs.topic || '').trim();
                      if (!topic) { showToast('Enter a topic first'); return; }
                      setView('chat');
                      setTimeout(() => sendText(`Generate ${pluginInputs.count || 5} MCQs on "${topic}" for a student. Show the questions with options A-D first, then give the answer key with a one-line explanation for each at the end.`), 250);
                    }}>Generate</button>
                  </div>
                </PluginCard>

                <PluginCard C={C} icon="bi-code-slash" title="Code Assistant" desc="Write or debug code in Java, Python, C and more — explained line by line.">
                  <textarea value={pluginInputs.code || ''} onChange={(e) => setPluginInputs((p) => ({ ...p, code: e.target.value }))} placeholder="What do you want to code? (e.g. Java program for banking system)"
                    rows={2} style={{ ...pluginInputStyle(C), resize: 'vertical' }} />
                  <button style={smallBtnStyle(C)} onClick={() => {
                    const q = (pluginInputs.code || '').trim();
                    if (!q) { showToast('Describe the program first'); return; }
                    setView('chat');
                    setTimeout(() => sendText(`Write a complete program: ${q}. Give runnable code, then explain it line by line in simple English, then show example input and output.`), 250);
                  }}>Write code</button>
                </PluginCard>

                <PluginCard C={C} icon="bi-calculator" title="Math Solver" desc="Step-by-step solutions for aptitude and maths problems.">
                  <textarea value={pluginInputs.math || ''} onChange={(e) => setPluginInputs((p) => ({ ...p, math: e.target.value }))} placeholder="Paste your maths / aptitude problem"
                    rows={2} style={{ ...pluginInputStyle(C), resize: 'vertical' }} />
                  <button style={smallBtnStyle(C)} onClick={() => {
                    const q = (pluginInputs.math || '').trim();
                    if (!q) { showToast('Paste a problem first'); return; }
                    setView('chat');
                    setTimeout(() => sendText(`Solve this step by step in simple English, explaining why each calculation is done: ${q}`), 250);
                  }}>Solve</button>
                </PluginCard>

                <PluginCard C={C} icon="bi-translate" title="Translator" desc="Translate text to English, Tamil or Tanglish.">
                  <textarea value={pluginInputs.translate || ''} onChange={(e) => setPluginInputs((p) => ({ ...p, translate: e.target.value }))} placeholder="Text to translate"
                    rows={2} style={{ ...pluginInputStyle(C), resize: 'vertical' }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select value={pluginInputs.targetLang || 'tamil'} onChange={(e) => setPluginInputs((p) => ({ ...p, targetLang: e.target.value }))} style={{ ...pluginInputStyle(C), width: 130 }}>
                      <option value="tamil">Tamil</option>
                      <option value="tanglish">Tanglish</option>
                      <option value="english">English</option>
                    </select>
                    <button style={smallBtnStyle(C)} onClick={() => {
                      const q = (pluginInputs.translate || '').trim();
                      if (!q) { showToast('Enter text to translate'); return; }
                      setView('chat');
                      setTimeout(() => sendText(`Translate the following into ${pluginInputs.targetLang || 'tamil'} and explain any difficult words simply:\n\n${q}`), 250);
                    }}>Translate</button>
                  </div>
                </PluginCard>

                <PluginCard C={C} icon="bi-calendar-check" title="Study Planner" desc="A realistic day-by-day plan for your goal.">
                  <input value={pluginInputs.goal || ''} onChange={(e) => setPluginInputs((p) => ({ ...p, goal: e.target.value }))} placeholder="Goal (e.g. Learn Java basics)"
                    style={pluginInputStyle(C)} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select value={pluginInputs.days || '7'} onChange={(e) => setPluginInputs((p) => ({ ...p, days: e.target.value }))} style={{ ...pluginInputStyle(C), width: 110 }}>
                      {[4, 7, 14, 30].map((n) => <option key={n} value={n}>{n} days</option>)}
                    </select>
                    <button style={smallBtnStyle(C)} onClick={() => {
                      const q = (pluginInputs.goal || '').trim();
                      if (!q) { showToast('Enter your goal first'); return; }
                      setView('chat');
                      setTimeout(() => sendText(`Make a simple ${pluginInputs.days || 7}-day study plan for a beginner to achieve this goal: "${q}". Give one topic per day, what to practice, and a small test on the last day.`), 250);
                    }}>Make plan</button>
                  </div>
                </PluginCard>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ===== Settings modal ===== */}
      {showSettings && (
        <div onClick={() => setShowSettings(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.55)', zIndex: 1200, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}>
          <div onClick={(e) => e.stopPropagation()} style={{ width: '100%', maxWidth: 420, background: C.side, color: C.text, border: `1px solid ${C.border}`, borderRadius: 16, padding: 22 }}>
            <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
              <h5 style={{ margin: 0, fontWeight: 700, flex: 1 }}>AI Tutor Settings</h5>
              <button onClick={() => setShowSettings(false)} style={{ background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer', fontSize: 16 }}><i className="bi bi-x-lg"></i></button>
            </div>
            <label style={settingsLabelStyle}>Theme</label>
            <select value={theme} onChange={(e) => setTheme(e.target.value)} style={pluginInputStyle(C)}>
              <option value="dark">Dark</option>
              <option value="light">Light</option>
            </select>
            <label style={settingsLabelStyle}>Answer language</label>
            <select value={language} onChange={(e) => setLanguage(e.target.value)} style={pluginInputStyle(C)}>
              <option value="auto">Auto (match my message)</option>
              <option value="english">English</option>
              <option value="tamil">Tamil</option>
              <option value="tanglish">Tanglish</option>
            </select>
            <label style={settingsLabelStyle}>My level</label>
            <select value={level} onChange={(e) => setLevel(e.target.value)} style={pluginInputStyle(C)}>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </select>
            <p style={{ fontSize: 12, color: C.muted, marginTop: 14, marginBottom: 0 }}>Preferences are saved on this device and applied to new messages. Voice input works best in Chrome.</p>
          </div>
        </div>
      )}

      {/* ===== Image preview modal ===== */}
      {previewImage && (
        <div onClick={() => setPreviewImage(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', zIndex: 1300, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <img src={previewImage.url} alt={previewImage.prompt} style={{ maxWidth: '92vw', maxHeight: '82vh', borderRadius: 14 }} onClick={(e) => e.stopPropagation()} />
          <div style={{ display: 'flex', gap: 8, marginTop: 14, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'center' }}>
            <span style={{ color: '#e5e7eb', fontSize: 13, maxWidth: 480 }}>{previewImage.prompt}</span>
            <a href={previewImage.url} download target="_blank" rel="noopener noreferrer" className="btn btn-sm btn-light"><i className="bi bi-download me-1"></i>Download</a>
            <button className="btn btn-sm btn-outline-light" onClick={() => setPreviewImage(null)}>Close</button>
          </div>
        </div>
      )}

      {toast && (
        <div style={{ position: 'fixed', bottom: 22, left: '50%', transform: 'translateX(-50%)', background: '#111827', color: '#fff', border: theme === 'light' ? '1px solid #374151' : '1px solid rgba(255,255,255,0.15)', padding: '10px 18px', borderRadius: 999, fontSize: 13, zIndex: 1400, boxShadow: '0 10px 30px rgba(0,0,0,0.4)', maxWidth: '90vw', textAlign: 'center' }}>
          {toast}
        </div>
      )}
    </div>
  );
}

function iconBtnStyle(C) {
  return {
    background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer',
    fontSize: 14, padding: 6, borderRadius: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
  };
}

function smallBtnStyle(C) {
  return {
    background: C.input, border: `1px solid ${C.border}`, color: C.text, cursor: 'pointer',
    fontSize: 12.5, padding: '7px 12px', borderRadius: 8, display: 'inline-flex', alignItems: 'center', gap: 4,
  };
}

function pluginInputStyle(C) {
  return {
    width: '100%', background: C.input, border: `1px solid ${C.border}`, borderRadius: 8,
    color: C.text, fontSize: 13, padding: '8px 10px', outline: 'none', boxSizing: 'border-box',
  };
}

const settingsLabelStyle = { display: 'block', fontSize: 12.5, fontWeight: 600, margin: '14px 0 6px' };

function PluginCard({ C, icon, title, desc, children }) {
  return (
    <div style={{ border: `1px solid ${C.border}`, borderRadius: 16, background: C.card, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <span style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #667eea, #764ba2)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 16 }}>
          <i className={`bi ${icon}`}></i>
        </span>
        <span style={{ fontWeight: 700, fontSize: 14.5 }}>{title}</span>
      </div>
      <p style={{ fontSize: 12.5, color: C.muted, margin: 0 }}>{desc}</p>
      {children}
    </div>
  );
}

function ChatItem({ session, active, onClick, onRename, onTogglePin, onDelete, isRenaming, renameValue, setRenameValue, onRenameSave, onRenameCancel, C }) {
  const [showMenu, setShowMenu] = useState(false);
  const muted = C ? C.muted : 'rgba(255,255,255,0.55)';
  const faint = C ? C.faint : 'rgba(255,255,255,0.35)';
  const text = C ? C.text : '#fff';
  const hover = C ? C.hover : 'rgba(255,255,255,0.06)';

  return (
    <div
      onClick={!isRenaming ? onClick : undefined}
      style={{
        display: 'flex', alignItems: 'center', gap: 6, padding: '8px 10px', borderRadius: 8, cursor: 'pointer', fontSize: 13, marginBottom: 2,
        background: active ? hover : 'transparent', color: text,
      }}
      onMouseEnter={(e) => { if (!active) e.currentTarget.style.background = hover; }}
      onMouseLeave={(e) => { if (!active) e.currentTarget.style.background = 'transparent'; }}
    >
      <i className={`bi ${session.is_pinned ? 'bi-pin-fill' : 'bi-chat-dots'}`} style={{ fontSize: 14, flexShrink: 0, color: session.is_pinned ? '#818CF8' : faint }}></i>
      {isRenaming ? (
        <input
          autoFocus
          value={renameValue}
          onChange={(e) => setRenameValue(e.target.value)}
          onBlur={onRenameSave}
          onKeyDown={(e) => { if (e.key === 'Enter') onRenameSave(); if (e.key === 'Escape') onRenameCancel(); }}
          onClick={(e) => e.stopPropagation()}
          style={{
            flex: 1, background: 'transparent', border: '1px solid #667eea', outline: 'none',
            color: text, fontSize: 13, padding: '2px 6px', borderRadius: 4, minWidth: 0,
          }}
        />
      ) : (
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 13 }}>
          {session.title}
        </span>
      )}
      {!isRenaming && (
        <div style={{ position: 'relative' }}>
          <button onClick={(e) => { e.stopPropagation(); setShowMenu(!showMenu); }} style={{ background: 'transparent', border: 'none', color: muted, cursor: 'pointer', fontSize: 13, padding: 2 }}>
            <i className="bi bi-three-dots-vertical"></i>
          </button>
          {showMenu && (
            <div style={{
              position: 'absolute', right: 0, top: 24, zIndex: 100,
              background: '#2a2a2a', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 8,
              boxShadow: '0 8px 24px rgba(0,0,0,0.4)', width: 160, padding: 4,
            }}
              onMouseLeave={() => setShowMenu(false)}
            >
              <MenuItem icon="bi-pencil" label="Rename" onClick={() => { onRename(); setShowMenu(false); }} C={C} />
              <MenuItem icon={session.is_pinned ? 'bi-pin-angle' : 'bi-pin'} label={session.is_pinned ? 'Unpin' : 'Pin'} onClick={() => { onTogglePin(); setShowMenu(false); }} C={C} />
              <MenuItem icon={session.is_pinned ? 'bi-arrow-clockwise' : 'bi-arrow-repeat'} label="Regenerate title" onClick={() => { onRename(); setShowMenu(false); }} C={C} />
              <MenuItem icon="bi-trash" label="Delete" onClick={() => { onDelete(); setShowMenu(false); }} color="#ef4444" C={C} />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function MenuItem({ icon, label, onClick, color, C }) {
  const text = color || (C ? C.text : 'rgba(255,255,255,0.8)');
  return (
    <div onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', borderRadius: 6,
      cursor: 'pointer', fontSize: 13, color: text,
    }}
      onMouseEnter={(e) => { e.currentTarget.style.background = C ? C.hover : 'rgba(255,255,255,0.06)'; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
    >
      <i className={`bi ${icon}`}></i>
      {label}
    </div>
  );
}

export default ChatTutor;

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { communicationCoachAPI } from '../../services/api';
import StudyVersePage from '../../pages/studyverse/StudyVersePage';

const PERSONALITIES = [
  { id: 'hr-manager', name: 'HR Manager', icon: 'bi-person-badge', desc: 'Professional, formal, asks about experience and qualifications.', color: '#4F46E5' },
  { id: 'strict-interviewer', name: 'Strict Interviewer', icon: 'bi-person-dash', desc: 'Rigorous, challenging, tests your knowledge under pressure.', color: '#DC2626' },
  { id: 'friendly-colleague', name: 'Friendly Colleague', icon: 'bi-people', desc: 'Casual, supportive, conversational and relaxed.', color: '#10B981' },
  { id: 'angry-customer', name: 'Angry Customer', icon: 'bi-emoji-angry', desc: 'Upset, demanding, tests your conflict resolution skills.', color: '#EF4444' },
];

const DEBATE_TOPICS = [
  'Should remote work be permanent?',
  'Is AI a threat to jobs?',
  'Should college education be free?',
  'Is social media good for society?',
  'Should school uniforms be mandatory?',
  'Is cryptocurrency the future of money?',
];

const IMPROMPTU_TOPICS = [
  'My favorite hobby and why',
  'The most important lesson I learned',
  'A person who inspires me',
  'Technology in everyday life',
  'Why communication skills matter',
  'My dream career',
  'The best book I ever read',
  'Climate change and us',
];

function HistoryPanel({ title, items, onDelete, emptyText }) {
  return (
    <div className="card mt-4" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
      <div className="card-body p-4">
        <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}><i className="bi bi-clock-history me-2"></i>{title}</h6>
        {(!items || items.length === 0) ? (
          <p className="text-muted mb-0" style={{ fontSize: 13 }}>{emptyText || 'No previous practice saved yet.'}</p>
        ) : (
          <div className="list-group list-group-flush">
            {items.map((item) => (
              <div key={item.id} className="list-group-item d-flex justify-content-between align-items-start px-0" style={{ fontSize: 13 }}>
                <div className="flex-grow-1">
                  <div className="fw-bold">{item.title || item.type}</div>
                  <div className="text-muted small">{item.created_at ? new Date(item.created_at).toLocaleString() : ''}</div>
                  {item.transcript && <div className="mt-1 text-muted" style={{ fontSize: 12 }}>{String(item.transcript).slice(0, 120)}{String(item.transcript).length > 120 ? '...' : ''}</div>}
                </div>
                {onDelete && (
                  <button type="button" className="btn btn-outline-danger btn-sm ms-2" onClick={() => onDelete(item.id)} title="Delete">
                    <i className="bi bi-trash"></i>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function CommunicationCoach() {
  const [view, setView] = useState('dashboard');
  const [user, setUser] = useState(null);
  const [analysisError, setAnalysisError] = useState('');

  useEffect(() => {
    const stored = localStorage.getItem('user');
    if (stored) {
      try { setUser(JSON.parse(stored)); } catch (e) {}
    }
  }, []);

  const studentId = user?.id;

  // Load saved practice history from backend for the logged-in user
  const loadHistory = useCallback(async (type, setter) => {
    if (!studentId) return;
    try {
      const res = await communicationCoachAPI.listHistory(type);
      const items = Array.isArray(res.data?.history) ? res.data.history : [];
      setter(items);
    } catch (e) {
      setter([]);
    }
  }, [studentId]);

  const deleteHistoryItem = useCallback(async (id, type, setter) => {
    if (!window.confirm('Delete this practice record?')) return;
    try {
      await communicationCoachAPI.deleteHistory(id);
      setter((prev) => prev.filter((x) => x.id !== id));
    } catch (e) {
      alert('Could not delete the record.');
    }
  }, []);

  // Load relevant practice history whenever the view changes (top-level hook)
  useEffect(() => {
    if (view === 'speech') loadHistory('speech', setSpeechHistory);
    if (view === 'impromptu') loadHistory('impromptu', setImpromptuHistory);
  }, [view, loadHistory]);

  // ============================================================
  // FEATURE 1: AI PERSONALITY SIMULATOR STATE
  // ============================================================
  const [selectedPersonality, setSelectedPersonality] = useState(null);
  const [simulatorMessages, setSimulatorMessages] = useState([]);
  const [simulatorInput, setSimulatorInput] = useState('');
  const [simulatorLoading, setSimulatorLoading] = useState(false);
  const [simulatorFeedback, setSimulatorFeedback] = useState(null);

  const startPersonality = (personality) => {
    setSelectedPersonality(personality);
    setSimulatorMessages([{
      role: 'assistant',
      content: `Hello! I'm playing the role of a ${personality.name}. ${personality.desc} Let's start our conversation. How can I help you today?`
    }]);
    setSimulatorFeedback(null);
  };

  const sendSimulatorMessage = async (e) => {
    e.preventDefault();
    if (!simulatorInput.trim() || !selectedPersonality) return;
    const userMsg = simulatorInput;
    setSimulatorMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    setSimulatorInput('');
    setSimulatorLoading(true);

    try {
      const res = await communicationCoachAPI.chat({
        personality: selectedPersonality.name,
        message: userMsg,
        history: simulatorMessages,
      });
      const aiResponse = res.data.response || 'I am having trouble responding. Please try again.';
      setSimulatorMessages((prev) => [...prev, { role: 'assistant', content: aiResponse }]);
    } catch (err) {
      setSimulatorMessages((prev) => [...prev, { role: 'assistant', content: 'Sorry, I could not respond right now. Please try again.' }]);
    } finally {
      setSimulatorLoading(false);
    }
  };

  const getSimulatorFeedback = async () => {
    try {
      const res = await communicationCoachAPI.feedback({
        type: 'personality',
        personality: selectedPersonality.name,
        history: simulatorMessages,
      });
      setSimulatorFeedback(res.data.feedback || 'Great job practicing!');
      if (studentId) {
        try {
          await communicationCoachAPI.saveHistory({
            type: 'personality',
            title: `Role-play: ${selectedPersonality.name}`,
            transcript: simulatorMessages.map((m) => `${m.role === 'user' ? 'You' : 'AI'}: ${m.content}`).join('\n'),
            result: { feedback: res.data.feedback || '' },
          });
        } catch (e) {}
      }
    } catch (err) {
      setSimulatorFeedback('Keep practicing to improve your communication skills!');
    }
  };

  // ============================================================
  // FEATURE 2: AI SPEECH & CONFIDENCE ANALYZER STATE
  // ============================================================
  const [speechInput, setSpeechInput] = useState('');
  const [speechTranscript, setSpeechTranscript] = useState('');
  const [speechAnalysis, setSpeechAnalysis] = useState(null);
  const [speechRecording, setSpeechRecording] = useState(false);
  const [speechHistory, setSpeechHistory] = useState([]);
  const [speechElapsed, setSpeechElapsed] = useState(0);
  const [speechPauseCount, setSpeechPauseCount] = useState(0);
  const [speechLongestPause, setSpeechLongestPause] = useState(0);
  const speechRecRef = useRef(null);
  const speechStartRef = useRef(null);
  const speechLastResultRef = useRef(null);
  const speechTimerRef = useRef(null);
  const speechPauseCountRef = useRef(0);
  const speechLongestPauseRef = useRef(0);
  const speechDurationRef = useRef(0);

  useEffect(() => () => {
    if (speechTimerRef.current) clearInterval(speechTimerRef.current);
    if (impromptuTimerRef.current) clearInterval(impromptuTimerRef.current);
    if (impromptuSpeakTimerRef.current) clearInterval(impromptuSpeakTimerRef.current);
    try { if (speechRecRef.current) speechRecRef.current.stop(); } catch (e) {}
    try { if (impromptuRecRef.current) impromptuRecRef.current.stop(); } catch (e) {}
  }, []);

  const startSpeechRecording = () => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      alert('Speech recognition is not supported in this browser. Please use Chrome or Edge.');
      return;
    }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = 'en-US';

    // Reset real metrics for this recording
    speechStartRef.current = Date.now();
    speechLastResultRef.current = Date.now();
    speechPauseCountRef.current = 0;
    speechLongestPauseRef.current = 0;
    speechDurationRef.current = 0;
    setSpeechElapsed(0);
    setSpeechPauseCount(0);
    setSpeechLongestPause(0);
    setSpeechTranscript('');
    setSpeechInput('');
    setSpeechAnalysis(null);
    setAnalysisError('');

    recognition.onstart = () => {
      setSpeechRecording(true);
      // Track real elapsed time
      speechTimerRef.current = setInterval(() => {
        if (speechStartRef.current) {
          setSpeechElapsed(Math.floor((Date.now() - speechStartRef.current) / 1000));
        }
      }, 250);
    };
    recognition.onresult = (event) => {
      let finalTranscript = '';
      let interimTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const transcript = event.results[i][0].transcript;
        if (event.results[i].isFinal) {
          finalTranscript += transcript;
        } else {
          interimTranscript += transcript;
        }
      }
      const combined = (finalTranscript + interimTranscript);
      setSpeechTranscript(combined);
      setSpeechInput(combined);

      // Detect pauses: a gap > 800ms since the last speech result
      const now = Date.now();
      if (speechLastResultRef.current) {
        const gapMs = now - speechLastResultRef.current;
        if (gapMs > 800) {
          speechPauseCountRef.current += 1;
          const gapSec = gapMs / 1000;
          if (gapSec > speechLongestPauseRef.current) speechLongestPauseRef.current = gapSec;
          setSpeechPauseCount(speechPauseCountRef.current);
          setSpeechLongestPause(speechLongestPauseRef.current);
        }
      }
      speechLastResultRef.current = now;
    };
    recognition.onend = () => {
      if (speechTimerRef.current) clearInterval(speechTimerRef.current);
      if (speechStartRef.current) {
        speechDurationRef.current = Math.max(0.1, (Date.now() - speechStartRef.current) / 1000);
      }
      setSpeechRecording(false);
    };
    recognition.onerror = () => {
      if (speechTimerRef.current) clearInterval(speechTimerRef.current);
      if (speechStartRef.current) {
        speechDurationRef.current = Math.max(0.1, (Date.now() - speechStartRef.current) / 1000);
      }
      setSpeechRecording(false);
    };

    try {
      recognition.start();
      speechRecRef.current = recognition;
    } catch (e) {
      alert('Could not start speech recognition. Please try again.');
    }
  };

  const stopSpeechRecording = () => {
    if (speechTimerRef.current) clearInterval(speechTimerRef.current);
    if (speechStartRef.current) {
      speechDurationRef.current = Math.max(0.1, (Date.now() - speechStartRef.current) / 1000);
    }
    try { if (speechRecRef.current) speechRecRef.current.stop(); } catch (e) {}
    setSpeechRecording(false);
  };

  const analyzeSpeech = async () => {
    if (!speechTranscript.trim()) return;
    setSpeechRecording(false);
    try {
      const durationSeconds = speechDurationRef.current > 0 ? speechDurationRef.current : null;
      const res = await communicationCoachAPI.analyzeSpeech({
        text: speechTranscript,
        duration_seconds: durationSeconds,
        pause_count: speechPauseCountRef.current,
        longest_pause_seconds: speechLongestPauseRef.current,
      });
      setSpeechAnalysis(res.data.analysis || null);
      // Save to history
      if (studentId) {
        try {
          await communicationCoachAPI.saveHistory({
            type: 'speech',
            title: 'Speech Analysis',
            transcript: speechTranscript,
            result: res.data.analysis,
          });
        } catch (e) {}
      }
    } catch (err) {
      setSpeechAnalysis(null);
      setAnalysisError('Speech analysis failed. Please check your connection and try again.');
    }
  };

  // ============================================================
  // FEATURE 3: AI DEBATE & GROUP DISCUSSION STATE
  // ============================================================
  const [debateMode, setDebateMode] = useState('debate'); // 'debate' or 'group'
  const [debateTopic, setDebateTopic] = useState('');
  const [debateStance, setDebateStance] = useState(''); // 'support' or 'oppose'
  const [debateMessages, setDebateMessages] = useState([]);
  const [debateInput, setDebateInput] = useState('');
  const [debateLoading, setDebateLoading] = useState(false);
  const [debateFeedback, setDebateFeedback] = useState(null);

  const startDebate = (mode) => {
    setDebateMode(mode);
    setDebateMessages([]);
    setDebateFeedback(null);
    if (mode === 'debate') {
      setDebateTopic(DEBATE_TOPICS[0]);
      setDebateStance('support');
    } else {
      setDebateTopic(DEBATE_TOPICS[1]);
    }
  };

  const sendDebateMessage = async (e) => {
    e.preventDefault();
    if (!debateInput.trim()) return;
    const userMsg = debateInput;
    setDebateMessages((prev) => [...prev, { role: 'user', content: userMsg }]);
    setDebateInput('');
    setDebateLoading(true);

    try {
      const res = await communicationCoachAPI.debate({
        mode: debateMode,
        topic: debateTopic,
        stance: debateStance,
        message: userMsg,
        history: debateMessages,
      });
      const aiResponse = res.data.response || 'I am having trouble responding.';
      setDebateMessages((prev) => [...prev, { role: 'assistant', content: aiResponse }]);
    } catch (err) {
      setDebateMessages((prev) => [...prev, { role: 'assistant', content: 'Sorry, I could not respond right now.' }]);
    } finally {
      setDebateLoading(false);
    }
  };

  const getDebateFeedback = async () => {
    try {
      const res = await communicationCoachAPI.feedback({
        type: 'debate',
        mode: debateMode,
        topic: debateTopic,
        history: debateMessages,
      });
      setDebateFeedback(res.data.feedback || 'Great discussion!');
    } catch (err) {
      setDebateFeedback('Good participation!');
    }
  };

  // ============================================================
  // FEATURE 4: IMPROMPTU SPEAKING CHALLENGE STATE
  // ============================================================
  const [impromptuTopic, setImpromptuTopic] = useState('');
  const [impromptuPhase, setImpromptuPhase] = useState('idle'); // 'idle', 'prep', 'speaking', 'done'
  const [impromptuTimer, setImpromptuTimer] = useState(30);
  const [impromptuDuration, setImpromptuDuration] = useState(60); // 60s or 120s speaking time
  const [impromptuSpeakTimer, setImpromptuSpeakTimer] = useState(60);
  const [impromptuTranscript, setImpromptuTranscript] = useState('');
  const [impromptuAnalysis, setImpromptuAnalysis] = useState(null);
  const [impromptuRecording, setImpromptuRecording] = useState(false);
  const [impromptuHistory, setImpromptuHistory] = useState([]);

  const impromptuRecRef = useRef(null);
  const impromptuTimerRef = useRef(null);
  const impromptuSpeakTimerRef = useRef(null);

  const stopImpromptuRecognition = useCallback(() => {
    try { if (impromptuRecRef.current) impromptuRecRef.current.stop(); } catch (e) {}
    if (impromptuTimerRef.current) clearInterval(impromptuTimerRef.current);
    if (impromptuSpeakTimerRef.current) clearInterval(impromptuSpeakTimerRef.current);
    setImpromptuRecording(false);
  }, []);

  const startImpromptu = (durationSec) => {
    const minutes = durationSec || impromptuDuration;
    setImpromptuDuration(minutes);
    setImpromptuSpeakTimer(minutes);
    const randomTopic = IMPROMPTU_TOPICS[Math.floor(Math.random() * IMPROMPTU_TOPICS.length)];
    setImpromptuTopic(randomTopic);
    setImpromptuPhase('prep');
    setImpromptuTimer(30);
    setImpromptuTranscript('');
    setImpromptuAnalysis(null);
    setAnalysisError('');

    if (impromptuTimerRef.current) clearInterval(impromptuTimerRef.current);
    if (impromptuSpeakTimerRef.current) clearInterval(impromptuSpeakTimerRef.current);

    // 30-second preparation countdown, then auto-start speaking + recording
    impromptuTimerRef.current = setInterval(() => {
      setImpromptuTimer((t) => {
        if (t <= 1) {
          clearInterval(impromptuTimerRef.current);
          setImpromptuPhase('speaking');
          setImpromptuRecording(true);

          const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
          if (SpeechRecognition) {
            try {
              const rec = new SpeechRecognition();
              rec.continuous = true;
              rec.interimResults = true;
              rec.lang = 'en-US';
              rec.onresult = (event) => {
                let final = '';
                let interim = '';
                for (let i = event.resultIndex; i < event.results.length; i++) {
                  const seg = event.results[i][0].transcript;
                  if (event.results[i].isFinal) final += seg;
                  else interim += seg;
                }
                setImpromptuTranscript(final + interim);
                setImpromptuInput(final + interim);
              };
              rec.onerror = () => setImpromptuRecording(false);
              rec.onend = () => setImpromptuRecording(false);
              rec.start();
              impromptuRecRef.current = rec;
            } catch (e) {
              setImpromptuRecording(false);
            }
          }

          // Speaking countdown - auto-finish when time runs out
          impromptuSpeakTimerRef.current = setInterval(() => {
            setImpromptuSpeakTimer((s) => {
              if (s <= 1) {
                clearInterval(impromptuSpeakTimerRef.current);
                stopImpromptuRecognition();
                setImpromptuPhase('done');
                return 0;
              }
              return s - 1;
            });
          }, 1000);
          return 0;
        }
        return t - 1;
      });
    }, 1000);
  };

  const [impromptuInput, setImpromptuInput] = useState('');

  const stopImpromptuRecording = () => {
    stopImpromptuRecognition();
    setImpromptuPhase('done');
  };

  const analyzeImpromptu = async () => {
    if (!impromptuTranscript.trim()) return;
    try {
      const res = await communicationCoachAPI.analyzeSpeech({
        text: impromptuTranscript,
        context: 'impromptu',
        topic: impromptuTopic,
      });
      setImpromptuAnalysis(res.data.analysis || null);
      if (studentId) {
        try {
          await communicationCoachAPI.saveHistory({
            type: 'impromptu',
            title: `Impromptu: ${impromptuTopic}`,
            transcript: impromptuTranscript,
            result: res.data.analysis,
          });
        } catch (e) {}
      }
    } catch (err) {
      setImpromptuAnalysis(null);
      setAnalysisError('Speech analysis failed. Please check your connection and try again.');
    }
  };

  // ============================================================
  // DASHBOARD VIEW
  // ============================================================
  if (view === 'dashboard') {
    return (
      <StudyVersePage emoji="🎤" icon="bi-mic" title="Communication Coach"
        description="Practice and improve your communication skills with AI-powered tools.">
        <div className="row g-4">
          {/* Card 1: AI Personality Simulator */}
          <div className="col-12 col-lg-6 col-xl-3">
            <div className="card h-100 coach-card" style={{ borderRadius: 16, border: '1px solid #eef0f6', cursor: 'pointer', transition: 'all 0.3s ease' }}
              onClick={() => setView('personality')}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(79,70,229,0.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
            >
              <div className="card-body p-4 p-md-5 d-flex flex-column h-100">
                <div className="sw-tool-icon" style={{ background: '#4F46E5', width: 56, height: 56, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: 20 }}>
                  <i className="bi bi-chat-dots" style={{ fontSize: 24, color: '#fff' }}></i>
                </div>
                <h5 className="fw-bold mb-3" style={{ fontSize: 18, color: '#111827', lineHeight: 1.3 }}>AI Personality Simulator</h5>
                <p className="mb-4 flex-grow-1" style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
                  Practice conversations with AI personalities: HR Manager, Strict Interviewer, Friendly Colleague, and Angry Customer. Get feedback after each conversation.
                </p>
                <button type="button" className="btn btn-primary px-4 py-3" style={{ background: '#4F46E5', border: 'none', borderRadius: 10, fontWeight: 600, fontSize: 13, alignSelf: 'flex-start' }}>
                  Start Practice
                </button>
              </div>
            </div>
          </div>

          {/* Card 2: AI Speech & Confidence Analyzer */}
          <div className="col-12 col-lg-6 col-xl-3">
            <div className="card h-100 coach-card" style={{ borderRadius: 16, border: '1px solid #eef0f6', cursor: 'pointer', transition: 'all 0.3s ease' }}
              onClick={() => setView('speech')}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(16,185,129,0.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
            >
              <div className="card-body p-4 p-md-5 d-flex flex-column h-100">
                <div className="sw-tool-icon" style={{ background: '#10B981', width: 56, height: 56, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: 20 }}>
                  <i className="bi bi-mic" style={{ fontSize: 24, color: '#fff' }}></i>
                </div>
                <h5 className="fw-bold mb-3" style={{ fontSize: 18, color: '#111827', lineHeight: 1.3 }}>AI Speech & Confidence Analyzer</h5>
                <p className="mb-4 flex-grow-1" style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
                  Record your speech, get it transcribed, and receive AI analysis on speed, pauses, filler words, clarity, and confidence.
                </p>
                <button type="button" className="btn btn-primary px-4 py-3" style={{ background: '#10B981', border: 'none', borderRadius: 10, fontWeight: 600, fontSize: 13, alignSelf: 'flex-start' }}>
                  Start Practice
                </button>
              </div>
            </div>
          </div>

          {/* Card 3: AI Debate & Group Discussion Arena */}
          <div className="col-12 col-lg-6 col-xl-3">
            <div className="card h-100 coach-card" style={{ borderRadius: 16, border: '1px solid #eef0f6', cursor: 'pointer', transition: 'all 0.3s ease' }}
              onClick={() => setView('debate')}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(239,68,68,0.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
            >
              <div className="card-body p-4 p-md-5 d-flex flex-column h-100">
                <div className="sw-tool-icon" style={{ background: '#EF4444', width: 56, height: 56, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: 20 }}>
                  <i className="bi bi-chat-square-text" style={{ fontSize: 24, color: '#fff' }}></i>
                </div>
                <h5 className="fw-bold mb-3" style={{ fontSize: 18, color: '#111827', lineHeight: 1.3 }}>AI Debate & Group Discussion</h5>
                <p className="mb-4 flex-grow-1" style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
                  Debate topics with AI taking opposing views, or join a group discussion with multiple AI participants. Get feedback on your arguments and participation.
                </p>
                <button type="button" className="btn btn-primary px-4 py-3" style={{ background: '#EF4444', border: 'none', borderRadius: 10, fontWeight: 600, fontSize: 13, alignSelf: 'flex-start' }}>
                  Start Practice
                </button>
              </div>
            </div>
          </div>

          {/* Card 4: Impromptu Speaking Challenge */}
          <div className="col-12 col-lg-6 col-xl-3">
            <div className="card h-100 coach-card" style={{ borderRadius: 16, border: '1px solid #eef0f6', cursor: 'pointer', transition: 'all 0.3s ease' }}
              onClick={() => setView('impromptu')}
              onMouseEnter={(e) => { e.currentTarget.style.transform = 'translateY(-5px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(245,158,11,0.15)'; }}
              onMouseLeave={(e) => { e.currentTarget.style.transform = ''; e.currentTarget.style.boxShadow = ''; }}
            >
              <div className="card-body p-4 p-md-5 d-flex flex-column h-100">
                <div className="sw-tool-icon" style={{ background: '#F59E0B', width: 56, height: 56, borderRadius: 16, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginBottom: 20 }}>
                  <i className="bi bi-clock" style={{ fontSize: 24, color: '#fff' }}></i>
                </div>
                <h5 className="fw-bold mb-3" style={{ fontSize: 18, color: '#111827', lineHeight: 1.3 }}>Impromptu Speaking Challenge</h5>
                <p className="mb-4 flex-grow-1" style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>
                  Get random speaking topics, 30 seconds preparation time, then speak for 1-2 minutes. Get AI analysis on grammar, vocabulary, clarity, and structure.
                </p>
                <button type="button" className="btn btn-primary px-4 py-3" style={{ background: '#F59E0B', border: 'none', borderRadius: 10, fontWeight: 600, fontSize: 13, alignSelf: 'flex-start' }}>
                  Start Challenge
                </button>
              </div>
            </div>
          </div>
        </div>
      </StudyVersePage>
    );
  }

  // ============================================================
  // PERSONALITY SIMULATOR VIEW
  // ============================================================
  if (view === 'personality') {
    return (
      <StudyVersePage emoji="🎭" icon="bi-chat-dots" title="AI Personality Simulator"
        description="Practice conversations with different AI personalities and get feedback.">
        <div className="row g-4">
          {/* Personality Selection */}
          <div className="col-12 col-lg-4">
            <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}>Select Personality</h6>
                {PERSONALITIES.map((p) => (
                  <button key={p.id} type="button"
                    onClick={() => startPersonality(p)}
                    className={`btn w-100 mb-2 text-start d-flex align-items-center gap-3 ${selectedPersonality?.id === p.id ? 'btn-primary' : 'btn-outline-secondary'}`}
                    style={{ borderRadius: 10, padding: '12px 16px', fontSize: 13 }}
                  >
                    <div style={{ width: 32, height: 32, borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'center', background: selectedPersonality?.id === p.id ? 'rgba(255,255,255,0.2)' : 'transparent' }}>
                      <i className={`bi ${p.icon}`} style={{ fontSize: 14 }}></i>
                    </div>
                    <div>
                      <div className="fw-bold" style={{ fontSize: 13 }}>{p.name}</div>
                      <div className="text-muted small" style={{ fontSize: 11 }}>{p.desc}</div>
                    </div>
                  </button>
                ))}
                {selectedPersonality && (
                  <div className="mt-3 p-3 rounded-3" style={{ background: 'rgba(79,70,229,0.05)', border: '1px solid rgba(79,70,229,0.15)' }}>
                    <div className="d-flex align-items-center gap-2 mb-2">
                      <i className={`bi ${selectedPersonality.icon}`} style={{ color: selectedPersonality.color, fontSize: 16 }}></i>
                      <span className="fw-bold" style={{ fontSize: 13, color: selectedPersonality.color }}>{selectedPersonality.name} is ready to talk</span>
                    </div>
                    <button type="button" className="btn btn-outline-secondary w-100 mt-2" onClick={() => setView('dashboard')} style={{ fontSize: 12 }}><i className="bi bi-arrow-left me-1"></i> Back</button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Conversation */}
          <div className="col-12 col-lg-8">
            {selectedPersonality ? (
              <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
                <div className="card-body p-0 d-flex flex-column h-100">
                  <div className="p-4 border-bottom" style={{ borderColor: '#eef0f6' }}>
                    <div className="d-flex justify-content-between align-items-center">
                      <div className="d-flex align-items-center gap-2">
                        <i className={`bi ${selectedPersonality.icon}`} style={{ color: selectedPersonality.color, fontSize: 18 }}></i>
                        <h6 className="fw-bold mb-0">{selectedPersonality.name}</h6>
                      </div>
                      <div className="d-flex gap-2">
                        {simulatorFeedback && (
                          <span className="badge" style={{ background: '#4F46E5', color: '#fff', fontSize: 11 }}>Feedback Ready</span>
                        )}
                        <button type="button" className="btn btn-outline-primary btn-sm" onClick={getSimulatorFeedback} disabled={simulatorLoading} style={{ fontSize: 11 }}>
                          <i className="bi bi-lightbulb me-1"></i> Get Feedback
                        </button>
                      </div>
                    </div>
                    <p className="mb-0 text-muted small mt-2">{selectedPersonality.desc}</p>
                  </div>
                  <div className="p-4 overflow-y-auto flex-grow-1" style={{ maxHeight: 500 }}>
                    {simulatorMessages.length === 0 && (
                      <div className="text-center py-5 text-muted">
                        <p>Start the conversation below.</p>
                      </div>
                    )}
                    {simulatorMessages.map((msg, i) => (
                      <div key={i} className={`d-flex mb-3 ${msg.role === 'user' ? 'justify-content-end' : 'justify-content-start'}`}>
                        <div className={`p-3 rounded-3 ${msg.role === 'user' ? 'bg-primary text-white' : 'bg-light text-dark'}`} style={{ maxWidth: '80%' }}>
                          {msg.content}
                        </div>
                      </div>
                    ))}
                    {simulatorLoading && (
                      <div className="d-flex justify-content-start mb-3">
                        <div className="p-3 rounded-3 bg-light text-dark" style={{ maxWidth: '80%' }}>
                          <div className="d-flex align-items-center gap-2">
                            <div className="spinner-border spinner-border-sm" style={{ width: 12, height: 12 }} role="status"></div>
                            <span className="small">AI is typing...</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <form onSubmit={sendSimulatorMessage} className="p-3 border-top" style={{ borderColor: '#eef0f6' }}>
                    <div className="input-group">
                      <input className="form-control" value={simulatorInput} onChange={(e) => setSimulatorInput(e.target.value)}
                        placeholder={`Say something to ${selectedPersonality.name}...`} disabled={simulatorLoading} />
                      <button className="btn btn-primary" type="submit" disabled={simulatorLoading || !simulatorInput.trim()} style={{ borderRadius: 8 }}>
                        <i className="bi bi-send"></i>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            ) : (
              <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
                <div className="card-body p-5 text-center">
                  <i className="bi bi-person-badge" style={{ fontSize: 48, color: '#4F46E5', marginBottom: 16 }}></i>
                  <h5 className="fw-bold mb-3">Select a Personality</h5>
                  <p className="text-muted mb-0">Choose an AI personality to start practicing.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {simulatorFeedback && (
          <div className="mt-4">
            <div className="card" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.15)' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-lightbulb" style={{ color: '#F59E0B', fontSize: 20 }}></i>
                  <h6 className="fw-bold mb-0">Conversation Feedback</h6>
                </div>
                <div className="p-3 rounded-3" style={{ background: 'rgba(245,158,11,0.05)' }}>{simulatorFeedback}</div>
                <button type="button" className="btn btn-outline-secondary mt-3" onClick={() => setSimulatorFeedback(null)} style={{ fontSize: 12 }}><i className="bi bi-x me-1"></i> Dismiss</button>
              </div>
            </div>
          </div>
        )}
      </StudyVersePage>
    );
  }

  // ============================================================
  // SPEECH & CONFIDENCE ANALYZER VIEW
  // ============================================================
  if (view === 'speech') {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const isSupported = Boolean(SpeechRecognition);

    return (
      <StudyVersePage emoji="🎤" icon="bi-mic" title="AI Speech & Confidence Analyzer"
        description="Record your speech and get real analysis of speaking speed, pauses, filler words, grammar and clarity.">
        {analysisError && <div className="alert alert-danger mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{analysisError}<button type="button" className="btn-close float-end" onClick={() => setAnalysisError('')}></button></div>}
        <div className="row g-4">
          <div className="col-12 col-lg-6">
            <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}>Record Your Speech</h6>
                {!isSupported && (
                  <div className="alert alert-warning">
                    Speech recognition is not supported in this browser. Please use Chrome or Edge.
                  </div>
                )}
                <div className="text-center mb-3">
                  <div className="d-flex justify-content-center">
                    <div className={`p-4 rounded-circle ${speechRecording ? 'animate-pulse' : ''}`} style={{
                      background: speechRecording ? '#fee2e2' : '#eef2ff',
                      color: speechRecording ? '#dc2626' : '#4F46E5',
                      width: 100, height: 100, display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto'
                    }}
                  >
                    <i className={`bi ${speechRecording ? 'bi-stop-circle' : 'bi-mic'}`} style={{ fontSize: 36 }}></i>
                  </div>
                </div>
              </div>
                {speechRecording && (
                  <div className="d-flex justify-content-center gap-3 mb-3">
                    <span className="badge bg-danger" style={{ fontSize: 12 }}><i className="bi bi-record-circle me-1"></i>Recording {Math.floor(speechElapsed / 60)}:{String(speechElapsed % 60).padStart(2, '0')}</span>
                    <span className="badge bg-secondary" style={{ fontSize: 12 }}><i className="bi bi-pause-circle me-1"></i>{speechPauseCount} pause(s)</span>
                  </div>
                )}
                <div className="mb-3">
                  <button type="button" className={`btn w-100 py-3 ${speechRecording ? 'btn-danger' : 'btn-primary'}`}
                    disabled={!isSupported}
                    onClick={speechRecording ? stopSpeechRecording : startSpeechRecording}
                    style={{ borderRadius: 12, fontSize: 14, fontWeight: 600 }}
                  >
                    {speechRecording ? <span><i className="bi bi-stop-circle me-2"></i> Stop Recording</span> : <span><i className="bi bi-mic me-2"></i> Start Recording</span>}
                  </button>
                </div>
                <div className="mb-3">
                  <label className="form-label fw-semibold d-block mb-2" style={{ fontSize: 13 }}>Transcript</label>
                  <textarea className="form-control" rows={4} value={speechTranscript} onChange={(e) => setSpeechTranscript(e.target.value)}
                    placeholder="Your speech will appear here..." style={{ fontSize: 13 }}></textarea>
                  <div className="form-text" style={{ fontSize: 11, color: '#9ca3af' }}>
                    You can also type or edit the transcript manually before analyzing.
                  </div>
                </div>
                <button type="button" className="btn btn-outline-primary w-100" onClick={analyzeSpeech} disabled={!speechTranscript.trim()} style={{ borderRadius: 10, fontSize: 13 }}>
                  <i className="bi bi-search me-2"></i> Analyze Speech
                </button>
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-6">
            {speechAnalysis ? (
              <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
                <div className="card-body p-4">
                  <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}><i className="bi bi-bar-chart me-2"></i>Analysis Results</h6>

                  {/* Measured metrics */}
                  <div className="row g-2 mb-3">
                    <div className="col-6">
                      <div className="p-3 rounded-3 h-100" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Speaking Speed</div>
                        <div className="fw-bold" style={{ fontSize: 14 }}>{speechAnalysis.speed || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-3 rounded-3 h-100" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Clarity</div>
                        <div className="fw-bold" style={{ fontSize: 14 }}>{speechAnalysis.clarity || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-3 rounded-3 h-100" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Pauses</div>
                        <div className="fw-bold" style={{ fontSize: 13 }}>{speechAnalysis.pause_label || 'Not measured'}</div>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-3 rounded-3 h-100" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Filler Words</div>
                        <div className="fw-bold" style={{ fontSize: 14 }}>{speechAnalysis.filler_words || 0} detected</div>
                      </div>
                    </div>
                  </div>

                  <div className="d-flex flex-wrap gap-2 mb-3">
                    <span className="badge bg-light text-dark border" style={{ fontSize: 11 }}>Words: {speechAnalysis.word_count ?? 'N/A'}</span>
                    <span className="badge bg-light text-dark border" style={{ fontSize: 11 }}>Sentences: {speechAnalysis.sentence_count ?? 'N/A'}</span>
                    {speechAnalysis.duration_seconds != null && (
                      <span className="badge bg-light text-dark border" style={{ fontSize: 11 }}>Duration: {Number(speechAnalysis.duration_seconds).toFixed(1)}s</span>
                    )}
                  </div>

                  {/* Filler words found */}
                  {Array.isArray(speechAnalysis.filler_details) && speechAnalysis.filler_details.length > 0 && (
                    <div className="mb-3">
                      <div className="fw-semibold mb-2" style={{ fontSize: 12, color: '#EF4444' }}>Unnecessary words detected</div>
                      <div className="d-flex flex-wrap gap-2">
                        {speechAnalysis.filler_details.map((d, i) => (
                          <span key={i} className="badge" style={{ background: '#fee2e2', color: '#b91c1c', fontSize: 12, padding: '6px 10px' }}>
                            "{d.word}" × {d.count}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Feedback sections */}
                  {speechAnalysis.grammar_feedback && (
                    <div className="p-3 rounded-3 mb-2" style={{ background: 'rgba(79,70,229,0.05)', border: '1px solid rgba(79,70,229,0.15)' }}>
                      <h6 className="fw-bold mb-1" style={{ fontSize: 12, color: '#4F46E5' }}><i className="bi bi-pencil-square me-1"></i>Grammar & Communication</h6>
                      <p className="mb-0" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.6 }}>{speechAnalysis.grammar_feedback}</p>
                    </div>
                  )}
                  {speechAnalysis.pause_feedback && (
                    <div className="p-3 rounded-3 mb-2" style={{ background: 'rgba(245,158,11,0.05)', border: '1px solid rgba(245,158,11,0.15)' }}>
                      <h6 className="fw-bold mb-1" style={{ fontSize: 12, color: '#F59E0B' }}><i className="bi bi-pause-circle me-1"></i>Pacing & Pauses</h6>
                      <p className="mb-0" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.6 }}>{speechAnalysis.pause_feedback}</p>
                    </div>
                  )}
                  {speechAnalysis.filler_word_feedback && (
                    <div className="p-3 rounded-3 mb-2" style={{ background: 'rgba(239,68,68,0.04)', border: '1px solid rgba(239,68,68,0.15)' }}>
                      <h6 className="fw-bold mb-1" style={{ fontSize: 12, color: '#EF4444' }}><i className="bi bi-exclamation-circle me-1"></i>Filler Word Feedback</h6>
                      <p className="mb-0" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.6 }}>{speechAnalysis.filler_word_feedback}</p>
                    </div>
                  )}
                  {speechAnalysis.structure_feedback && (
                    <div className="p-3 rounded-3 mb-2" style={{ background: 'rgba(16,185,129,0.05)', border: '1px solid rgba(16,185,129,0.15)' }}>
                      <h6 className="fw-bold mb-1" style={{ fontSize: 12, color: '#10B981' }}><i className="bi bi-layout-text-window me-1"></i>Structure & Clarity</h6>
                      <p className="mb-0" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.6 }}>{speechAnalysis.structure_feedback}</p>
                    </div>
                  )}

                  {/* Suggestions */}
                  {Array.isArray(speechAnalysis.suggestions) && speechAnalysis.suggestions.length > 0 && (
                    <div className="p-3 rounded-3" style={{ background: 'rgba(79,70,229,0.05)', border: '1px solid rgba(79,70,229,0.15)' }}>
                      <h6 className="fw-bold mb-2" style={{ fontSize: 12, color: '#4F46E5' }}><i className="bi bi-lightbulb me-1"></i>Suggestions for Improvement</h6>
                      <ul className="mb-0 ps-3" style={{ fontSize: 13, color: '#4b5563', lineHeight: 1.7 }}>
                        {speechAnalysis.suggestions.map((s, i) => <li key={i}>{s}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
                <div className="card-body p-5 text-center">
                  <i className="bi bi-bar-chart" style={{ fontSize: 48, color: '#4F46E5', marginBottom: 16 }}></i>
                  <h5 className="fw-bold mb-3">Analysis Results</h5>
                  <p className="text-muted mb-0">Record and analyze your speech to see detailed speed, pause, filler-word, grammar and clarity feedback.</p>
                </div>
              </div>
            )}
          </div>
        </div>
        <HistoryPanel
          title="Previous Speech Practice"
          items={speechHistory}
          emptyText="No speech practice saved yet. Analyze a speech to save it here."
          onDelete={(id) => deleteHistoryItem(id, 'speech', setSpeechHistory)}
        />
      </StudyVersePage>
    );
  }

  // ============================================================
  // DEBATE & GROUP DISCUSSION VIEW
  // ============================================================
  if (view === 'debate') {
    return (
      <StudyVersePage emoji="🗣️" icon="bi-chat-square-text" title="AI Debate & Group Discussion"
        description="Debate topics with AI or join a group discussion with multiple AI participants.">
        <div className="row g-4">
          {/* Mode Selection */}
          <div className="col-12 col-lg-4">
            <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}>Select Mode</h6>
                <div className="d-grid gap-2">
                  <button type="button" className={`btn w-100 text-start ${debateMode === 'debate' ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => startDebate('debate')} style={{ borderRadius: 10, padding: '12px', fontSize: 13 }}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <i className="bi bi-headset" style={{ fontSize: 16 }}></i>
                      <div>
                        <div className="fw-bold">Debate Mode</div>
                        <div className="text-muted small">One-on-one debate with AI</div>
                      </div>
                    </div>
                  </button>
                  <button type="button" className={`btn w-100 text-start ${debateMode === 'group' ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => startDebate('group')} style={{ borderRadius: 10, padding: '12px', fontSize: 13 }}
                  >
                    <div className="d-flex align-items-center gap-2">
                      <i className="bi bi-people" style={{ fontSize: 16 }}></i>
                      <div>
                        <div className="fw-bold">Group Discussion</div>
                        <div className="text-muted small">Multi-person discussion simulation</div>
                      </div>
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Debate Topic & Stance */}
          <div className="col-12 col-lg-4">
            <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}>Topic & Stance</h6>
                <div className="mb-3">
                  <label className="form-label fw-semibold d-block mb-2" style={{ fontSize: 13 }}>Debate Topic</label>
                  <select className="form-select" value={debateTopic} onChange={(e) => setDebateTopic(e.target.value)} style={{ fontSize: 13 }}>
                    {DEBATE_TOPICS.map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </div>
                {debateMode === 'debate' && (
                  <div className="mb-3">
                    <label className="form-label fw-semibold d-block mb-2" style={{ fontSize: 13 }}>Your Stance</label>
                    <div className="d-grid gap-2">
                      <button type="button" className={`btn btn-outline-primary ${debateStance === 'support' ? 'btn-primary text-white' : ''}`}
                        onClick={() => setDebateStance('support')} style={{ borderRadius: 10, fontSize: 12 }}>Support</button>
                      <button type="button" className={`btn btn-outline-primary ${debateStance === 'oppose' ? 'btn-primary text-white' : ''}`}
                        onClick={() => setDebateStance('oppose')} style={{ borderRadius: 10, fontSize: 12 }}>Oppose</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Conversation */}
          <div className="col-12 col-lg-4">
            <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
              <div className="card-body p-0 d-flex flex-column h-100">
                <div className="p-4 border-bottom" style={{ borderColor: '#eef0f6' }}>
                  <h6 className="fw-bold mb-0">{debateTopic}</h6>
                  <p className="mb-0 text-muted small">{debateMode === 'debate' ? `You are arguing: ${debateStance}` : 'Multi-person group discussion'}</p>
                </div>
                <div className="p-3 overflow-y-auto flex-grow-1" style={{ maxHeight: 400 }}>
                  {debateMessages.length === 0 && (
                    <div className="text-center py-4 text-muted">
                      <p>Start the discussion below.</p>
                    </div>
                  )}
                  {debateMessages.map((msg, i) => (
                    <div key={i} className={`d-flex mb-3 ${msg.role === 'user' ? 'justify-content-end' : 'justify-content-start'}`}>
                      <div className={`p-3 rounded-3 ${msg.role === 'user' ? 'bg-primary text-white' : 'bg-light text-dark'}`} style={{ maxWidth: '85%' }}>
                        {msg.content}
                      </div>
                    </div>
                  ))}
                  {debateLoading && (
                    <div className="d-flex justify-content-start mb-3">
                      <div className="p-3 rounded-3 bg-light text-dark" style={{ maxWidth: '80%' }}>
                        <div className="d-flex align-items-center gap-2">
                          <div className="spinner-border spinner-border-sm" style={{ width: 12, height: 12 }}></div>
                          <span className="small">AI is responding...</span>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                <form onSubmit={sendDebateMessage} className="p-3 border-top" style={{ borderColor: '#eef0f6' }}>
                  <div className="input-group">
                    <input className="form-control" value={debateInput} onChange={(e) => setDebateInput(e.target.value)}
                      placeholder={`Say something in the ${debateMode}...`} disabled={debateLoading} />
                    <button className="btn btn-primary" type="submit" disabled={debateLoading || !debateInput.trim()} style={{ borderRadius: 8 }}>
                      <i className="bi bi-send"></i>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>

        {debateFeedback && (
          <div className="mt-4">
            <div className="card" style={{ borderRadius: 16, border: '1px solid rgba(79,70,229,0.15)' }}>
              <div className="card-body p-4">
                <div className="d-flex align-items-center gap-2 mb-3">
                  <i className="bi bi-lightbulb" style={{ color: '#F59E0B', fontSize: 20 }}></i>
                  <h6 className="fw-bold mb-0">Discussion Feedback</h6>
                </div>
                <div className="p-3 rounded-3" style={{ background: 'rgba(245,158,11,0.05)' }}>{debateFeedback}</div>
                <button type="button" className="btn btn-outline-secondary mt-3" onClick={() => setDebateFeedback(null)} style={{ fontSize: 12 }}><i className="bi bi-x me-1"></i> Dismiss</button>
              </div>
            </div>
          </div>
        )}
      </StudyVersePage>
    );
  }

  // ============================================================
  // IMPROMPTU SPEAKING CHALLENGE VIEW
  // ============================================================
  if (view === 'impromptu') {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const isSupported = Boolean(SpeechRecognition);

    return (
      <StudyVersePage emoji="⏱️" icon="bi-clock" title="Impromptu Speaking Challenge"
        description="Practice speaking on random topics with timed challenges.">
        {analysisError && <div className="alert alert-danger mb-3" style={{ fontSize: 13 }}><i className="bi bi-exclamation-triangle me-2"></i>{analysisError}<button type="button" className="btn-close float-end" onClick={() => setAnalysisError('')}></button></div>}
        <div className="row g-4">
          <div className="col-12 col-lg-6">
            <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
              <div className="card-body p-4">
                <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}>Challenge Topic</h6>
                {impromptuPhase === 'idle' && (
                  <div className="text-center py-4">
                    <div className="mb-4">
                      <label className="form-label fw-semibold d-block mb-2" style={{ fontSize: 13 }}>Speaking Duration</label>
                      <div className="d-flex justify-content-center gap-2">
                        <button type="button" className={`btn ${impromptuDuration === 60 ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setImpromptuDuration(60)} style={{ borderRadius: 10, fontSize: 13, padding: '8px 20px' }}>1 Minute</button>
                        <button type="button" className={`btn ${impromptuDuration === 120 ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setImpromptuDuration(120)} style={{ borderRadius: 10, fontSize: 13, padding: '8px 20px' }}>2 Minutes</button>
                      </div>
                    </div>
                    <button type="button" className="btn btn-primary" onClick={() => startImpromptu(impromptuDuration)} style={{ borderRadius: 12, fontSize: 14, fontWeight: 600, padding: '12px 24px' }}>
                      <i className="bi bi-play-circle me-2"></i> Start Challenge
                    </button>
                  </div>
                )}
                {impromptuPhase === 'prep' && (
                  <div className="text-center py-4">
                    <div className="display-1 fw-bold" style={{ color: '#4F46E5' }}>{impromptuTimer}s</div>
                    <p className="mb-0 text-muted">Preparation time</p>
                    <div className="mt-3 p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                      <h6 className="fw-bold mb-2" style={{ fontSize: 14 }}>{impromptuTopic}</h6>
                    </div>
                  </div>
                )}
                {impromptuPhase === 'speaking' && (
                  <div className="text-center py-4">
                    <div className="d-flex justify-content-center">
                      <div className="p-4 rounded-circle animate-pulse" style={{
                        background: '#fee2e2', color: '#dc2626', width: 100, height: 100,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto'
                      }}
                      >
                        <i className="bi bi-record-circle" style={{ fontSize: 36 }}></i>
                      </div>
                    </div>
                    <p className="mb-2">Speaking... <span className="badge bg-danger ms-2">{Math.floor(impromptuSpeakTimer / 60)}:{String(impromptuSpeakTimer % 60).padStart(2, '0')} remaining</span></p>
                    <div className="mt-3 p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                      <h6 className="fw-bold mb-2" style={{ fontSize: 14 }}>{impromptuTopic}</h6>
                    </div>
                    <div className="mt-3">
                      <button type="button" className="btn btn-danger" onClick={stopImpromptuRecording} style={{ borderRadius: 10, fontSize: 13, padding: '10px 20px' }}>
                        <i className="bi bi-stop-circle me-2"></i> Stop Speaking
                      </button>
                    </div>
                  </div>
                )}
                {impromptuPhase === 'done' && (
                  <div className="text-center py-4">
                    <div className="p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                      <h6 className="fw-bold mb-2" style={{ fontSize: 14 }}>{impromptuTopic}</h6>
                      <p className="mb-3 text-muted" style={{ fontSize: 13 }}>{impromptuTranscript || 'No speech captured.'}</p>
                    </div>
                    <div className="d-grid gap-2">
                      <button type="button" className="btn btn-primary" onClick={analyzeImpromptu} disabled={!impromptuTranscript.trim()} style={{ borderRadius: 10, fontSize: 13, padding: '10px' }}>
                        <i className="bi bi-search me-2"></i> Analyze Speech
                      </button>
                      <button type="button" className="btn btn-outline-secondary" onClick={() => startImpromptu()} style={{ borderRadius: 10, fontSize: 13, padding: '10px' }}>
                        <i className="bi bi-arrow-repeat me-2"></i> New Challenge
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="col-12 col-lg-6">
            {impromptuAnalysis ? (
              <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
                <div className="card-body p-4">
                  <h6 className="fw-bold mb-3" style={{ fontSize: 15, color: '#4F46E5' }}>Analysis Results</h6>
                  <div className="row g-3 mb-3">
                    <div className="col-6">
                      <div className="p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Speed</div>
                        <div className="fw-bold" style={{ fontSize: 16 }}>{impromptuAnalysis.speed || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Clarity</div>
                        <div className="fw-bold" style={{ fontSize: 16 }}>{impromptuAnalysis.clarity || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Filler Words</div>
                        <div className="fw-bold" style={{ fontSize: 16 }}>{impromptuAnalysis.fillerWords || 0}</div>
                      </div>
                    </div>
                    <div className="col-6">
                      <div className="p-3 rounded-3" style={{ background: '#f8f9fa', border: '1px solid #eef0f6' }}>
                        <div className="text-muted small mb-1">Confidence</div>
                        <div className="fw-bold" style={{ fontSize: 16 }}>{impromptuAnalysis.confidence != null ? `${impromptuAnalysis.confidence}%` : 'N/A'}</div>
                      </div>
                    </div>
                  </div>
                  <div className="p-3 rounded-3" style={{ background: 'rgba(79,70,229,0.05)', border: '1px solid rgba(79,70,229,0.15)' }}>
                    <h6 className="fw-bold mb-2" style={{ fontSize: 13, color: '#4F46E5' }}>AI Feedback</h6>
                    <p className="mb-0" style={{ fontSize: 13, color: '#6b7280', lineHeight: 1.6 }}>{impromptuAnalysis.feedback || 'Keep practicing!'}</p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="card h-100" style={{ borderRadius: 16, border: '1px solid #eef0f6' }}>
                <div className="card-body p-5 text-center">
                  <i className="bi bi-search" style={{ fontSize: 48, color: '#4F46E5', marginBottom: 16 }}></i>
                  <h5 className="fw-bold mb-3">Analysis Results</h5>
                  <p className="text-muted mb-0">Complete a challenge to see your analysis.</p>
                </div>
              </div>
            )}
          </div>
        </div>
        <HistoryPanel
          title="Previous Challenges & Progress"
          items={impromptuHistory}
          emptyText="No challenges saved yet. Complete a challenge to track your progress."
          onDelete={(id) => deleteHistoryItem(id, 'impromptu', setImpromptuHistory)}
        />
      </StudyVersePage>
    );
  }

  return null;
}

export default CommunicationCoach;

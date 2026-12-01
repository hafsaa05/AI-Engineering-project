import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import InputBase from '@mui/material/InputBase';
import { useTheme } from '@mui/material/styles';
import { toast } from 'sonner';
import { useAuth } from '../contexts/AuthContext';
import { apiUrl } from '../config/api';
import { WHATSAPP_DISPLAY } from '../config/founders';

const USAGE_LIMIT_MESSAGE = `Our free plan's server credits are used up right now. Please try again later, or WhatsApp the founders at ${WHATSAPP_DISPLAY}.`;

type Tab = 'signup' | 'login';

function AuthInput({
  label,
  type = 'text',
  value,
  onChange,
  placeholder,
  onKeyDown,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  onKeyDown?: (e: React.KeyboardEvent) => void;
}) {
  const theme = useTheme();
  return (
    <Box>
      <Typography
        sx={{
          fontSize: '0.66rem',
          fontWeight: 700,
          color: theme.palette.ink.muted,
          mb: 0.75,
          letterSpacing: '0.1em',
        }}
      >
        {label}
      </Typography>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          height: 48,
          borderRadius: '12px',
          border: `1.5px solid ${theme.palette.rule.line}`,
          bgcolor: theme.palette.paper.sunk,
          transition: 'border-color 0.2s, box-shadow 0.2s, background-color 0.2s',
          '&:focus-within': {
            borderColor: theme.palette.chalk.main,
            boxShadow: '0 0 0 4px rgba(45,95,93,0.10)',
            bgcolor: theme.palette.paper.raised,
          },
        }}
      >
        <InputBase
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          onKeyDown={onKeyDown}
          sx={{
            flex: 1,
            px: 1.75,
            color: theme.palette.ink.strong,
            fontSize: '0.92rem',
            fontFamily: '"IBM Plex Sans", sans-serif',
            '& input::placeholder': { color: theme.palette.ink.faint, opacity: 1 },
          }}
        />
      </Box>
    </Box>
  );
}

export default function AuthPage() {
  const theme = useTheme();
  const [tab, setTab] = useState<Tab>('signup');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const { user, login } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const handleSubmit = async () => {
    setError('');
    if (tab === 'signup' && !name.trim()) { setError('Name is required'); return; }
    if (!email.trim()) { setError('Email is required'); return; }
    if (password.length < 4) { setError('Password must be at least 4 characters'); return; }

    setLoading(true);
    try {
      const endpoint = tab === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body = tab === 'signup'
        ? { name: name.trim(), email: email.trim(), password }
        : { email: email.trim(), password };

      const res = await fetch(apiUrl(endpoint), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const contentType = res.headers.get('content-type') || '';
      const data = contentType.includes('application/json')
        ? await res.json()
        : { detail: await res.text() };
      // 4xx carries a message meant for the user (wrong password, email taken).
      // Anything server-side reads as the free plan's limit, never as an error.
      if (!res.ok) throw new Error(res.status < 500 && typeof data.detail === 'string' ? data.detail : USAGE_LIMIT_MESSAGE);
      login({ name: data.name, email: data.email, token: data.token });
      toast.success(tab === 'signup' ? `Welcome, ${data.name}!` : `Welcome back, ${data.name}!`);
      navigate('/');
    } catch (e: unknown) {
      // A fetch that never reached the server throws a TypeError ("Failed to fetch").
      const msg = e instanceof Error && !(e instanceof TypeError) ? e.message : USAGE_LIMIT_MESSAGE;
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => { if (e.key === 'Enter') handleSubmit(); };
  const switchTab = (t: Tab) => { setTab(t); setError(''); };

  return (
    <Box
      className="paper-bg grain-overlay"
      sx={{
        minHeight: '100vh',
        display: 'grid',
        gridTemplateColumns: { xs: '1fr', md: '1.05fr 1fr' },
      }}
    >
      {/* Left — editorial chalkboard panel */}
      <Box
        sx={{
          display: { xs: 'none', md: 'flex' },
          position: 'relative',
          flexDirection: 'column',
          justifyContent: 'space-between',
          p: 6,
          background: `linear-gradient(160deg, ${theme.palette.primary.dark} 0%, ${theme.palette.chalk.main} 100%)`,
          overflow: 'hidden',
        }}
      >
        <Box
          component="svg"
          viewBox="0 0 400 400"
          preserveAspectRatio="none"
          sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.16, pointerEvents: 'none' }}
        >
          <path d="M40 300 C 120 240, 180 320, 260 250 S 360 200, 380 240" fill="none" stroke="#FDFBF6" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="300" cy="110" r="42" fill="none" stroke="#FDFBF6" strokeWidth="2.5" />
          <path d="M70 90 L 130 90 M100 60 L 100 120" stroke="#FDFBF6" strokeWidth="2.5" strokeLinecap="round" />
        </Box>

        <Box sx={{ position: 'relative', display: 'flex', alignItems: 'center', gap: 1.25 }}>
          <Box
            sx={{
              width: 34,
              height: 34,
              borderRadius: '10px',
              background: 'rgba(253,251,246,0.14)',
              border: '1px solid rgba(253,251,246,0.3)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span className="material-symbols-outlined" style={{ fontSize: 19, color: '#FDFBF6' }}>draw</span>
          </Box>
          <Typography sx={{ fontFamily: '"Fraunces", serif', fontWeight: 600, fontSize: '1.2rem', color: '#FDFBF6', letterSpacing: '-0.02em' }}>
            Sir Jee
          </Typography>
        </Box>

        <Box sx={{ position: 'relative', maxWidth: 380 }}>
          <Typography
            sx={{
              fontFamily: '"Caveat", cursive',
              fontSize: '1.6rem',
              color: 'rgba(253,251,246,0.75)',
              mb: 1.5,
            }}
          >
            Your personal teacher —
          </Typography>
          <Typography
            sx={{
              fontFamily: '"Fraunces", serif',
              fontWeight: 600,
              fontSize: '2.4rem',
              lineHeight: 1.12,
              letterSpacing: '-0.025em',
              color: '#FDFBF6',
            }}
          >
            MDCAT &amp; ECAT, drawn and explained just for you.
          </Typography>
          <Typography sx={{ mt: 3, fontSize: '0.95rem', lineHeight: 1.7, color: 'rgba(253,251,246,0.7)' }}>
            Create a free account to start lessons on any device and keep your progress.
          </Typography>
        </Box>
      </Box>

      {/* Right — auth card */}
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', p: { xs: 3, sm: 5 }, position: 'relative', zIndex: 2 }}>
        <Box sx={{ width: '100%', maxWidth: 380 }}>
          {/* Mobile brand */}
          <Box sx={{ display: { xs: 'flex', md: 'none' }, alignItems: 'center', gap: 1.25, mb: 4, justifyContent: 'center' }}>
            <Box sx={{ width: 32, height: 32, borderRadius: '10px', background: theme.palette.chalk.main, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <span className="material-symbols-outlined" style={{ fontSize: 18, color: '#FDFBF6' }}>draw</span>
            </Box>
            <Typography sx={{ fontFamily: '"Fraunces", serif', fontWeight: 600, fontSize: '1.15rem', color: theme.palette.ink.strong }}>
              Sir Jee
            </Typography>
          </Box>

          {/* Tabs */}
          <Box
            sx={{
              display: 'flex',
              gap: 0.5,
              p: 0.5,
              borderRadius: '12px',
              background: theme.palette.paper.sunk,
              border: `1px solid ${theme.palette.rule.line}`,
              mb: 3.5,
            }}
          >
            {(['signup', 'login'] as Tab[]).map((t) => (
              <Box
                key={t}
                component="button"
                onClick={() => switchTab(t)}
                sx={{
                  flex: 1,
                  py: 0.9,
                  borderRadius: '9px',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  fontFamily: '"IBM Plex Sans", sans-serif',
                  transition: 'all 0.18s',
                  background: tab === t ? theme.palette.paper.raised : 'transparent',
                  color: tab === t ? theme.palette.chalk.main : theme.palette.ink.muted,
                  boxShadow: tab === t ? '0 1px 4px rgba(28,25,23,0.1)' : 'none',
                }}
              >
                {t === 'signup' ? 'Create account' : 'Sign in'}
              </Box>
            ))}
          </Box>

          <Typography sx={{ fontFamily: '"Fraunces", serif', fontWeight: 600, color: theme.palette.ink.strong, mb: 0.5, fontSize: '1.5rem', letterSpacing: '-0.02em' }}>
            {tab === 'signup' ? 'Get started for free' : 'Welcome back'}
          </Typography>
          <Typography sx={{ color: theme.palette.ink.muted, fontSize: '0.88rem', mb: 3, lineHeight: 1.6 }}>
            {tab === 'signup'
              ? 'Access your lessons from any device — no setup needed.'
              : 'Sign in to continue where you left off.'}
          </Typography>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
            {tab === 'signup' && (
              <AuthInput label="NAME" value={name} onChange={setName} placeholder="Your name" onKeyDown={handleKeyDown} />
            )}
            <AuthInput label="EMAIL" type="email" value={email} onChange={setEmail} placeholder="you@example.com" onKeyDown={handleKeyDown} />
            <AuthInput label="PASSWORD" type="password" value={password} onChange={setPassword} placeholder="Min. 4 characters" onKeyDown={handleKeyDown} />
          </Box>

          {error && (
            <Box sx={{ mt: 2, p: 1.5, borderRadius: '10px', background: 'rgba(185,28,28,0.06)', border: '1px solid rgba(185,28,28,0.18)' }}>
              <Typography sx={{ fontSize: '0.8rem', color: '#B91C1C' }}>{error}</Typography>
            </Box>
          )}

          <Box
            component="button"
            onClick={handleSubmit}
            disabled={loading}
            sx={{
              mt: error ? 1.5 : 2.75,
              width: '100%',
              py: 1.6,
              borderRadius: '14px',
              border: 'none',
              background: loading ? 'rgba(180,83,9,0.55)' : theme.palette.warm.main,
              color: '#FDFBF6',
              fontSize: '0.92rem',
              fontWeight: 700,
              fontFamily: '"IBM Plex Sans", sans-serif',
              cursor: loading ? 'not-allowed' : 'pointer',
              transition: 'all 0.2s',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 1,
              boxShadow: '0 6px 20px rgba(180,83,9,0.28)',
              '&:hover': {
                transform: loading ? 'none' : 'translateY(-1px)',
                boxShadow: loading ? '0 6px 20px rgba(180,83,9,0.28)' : '0 10px 28px rgba(180,83,9,0.38)',
              },
            }}
          >
            {loading ? 'Please wait…' : tab === 'signup' ? 'Create account' : 'Sign in'}
            {!loading && <span className="material-symbols-outlined" style={{ fontSize: 19 }}>arrow_forward</span>}
          </Box>

          <Typography sx={{ textAlign: 'center', mt: 2.5, fontSize: '0.82rem', color: theme.palette.ink.muted }}>
            {tab === 'signup' ? 'Already have an account? ' : "Don't have an account? "}
            <Box
              component="span"
              onClick={() => switchTab(tab === 'signup' ? 'login' : 'signup')}
              sx={{ color: theme.palette.chalk.main, fontWeight: 700, cursor: 'pointer', '&:hover': { textDecoration: 'underline' } }}
            >
              {tab === 'signup' ? 'Sign in' : 'Create one'}
            </Box>
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}

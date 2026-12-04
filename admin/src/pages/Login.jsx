import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isFirebaseAuthConfigured } from '../lib/firebase';

export const Login = () => {
  const { loginWithGoogle, loading } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');

  const handleGoogleLogin = async () => {
    setError('');
    const res = await loginWithGoogle();
    if (res?.success) {
      navigate('/');
    } else {
      setError(res?.message || 'Google sign-in failed.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Background glow effects */}
      <div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-3xl p-8 shadow-2xl relative z-10 backdrop-blur-xl">
        <div className="text-center space-y-2 mb-8">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20 mx-auto">
            <span className="font-extrabold text-white text-2xl">V</span>
          </div>
          <h1 className="text-2xl font-black text-white tracking-tight">Vendra Admin</h1>
          <p className="text-xs text-slate-400">
            Sign in to access the ecommerce control panel
          </p>
        </div>

        {error && (
          <div className="p-3 mb-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs text-center font-medium">
            {error}
          </div>
        )}

        {!isFirebaseAuthConfigured && (
          <div className="p-3 mb-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-xs text-center">
            Firebase is not configured. Set the VITE_FIREBASE_* variables in admin/.env.
          </div>
        )}
        <div className="space-y-4 text-xs">
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || !isFirebaseAuthConfigured}
            className="w-full py-3 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 hover:from-indigo-600 hover:to-violet-600 text-white font-bold shadow-lg shadow-indigo-500/20 transition flex items-center justify-center gap-2 mt-2"
          >
            <span>{loading ? 'Signing in…' : 'Continue with Google'}</span>
            <ArrowRight size={16} />
          </button>
        </div>

        <div className="mt-6 pt-6 border-t border-slate-800/80 text-center">
          <p className="text-[11px] text-slate-500 mt-3 flex items-center justify-center gap-1">
            <ShieldCheck size={13} className="text-emerald-400" />
            Only pre-approved Admin accounts can access this panel.
          </p>
        </div>
      </div>
    </div>
  );
};

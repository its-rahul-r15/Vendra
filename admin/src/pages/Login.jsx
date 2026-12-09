import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { isFirebaseAuthConfigured } from '@/lib/firebase';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

export const Login = () => {
  const { loginWithGoogle, loading } = useAuth() || {};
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
    <div className="min-h-dvh bg-[#eefaf6] flex items-center justify-center p-4 relative overflow-hidden font-sans">
      {/* Subtle Mint & Teal Radial Accents */}
      <div className="pointer-events-none absolute -top-24 -left-24 size-96 rounded-full bg-[#044e4a]/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-24 -right-24 size-96 rounded-full bg-emerald-300/25 blur-3xl" />

      <Card className="w-full max-w-md relative z-10 border-[#dcebe6] shadow-xl rounded-3xl p-2 sm:p-4">
        <CardHeader className="text-center items-center space-y-3 pb-4">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-[#044e4a] text-white shadow-lg shadow-[#044e4a]/20">
            <span className="text-2xl font-extrabold tracking-tight">V</span>
          </div>
          <div>
            <CardTitle className="text-2xl font-extrabold text-slate-900">Vendra Admin</CardTitle>
            <CardDescription className="mt-1">
              Sign in with your authorized admin account to continue
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-center text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          {!isFirebaseAuthConfigured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-center text-xs font-medium text-amber-800">
              Firebase is not configured. Set the VITE_FIREBASE_* variables in admin/.env.
            </div>
          )}

          <Button
            type="button"
            size="lg"
            onClick={handleGoogleLogin}
            disabled={loading || !isFirebaseAuthConfigured}
            className="w-full h-11 text-sm font-bold shadow-md"
          >
            <span>{loading ? 'Signing in…' : 'Continue with Google'}</span>
            <ArrowRight className="size-4" />
          </Button>

          <div className="border-t border-[#e2ece8] pt-4 text-center">
            <p className="inline-flex items-center justify-center gap-1.5 text-[11px] font-medium text-slate-500">
              <ShieldCheck className="size-3.5 text-emerald-600" />
              Only pre-approved Admin accounts can access this workspace.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

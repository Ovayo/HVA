import React, { useState } from 'react';
import { Cloud, ShieldCheck, Smartphone, WifiOff } from 'lucide-react';
import { useStudio } from '../context/StudioContext';
import { PWAInstallButton } from './PWAInstallButton';

export const AuthGate: React.FC = () => {
  const { signInWithGoogle } = useStudio();
  const [signingIn, setSigningIn] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setErrorMsg(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      setErrorMsg(msg);
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FAF9F7] text-[#1A1715] flex flex-col justify-between p-5 sm:p-10">
      <header className="max-w-5xl w-full mx-auto flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <img
            src="/assets/aistudio/Logo_2f107348.png"
            alt="HVA Beauty Bar Logo"
            className="w-11 h-11 rounded-full object-cover border border-[#D8C7B8] shrink-0"
          />
          <span className="font-display text-xl font-bold tracking-tight whitespace-nowrap">
            House of Vuyo April
          </span>
        </div>
        <PWAInstallButton compact />
      </header>

      <main className="max-w-5xl w-full mx-auto my-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-medium tracking-wider uppercase text-[#9A6B2F]">
            Closure Ventilation &middot; Lace Repairs &middot; Weave Treatments
          </p>
          <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#1A1715] leading-[1.08] text-balance">
            Your studio ledger, stock levels, and profit margins in one pocket book.
          </h1>
          <p className="text-base text-[#5C544E] leading-relaxed max-w-xl">
            Built for rapid mobile entry between clients. Record daily repairs, courier fees, material costs, and stock levels even when the signal drops, with automatic sync across all linked studio devices.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
            <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1.5">
              <Smartphone className="w-5 h-5 text-[#9A6B2F]" />
              <p className="text-sm font-semibold text-[#1A1715]">Rapid Mobile Entry</p>
              <p className="text-xs text-[#6B625B] leading-relaxed">
                1-tap service presets, In/Out checkmarks, Paid toggle, and CF tracking.
              </p>
            </div>
            <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1.5">
              <WifiOff className="w-5 h-5 text-[#9A6B2F]" />
              <p className="text-sm font-semibold text-[#1A1715]">Offline Ready</p>
              <p className="text-xs text-[#6B625B] leading-relaxed">
                Log sales and stock updates without data; changes sync automatically later.
              </p>
            </div>
            <div className="bg-white border border-[#E7E3DC] rounded-2xl p-4 space-y-1.5">
              <Cloud className="w-5 h-5 text-[#9A6B2F]" />
              <p className="text-sm font-semibold text-[#1A1715]">Multi-Device Sync</p>
              <p className="text-xs text-[#6B625B] leading-relaxed">
                Share the live HVA book securely with staff phones and your accountant.
              </p>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white border border-[#E7E3DC] rounded-3xl p-6 sm:p-8 space-y-6">
            <div className="flex items-center gap-4">
              <img
                src="/assets/aistudio/Logo_2f107348.png"
                alt="HVA Beauty Bar"
                className="w-16 h-16 rounded-full object-cover border border-[#D8C7B8] shrink-0"
              />
              <div className="space-y-1">
                <h2 className="font-display text-2xl font-bold text-[#1A1715]">
                  Sign in to HVA Beauty Bar
                </h2>
                <p className="text-sm text-[#6B625B]">
                  Use your Google account to open your synchronized ledger and stock room.
                </p>
              </div>
            </div>

            {errorMsg && (
              <div className="rounded-xl border border-[#FCA5A5] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
                {errorMsg}
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleSignIn()}
              disabled={signingIn}
              className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#1A1715] text-[#FAF9F7] text-sm font-semibold hover:bg-[#2F2A26] active:scale-[0.99] transition-all flex items-center justify-center gap-3 disabled:opacity-60 cursor-pointer"
            >
              <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#FAF9F7"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{signingIn ? 'Opening Studio...' : 'Continue with Google'}</span>
            </button>

            <div className="pt-2 border-t border-[#F0ECE5] flex items-start gap-2.5 text-xs text-[#6B625B]">
              <ShieldCheck className="w-4 h-4 text-[#9A6B2F] shrink-0 mt-0.5" />
              <span>
                Your financial records, client orders, and stock valuations are encrypted and scoped strictly to your authorized studio accounts.
              </span>
            </div>
          </div>
        </div>
      </main>

      <footer className="max-w-5xl w-full mx-auto text-xs text-[#7D736B] flex flex-wrap items-center justify-between gap-2 pt-4 border-t border-[#E7E3DC]">
        <span>HVA — House of Vuyo April</span>
        <span>South African Rand (ZAR) &middot; Offline-First PWA</span>
      </footer>
    </div>
  );
};

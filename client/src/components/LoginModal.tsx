import React, { useState } from 'react';
import { Key, Sparkles, ShieldAlert, ArrowRight, Loader2 } from 'lucide-react';
import { apiService } from '../services/api.service';

interface LoginModalProps {
  onLogin: (apiKey: string) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({ onLogin }) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKeyInput.trim();
    if (!trimmed) {
      setError('Proszę wpisać klucz API.');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const isValid = await apiService.verifyKey(trimmed);
      if (!isValid) {
        setError('Nieprawidłowe logowanie');
        setIsLoading(false);
        return;
      }
      onLogin(trimmed);
    } catch (err: any) {
      setError('Nieprawidłowe logowanie');
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-2xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        <div className="p-6 sm:p-8">
          <div className="flex items-center space-x-3 mb-6">
            <div className="bg-blue-600 p-3 rounded-xl text-white shadow-lg shadow-blue-500/20">
              <Sparkles className="w-7 h-7" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">AI Feature Workflow</h2>
              <p className="text-xs text-slate-400">Wymagane uwierzytelnianie</p>
            </div>
          </div>

          <p className="text-sm text-slate-300 mb-2 leading-relaxed">
            Aby korzystać z generatora dokumentacji i makiet, wprowadź swój klucz API Google Gemini.
          </p>
          <p className="text-xs text-slate-400 mb-6">
            Pobierzesz go z{' '}
            <a
              href="https://aistudio.google.com"
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-400 hover:text-blue-300 underline font-medium transition-colors"
            >
              Google AI Studio
            </a>
          </p>

          <div className="mb-4 text-red-500 font-bold text-xs tracking-wider text-center bg-red-950/30 border border-red-900/40 py-2 px-3 rounded-lg">
            <span className="uppercase">Tymczasowe logowanie:</span> nimda
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Key className="w-3.5 h-3.5 text-blue-400" />
                <span>Klucz API Gemini</span>
              </label>
              <input
                type="text"
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (error) setError('');
                }}
                placeholder="np. AIzaSy..."
                disabled={isLoading}
                className="w-full px-4 py-3 bg-slate-950 border border-slate-800 rounded-xl text-white placeholder-slate-600 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm font-mono transition-all disabled:opacity-50"
                autoFocus
              />
            </div>

            {error && (
              <div className="flex items-center gap-2 text-red-400 text-xs bg-red-950/50 border border-red-900/50 px-3 py-2 rounded-lg">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isLoading}
              className="w-full mt-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium py-3 px-4 rounded-xl shadow-lg shadow-blue-600/25 flex items-center justify-center gap-2 transition-all text-sm group disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Weryfikowanie klucza...</span>
                </>
              ) : (
                <>
                  <span>Zaloguj się</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

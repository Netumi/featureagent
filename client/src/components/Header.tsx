import React from 'react';
import { Sparkles, LogOut } from 'lucide-react';

interface HeaderProps {
  onLogout?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ onLogout }) => {
  return (
    <header className="bg-slate-900 text-white border-b border-slate-800 sticky top-0 z-30 shadow-md shrink-0">
      <div className="max-w-7xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="bg-blue-600 p-2 rounded-lg text-white">
            <Sparkles className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
              AI Feature Workflow
            </h1>
            <p className="text-xs text-slate-400">Generator Dokumentacji Produktowej i Makiet UI</p>
          </div>
        </div>

        {onLogout && (
          <button
            onClick={onLogout}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white rounded-lg text-xs font-medium transition-colors border border-slate-700 shadow-sm"
            title="Wyloguj się"
          >
            <LogOut className="w-4 h-4 text-slate-400" />
            <span>Wyloguj</span>
          </button>
        )}
      </div>
    </header>
  );
};

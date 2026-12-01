import React, { useState } from 'react';
import { Header } from './components/Header';
import { LeftPanel } from './components/LeftPanel';
import { DocumentationPanel } from './components/DocumentationPanel';
import { MockupPanel } from './components/MockupPanel';
import { SettingsModal } from './components/SettingsModal';
import { HistoryModal } from './components/HistoryModal';
import { LoginModal } from './components/LoginModal';
import { DocumentationData, MockupData } from './types';
import { apiService } from './services/api.service';
import { AlertCircle, Sparkles } from 'lucide-react';

export function App() {
  const [apiKey, setApiKey] = useState<string | null>(() => localStorage.getItem('gemini_api_key'));
  const [documentation, setDocumentation] = useState<DocumentationData | null>(null);
  const [mockup, setMockup] = useState<MockupData | null>(null);
  const [historyId, setHistoryId] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);

  const handleLogin = (key: string) => {
    localStorage.setItem('gemini_api_key', key);
    setApiKey(key);
  };

  const handleLogout = () => {
    localStorage.removeItem('gemini_api_key');
    setApiKey(null);
    setDocumentation(null);
    setMockup(null);
    setHistoryId(null);
  };

  if (!apiKey) {
    return <LoginModal onLogin={handleLogin} />;
  }

  const handleGenerate = async (
    featureIdea: string,
    additionalContext: string,
    screenshots: File[]
  ) => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiService.generateDocumentation(
        featureIdea,
        additionalContext,
        screenshots
      );
      setDocumentation(result.documentation);
      setMockup(null);
      setHistoryId(result.historyId || null);
    } catch (err: any) {
      setError(err.message || 'Wystąpił błąd podczas generowania dokumentacji.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleGenerateMockup = async () => {
    if (!documentation) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiService.generateMockup(documentation, [], historyId);
      setMockup(result.mockup);
      if (result.historyId) {
        setHistoryId(result.historyId);
      }
    } catch (err: any) {
      setError(err.message || 'Błąd generowania makiety.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAiEditDoc = async (instruction: string) => {
    if (!documentation) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiService.editDocumentation(documentation, instruction, historyId);
      setDocumentation(result.documentation);
      if (result.historyId) {
        setHistoryId(result.historyId);
      }
    } catch (err: any) {
      setError(err.message || 'Błąd edycji dokumentacji przez AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleAiEditMockup = async (instruction: string, screenshots: File[]) => {
    if (!mockup || !documentation) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiService.editMockup(
        mockup.tsxCode,
        mockup.cssCode || '',
        instruction,
        documentation.featureDescription,
        historyId,
        screenshots
      );
      setMockup(result.mockup);
      if (result.historyId) {
        setHistoryId(result.historyId);
      }
    } catch (err: any) {
      setError(err.message || 'Błąd edycji makiety przez AI.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleRegenerateSection = async (sectionKey: string) => {
    if (!documentation) return;
    setIsLoading(true);
    setError(null);
    try {
      const result = await apiService.regenerateSection(sectionKey, documentation, historyId);
      setDocumentation({
        ...documentation,
        [sectionKey]: result.sectionValue
      });
      if (result.historyId) {
        setHistoryId(result.historyId);
      }
    } catch (err: any) {
      setError(err.message || 'Błąd regeneracji sekcji.');
    } finally {
      setIsLoading(false);
    }
  };



  const handleUpdateDocumentation = async (newDoc: DocumentationData) => {
    setDocumentation(newDoc);
    try {
      const result = await apiService.updateDocumentation(newDoc, historyId);
      if (result.historyId) {
        setHistoryId(result.historyId);
      }
    } catch (err: any) {
      setError(err.message || 'Błąd zapisu dokumentacji w bazie.');
    }
  };

  const handleExport = async () => {
    if (!documentation) return;
    try {
      const blob = await apiService.exportDocumentation(documentation, 'markdown');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${documentation.featureName || 'feature'}-documentation.md`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message || 'Błąd eksportu.');
    }
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden flex flex-col bg-gray-100 font-sans relative">
      <Header onLogout={handleLogout} />

      {error && (
        <div className="bg-red-50 border-b border-red-200 px-6 py-3 flex items-center justify-between text-red-700 text-sm shrink-0">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
          <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 font-bold text-xs">
            ✕ Zamknij
          </button>
        </div>
      )}

      {/* Main 3-Panel Layout */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
        <LeftPanel
          onGenerate={handleGenerate}
          onAiEditDoc={handleAiEditDoc}
          onAiEditMockup={handleAiEditMockup}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onOpenHistory={() => setIsHistoryOpen(true)}
          isLoading={isLoading}
          hasDocumentation={!!documentation}
          hasMockup={!!mockup}
        />

        <DocumentationPanel
          documentation={documentation}
          onUpdateDocumentation={handleUpdateDocumentation}
          onRegenerateSection={handleRegenerateSection}
          onExport={handleExport}
          isLoading={isLoading}
        />

        {documentation && !mockup && (
          <div className="w-full lg:w-[420px] lg:shrink-0 lg:h-full bg-white border-t lg:border-t-0 lg:border-l border-gray-200 p-6 flex flex-col items-center justify-center text-center shadow-lg">
            <div className="max-w-sm space-y-4">
              <div className="w-16 h-16 bg-indigo-100 text-indigo-600 rounded-full flex items-center justify-center mx-auto text-2xl font-semibold">
                UI
              </div>
              <h3 className="text-lg font-bold text-gray-900">Makieta UI Gotowa do Generowania</h3>
              <p className="text-sm text-gray-600">
                Dokumentacja została wygenerowana i możesz ją edytować lub poprawiać. Gdy będziesz gotowy, kliknij poniższy przycisk, aby wygenerować interaktywną makietę UI na jej podstawie.
              </p>
              <button
                type="button"
                onClick={handleGenerateMockup}
                disabled={isLoading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white font-semibold py-3 px-4 rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                {isLoading ? 'Generowanie makiety...' : 'Generuj makietę'}
              </button>
            </div>
          </div>
        )}

        {mockup && (
          <MockupPanel
            mockup={mockup}
            onRegenerateMockup={handleGenerateMockup}
            isLoading={isLoading}
          />
        )}
      </div>

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      {/* History Modal */}
      <HistoryModal
        isOpen={isHistoryOpen}
        onClose={() => setIsHistoryOpen(false)}
        onSelect={(doc, mok, id) => {
          setDocumentation(doc);
          setMockup(mok);
          setHistoryId(id);
        }}
      />

      {/* Floating Global AI Loading Indicator */}
      {isLoading && <LoadingIndicator />}
    </div>
  );
}

function LoadingIndicator() {
  return (
    <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-3 rounded-xl shadow-2xl border border-slate-700 flex items-center gap-3 text-xs font-medium animate-bounce">
      <div className="w-4 h-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin"></div>
      <div className="flex items-center gap-1.5">
        <Sparkles className="w-3.5 h-3.5 text-blue-400 animate-pulse" />
        <span>Generowanie...</span>
      </div>
    </div>
  );
}

export default App;

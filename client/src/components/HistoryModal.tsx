import React, { useState, useEffect } from 'react';
import { X, Trash2, Clock, Loader2, AlertCircle, FileText } from 'lucide-react';
import { apiService } from '../services/api.service';
import { DocumentationData, MockupData } from '../types';

interface HistoryItem {
  id: number;
  title: string;
  createdAt: string;
}

interface HistoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (documentation: DocumentationData, mockup: MockupData | null, id: number) => void;
}

export const HistoryModal: React.FC<HistoryModalProps> = ({ isOpen, onClose, onSelect }) => {
  const [historyList, setHistoryList] = useState<HistoryItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingItem, setIsLoadingItem] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadHistory();
    }
  }, [isOpen]);

  const loadHistory = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const list = await apiService.getHistory();
      setHistoryList(list);
    } catch (err: any) {
      setError(err.message || 'Nie udało się pobrać historii.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDelete = async (e: React.MouseEvent, id: number) => {
    e.stopPropagation();
    if (!window.confirm('Czy na pewno chcesz usunąć ten element z historii?')) return;
    try {
      await apiService.deleteHistory(id);
      setHistoryList(prev => prev.filter(item => item.id !== id));
    } catch (err: any) {
      setError(err.message || 'Nie udało się usunąć elementu.');
    }
  };

  const handleSelectItem = async (id: number) => {
    setIsLoadingItem(id);
    setError(null);
    try {
      const item = await apiService.getHistoryItem(id);
      onSelect(item.documentation, item.mockup, item.id);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Nie udało się wczytać elementu historii.');
    } finally {
      setIsLoadingItem(null);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl h-[75vh] flex flex-col overflow-hidden border border-gray-200 animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between bg-gray-50 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-blue-100 text-blue-700 rounded-xl">
              <Clock className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-gray-900">Historia dokumentacji</h2>
              <p className="text-xs text-gray-500">Wybierz zapisaną dokumentację, aby wczytać ją na ekran główny</p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-200/60 rounded-xl transition-colors cursor-pointer"
            title="Zamknij"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="bg-red-50 border-b border-red-200 px-6 py-2.5 flex items-center gap-2 text-red-700 text-xs shrink-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-500" />
            <span>{error}</span>
          </div>
        )}

        {/* Modal Body: List */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2.5 bg-gray-50/50">
          {isLoading ? (
            <div className="flex items-center justify-center py-20 text-gray-400 text-xs gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
              Ładowanie historii...
            </div>
          ) : historyList.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-gray-400 text-xs gap-2">
              <FileText className="w-10 h-10 text-gray-300" />
              <span>Brak zapisanej historii dokumentacji.</span>
            </div>
          ) : (
            historyList.map(item => {
              const formattedDate = new Date(item.createdAt).toLocaleString('pl-PL', {
                dateStyle: 'medium',
                timeStyle: 'short'
              });
              const isItemLoading = isLoadingItem === item.id;

              return (
                <div
                  key={item.id}
                  onClick={() => !isItemLoading && handleSelectItem(item.id)}
                  className="group bg-white hover:bg-blue-50/40 border border-gray-200 hover:border-blue-300 rounded-xl p-4 flex items-center justify-between transition-all cursor-pointer shadow-xs relative"
                >
                  <div className="flex items-center gap-3 min-w-0 pr-4">
                    <div className="p-2.5 bg-gray-100 group-hover:bg-blue-100 text-gray-600 group-hover:text-blue-700 rounded-xl shrink-0 transition-colors">
                      {isItemLoading ? (
                        <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                      ) : (
                        <FileText className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-gray-900 truncate group-hover:text-blue-900">
                        {item.title}
                      </h3>
                      <p className="text-[11px] text-gray-500 mt-0.5">{formattedDate}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={e => handleDelete(e, item.id)}
                      className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer"
                      title="Usuń z historii"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/// <reference types="vite/client" />
import { DocumentationData, MockupData } from '../types';

const API_BASE_URL = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');

const getApiUrl = (endpoint: string) => `${API_BASE_URL}${endpoint}`;

const getApiKey = (): string => {
  return localStorage.getItem('gemini_api_key') || '';
};

const getHeaders = (isJson: boolean = true): Record<string, string> => {
  const headers: Record<string, string> = {
    'x-gemini-api-key': getApiKey()
  };
  if (isJson) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
};

export const apiService = {
  async generateDocumentation(
    featureIdea: string,
    additionalContext: string,
    screenshots: File[]
  ): Promise<{ documentation: DocumentationData; mockup: MockupData | null; historyId?: number }> {
    const formData = new FormData();
    formData.append('featureIdea', featureIdea);
    if (additionalContext) {
      formData.append('additionalContext', additionalContext);
    }

    screenshots.forEach(file => {
      formData.append('screenshots', file);
    });

    const res = await fetch(getApiUrl('/api/generate-documentation'), {
      method: 'POST',
      headers: {
        'x-gemini-api-key': getApiKey()
      },
      body: formData
    });

    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Błąd generowania dokumentacji.');
    }
    return {
      documentation: data.documentation,
      mockup: data.mockup,
      historyId: data.historyId
    };
  },

  async editDocumentation(documentation: DocumentationData, instruction: string, historyId?: number | null): Promise<{ documentation: DocumentationData; historyId?: number }> {
    const res = await fetch(getApiUrl('/api/edit-documentation'), {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ documentation, instruction, historyId })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd edycji dokumentacji przez AI.');
    return { documentation: data.documentation, historyId: data.historyId };
  },

  async updateDocumentation(documentation: DocumentationData, historyId?: number | null): Promise<{ documentation: DocumentationData; historyId?: number }> {
    const res = await fetch(getApiUrl('/api/update-documentation'), {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ documentation, historyId })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd zapisu dokumentacji.');
    return { documentation: data.documentation, historyId: data.historyId };
  },

  async regenerateSection(sectionKey: string, documentation: DocumentationData, historyId?: number | null): Promise<{ sectionValue: any; historyId?: number }> {
    const res = await fetch(getApiUrl('/api/regenerate-section'), {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ sectionKey, documentation, historyId })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd regeneracji sekcji.');
    return { sectionValue: data.sectionValue, historyId: data.historyId };
  },

  async generateMockup(documentation: DocumentationData, screenshots: File[], historyId?: number | null): Promise<{ mockup: MockupData; historyId?: number }> {
    const formData = new FormData();
    formData.append('documentation', JSON.stringify(documentation));
    if (historyId) {
      formData.append('historyId', historyId.toString());
    }
    screenshots.forEach(file => {
      formData.append('screenshots', file);
    });

    const res = await fetch(getApiUrl('/api/generate-mockup'), {
      method: 'POST',
      headers: {
        'x-gemini-api-key': getApiKey()
      },
      body: formData
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd generowania makiety.');
    return { mockup: data.mockup, historyId: data.historyId };
  },

  async editMockup(existingTsx: string, existingCss: string, instruction: string, featureContext: string, historyId?: number | null, screenshots?: File[]): Promise<{ mockup: MockupData; historyId?: number }> {
    const formData = new FormData();
    formData.append('existingTsx', existingTsx);
    formData.append('existingCss', existingCss);
    formData.append('instruction', instruction);
    formData.append('featureContext', featureContext);
    if (historyId) {
      formData.append('historyId', historyId.toString());
    }
    if (screenshots) {
      screenshots.forEach(file => {
        formData.append('screenshots', file);
      });
    }

    const res = await fetch(getApiUrl('/api/edit-mockup'), {
      method: 'POST',
      headers: {
        'x-gemini-api-key': getApiKey()
      },
      body: formData
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd edycji makiety przez AI.');
    return { mockup: data.mockup, historyId: data.historyId };
  },

  async exportDocumentation(documentation: DocumentationData, format: string = 'markdown'): Promise<Blob> {
    const res = await fetch(getApiUrl('/api/export-documentation'), {
      method: 'POST',
      headers: getHeaders(true),
      body: JSON.stringify({ documentation, format })
    });
    if (!res.ok) throw new Error('Błąd eksportu dokumentacji.');
    return await res.blob();
  },

  async getPrompts(): Promise<string[]> {
    const res = await fetch(getApiUrl('/api/prompts'), {
      headers: getHeaders(true)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd pobierania listy promptów.');
    return data.prompts;
  },

  async getPromptContent(filename: string): Promise<string> {
    const res = await fetch(getApiUrl(`/api/prompts/${encodeURIComponent(filename)}`), {
      headers: getHeaders(true)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd pobierania treści promptu.');
    return data.content;
  },

  async savePromptContent(filename: string, content: string): Promise<void> {
    const res = await fetch(getApiUrl(`/api/prompts/${encodeURIComponent(filename)}`), {
      method: 'PUT',
      headers: getHeaders(true),
      body: JSON.stringify({ content })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd zapisu promptu.');
  },

  async getHistory(): Promise<Array<{ id: number; title: string; createdAt: string }>> {
    const res = await fetch(getApiUrl('/api/history'), {
      headers: getHeaders(true)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd pobierania historii.');
    return data.history;
  },

  async getHistoryItem(id: number): Promise<{ id: number; title: string; documentation: DocumentationData; mockup: MockupData | null; createdAt: string }> {
    const res = await fetch(getApiUrl(`/api/history/${id}`), {
      headers: getHeaders(true)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd pobierania elementu historii.');
    return data.item;
  },

  async deleteHistory(id: number): Promise<void> {
    const res = await fetch(getApiUrl(`/api/history/${id}`), {
      method: 'DELETE',
      headers: getHeaders(true)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Błąd usuwania elementu historii.');
  },

  async verifyKey(apiKey: string): Promise<boolean> {
    const res = await fetch(getApiUrl('/api/verify-key'), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ apiKey })
    });
    const data = await res.json();
    return data.success === true;
  }
};

import { geminiService } from './gemini.service';
import { promptLoader } from './prompt-loader.service';
import { DocumentationData } from './documentation.service';

export interface MockupResult {
  tsxCode: string;
  cssCode?: string;
}

const MOCKUP_JSON_SCHEMA = {
  type: 'object',
  properties: {
    tsxCode: {
      type: 'string',
      description: 'Complete, fully functional React component TSX code'
    },
    cssCode: {
      type: 'string',
      description: 'Optional custom CSS styling'
    }
  },
  required: ['tsxCode']
};

export class MockupService {
  public async generateMockup(
    doc: DocumentationData,
    screenshotAnalysis: string,
    images?: { path: string; mimetype: string }[],
    apiKey?: string
  ): Promise<MockupResult> {
    const prompt = await promptLoader.loadPrompt('mockup-generation.md', {
      featureName: doc.featureName,
      featureDescription: doc.featureDescription,
      documentationSummary: JSON.stringify({
        featureDescription: doc.featureDescription,
        assumptions: doc.assumptions,
        dependencies: doc.dependencies,
        risks: doc.risks,
        userBenefits: doc.userBenefits,
        conditionsOfSatisfaction: doc.conditionsOfSatisfaction,
        successMetrics: doc.successMetrics,
        keyDecisions: doc.keyDecisions
      }, null, 2),
      screenshotAnalysis: screenshotAnalysis || 'Brak zrzutów ekranu.'
    });

    const rawResponse = await geminiService.generateText(prompt, images, {
      jsonSchema: MOCKUP_JSON_SCHEMA,
      maxOutputTokens: 16384
    }, apiKey);
    const parsed = geminiService.extractJson(rawResponse);
    return {
      tsxCode: parsed.tsxCode || '// Brak kodu TSX',
      cssCode: parsed.cssCode || ''
    };
  }

  public async editMockup(
    existingTsx: string,
    existingCss: string,
    instruction: string,
    featureContext: string,
    screenshotAnalysis?: string,
    images?: { path: string; mimetype: string }[],
    apiKey?: string
  ): Promise<MockupResult> {
    const prompt = await promptLoader.loadPrompt('mockup-editing.md', {
      existingTsx,
      existingCss: existingCss || '',
      instruction,
      featureContext,
      screenshotAnalysis: screenshotAnalysis || 'Brak zrzutów ekranu.'
    });

    const rawResponse = await geminiService.generateText(prompt, images, {
      jsonSchema: MOCKUP_JSON_SCHEMA,
      maxOutputTokens: 16384
    }, apiKey);
    const parsed = geminiService.extractJson(rawResponse);
    return {
      tsxCode: parsed.tsxCode || existingTsx,
      cssCode: parsed.cssCode || existingCss
    };
  }
}

export const mockupService = new MockupService();

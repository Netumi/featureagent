import { Router, Request, Response, NextFunction } from 'express';
import { upload } from '../middleware/upload.middleware';
import { documentationService } from '../ai/services/documentation.service';
import { mockupService } from '../ai/services/mockup.service';
import { promptLoader } from '../ai/services/prompt-loader.service';
import { geminiService } from '../ai/services/gemini.service';
import { generateDocSchema, editDocSchema, regenerateSectionSchema, editMockupSchema } from '../schemas/feature.schema';
import { ExportUtil } from '../utils/export.util';
import { dbService } from '../services/db.service';

const router = Router();

// Verify API Key or Login password
router.post('/verify-key', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { apiKey } = req.body;
    if (!apiKey) {
      return res.status(400).json({ success: false, error: 'API key is required.' });
    }
    const isValid = await geminiService.verifyApiKey(apiKey);
    if (!isValid) {
      return res.status(401).json({ success: false, error: 'Nieprawidłowe logowanie' });
    }
    res.json({ success: true });
  } catch (error) {
    res.status(401).json({ success: false, error: 'Nieprawidłowe logowanie' });
  }
});

// Get list of prompts
router.get('/prompts', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const prompts = await promptLoader.listPrompts();
    res.json({ success: true, prompts });
  } catch (error) {
    next(error);
  }
});

// Get prompt content
router.get('/prompts/:filename', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = req.params.filename;
    const content = await promptLoader.getPromptContent(filename);
    res.json({ success: true, filename, content });
  } catch (error) {
    next(error);
  }
});

// Save prompt content
router.put('/prompts/:filename', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const filename = req.params.filename;
    const { content } = req.body;
    if (typeof content !== 'string') {
      return res.status(400).json({ success: false, error: 'Content string is required.' });
    }
    await promptLoader.savePromptContent(filename, content);
    res.json({ success: true, filename });
  } catch (error) {
    next(error);
  }
});

// Generate Documentation & Optional Mockup
router.post('/generate-documentation', upload.array('screenshots', 5), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    const body = generateDocSchema.parse(req.body);
    const files = req.files as Express.Multer.File[] | undefined;
    const images = files ? files.map(f => ({ path: f.path, mimetype: f.mimetype })) : [];

    const documentation = await documentationService.generateDocumentation(
      body.featureIdea,
      body.additionalContext || '',
      images,
      apiKey
    );

    const mockup = null;
    let historyId = null;

    // Save to history automatically
    if (apiKey) {
      try {
        const title = documentation.featureName || body.featureIdea.slice(0, 60);
        historyId = await dbService.saveHistory(apiKey, title, documentation, mockup);
      } catch (err) {
        console.error('Error saving history:', err);
      }
    }

    res.json({
      success: true,
      documentation,
      mockup,
      historyId
    });
  } catch (error) {
    next(error);
  }
});

// Get History List
router.get('/history', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    if (!apiKey) {
      return res.status(401).json({ success: false, error: 'API key is required.' });
    }
    const history = await dbService.getHistoryList(apiKey);
    res.json({ success: true, history });
  } catch (error) {
    next(error);
  }
});

// Get Single History Item
router.get('/history/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    if (!apiKey) {
      return res.status(401).json({ success: false, error: 'API key is required.' });
    }
    const historyId = parseInt(req.params.id, 10);
    const item = await dbService.getHistoryItem(apiKey, historyId);
    if (!item) {
      return res.status(404).json({ success: false, error: 'History item not found.' });
    }
    res.json({ success: true, item });
  } catch (error) {
    next(error);
  }
});

// Delete History Item
router.delete('/history/:id', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    if (!apiKey) {
      return res.status(401).json({ success: false, error: 'API key is required.' });
    }
    const historyId = parseInt(req.params.id, 10);
    const deleted = await dbService.deleteHistoryItem(apiKey, historyId);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'History item not found.' });
    }
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
});

// Edit Documentation with AI
router.post('/edit-documentation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    const body = editDocSchema.parse(req.body);
    const historyId = req.body.historyId ? parseInt(req.body.historyId, 10) : null;
    const updatedDoc = await documentationService.editDocumentation(body.documentation, body.instruction, apiKey);

    if (apiKey) {
      try {
        let targetId = historyId;
        if (!targetId) {
          targetId = await dbService.getLatestHistoryId(apiKey);
        }
        if (targetId) {
          await dbService.updateHistoryDocumentation(apiKey, targetId, updatedDoc);
        } else {
          const title = updatedDoc.featureName || 'AI Documentation Edit';
          targetId = await dbService.saveHistory(apiKey, title, updatedDoc, null);
        }
        if (!historyId) {
          (res as any).locals.historyId = targetId;
        }
      } catch (err) {
        console.error('Error updating history after doc edit:', err);
      }
    }

    res.json({
      success: true,
      documentation: updatedDoc,
      historyId: historyId || (res as any).locals.historyId || null
    });
  } catch (error) {
    next(error);
  }
});

// Update Documentation manually
router.post('/update-documentation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    const documentation = req.body.documentation;
    const historyId = req.body.historyId ? parseInt(req.body.historyId, 10) : null;

    if (!documentation) {
      return res.status(400).json({ success: false, error: 'Documentation is required.' });
    }

    let targetHistoryId = historyId;
    if (apiKey) {
      try {
        if (!targetHistoryId) {
          targetHistoryId = await dbService.getLatestHistoryId(apiKey);
        }
        if (targetHistoryId) {
          await dbService.updateHistoryDocumentation(apiKey, targetHistoryId, documentation);
        } else {
          const title = documentation.featureName || 'Manual Documentation Update';
          targetHistoryId = await dbService.saveHistory(apiKey, title, documentation, null);
        }
      } catch (err) {
        console.error('Error saving/updating history with manual documentation update:', err);
      }
    }

    res.json({
      success: true,
      documentation,
      historyId: targetHistoryId
    });
  } catch (error) {
    next(error);
  }
});

// Regenerate Single Section
router.post('/regenerate-section', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    const body = regenerateSectionSchema.parse(req.body);
    const historyId = req.body.historyId ? parseInt(req.body.historyId, 10) : null;
    const updatedSectionValue = await documentationService.regenerateSection(body.sectionKey, body.documentation, apiKey);
    const updatedDoc = {
      ...body.documentation,
      [body.sectionKey]: updatedSectionValue
    };

    if (apiKey) {
      try {
        let targetId = historyId;
        if (!targetId) {
          targetId = await dbService.getLatestHistoryId(apiKey);
        }
        if (targetId) {
          await dbService.updateHistoryDocumentation(apiKey, targetId, updatedDoc);
        }
      } catch (err) {
        console.error('Error updating history after section regeneration:', err);
      }
    }

    res.json({
      success: true,
      sectionKey: body.sectionKey,
      sectionValue: updatedSectionValue,
      historyId: historyId || await dbService.getLatestHistoryId(apiKey)
    });
  } catch (error) {
    next(error);
  }
});

// Generate Mockup standalone
router.post('/generate-mockup', upload.array('screenshots', 5), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    const documentation = req.body.documentation ? JSON.parse(req.body.documentation) : null;
    const historyId = req.body.historyId ? parseInt(req.body.historyId, 10) : null;
    if (!documentation) {
      return res.status(400).json({ success: false, error: 'Documentation is required for mockup generation.' });
    }

    const files = req.files as Express.Multer.File[] | undefined;
    const images = files ? files.map(f => ({ path: f.path, mimetype: f.mimetype })) : [];

    let screenshotAnalysis = '';
    if (images.length > 0) {
      screenshotAnalysis = await documentationService.analyzeScreenshots(images, apiKey);
    }

    const mockup = await mockupService.generateMockup(documentation, screenshotAnalysis, images, apiKey);

    // Save/update mockup in history
    let targetHistoryId = historyId;
    if (apiKey) {
      try {
        if (!targetHistoryId) {
          targetHistoryId = await dbService.getLatestHistoryId(apiKey);
        }
        if (targetHistoryId) {
          await dbService.updateHistoryDocAndMockup(apiKey, targetHistoryId, documentation, mockup);
        } else {
          const title = documentation.featureName || 'Feature Mockup';
          targetHistoryId = await dbService.saveHistory(apiKey, title, documentation, mockup);
        }
      } catch (err) {
        console.error('Error saving/updating history with mockup:', err);
      }
    }

    res.json({
      success: true,
      mockup,
      historyId: targetHistoryId
    });
  } catch (error) {
    next(error);
  }
});

// Edit Mockup with AI
router.post('/edit-mockup', upload.array('screenshots', 5), async (req: Request, res: Response, next: NextFunction) => {
  try {
    const apiKey = req.headers['x-gemini-api-key'] as string;
    const existingTsx = req.body.existingTsx;
    const existingCss = req.body.existingCss || '';
    const instruction = req.body.instruction;
    const featureContext = req.body.featureContext || '';
    const historyId = req.body.historyId ? parseInt(req.body.historyId, 10) : null;

    if (!existingTsx || !instruction) {
      return res.status(400).json({ success: false, error: 'Existing TSX and instruction are required.' });
    }

    const files = req.files as Express.Multer.File[] | undefined;
    const images = files ? files.map(f => ({ path: f.path, mimetype: f.mimetype })) : [];

    let screenshotAnalysis = '';
    if (images.length > 0) {
      screenshotAnalysis = await documentationService.analyzeScreenshots(images, apiKey);
    }

    const updatedMockup = await mockupService.editMockup(
      existingTsx,
      existingCss,
      instruction,
      featureContext,
      screenshotAnalysis,
      images,
      apiKey
    );

    if (apiKey) {
      try {
        let targetId = historyId;
        if (!targetId) {
          targetId = await dbService.getLatestHistoryId(apiKey);
        }
        if (targetId) {
          await dbService.updateHistoryMockup(apiKey, targetId, updatedMockup);
        }
      } catch (err) {
        console.error('Error updating history after mockup edit:', err);
      }
    }

    res.json({
      success: true,
      mockup: updatedMockup,
      historyId: historyId || await dbService.getLatestHistoryId(apiKey)
    });
  } catch (error) {
    next(error);
  }
});

// Export Documentation
router.post('/export-documentation', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { documentation, format } = req.body;
    if (!documentation) {
      return res.status(400).json({ success: false, error: 'Documentation data is required for export.' });
    }

    if (format === 'markdown' || !format) {
      const md = ExportUtil.documentationToMarkdown(documentation);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(documentation.featureName || 'feature')}-documentation.md"`);
      return res.send(md);
    }

    res.status(400).json({ success: false, error: 'Unsupported export format.' });
  } catch (error) {
    next(error);
  }
});

export const apiRoutes = router;

import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';

export class PromptLoaderService {
  private pool: Pool | null = null;
  private tableInitialized = false;

  private getPool(): Pool {
    if (!this.pool) {
      const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
      if (!connectionString) {
        throw new Error('DATABASE_URL or POSTGRES_URL environment variable is not set.');
      }
      this.pool = new Pool({
        connectionString,
        ssl: connectionString.includes('localhost') ? false : { rejectUnauthorized: false }
      });
    }
    return this.pool;
  }

  private getPromptsDir(): string {
    const candidates = [
      path.join(__dirname, '../prompts'),
      path.join(__dirname, '../../src/ai/prompts'),
      path.resolve(process.cwd(), 'src/ai/prompts'),
      path.resolve(process.cwd(), 'server/src/ai/prompts')
    ];

    for (const dir of candidates) {
      if (fs.existsSync(dir)) {
        return dir;
      }
    }
    return candidates[0];
  }

  private async ensureTable(): Promise<void> {
    if (this.tableInitialized) return;
    try {
      const pool = this.getPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS prompts (
          filename VARCHAR(255) PRIMARY KEY,
          content TEXT NOT NULL,
          updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
        );
      `);
      this.tableInitialized = true;
      await this.seedPromptsFromFilesystem();
    } catch (err) {
      console.error('Failed to initialize prompts table:', err);
    }
  }

  private async seedPromptsFromFilesystem(): Promise<void> {
    try {
      const promptsDir = this.getPromptsDir();
      if (!fs.existsSync(promptsDir)) return;
      const files = fs.readdirSync(promptsDir).filter(f => f.endsWith('.md'));
      const pool = this.getPool();

      for (const file of files) {
        const filePath = path.join(promptsDir, file);
        const fileContent = fs.readFileSync(filePath, 'utf-8');
        
        const res = await pool.query('SELECT filename FROM prompts WHERE filename = $1', [file]);
        if (res.rows.length === 0) {
          await pool.query(
            'INSERT INTO prompts (filename, content, updated_at) VALUES ($1, $2, NOW()) ON CONFLICT (filename) DO NOTHING',
            [file, fileContent]
          );
        }
      }
    } catch (err) {
      console.error('Error seeding prompts from filesystem:', err);
    }
  }

  private validateFilename(filename: string): string {
    const safeName = path.basename(filename);
    if (!safeName.endsWith('.md')) {
      throw new Error('Invalid filename');
    }
    return safeName;
  }

  public async listPrompts(): Promise<string[]> {
    await this.ensureTable();
    try {
      const pool = this.getPool();
      const res = await pool.query('SELECT filename FROM prompts ORDER BY filename ASC');
      if (res.rows.length > 0) {
        return res.rows.map(r => r.filename);
      }
    } catch (err) {
      console.error('Error listing prompts from DB, falling back to FS:', err);
    }

    const promptsDir = this.getPromptsDir();
    if (!fs.existsSync(promptsDir)) return [];
    return fs.readdirSync(promptsDir).filter(f => f.endsWith('.md')).sort();
  }

  public async getPromptContent(filename: string): Promise<string> {
    const safeFilename = this.validateFilename(filename);
    await this.ensureTable();

    try {
      const pool = this.getPool();
      const res = await pool.query('SELECT content FROM prompts WHERE filename = $1', [safeFilename]);
      if (res.rows.length > 0) {
        const fullContent = res.rows[0].content;
        return this.extractEditableContent(safeFilename, fullContent);
      }
    } catch (err) {
      console.error('Error getting prompt from DB, falling back to FS:', err);
    }

    const promptsDir = this.getPromptsDir();
    const filePath = path.join(promptsDir, safeFilename);
    if (!fs.existsSync(filePath)) {
      throw new Error(`Prompt file not found: ${safeFilename}`);
    }
    const fullContent = fs.readFileSync(filePath, 'utf-8');
    return this.extractEditableContent(safeFilename, fullContent);
  }

  public async savePromptContent(filename: string, editableContent: string): Promise<void> {
    const safeFilename = this.validateFilename(filename);
    await this.ensureTable();

    let originalFullContent = '';
    try {
      const pool = this.getPool();
      const res = await pool.query('SELECT content FROM prompts WHERE filename = $1', [safeFilename]);
      if (res.rows.length > 0) {
        originalFullContent = res.rows[0].content;
      }
    } catch (err) {
      console.error('Error fetching original prompt for save from DB:', err);
    }

    if (!originalFullContent) {
      const promptsDir = this.getPromptsDir();
      const filePath = path.join(promptsDir, safeFilename);
      if (fs.existsSync(filePath)) {
        originalFullContent = fs.readFileSync(filePath, 'utf-8');
      }
    }

    const fullContent = this.mergePromptContent(safeFilename, originalFullContent, editableContent);

    try {
      const pool = this.getPool();
      await pool.query(
        `INSERT INTO prompts (filename, content, updated_at) 
         VALUES ($1, $2, NOW()) 
         ON CONFLICT (filename) 
         DO UPDATE SET content = $2, updated_at = NOW()`,
        [safeFilename, fullContent]
      );
    } catch (err) {
      console.error('Error saving prompt to DB:', err);
      throw new Error('Failed to save prompt to database.');
    }

    try {
      const promptsDir = this.getPromptsDir();
      const filePath = path.join(promptsDir, safeFilename);
      fs.writeFileSync(filePath, fullContent, 'utf-8');
    } catch (err) {
      // Ignore filesystem write error on read-only environments
    }
  }

  private isImmutableSection(filename: string, headerText: string): boolean {
    if (
      headerText.startsWith('output') ||
      headerText.startsWith('input') ||
      headerText.startsWith('context')
    ) {
      return true;
    }
    if (
      (filename === 'mockup-generation.md' || filename === 'mockup-editing.md') &&
      headerText.startsWith('requirements')
    ) {
      return true;
    }
    return false;
  }

  private extractEditableContent(filename: string, fullContent: string): string {
    const lines = fullContent.split(/\r?\n/);
    const resultLines: string[] = [];
    let skip = false;

    for (const line of lines) {
      if (line.startsWith('# ')) {
        const headerText = line.replace(/^#\s+/, '').trim().toLowerCase();
        if (this.isImmutableSection(filename, headerText)) {
          skip = true;
        } else {
          skip = false;
        }
      }
      if (!skip) {
        resultLines.push(line);
      }
    }
    return resultLines.join('\n').trim();
  }

  private mergePromptContent(filename: string, originalFullContent: string, newEditableContent: string): string {
    const originalLines = originalFullContent.split(/\r?\n/);
    const immutableSections: string[] = [];
    let currentImmutableLines: string[] = [];
    let capturing = false;

    for (const line of originalLines) {
      if (line.startsWith('# ')) {
        if (capturing && currentImmutableLines.length > 0) {
          immutableSections.push(currentImmutableLines.join('\n'));
          currentImmutableLines = [];
        }
        const headerText = line.replace(/^#\s+/, '').trim().toLowerCase();
        if (this.isImmutableSection(filename, headerText)) {
          capturing = true;
          currentImmutableLines.push(line);
        } else {
          capturing = false;
        }
      } else if (capturing) {
        currentImmutableLines.push(line);
      }
    }
    if (capturing && currentImmutableLines.length > 0) {
      immutableSections.push(currentImmutableLines.join('\n'));
    }

    const trimmedEditable = newEditableContent.trim();
    if (immutableSections.length === 0) {
      return trimmedEditable;
    }

    return trimmedEditable + '\n\n' + immutableSections.join('\n\n') + '\n';
  }

  public async loadPrompt(promptFileName: string, variables: Record<string, string> = {}): Promise<string> {
    const safeFilename = this.validateFilename(promptFileName);
    await this.ensureTable();

    let content = '';
    try {
      const pool = this.getPool();
      const res = await pool.query('SELECT content FROM prompts WHERE filename = $1', [safeFilename]);
      if (res.rows.length > 0) {
        content = res.rows[0].content;
      }
    } catch (err) {
      console.error('Error loading prompt from DB:', err);
    }

    if (!content) {
      const promptsDir = this.getPromptsDir();
      const filePath = path.join(promptsDir, safeFilename);
      if (!fs.existsSync(filePath)) {
        throw new Error(`Prompt file not found: ${safeFilename} in ${promptsDir}`);
      }
      content = fs.readFileSync(filePath, 'utf-8');
    }

    for (const [key, value] of Object.entries(variables)) {
      const regex = new RegExp(`{{\\s*${key}\\s*}}`, 'g');
      content = content.replace(regex, value || '');
    }

    return content;
  }
}

export const promptLoader = new PromptLoaderService();

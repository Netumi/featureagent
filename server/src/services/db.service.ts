import { Pool } from 'pg';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: {
    rejectUnauthorized: false
  }
});

export const dbService = {
  async initDatabase() {
    if (!process.env.DATABASE_URL) {
      console.warn('WARNING: DATABASE_URL is not defined. Database features may not work.');
      return;
    }
    const client = await pool.connect();
    try {
      await client.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          api_key TEXT UNIQUE NOT NULL,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS history (
          id SERIAL PRIMARY KEY,
          user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
          title TEXT NOT NULL,
          documentation TEXT NOT NULL,
          mockup TEXT,
          created_at TIMESTAMPTZ DEFAULT CURRENT_TIMESTAMP
        );
      `);
      console.log('Database tables initialized successfully.');
    } catch (error) {
      console.error('Error initializing database tables:', error);
    } finally {
      client.release();
    }
  },

  async getUserId(apiKey: string): Promise<number> {
    if (!apiKey) throw new Error('API key is required for user identification.');
    const client = await pool.connect();
    try {
      // Try to find existing user by api_key
      const res = await client.query('SELECT id FROM users WHERE api_key = $1', [apiKey]);
      if (res.rows.length > 0) {
        return res.rows[0].id;
      }
      // If not exists, insert new user
      const insertRes = await client.query(
        'INSERT INTO users (api_key) VALUES ($1) RETURNING id',
        [apiKey]
      );
      return insertRes.rows[0].id;
    } finally {
      client.release();
    }
  },

  async saveHistory(apiKey: string, title: string, documentation: any, mockup: any): Promise<number> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      const res = await client.query(
        'INSERT INTO history (user_id, title, documentation, mockup) VALUES ($1, $2, $3, $4) RETURNING id',
        [userId, title, JSON.stringify(documentation), mockup ? JSON.stringify(mockup) : null]
      );
      return res.rows[0].id;
    } finally {
      client.release();
    }
  },

  async getHistoryList(apiKey: string): Promise<Array<{ id: number; title: string; createdAt: string }>> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      const res = await client.query(
        'SELECT id, title, created_at FROM history WHERE user_id = $1 ORDER BY created_at DESC',
        [userId]
      );
      return res.rows.map(row => ({
        id: row.id,
        title: row.title,
        createdAt: row.created_at
      }));
    } finally {
      client.release();
    }
  },

  async getHistoryItem(apiKey: string, historyId: number): Promise<{ id: number; title: string; documentation: any; mockup: any; createdAt: string } | null> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      const res = await client.query(
        'SELECT id, title, documentation, mockup, created_at FROM history WHERE id = $1 AND user_id = $2',
        [historyId, userId]
      );
      if (res.rows.length === 0) return null;
      const row = res.rows[0];
      return {
        id: row.id,
        title: row.title,
        documentation: JSON.parse(row.documentation),
        mockup: row.mockup ? JSON.parse(row.mockup) : null,
        createdAt: row.created_at
      };
    } finally {
      client.release();
    }
  },

  async deleteHistoryItem(apiKey: string, historyId: number): Promise<boolean> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      const res = await client.query(
        'DELETE FROM history WHERE id = $1 AND user_id = $2 RETURNING id',
        [historyId, userId]
      );
      return (res.rowCount ?? 0) > 0;
    } finally {
      client.release();
    }
  },

  async updateHistoryMockup(apiKey: string, historyId: number, mockup: any): Promise<void> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      await client.query(
        'UPDATE history SET mockup = $1 WHERE id = $2 AND user_id = $3',
        [mockup ? JSON.stringify(mockup) : null, historyId, userId]
      );
    } finally {
      client.release();
    }
  },

  async updateHistoryDocumentation(apiKey: string, historyId: number, documentation: any): Promise<void> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      await client.query(
        'UPDATE history SET documentation = $1 WHERE id = $2 AND user_id = $3',
        [JSON.stringify(documentation), historyId, userId]
      );
    } finally {
      client.release();
    }
  },

  async updateHistoryDocAndMockup(apiKey: string, historyId: number, documentation?: any, mockup?: any): Promise<void> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      if (documentation && mockup !== undefined) {
        await client.query(
          'UPDATE history SET documentation = $1, mockup = $2 WHERE id = $3 AND user_id = $4',
          [JSON.stringify(documentation), mockup ? JSON.stringify(mockup) : null, historyId, userId]
        );
      } else if (documentation) {
        await client.query(
          'UPDATE history SET documentation = $1 WHERE id = $2 AND user_id = $3',
          [JSON.stringify(documentation), historyId, userId]
        );
      } else if (mockup !== undefined) {
        await client.query(
          'UPDATE history SET mockup = $1 WHERE id = $2 AND user_id = $3',
          [mockup ? JSON.stringify(mockup) : null, historyId, userId]
        );
      }
    } finally {
      client.release();
    }
  },

  async getLatestHistoryId(apiKey: string): Promise<number | null> {
    const userId = await this.getUserId(apiKey);
    const client = await pool.connect();
    try {
      const res = await client.query(
        'SELECT id FROM history WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
        [userId]
      );
      return res.rows.length > 0 ? res.rows[0].id : null;
    } finally {
      client.release();
    }
  }
};

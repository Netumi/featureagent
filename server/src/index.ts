import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { apiRoutes } from './routes/api.routes';
import { errorHandler } from './middleware/error.middleware';

dotenv.config({ path: path.join(__dirname, '../env.local'), override: true });
dotenv.config({ override: true });

import { dbService } from './services/db.service';

const app = express();
const PORT = process.env.PORT || 3001;

dbService.initDatabase();

app.use(cors({
  origin: process.env.CLIENT_URL || '*',
  credentials: true
}));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Static uploads folder
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// API Routes
app.use('/api', apiRoutes);

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
});

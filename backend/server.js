import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { BigQuery } from '@google-cloud/bigquery';
import fs from 'fs';
import csvParser from 'csv-parser';
import XLSX from 'xlsx';
import xml2js from 'xml2js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// File Upload Configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(__dirname, 'uploads');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 50 * 1024 * 1024 }, // 50MB limit
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['.csv', '.xlsx', '.xls', '.xml'];
    const ext = path.extname(file.originalname).toLowerCase();
    if (allowedTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only CSV, Excel, and XML files are allowed.'));
    }
  }
});

// Initialize BigQuery Client
let bigqueryClient;
try {
  bigqueryClient = new BigQuery({
    projectId: process.env.GOOGLE_PROJECT_ID,
    keyFilename: process.env.GOOGLE_APPLICATION_CREDENTIALS || './service-account-key.json'
  });
  console.log('✅ BigQuery client initialized');
} catch (error) {
  console.warn('⚠️  BigQuery client not initialized:', error.message);
}

// Helper Functions

// Parse CSV File
async function parseCSV(filePath) {
  return new Promise((resolve, reject) => {
    const results = [];
    fs.createReadStream(filePath)
      .pipe(csvParser())
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', (error) => reject(error));
  });
}

// Parse Excel File
function parseExcel(filePath) {
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  return XLSX.utils.sheet_to_json(worksheet);
}

// Parse XML File
async function parseXML(filePath) {
  const xmlData = fs.readFileSync(filePath, 'utf8');
  const parser = new xml2js.Parser({ explicitArray: false });
  return new Promise((resolve, reject) => {
    parser.parseString(xmlData, (err, result) => {
      if (err) reject(err);
      else resolve(result);
    });
  });
}

// Transform data to BigQuery format
function transformDataForBigQuery(data) {
  return data.map(row => ({
    id: row.id || null,
    wilaya: row.wilaya || null,
    product: row.product || null,
    amount: parseFloat(row.amount) || 0,
    date: row.date || null,
    category: row.category || null,
    customer_age: parseInt(row.customer_age) || null
  }));
}

// Routes

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'OK',
    message: 'Backend server is running',
    bigqueryConnected: !!bigqueryClient,
    timestamp: new Date().toISOString()
  });
});

// Upload and Process File
app.post('/api/upload', upload.single('file'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    console.log('📁 File received:', req.file.originalname);

    const filePath = req.file.path;
    const fileExt = path.extname(req.file.originalname).toLowerCase();
    let parsedData = [];

    // Parse file based on type
    if (fileExt === '.csv') {
      parsedData = await parseCSV(filePath);
    } else if (fileExt === '.xlsx' || fileExt === '.xls') {
      parsedData = parseExcel(filePath);
    } else if (fileExt === '.xml') {
      const xmlResult = await parseXML(filePath);
      // Adjust this based on your XML structure
      parsedData = Array.isArray(xmlResult.transactions?.transaction) 
        ? xmlResult.transactions.transaction 
        : [xmlResult.transactions?.transaction];
    }

    console.log(`✅ Parsed ${parsedData.length} records`);

    // Clean up uploaded file
    fs.unlinkSync(filePath);

    res.json({
      success: true,
      message: `Successfully processed ${parsedData.length} records`,
      recordCount: parsedData.length,
      data: parsedData.slice(0, 10) // Return first 10 records as preview
    });

  } catch (error) {
    console.error('❌ Error processing file:', error);
    res.status(500).json({
      error: 'Failed to process file',
      message: error.message
    });
  }
});

// Upload to BigQuery
app.post('/api/bigquery/upload', upload.single('file'), async (req, res) => {
  try {
    if (!bigqueryClient) {
      return res.status(503).json({
        error: 'BigQuery not configured',
        message: 'Please set up Google Cloud credentials'
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file uploaded' });
    }

    console.log('📁 Processing file for BigQuery:', req.file.originalname);

    const filePath = req.file.path;
    const fileExt = path.extname(req.file.originalname).toLowerCase();
    let parsedData = [];

    // Parse file
    if (fileExt === '.csv') {
      parsedData = await parseCSV(filePath);
    } else if (fileExt === '.xlsx' || fileExt === '.xls') {
      parsedData = parseExcel(filePath);
    } else if (fileExt === '.xml') {
      const xmlResult = await parseXML(filePath);
      parsedData = Array.isArray(xmlResult.transactions?.transaction) 
        ? xmlResult.transactions.transaction 
        : [xmlResult.transactions?.transaction];
    }

    // Transform data for BigQuery
    const transformedData = transformDataForBigQuery(parsedData);

    // Insert into BigQuery
    const datasetId = process.env.GOOGLE_DATASET_ID;
    const tableId = process.env.GOOGLE_TABLE_ID;

    console.log(`📤 Uploading ${transformedData.length} records to BigQuery...`);

    await bigqueryClient
      .dataset(datasetId)
      .table(tableId)
      .insert(transformedData);

    console.log('✅ Data uploaded to BigQuery successfully');

    // Clean up
    fs.unlinkSync(filePath);

    res.json({
      success: true,
      message: `Successfully uploaded ${transformedData.length} records to BigQuery`,
      recordCount: transformedData.length,
      dataset: datasetId,
      table: tableId
    });

  } catch (error) {
    console.error('❌ Error uploading to BigQuery:', error);
    res.status(500).json({
      error: 'Failed to upload to BigQuery',
      message: error.message
    });
  }
});

// Query BigQuery Data
app.get('/api/bigquery/query', async (req, res) => {
  try {
    if (!bigqueryClient) {
      return res.status(503).json({
        error: 'BigQuery not configured',
        message: 'Please set up Google Cloud credentials'
      });
    }

    const { limit = 1000 } = req.query;
    const datasetId = process.env.GOOGLE_DATASET_ID;
    const tableId = process.env.GOOGLE_TABLE_ID;

    const query = `
      SELECT *
      FROM \`${process.env.GOOGLE_PROJECT_ID}.${datasetId}.${tableId}\`
      ORDER BY date DESC
      LIMIT ${limit}
    `;

    console.log('🔍 Querying BigQuery...');
    const [rows] = await bigqueryClient.query({ query });

    console.log(`✅ Retrieved ${rows.length} records from BigQuery`);

    res.json({
      success: true,
      recordCount: rows.length,
      data: rows
    });

  } catch (error) {
    console.error('❌ Error querying BigQuery:', error);
    res.status(500).json({
      error: 'Failed to query BigQuery',
      message: error.message
    });
  }
});

// Get Analytics from BigQuery
app.get('/api/bigquery/analytics', async (req, res) => {
  try {
    if (!bigqueryClient) {
      return res.status(503).json({
        error: 'BigQuery not configured'
      });
    }

    const datasetId = process.env.GOOGLE_DATASET_ID;
    const tableId = process.env.GOOGLE_TABLE_ID;
    const tablePath = `${process.env.GOOGLE_PROJECT_ID}.${datasetId}.${tableId}`;

    // Category Statistics
    const categoryQuery = `
      SELECT 
        category,
        SUM(amount) as sales,
        COUNT(*) as orders,
        AVG(amount) as avgOrder
      FROM \`${tablePath}\`
      GROUP BY category
      ORDER BY sales DESC
    `;

    // Wilaya Distribution
    const wilayaQuery = `
      SELECT 
        wilaya,
        COUNT(*) as orders,
        SUM(amount) as revenue
      FROM \`${tablePath}\`
      GROUP BY wilaya
      ORDER BY revenue DESC
    `;

    // Monthly Trends
    const monthlyQuery = `
      SELECT 
        FORMAT_DATE('%b', PARSE_DATE('%Y-%m-%d', date)) as month,
        SUM(amount) as revenue,
        COUNT(*) as orders
      FROM \`${tablePath}\`
      GROUP BY month
      ORDER BY MIN(PARSE_DATE('%Y-%m-%d', date))
    `;

    console.log('🔍 Fetching analytics from BigQuery...');

    const [categoryStats] = await bigqueryClient.query({ query: categoryQuery });
    const [wilayaDistribution] = await bigqueryClient.query({ query: wilayaQuery });
    const [monthlyTrends] = await bigqueryClient.query({ query: monthlyQuery });

    console.log('✅ Analytics retrieved successfully');

    res.json({
      success: true,
      analytics: {
        categoryStats,
        wilayaDistribution,
        monthlyTrends
      }
    });

  } catch (error) {
    console.error('❌ Error fetching analytics:', error);
    res.status(500).json({
      error: 'Failed to fetch analytics',
      message: error.message
    });
  }
});

// Test BigQuery Connection
app.get('/api/bigquery/test', async (req, res) => {
  try {
    if (!bigqueryClient) {
      return res.status(503).json({
        error: 'BigQuery not configured',
        message: 'Please set up Google Cloud credentials'
      });
    }

    const [datasets] = await bigqueryClient.getDatasets();
    
    res.json({
      success: true,
      message: 'BigQuery connection successful',
      projectId: process.env.GOOGLE_PROJECT_ID,
      datasetsCount: datasets.length,
      datasets: datasets.map(d => d.id)
    });

  } catch (error) {
    console.error('❌ BigQuery connection test failed:', error);
    res.status(500).json({
      error: 'BigQuery connection failed',
      message: error.message
    });
  }
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// Start Server
app.listen(PORT, () => {
  console.log(`
╔════════════════════════════════════════════════╗
║   🇩🇿 Algerian E-commerce Backend Server      ║
╠════════════════════════════════════════════════╣
║   🚀 Server running on port ${PORT}             ║
║   🌐 Frontend URL: ${process.env.FRONTEND_URL}  ║
║   ☁️  BigQuery: ${bigqueryClient ? '✅ Connected' : '⚠️  Not configured'}         ║
╚════════════════════════════════════════════════╝
  `);
});

export default app;
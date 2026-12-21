const mysql = require('mysql2/promise');
require('dotenv').config();

const dbHost = process.env.DB_HOST || 'localhost';
const isLocalDbHost = dbHost === 'localhost' || dbHost === '127.0.0.1' || dbHost === '::1';
const useDbSsl = process.env.DB_SSL === 'true';

// Database connection pool configuration
const dbConfig = {
  host: dbHost,
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD !== undefined ? process.env.DB_PASSWORD : 'your_password',
  database: process.env.DB_NAME || 'audio_doctor',
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_CONNECTION_LIMIT) || 200,
  queueLimit: 0,
  timezone: '+05:30',
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  ...(useDbSsl ? { ssl: { rejectUnauthorized: process.env.DB_SSL_REJECT_UNAUTHORIZED !== 'false' } } : {}),
  ...(process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== undefined
    ? { allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL === 'true' }
    : isLocalDbHost
      ? { allowPublicKeyRetrieval: true }
      : {})
};

// Create connection pool
const pool = mysql.createPool(dbConfig);

// Enforce IST (+05:30) session timezone on every MySQL connection (works on shared hosting without SUPER privilege)
if (pool && typeof pool.on === 'function') {
  pool.on('connection', (connection) => {
    connection.query("SET time_zone = '+05:30'", (err) => {
      if (err) {
        console.warn('⚠️ Failed to set MySQL session time_zone to +05:30:', err.message);
      }
    });
  });
}
// Helper function for delay
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const MAX_RETRIES = 5;
const RETRY_DELAY = 5000;

// Test database connection with retry logic
// Added by Qaisar Moin: No DB Connection Retry logic
const testConnection = async () => {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const connection = await pool.getConnection();
      console.log(`✅ Database connected successfully (Attempt ${attempt}/${MAX_RETRIES})`);
      connection.release();
      return true;
    } catch (error) {
      console.error(`❌ Database connection failed (Attempt ${attempt}/${MAX_RETRIES}):`, error.message);
      if (attempt < MAX_RETRIES) {
        console.log(`⏳ Retrying in ${RETRY_DELAY / 1000} seconds...`);
        await sleep(RETRY_DELAY);
      } else {
        console.error('💥 Max database connection retries reached. Giving up.');
        return false;
      }
    }
  }
  return false;
};

// Execute query with error handling
const executeQuery = async (query, params = []) => {
  try {
    const [rows] = await pool.execute(query, params);
    return rows;
  } catch (error) {
    console.error('Database query error:', error);
    throw error;
  }
};

// Execute transaction
const executeTransaction = async (queries) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    
    const results = [];
    for (const { query, params } of queries) {
      const [result] = await connection.execute(query, params);
      results.push(result);
    }
    
    await connection.commit();
    return results;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

// Execute callback inside a MySQL transaction (BEGIN -> COMMIT / ROLLBACK)
const withTransaction = async (callback) => {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const exec = async (query, params = []) => {
      const [rows] = await connection.execute(query, params);
      return rows;
    };
    const result = await callback(exec, connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

module.exports = {
  pool,
  testConnection,
  executeQuery,
  executeTransaction,
  withTransaction
};

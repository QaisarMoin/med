// Centralized Global Error Handler Middleware
const crypto = require('crypto');
const { createResponse } = require('../utils/response.util');
const { safeErrorMeta } = require('../utils/logRedactor.util');

/**
 * Global error handler middleware
 * Formats all errors into a structured response for the frontend.
 */
const errorHandler = (err, req, res, next) => {
  const errorId = crypto.randomBytes(4).toString('hex');
  console.error(`--- Global Error Handler Caught Error [ref:${errorId}] ---`, safeErrorMeta(err));

  // Default to 500 server error (overridden below based on error type)
  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Internal server error';

  // 1. JWT Authentication & Token Expiration
  if (err.name === 'TokenExpiredError') {
    statusCode = 401;
    message = 'Your login session has expired. Please log in again.';
  } else if (err.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = 'Invalid authentication token. Please log in again.';
  }

  // 2. WhatsApp / Meta Cloud API Errors
  const fbError = err.response?.data?.error;
  if (fbError || err.isWhatsAppTokenExpired) {
    statusCode = 502; // Bad Gateway / Upstream Error
    const fbCode = fbError?.code;
    const fbMsg = fbError?.message || '';

    if (fbCode === 190 || err.isWhatsAppTokenExpired || fbMsg.toLowerCase().includes('access token') || fbMsg.toLowerCase().includes('session has expired')) {
      message = 'WhatsApp integration session has expired. Please contact support or reconfigure WhatsApp credentials.';
    } else if (fbMsg) {
      message = 'WhatsApp delivery service encountered an error.';
    } else {
      message = 'WhatsApp message delivery failed';
    }
  }

  // 3. AI Extraction & HuggingFace Inference API Errors
  const isHuggingFace = err.config?.url?.includes('huggingface') || 
                        err.isAIError || 
                        err.message?.toLowerCase().includes('huggingface') || 
                        err.message?.toLowerCase().includes('ai extraction');
  if (isHuggingFace) {
    const hfStatus = err.response?.status;
    const hfData = err.response?.data;
    const hfMsg = typeof hfData === 'string' ? hfData : (hfData?.error || hfData?.message || err.message);

    if (hfStatus === 401 || hfStatus === 403 || String(hfMsg).toLowerCase().includes('unauthorized') || String(hfMsg).toLowerCase().includes('invalid token')) {
      statusCode = 502;
      message = 'AI service authentication failed. Please contact support.';
    } else if (hfStatus === 429 || String(hfMsg).toLowerCase().includes('rate limit')) {
      statusCode = 429;
      message = 'AI rate limit reached. Please wait a moment and try again.';
    } else if (hfStatus === 503 || String(hfMsg).toLowerCase().includes('loading')) {
      statusCode = 503;
      message = 'AI model is currently loading. Please retry in a few seconds.';
    } else if (hfStatus === 400 && String(hfMsg).toLowerCase().includes('model_not_supported')) {
      statusCode = 502;
      message = 'AI model configuration error. Please contact support.';
    } else {
      statusCode = hfStatus || 500;
      message = 'AI Extraction Service Error: Unable to process transcript';
    }
  }

  // 4. MySQL Database Errors
  if (err.code === 'ER_DUP_ENTRY') {
    statusCode = 409;
    message = 'Duplicate entry found. A record with this unique information already exists.';
  } else if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    statusCode = 400;
    message = 'Referenced database record not found.';
  } else if (err.code === 'ECONNREFUSED' && err.syscall === 'connect') {
    statusCode = 503;
    message = 'Database connection failed. Please ensure MySQL database is running.';
  }

  // 5. Joi Schema Validation Errors
  if (err.isJoi) {
    statusCode = 400;
    message = err.details?.[0]?.message || 'Invalid input validation data';
  }

  // 6. JSON Syntax / Body Parser Errors
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Invalid JSON format received in request body';
  }

  // 7. Multer File Upload Errors
  if (err.code === 'LIMIT_FILE_SIZE') {
    statusCode = 400;
    message = 'Uploaded file exceeds maximum allowed size';
  } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
    statusCode = 400;
    message = `Unexpected upload file field: ${err.field || 'unknown'}`;
  }

  // 8. Sanitize unhandled 5xx / SQL errors so internals never leak to clients
  const looksLikeSqlOrInternal =
    Boolean(err.sql || err.sqlMessage || err.sqlState) ||
    (typeof err.code === 'string' && err.code.startsWith('ER_'));
  if (statusCode >= 500 || (process.env.NODE_ENV === 'production' && looksLikeSqlOrInternal)) {
    if (statusCode < 500) statusCode = 500;
    const isKnownMapped =
      err.code === 'ER_DUP_ENTRY' ||
      err.code === 'ER_NO_REFERENCED_ROW_2' ||
      (err.code === 'ECONNREFUSED' && err.syscall === 'connect');
    if (!isKnownMapped && statusCode === 500) {
      message = `An unexpected internal error occurred (ref: ${errorId})`;
    }
  }

  // Send uniform JSON response
  res.status(statusCode).json(
    createResponse(false, null, message, statusCode)
  );
};

// Async error wrapper
const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

module.exports = {
  errorHandler,
  asyncHandler
};

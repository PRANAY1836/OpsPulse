/**
 * An error we throw on purpose, carrying the HTTP status to send back.
 * Anything that is NOT an AppError is treated as an unexpected 500
 * by the central error handler.
 */
export class AppError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.details = details;
  }
}

export function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.path}`);
  error.status = 404;
  next(error);
}

export function errorHandler(error, req, res, next) {
  if (error.code === 11000) {
    return res.status(409).json({ message: 'A record with that unique value or slot already exists' });
  }
  if (error.name === 'ValidationError') {
    return res.status(400).json({ message: error.message });
  }
  if (error.name === 'CastError' || error.name === 'MulterError') {
    return res.status(400).json({ message: error.message });
  }
  if (error.message === 'Origin is not allowed by CORS') {
    return res.status(403).json({ message: 'Origin is not allowed by CORS' });
  }
  const status = error.status || 500;
  if (status >= 500 && process.env.NODE_ENV !== 'test') {
    console.error(error);
  }
  const message = status >= 500
    ? 'An unexpected server error occurred'
    : error.message;
  res.status(status).json({
    message,
    ...(process.env.NODE_ENV === 'development' && status < 500 ? {} : {})
  });
}

export function notFound(req, res, next) {
  const error = new Error(`Route not found: ${req.method} ${req.path}`);
  error.status = 404;
  next(error);
}

export function errorHandler(error, req, res, next) {
  if (error.code === 11000) {
    return res.status(409).json({ message: 'That email or appointment slot is already in use' });
  }
  if (error.name === 'ValidationError') {
    return res.status(400).json({ message: error.message });
  }
  if (error.name === 'CastError' || error.name === 'MulterError') {
    return res.status(400).json({ message: error.message });
  }
  const status = error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({ message: status >= 500 ? 'An unexpected server error occurred' : error.message });
}

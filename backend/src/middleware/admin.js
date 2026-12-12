/** Must be mounted after requireAuth. */
export function requireAdmin(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Authentication required.' });
  // requireAuth reloads the user from the database on every request, so role
  // changes take effect immediately without waiting for a token to expire.
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Administrator access required.' });
  }
  return next();
}

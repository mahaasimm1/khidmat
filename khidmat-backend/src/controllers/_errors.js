// Sends a 500 with the repository's message (e.g. "Error fetching causes")
// for database errors, or a generic message for anything else.
function serverError(res, err) {
  console.error(err.cause || err);
  const message = err && err.name === 'DbError' ? err.message : 'Unexpected server error';
  return res.status(500).json({ error: message });
}

module.exports = { serverError };

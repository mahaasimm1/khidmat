// Builds the Express app. server.js only starts it, so tests can import the
// app without opening a port. Route registration is owned by Person B.
const express = require('express');
const cors = require('cors');
require('dotenv').config();

const app = express();
app.use(cors());
app.use(express.json());

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.use('/api/auth', require('./routes/auth.routes'));
app.use('/api/causes', require('./routes/causes.routes'));
app.use('/api/events', require('./routes/events.routes'));
app.use('/api/donations', require('./routes/donations.routes'));
app.use('/api/allocation-rules', require('./routes/allocation.routes'));
app.use('/api/jobs', require('./routes/jobs.routes'));
app.use('/api/stats', require('./routes/stats.routes'));
app.use('/api/volunteers', require('./routes/volunteers.routes'));
app.use('/api/notifications', require('./routes/notifications.routes'));

module.exports = app;

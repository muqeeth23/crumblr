const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');

const auth = require('./routes/auth');
const s3 = require('./routes/s3');
const posts = require('./routes/posts');

const app = express();

// CORS
let origins = ['http://localhost', 'http://127.0.0.1'];
if (process.env.CORS_ORIGIN) {
  origins = process.env.CORS_ORIGIN.split(',').map(s => s.trim());
}
app.use(cors({ origin: origins, credentials: false }));

app.use(helmet());
app.use(compression());
app.use(express.json({ limit: '1mb' }));
app.use(morgan('combined'));

app.get('/healthz', (req, res) => res.json({ ok: true }));

app.use('/api/auth', auth);
app.use('/api/s3', s3);
app.use('/api/posts', posts);

// 404 + error
app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

module.exports = app;


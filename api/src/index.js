const http = require('http');
const dotenv = require('dotenv');
dotenv.config();

const app = require('./server');
const mongoose = require('mongoose');

const PORT = process.env.PORT || 8080;
const MONGO_URI = process.env.MONGO_URI;
if (!MONGO_URI) throw new Error('MONGO_URI missing');
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET missing');

mongoose.set('strictQuery', true);

mongoose.connect(MONGO_URI, { autoIndex: true }).then(async () => {
  console.log('MongoDB connected');

  // Ensure unique indexes exist for Post
  await require('./models/Post').syncIndexes();

  http.createServer(app).listen(PORT, () => {
    console.log(`API listening on :${PORT}`);
  });
}).catch((e) => {
  console.error('Mongo connect failed', e);
  process.exit(1);
});


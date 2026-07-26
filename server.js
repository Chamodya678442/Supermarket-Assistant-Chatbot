/**
 * server.js
 * -----------------------------------------------------------------------
 * Entry point for the Supermarket Assistant Chatbot web application.
 *
 * Responsibilities:
 *   - Serve the static frontend (public/) - the chat UI.
 *   - Expose POST /api/query, which takes the customer's raw text,
 *     runs it through the NLP extraction pipeline (lib/nlp.js), matches
 *     the extracted items against the product database (lib/matcher.js),
 *     and returns the shelf list as JSON.
 *   - Expose GET /api/products, mainly used to power the "browse all
 *     products" quick-reference panel in the UI.
 * -----------------------------------------------------------------------
 */

const express = require('express');
const path = require('path');

const { extractItems } = require('./lib/nlp');
const { matchItems, products } = require('./lib/matcher');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// POST /api/query
// Body: { "message": "I want to buy apples, milk, and detergent." }
// Response: { items, extracted, found, notFound }
app.post('/api/query', (req, res) => {
  const { message } = req.body;

  if (!message || typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please type the items you are looking for.' });
  }

  // 1. NLP extraction: pull candidate item names out of the sentence.
  const extracted = extractItems(message);

  // 2. Database lookup: match each candidate against the product DB.
  const { found, notFound } = matchItems(extracted);

  res.json({
    message,
    extracted,
    found,
    notFound
  });
});

// GET /api/products - full product/shelf catalogue (used for the
// "browse products" reference list in the UI).
app.get('/api/products', (_req, res) => {
  res.json(products);
});

app.listen(PORT, () => {
  console.log(`Supermarket Assistant Chatbot running at http://localhost:${PORT}`);
});

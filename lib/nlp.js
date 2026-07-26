/**
 * nlp.js
 * -----------------------------------------------------------------------
 * NLP extraction pipeline for the Supermarket Assistant Chatbot.
 *
 * Given a raw sentence typed by a customer (e.g. "I want to buy apples,
 * milk, and detergent"), this module extracts the individual grocery
 * items the customer is asking about using classic NLP techniques:
 *
 *   1. Tokenization  - the "compromise" NLP library splits the sentence
 *                       into individual tokens/terms.
 *   2. POS tagging    - every token is labelled with its part of speech
 *                       (#Noun, #Verb, #Pronoun, #Conjunction, ...).
 *   3. Chunking / NER  - consecutive Noun tokens are grouped into noun
 *                       phrases. Because pronouns ("I", "you", "me"),
 *                       verbs ("want", "buy", "find") and conjunctions
 *                       ("and", ",") naturally break these groups apart,
 *                       this step doubles as our "named entity"
 *                       extractor for product names.
 *   4. Normalization   - noun phrases are lower-cased and singularized
 *                       ("apples" -> "apple") so plural/singular forms
 *                       both match the same product record.
 *   5. Stop-word filtering - request words that slipped through as nouns
 *                       (e.g. "list", "shelf") or unit/container words
 *                       ("bottle of water" -> "water") are discarded so
 *                       only genuine product names remain.
 * -----------------------------------------------------------------------
 */

const nlp = require('compromise');

// Nouns that are grammatically valid but never refer to a product on
// their own in this domain (requests, containers/units, filler words).
const STOP_NOUNS = new Set([
  'i', 'you', 'me', 'we', 'us',
  'want', 'need', 'buy', 'purchase', 'get', 'find', 'list',
  'item', 'items', 'good', 'goods', 'shelf', 'shelves', 'aisle',
  'please', 'show', 'tell', 'where', 'location', 'store', 'supermarket',
  'thing', 'things', 'lot', 'bit',
  // container / unit words ("a bottle of water" -> keep "water" only)
  'bottle', 'bottles', 'bag', 'bags', 'pack', 'packs', 'packet', 'packets',
  'box', 'boxes', 'carton', 'cartons', 'can', 'cans', 'jar', 'jars',
  'roll', 'rolls', 'tube', 'tubes', 'bar', 'bars', 'piece', 'pieces',
  'kg', 'kilogram', 'kilograms', 'gram', 'grams', 'litre', 'litres',
  'liter', 'liters', 'dozen', 'loaf', 'loaves'
]);

/**
 * Extracts a clean array of candidate item names from raw customer text.
 *
 * @param {string} text - Raw sentence typed by the customer.
 * @returns {string[]} Array of normalized candidate item names.
 */
function extractItems(text) {
  if (!text || typeof text !== 'string') return [];

  // Steps 1 & 2: tokenize + POS-tag the whole sentence.
  const doc = nlp(text);
  const json = doc.json();

  const phrases = [];
  let currentPhrase = [];

  const flush = () => {
    if (currentPhrase.length) {
      phrases.push(currentPhrase.join(' '));
      currentPhrase = [];
    }
  };

  // Step 3: walk the tagged tokens and group consecutive, non-pronoun
  // Noun tokens into noun phrases. Any other tag (Verb, Pronoun,
  // Conjunction, Preposition, Punctuation, ...) breaks the current group,
  // which is exactly how "apples, milk, and detergent" ends up split
  // into three separate item phrases.
  for (const sentence of json) {
    for (const term of sentence.terms || []) {
      const tags = term.tags || [];
      const isUsableNoun = tags.includes('Noun') && !tags.includes('Pronoun');

      if (isUsableNoun) {
        currentPhrase.push(term.normal || term.text.toLowerCase());
      } else {
        flush();
      }
    }
    flush();
  }

  const seen = new Set();
  const items = [];

  for (const phrase of phrases) {
    const normalized = normalizePhrase(phrase);
    if (!normalized) continue;
    if (seen.has(normalized)) continue;

    seen.add(normalized);
    items.push(normalized);
  }

  return items;
}

/**
 * Normalizes a noun phrase: strips stop-words/unit-words token by token
 * and singularizes the remaining head noun so plural forms ("apples")
 * match singular database entries ("apple").
 *
 * @param {string} phrase
 * @returns {string}
 */
function normalizePhrase(phrase) {
  const cleaned = phrase
    .toLowerCase()
    .replace(/[.,!?;:]+$/g, '')
    .trim();

  if (!cleaned) return '';

  // Step 5: drop stop-words token by token (handles "a bottle of water"
  // where "bottle" was already isolated as its own phrase upstream, and
  // catches leading articles like "a"/"the" if they were tagged as Noun).
  const tokens = cleaned.split(/\s+/).filter((t) => !STOP_NOUNS.has(t));
  if (tokens.length === 0) return '';

  const withoutArticles = tokens.filter((t) => !['a', 'an', 'the', 'some', 'any'].includes(t));
  const finalTokens = withoutArticles.length ? withoutArticles : tokens;

  // Step 4: normalization - singularize using compromise so "tomatoes"
  // and "tomato" resolve to the same product entry.
  const rejoined = finalTokens.join(' ');
  const singular = nlp(rejoined).nouns().toSingular().out('text');
  return (singular || rejoined).trim();
}

module.exports = { extractItems, normalizePhrase };

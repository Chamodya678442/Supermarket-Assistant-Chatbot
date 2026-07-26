/**
 * matcher.js
 * -----------------------------------------------------------------------
 * Matches the item names extracted by nlp.js against the supermarket's
 * product-location database (data/products.json).
 *
 * Matching happens in three passes, from strictest to most forgiving:
 *   1. Exact match       - the extracted phrase equals a product name/alias.
 *   2. Substring match    - the phrase contains, or is contained in, an alias
 *                          (handles minor extra/missing words).
 *   3. Fuzzy match        - Levenshtein edit-distance match, to tolerate
 *                          small typos (e.g. "detergnt" -> "detergent").
 *
 * Any phrase that still can't be matched is reported back as "not found"
 * so the chatbot can tell the customer honestly instead of guessing.
 * -----------------------------------------------------------------------
 */

const fs = require('fs');
const path = require('path');

const PRODUCTS_PATH = path.join(__dirname, '..', 'data', 'products.json');
const products = JSON.parse(fs.readFileSync(PRODUCTS_PATH, 'utf8'));

// Flat lookup table of every alias -> product, built once at startup.
const aliasIndex = [];
for (const product of products) {
  for (const alias of product.aliases) {
    aliasIndex.push({ alias: alias.toLowerCase(), product });
  }
}

/**
 * Computes the Levenshtein (edit) distance between two strings.
 * Used for typo-tolerant fuzzy matching.
 *
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,      // deletion
        dp[i][j - 1] + 1,      // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
    }
  }

  return dp[m][n];
}

/**
 * Attempts to find the product that best matches a single extracted
 * item phrase.
 *
 * @param {string} phrase - Normalized item phrase from nlp.js.
 * @returns {{product: object, matchType: string}|null}
 */
function matchProduct(phrase) {
  if (!phrase) return null;
  const query = phrase.toLowerCase().trim();

  // Pass 1: exact alias match.
  const exact = aliasIndex.find((entry) => entry.alias === query);
  if (exact) return { product: exact.product, matchType: 'exact' };

  // Pass 2: substring match (query inside alias, or alias inside query).
  const substring = aliasIndex.find(
    (entry) => entry.alias.includes(query) || query.includes(entry.alias)
  );
  if (substring) return { product: substring.product, matchType: 'substring' };

  // Pass 3: fuzzy match - allow small typos, scaled to word length.
  let best = null;
  let bestDistance = Infinity;

  for (const entry of aliasIndex) {
    const distance = levenshtein(query, entry.alias);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = entry;
    }
  }

  const maxAllowedDistance = query.length <= 4 ? 1 : 2;
  if (best && bestDistance <= maxAllowedDistance) {
    return { product: best.product, matchType: 'fuzzy' };
  }

  return null;
}

/**
 * Matches a full list of extracted item phrases against the product DB.
 *
 * @param {string[]} phrases
 * @returns {{found: object[], notFound: string[]}}
 */
function matchItems(phrases) {
  const found = [];
  const notFound = [];
  const usedProductIds = new Set();

  for (const phrase of phrases) {
    const result = matchProduct(phrase);
    if (result && !usedProductIds.has(result.product.id)) {
      usedProductIds.add(result.product.id);
      found.push({
        query: phrase,
        name: result.product.name,
        category: result.product.category,
        aisle: result.product.aisle,
        shelf: result.product.shelf,
        matchType: result.matchType
      });
    } else if (!result) {
      notFound.push(phrase);
    }
  }

  return { found, notFound };
}

module.exports = { matchItems, matchProduct, levenshtein, products };

# Supermarket Assistant Chatbot

An NLP-powered chatbot that helps customers find the shelf location of the
goods they want to buy. The customer types a sentence describing what they
need (e.g. *"I want to buy apples, milk, and detergent"*), and the chatbot
extracts each item and replies with its shelf number, then lets the customer
print a shelf-list summary.

## Features

- Chat-style web interface (attractive, responsive, works on desktop and mobile).
- NLP pipeline (tokenization, POS tagging, noun-phrase/entity extraction,
  normalization) built with the [`compromise`](https://www.npmjs.com/package/compromise) JS NLP library.
- Product/shelf database covering 20 goods across 8 categories.
- Typo-tolerant matching (exact → substring → fuzzy/Levenshtein) and alias
  support (e.g. "toilet paper" and "tissue" both resolve to the same product).
- Printable shelf-list summary (Print button / browser print dialog).
- "Browse products" reference panel listing every item and its shelf.

## Project Structure

```
Supermarket - Chatbot/
├── server.js              # Express server + /api/query, /api/products endpoints
├── package.json
├── data/
│   └── products.json      # Product-location database (name, aliases, aisle, shelf)
├── lib/
│   ├── nlp.js              # NLP extraction pipeline (tokenize, POS-tag, extract, normalize)
│   └── matcher.js          # Matches extracted items to the product DB (exact/substring/fuzzy)
├── public/
│   ├── index.html          # Chat UI
│   ├── css/style.css       # Styling (incl. print stylesheet)
│   └── js/app.js           # Frontend logic (chat + shelf list + print + browse modal)
└── docs/
    └── User_Guide.pdf      # User guide with sample inputs/outputs
```

## Requirements

- [Node.js](https://nodejs.org/) v16 or later (includes npm).

## Setup & Run

1. Open a terminal in the project folder.
2. Install dependencies:

   ```bash
   npm install
   ```

3. Start the server:

   ```bash
   npm start
   ```

4. Open your browser at:

   ```
   http://localhost:3000
   ```

5. Type a list of goods in the chat box (or click one of the suggestion
   chips) and press **Send**. Matched items appear both in the chat reply
   and in the **Your Shelf List** panel on the right.
6. Click **🖨️ Print** to print (or save as PDF) the shelf list.

## How the NLP Works

1. **Tokenization & POS tagging** — the raw sentence is passed to the
   `compromise` library, which splits it into tokens and tags each one
   with a part of speech (Noun, Verb, Pronoun, Conjunction, etc.).
2. **Noun-phrase / entity extraction** — consecutive Noun tokens are
   grouped into phrases. Because verbs ("want", "buy"), pronouns ("I",
   "you"), and conjunctions ("and", ",") naturally break these groups
   apart, a sentence like *"I want to buy apples, milk, and detergent"*
   is automatically split into the candidate items `apples`, `milk`,
   `detergent`.
3. **Normalization** — phrases are lower-cased and singularized (e.g.
   `"tomatoes"` → `"tomato"`) so plural and singular forms both match.
4. **Stop-word filtering** — request words ("list", "shelf", "please")
   and unit/container words ("bottle", "bag", "pack") that are
   grammatically nouns but are not products are discarded.
5. **Matching** (`lib/matcher.js`) — each cleaned phrase is matched
   against the product database's names/aliases using exact match, then
   substring match, then Levenshtein-distance fuzzy match (to tolerate
   small typos).

## Adding More Products

Add a new entry to `data/products.json`:

```json
{
  "id": "yogurt",
  "name": "Yogurt",
  "aliases": ["yogurt", "yoghurt"],
  "category": "Dairy",
  "aisle": "Aisle 2",
  "shelf": "Shelf 21"
}
```

No code changes are required — the chatbot picks up new entries automatically.

## Sample Input/Output

**Input:** `I want to buy apples, milk, and detergent.`

**Output:**
```
apples    → Shelf 1
milk      → Shelf 3
detergent → Shelf 5
```

See `docs/User_Guide.pdf` for more sample interactions.

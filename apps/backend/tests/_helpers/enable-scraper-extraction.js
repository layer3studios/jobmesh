// FILE: tests/_helpers/enable-scraper-extraction.js
// Scraper description reading is off unless it is explicitly switched on. Import
// this before any src module in a test that covers it running.
process.env.SCRAPER_JD_EXTRACTION_ENABLED = 'true';

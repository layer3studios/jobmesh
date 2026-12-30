// FILE: src/core/location/india-city-spellings.js
// The Indian cities employers write in several ways, and the name JobMesh shows. Every
// spelling was seen in real job postings, not guessed. city-index.js reads this table.

/**
 * Shown name → every spelling that means it, INCLUDING itself. Two kinds of entry:
 *   • renamed cities: Bengaluru/Bangalore, Gurugram/Gurgaon, Kolkata/Calcutta;
 *   • campuses and localities that employers write INSTEAD of the city: "Manyata
 *     Embassy Business Park" is in Bengaluru, "Nanakramguda" is in Hyderabad.
 */
export const CITY_ALIASES = Object.freeze({
  Bengaluru: ['bengaluru', 'bangalore', 'bangaluru', 'bengalore', 'blr',
    'manyata embassy business park', 'epip industrial area', 'epip zone',
    'whitefield', 'electronic city', 'bellandur', 'koramangala'],
  Hyderabad: ['hyderabad', 'secunderabad', 'hyd', 'nanakramguda', 'hi-tec city',
    'hitec city', 'hi tech city', 'waverock', 'gachibowli', 'madhapur'],
  Pune: ['pune', 'poona', 'hinjewadi', 'hinjawadi', 'kharadi', 'magarpatta'],
  Mumbai: ['mumbai', 'bombay', 'navi mumbai', 'thane', 'powai', 'andheri', 'bkc'],
  Gurugram: ['gurugram', 'gurgaon'],
  Noida: ['noida', 'greater noida'],
  Delhi: ['delhi', 'new delhi', 'delhi ncr', 'ncr', 'delhi-ncr'],
  Chennai: ['chennai', 'madras', 'itec', 'siruseri', 'taramani'],
  Kolkata: ['kolkata', 'calcutta', 'salt lake'],
  Kochi: ['kochi', 'cochin', 'ernakulam', 'infopark'],
  Thiruvananthapuram: ['thiruvananthapuram', 'trivandrum', 'technopark'],
  Visakhapatnam: ['visakhapatnam', 'vizag', 'vishakhapatnam'],
  Ahmedabad: ['ahmedabad', 'amdavad'],
  Gandhinagar: ['gandhinagar', 'gift city'],
  Jaipur: ['jaipur'],
  Indore: ['indore'],
  Chandigarh: ['chandigarh', 'mohali', 'panchkula'],
  Coimbatore: ['coimbatore'],
  Nagpur: ['nagpur'],
  Bhubaneswar: ['bhubaneswar', 'bhubaneshwar'],
  Mysuru: ['mysuru', 'mysore'],
  Vadodara: ['vadodara', 'baroda'],
  Lucknow: ['lucknow'],
  Bhopal: ['bhopal'],
  Nashik: ['nashik', 'nasik'],
  Sanand: ['sanand'],
  Trichy: ['trichy', 'tiruchirappalli'],
  Mangaluru: ['mangaluru', 'mangalore'],
});

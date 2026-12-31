// FILE: scripts/build-city-data.mjs
// Rebuilds src/data/cities.tsv from GeoNames (CC BY 4.0, see src/data/README.md).
//
//   usage: node scripts/build-city-data.mjs <cities15000.txt> <admin1CodesASCII.txt>
//
// Keeps one line per populated place of 15,000 people or more: name, plain-ASCII
// name when it differs, country, region code, region name, latitude, longitude,
// population. Districts of a larger city are left out: they would make a city
// name look ambiguous with itself.

import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const [citiesPath, regionsPath] = process.argv.slice(2);
if (!citiesPath || !regionsPath) {
  console.error('usage: node scripts/build-city-data.mjs <cities15000.txt> <admin1CodesASCII.txt>');
  process.exit(1);
}
const DISTRICT_FEATURE_CODES = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW']);
const outputPath = fileURLToPath(new URL('../src/data/cities.tsv', import.meta.url));

const regionNames = new Map(readFileSync(regionsPath, 'utf8').split('\n')
  .map((line) => line.split('\t')).map(([code, , asciiName]) => [code, asciiName]));

const cityLines = [];
for await (const line of createInterface({ input: createReadStream(citiesPath, 'utf8') })) {
  const columns = line.split('\t');
  const [, name, asciiName, , latitude, longitude, , featureCode, countryCode, , regionCode] = columns;
  const population = Number(columns[14]) || 0;
  if (!name || DISTRICT_FEATURE_CODES.has(featureCode)) continue;
  cityLines.push([
    name, asciiName === name ? '' : asciiName, countryCode, regionCode,
    regionNames.get(`${countryCode}.${regionCode}`) ?? '',
    Number(latitude).toFixed(4), Number(longitude).toFixed(4), population,
  ].join('\t'));
}
cityLines.sort();
writeFileSync(outputPath, `${cityLines.join('\n')}\n`);
console.log(`${cityLines.length} cities written to ${outputPath}`);

# Bundled data

## cities.tsv
Populated places of 15,000 people or more, with coordinates.

- Source: GeoNames, `cities15000.zip` and `admin1CodesASCII.txt`, https://download.geonames.org/export/dump/
- Downloaded: 2026-12-30
- Licence: Creative Commons Attribution 4.0 (CC BY 4.0), https://creativecommons.org/licenses/by/4.0/
- Commercial use is allowed. The licence requires credit, so any page that shows this data must say "City data © GeoNames, CC BY 4.0" with a link to https://www.geonames.org/.
- Changes made: city districts removed, columns reduced, coordinates rounded to four decimals.

Rebuild with `node scripts/build-city-data.mjs <cities15000.txt> <admin1CodesASCII.txt>`.
Columns: name, ASCII name when different, country code, region code, region name, latitude, longitude, population.

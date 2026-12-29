# Destination data

The international city catalog in `lib/world-cities.json` adapts city names and
coordinates from [GeoNames](https://www.geonames.org/), accessed through
geonamescache 3.0.2 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
The selection includes capitals, large cities and travel destinations. Coordinates
are rounded to four decimal places and used only for place suggestions.
Country labels use ISO 3166-1 regions and English names from Unicode CLDR via
Intl.DisplayNames. The US city list retains state codes.

The existing region field stores a country name outside the US and a state code
inside it. Matching folds case and diacritics. The catalog provides autocomplete.
A direct city and country pair can also find homes beyond that list. Listings
and monthly budgets in the preview use USD. The supplied sample addresses and
map points are approximate and are independent of the pictured properties.

# Orivo — شبكة خطوط النفط والغاز

خريطة ثلاثية الأبعاد تفاعلية لخطوط أنابيب النفط والغاز في الخليج والعالم، مع الحقول والمنشآت وصادرات البصرة وحرق الغاز.

**الموقع:** https://albat22.github.io/orivo/

A 3D interactive map of oil and gas pipelines in the Persian Gulf and worldwide (three.js, Arabic RTL, works on iPhone Safari and installs as an app).

- Oil lines are orange, gas lines cyan and condensate lines yellow. Disused lines are dashed, and the flow is animated.
- Tap a line, field or site to see its details and source. Search by name or region.
- The site is static, with no server, keys or accounts. All data ships with the site as local files.

> **The data is incomplete.** It comes from community and research sources and may be missing or out of date. Do not use it for navigation, drilling or safety decisions.

## Data sources and licences

| Data | Source | Licence |
|---|---|---|
| Pipeline routes and tags, refineries, terminals, ports, platforms, wells, coastline, rivers, power, water, sea and transport layers | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (country extracts, plus the [ohsome API](https://api.heigit.org/ohsome-api/v2) by HeiGIT for Iraq, Iran, Syria and Jordan) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Oil and gas pipelines, LNG terminals, oil and gas fields and production | [Global Energy Monitor](https://globalenergymonitor.org/): Global Oil Infrastructure Tracker, Global Gas Infrastructure Tracker and Global Oil and Gas Extraction Tracker | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Borders, coastlines, lakes, rivers, cities and provinces | [Natural Earth](https://www.naturalearthdata.com/) | Public domain |
| Satellite base and night lights | NASA Blue Marble and Black Marble, via [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) | Public domain (NASA) |
| Terrain (DEM) | AWS Terrain Tiles (SRTM, GMTED, ETOPO1) | See the attribution terms of those sources |
| Gas flaring by site, 2015–2025 | World Bank, Global Flaring and Methane Reduction Partnership (GFMR): flare volume estimates by flare location. Satellite data from NOAA VIIRS, processed by the Payne Institute (Colorado School of Mines) | No explicit licence on the source page. Check the World Bank data terms before commercial use. |
| Power plants missing from OSM (150 plants) | World Resources Institute, Global Power Plant Database v1.3 | CC BY 4.0 |

### Basra export figures (2024, approximate)

The figures are taken from published reports. Some are computed from tonnes or partial-year totals, and those are marked as approximate in the map. The arc endpoints are symbolic ports, not tanker routes.

- SOMO totals and buyers: [Shafaq News](https://shafaq.com/en/Economy/Iraq-s-oil-exports-exceed-1-2-billion-barrels-in-2024-India-and-China-top-buyers)
- China and India: [Iraqi News](https://www.iraqinews.com/iraq/china-india-acquire-60-of-iraqs-oil-exports-in-2024/)
- Greece: [Shafaq News](https://shafaq.com/en/Economy/Greece-leads-Europe-in-Iraqi-oil-imports-for-2024)
- Italy: [Shafaq News](https://shafaq.com/en/Economy/Iraq-s-exports-2-7B-in-oil-to-Italy-in-2024)
- USA (EIA figures, as quoted): [Shafaq News](https://shafaq.com/en/Economy/Iraq-s-oil-exports-to-the-US-exceed-5-billion-in-2024)
- Monthly level: [S&P Global](https://www.spglobal.com/commodity-insights/en/news-research/latest-news/crude-oil/012325-iraqi-crude-oil-exports-hit-4-month-low-of-315-mil-bd-in-dec)

Iraq profile texts and company cards are our own summaries, each with a link to its source. Company names belong to their owners. No logos are included, and nothing here implies partnership or endorsement.

### Attribution required

The line "Data © OpenStreetMap contributors (ODbL) · Global Energy Monitor (CC BY 4.0) · Natural Earth · NASA" appears under the map and in the Σ panel. Keep it if you copy, embed or sell this work.

- The OSM-derived data files under `d/` are a derived database under ODbL. If you redistribute them, offer them under ODbL too.
- GEM data needs the credit "Global Energy Monitor, [tracker name], [release]".

## Files

- `index.html` is the app.
- `d/` holds the compressed data, fetched in parallel and decompressed in the browser.
- `sec/` holds the extra section layers (power, water, sea, transport, cables, names), loaded only when turned on.
- `manifest.webmanifest`, `icons/` and `sw.js` let it install as an app (on iPhone: Share → Add to Home Screen) and work offline after the first visit.

# Orivo — شبكة خطوط النفط والغاز

خريطة ثلاثية الأبعاد تفاعلية لخطوط أنابيب النفط والغاز في الخليج والعالم، مع الحقول والمنشآت وصادرات البصرة وحرق الغاز.

**الموقع:** https://albat22.github.io/orivo/

A 3D interactive map of oil and gas pipelines in the Persian Gulf and worldwide (three.js, Arabic RTL, works on iPhone Safari and installs as an app).

- Oil lines are orange, gas lines cyan and condensate lines yellow. Disused lines are dashed, and the flow is animated.
- Tap a line, field or site to see its details and source. Search by name or region.
- Zoom in close and the map switches to real terrain and satellite imagery that stream in tiles: only the area in view loads, at the detail the view needs. Mountains and valleys come from a worldwide elevation model, and the pipelines, sites and names follow the relief.
- The control panel has four tabs: energy (oil, gas and condensate, with km per substance), sections (power, water, sea, transport, cables), analysis (Basra exports, future lines, production, gas flaring) and view (dark or realistic map, places, auto tour). Press / to search.
- Instruments: a locator map that shows where you are looking (tap it to fly there), a terrain cross-section along the centre of the screen, and an elevation profile in each pipeline's card. Both elevation charts are estimates from the elevation model.
- The site is static, with no server or accounts. The pipeline data ships with the site as local files. Close-up terrain and imagery come from public tile servers (below), so they need a connection; offline, the bundled globe is shown instead.

> **The data is incomplete.** It comes from community and research sources and may be missing or out of date. Do not use it for navigation, drilling or safety decisions.

## Data sources and licences

| Data | Source | Licence |
|---|---|---|
| Pipeline routes and tags, refineries, terminals, ports, platforms, wells, coastline, rivers, power, water, sea and transport layers | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (country extracts, plus the [ohsome API](https://api.heigit.org/ohsome-api/v2) by HeiGIT for Iraq, Iran, Syria and Jordan) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Oil and gas pipelines, LNG terminals, oil and gas fields and production | [Global Energy Monitor](https://globalenergymonitor.org/): Global Oil Infrastructure Tracker, Global Gas Infrastructure Tracker and Global Oil and Gas Extraction Tracker | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Borders, coastlines, lakes, rivers, cities and provinces | [Natural Earth](https://www.naturalearthdata.com/) | Public domain |
| Satellite base and night lights | NASA Blue Marble and Black Marble, via [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) | Public domain (NASA) |
| Terrain (bundled relief, and the streamed terrain tiles for close views) | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen): SRTM, GMTED2010 and 3DEP (USGS), ETOPO1 (NOAA), EU-DEM (Copernicus) and national models | Each source's terms; full credit list in the [Tilezen attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| Close-up satellite imagery (default) | [Sentinel-2 cloudless 2024](https://s2maps.eu) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2024) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/): **non-commercial only** |
| Close-up satellite imagery (when `ion-token.txt` is present) | Bing Maps Aerial, through [Cesium ion](https://cesium.com/platform/cesium-ion/) | Cesium ion terms. The free Community plan is for personal and non-commercial use |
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

### Close-up imagery with a Cesium ion token

Without a token the map uses the keyless Sentinel-2 cloudless imagery (about 10 m per pixel). With a token it uses Bing Maps Aerial through Cesium ion, which is sharp down to street level.

- The token is read at run time from `ion-token.txt` in the root of this repository: one line, the token alone.
- Use a **public token restricted to this site**: in Cesium ion, Access Tokens → Create token, scope `assets:read`, and under Allowed URLs only `https://albat22.github.io`. A token restricted this way does not work on other sites, so it is safe to publish here. Never put an account password or an unrestricted token in the repository.
- To stop using it, delete `ion-token.txt` (or revoke the token in Cesium ion). The map falls back to Sentinel-2 cloudless.
- The imagery credit shows under the map whenever imagery is on screen.

### Commercial use

Two parts of the close-up view are **not cleared for commercial use** as configured: the Sentinel-2 cloudless 2024 imagery (CC BY-NC-SA 4.0) and Bing imagery on the free Cesium ion Community plan. Before selling or using this commercially, either switch to the 2016 Sentinel-2 cloudless layer (CC BY 4.0) or buy an EOX licence, and move to a paid Cesium ion plan (or another licensed imagery source). The World Bank flaring data also needs checking (see the table).

### Attribution required

The line "Data © OpenStreetMap contributors (ODbL) · Global Energy Monitor (CC BY 4.0) · Natural Earth · NASA" appears under the map and in the Σ panel, followed by the terrain credit and, while imagery is on screen, the imagery credit. Keep them if you copy or embed this work.

- The OSM-derived data files under `d/` are a derived database under ODbL. If you redistribute them, offer them under ODbL too.
- GEM data needs the credit "Global Energy Monitor, [tracker name], [release]".

## Files

- `index.html` is the app.
- `ion-token.txt` (optional, added by the owner) holds the public, site-restricted Cesium ion token for Bing imagery.
- `d/` holds the compressed data, fetched in parallel and decompressed in the browser.
- `sec/` holds the extra section layers (power, water, sea, transport, cables, names), loaded only when turned on.
- `manifest.webmanifest`, `icons/` and `sw.js` let it install as an app (on iPhone: Share → Add to Home Screen) and work offline after the first visit.

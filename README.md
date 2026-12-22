# أوريفو — أطلس النفط والغاز

![أوريفو](icons/share.jpg)

أطلس ثلاثي الأبعاد لخطوط النفط والغاز في العراق والخليج والعالم، على تضاريس حقيقية وتحت شمس حقيقية.

*A 3D atlas of oil and gas pipelines in Iraq, the Gulf and the world, in Arabic and English.*

**الموقع:** https://albat22.github.io/orivo/

| | |
|---|---|
| **الشبكة** | 1.65 مليون كم من الخطوط. لوّنها حسب المادة أو القطر أو الحالة أو دقة المسار أو سنة التشغيل |
| **المشاعل** | حرق الغاز موقعًا موقعًا من 2015 إلى 2025، على الأرض ليلًا |
| **الصادرات** | إلى أين يذهب نفط البصرة |
| **الإنتاج** | أعمدة بحجم إنتاج كل حقل |
| **الزمن** | الشبكة وهي تنمو سنة بعد سنة |
| **القادم** | ما هو قيد الإنشاء والمقترح |

- **طول كل أنبوب وقطره وعرضه:** مع رسم للأنبوب بجانب شخص بمقياس واحد، وكم يتسع وهو ممتلئ. القطر معلن لـ63٪ من أطوال الخطوط، وما عداها يقول «غير معلن»، أو يعرض تقديرًا من كمية الضخ مكتوبًا أنه تقدير.
- **أول ما يفتح:** أنابيب النفط والغاز وأسماء المناطق فقط، وزران صغيران أسفل الخريطة يطفئان النفط أو الغاز.
- **أظهر وأخفِ:** المصافي والحقول والموانئ وبقية المنشآت والآبار والأسماء، كل نوع وحده، أو «الخطوط فقط».
- **عربي وإنكليزي:** زر واحد يقلب الأطلس كله واتجاه الصفحة معه.
- **حلّق على طول الخط:** الكاميرا تتبع أي أنبوب من بدايته إلى نهايته مع مقطع الارتفاع.
- **الشمس:** مؤشر يغيّر الساعة، فتتبدل الظلال والغسق وأضواء المدن.
- **خريطة سوداء:** زر واحد يطفئ صور الأقمار فتبرز الخطوط وحدها، وببيانات أقل.
- **أدوات:** مسطرة للمسافات، وموقعك وأقرب أنبوب إليه (يبقى على جهازك)، وماذا يوجد في أي نقطة، وقائمة بكل الخطوط قابلة للترتيب.
- **نزّل:** مسار أي خط لـ Google Earth أو GeoJSON، وقائمة الخطوط CSV، وصورة بمقاسات الأنبوب، وملصق للمشهد.
- **شركات الأنابيب في العراق:** من صنع الأنابيب ومن مدّها ومن يشغّلها ويصونها ومن يفحصها. بطاقة كل خط عراقي تعرض شركاته مع المصدر، وتقول «غير معلن» أو «استنتاج» حيث يلزم.
- ملف العراق، دليل الشركات، مقارنة بين بلدين، طبقات (كهرباء وماء وطرق ونقل وكابلات وبحر)، وجولة سريعة.
- كل رابط يحفظ المشهد كما هو. يُثبَّت كتطبيق، ويعمل دون إنترنت بعد أول زيارة (ما عدا صور التقريب الشديد وتضاريسه).

> **البيانات ناقصة بطبيعتها.** تأتي من مصادر مفتوحة قد يفوتها خط أو يتأخر تحديثها. لا تعتمد عليها في الحفر أو الملاحة أو قرارات السلامة.

---

## Development

The map is TypeScript on plain WebGL2, with no runtime dependencies. Vite builds it.

```sh
npm install
npm run dev       # live development server
npm test          # data and geometry checks
npm run build     # type-check, build, and publish into the repository root
npm run preview   # serve the published site on http://localhost:8300
npm run e2e       # drive the published site in Chromium (needs Playwright); names after -- run only those parts
npm run data      # rebuild data/ from data-src/ (Python 3)
```

GitHub Pages serves the repository root, so **run `npm run build` and commit the result** after changing anything in `app/` or `data/`: the page asks for each data file by a hash of its content. `index.html`, `assets/` and `sw.js` in the root are generated: edit `app/` and `tools/` instead.

| Path | What it holds |
|---|---|
| `app/src/core` | globe geometry, a small WebGL2 layer, the data loader, the two languages and kilometres or miles (`lang.ts`). A first visit opens in Arabic on Arabic devices or in Arab time zones, and in English elsewhere |
| `app/src/globe` | camera, terrain and imagery streaming, the hand-over to sharp imagery (`ground.ts`), atmosphere |
| `app/src/layers` | lines, points, labels |
| `app/src/ui`, `styles.css` | everything around the map |
| `app/src/app.ts`, `atlas.ts`, `scene.ts` | state and lenses, what is drawn and picked, the frame loop |
| `app/src/size.ts` | diameter, width, contents, and the estimate for lines without a published diameter |
| `app/src/regions.json` | the parts of the world a visitor can choose: Iraq (where the atlas opens), the Gulf, Europe, everything. `tools/build_data.py` writes the pipeline and site files once for each, e.g. `data/pipes-irq.z`, with every line under the same number |
| `app/src/work.ts` | who made, laid, runs, maintains and inspects the pipelines of Iraq. Pipe makers are listed by how firmly a source ties them to Iraq: plants in Iraq, made pipe for a known line, supplied Iraq, approved to supply, announced plants |
| `data-src/` | source data, before packing. `work.json` holds the pipeline companies of Iraq: one row per line or area, each fact with its source. `en.json` is the English text of every Arabic note, `ar-names.json` the Arabic names of lines and sites that their sources name in English only, `sites.json` corrections to the facilities |
| `data/` | packed data the site loads |
| `tools/` | data packing (`build_data.py`, with `arabic.py` for the names), the land of the black map (`build_land.py`), publishing, static server |

## Data sources and licences

| Data | Source | Licence |
|---|---|---|
| Pipeline routes and tags, refineries, terminals, ports, platforms, wells, power, water, sea and transport layers | © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (country extracts, plus the [ohsome API](https://api.heigit.org/ohsome-api/v2) by HeiGIT for Iraq, Iran, Syria and Jordan) | [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) |
| Oil and gas pipelines, LNG terminals, fields and production | [Global Energy Monitor](https://globalenergymonitor.org/): GOIT, GGIT and GOGET trackers | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Borders, coastlines, lakes, rivers, cities and provinces | [Natural Earth](https://www.naturalearthdata.com/) | Public domain |
| Satellite globe and night lights | NASA Blue Marble and Black Marble, via [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) | Public domain (NASA) |
| Terrain, bundled and streamed | [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) (Mapzen / Tilezen) | Each source's terms: [attribution](https://github.com/tilezen/joerd/blob/master/docs/attribution.md) |
| Close-up satellite imagery | [EOxCloudless 2016](https://cloudless.eox.at) by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) for the imagery; see the note on the tile service below |
| Gas flaring by site, 2015–2025 | World Bank, Global Flaring and Methane Reduction Partnership. Satellite data from NOAA VIIRS, processed by the Payne Institute (Colorado School of Mines) | No explicit licence on the source page |
| 150 power plants missing from OSM | World Resources Institute, Global Power Plant Database v1.3 | CC BY 4.0 |
| Companies behind Iraq's pipelines | Company pages, trade press and Global Energy Monitor pages, listed in `data-src/work.json` and linked beside each fact. The pages were read as search extracts, so check the source before relying on a figure | Our own short summaries |
| Fonts | Reem Kufi, Readex Pro | SIL OFL 1.1 |

### Before commercial use

- **Close-up imagery.** EOX releases the 2016 mosaic under CC BY 4.0, unlike the later editions, which are non-commercial. Its free public tile *service* is a separate matter: ask EOX before sending it commercial traffic, or host the tiles yourself and change the address in `app/src/globe/tiles.ts`. Without it the map falls back to NASA imagery, which is blurry close up.
- **Flaring data.** Check the World Bank's data terms.
- **OpenStreetMap data.** A database derived from it must be offered under the ODbL.
- **Keep the credit line** under the map and the sources panel.

### Basra export figures (2024, approximate)

The figures are taken from published reports. Some are computed from tonnes or partial-year totals, and those are marked as approximate in the map. The arc endpoints are symbolic ports, not tanker routes.

- SOMO totals and buyers: [Shafaq News](https://shafaq.com/en/Economy/Iraq-s-oil-exports-exceed-1-2-billion-barrels-in-2024-India-and-China-top-buyers)
- China and India: [Iraqi News](https://www.iraqinews.com/iraq/china-india-acquire-60-of-iraqs-oil-exports-in-2024/)
- Greece: [Shafaq News](https://shafaq.com/en/Economy/Greece-leads-Europe-in-Iraqi-oil-imports-for-2024)
- Italy: [Shafaq News](https://shafaq.com/en/Economy/Iraq-s-exports-2-7B-in-oil-to-Italy-in-2024)
- USA (EIA figures, as quoted): [Shafaq News](https://shafaq.com/en/Economy/Iraq-s-oil-exports-to-the-US-exceed-5-billion-in-2024)
- Monthly level: [S&P Global](https://www.spglobal.com/commodity-insights/en/news-research/latest-news/crude-oil/012325-iraqi-crude-oil-exports-hit-4-month-low-of-315-mil-bd-in-dec)

Iraq profile texts and company cards are our own summaries, each with a link to its source. Company names belong to their owners. No logos are included, and nothing here implies partnership or endorsement.

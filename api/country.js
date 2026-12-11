export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const branding = {
    developer: "NexGen Tech",
    provider: "NexGen Tech Zone",
    apiName: "NexGen Complete World Intelligence API",
    fetchedAt: new Date().toISOString()
  };

  const countryQuery = String(req.query.name || "").trim();

  if (!countryQuery) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({
      success: true,
      message: "Pass ?name=CountryName in URL (example: /api/country?name=China)",
      example: "/api/country?name=China",
      branding
    });
  }

  const WIKI_HEADERS = {
    "User-Agent": "EmpireWorldAnalyzer/1.0 (https://empire-world-analyz-api-v-01.vercel.app; contact@nexgentech.pk)",
    "Accept": "application/json"
  };

  const cnBase = "https://countriesnow.space/api/v0.1/countries";

  const safeFetchJson = async (url, options = {}, timeoutMs = 8500) => {
    try {
      const r = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  };

  const postCn = (endpoint, bodyObj) =>
    safeFetchJson(`${cnBase}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-cache" },
      body: JSON.stringify(bodyObj)
    });

  // 1. Wikidata SPARQL for real Languages, Border Countries, Official Name & Top Populated Cities
  const fetchWikidataIntel = async (iso2Code, countryName) => {
    const filterClause = iso2Code
      ? `?country wdt:P297 "${iso2Code.toUpperCase()}".`
      : `?country wdt:P31 wd:Q6256; rdfs:label "${countryName}"@en.`;

    const sparql = `
      SELECT ?countryLabel ?officialName
        (GROUP_CONCAT(DISTINCT ?langLabel; separator="|") AS ?languages)
        (GROUP_CONCAT(DISTINCT ?borderLabel; separator="|") AS ?borders)
        (GROUP_CONCAT(DISTINCT ?topCityLabel; separator="|") AS ?topCities)
      WHERE {
        ${filterClause}
        OPTIONAL { ?country wdt:P1448 ?officialName. FILTER(LANG(?officialName) = "en") }
        OPTIONAL {
          ?country wdt:P37 ?lang.
          ?lang rdfs:label ?langLabel.
          FILTER(LANG(?langLabel) = "en")
        }
        OPTIONAL {
          ?country wdt:P47 ?border.
          ?border wdt:P31 wd:Q6256.
          ?border rdfs:label ?borderLabel.
          FILTER(LANG(?borderLabel) = "en")
        }
        OPTIONAL {
          SELECT ?country ?topCityLabel WHERE {
            ${filterClause}
            ?city wdt:P17 ?country;
                  wdt:P31/wdt:P279* wd:Q515;
                  wdt:P1082 ?pop.
            ?city rdfs:label ?topCityLabel.
            FILTER(LANG(?topCityLabel) = "en")
          }
          ORDER BY DESC(?pop)
          LIMIT 15
        }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
      }
      GROUP BY ?countryLabel ?officialName
      LIMIT 1
    `;

    const url = `https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(sparql)}`;
    const data = await safeFetchJson(url, { headers: WIKI_HEADERS }, 9000);
    const row = data?.results?.bindings?.[0];
    if (!row) return null;

    const splitClean = (val) =>
      val
        ? [...new Set(val.split("|").map((s) => s.trim()).filter(Boolean))]
        : [];

    return {
      label: row.countryLabel?.value || null,
      officialName: row.officialName?.value || null,
      languages: splitClean(row.languages?.value),
      borders: splitClean(row.borders?.value),
      topCities: splitClean(row.topCities?.value)
    };
  };

  // 2. Wikipedia Search with proper User-Agent header so it never blocks
  const fetchWikiHighlights = async (searchQuery, excludeTitle) => {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      searchQuery
    )}&format=json&srlimit=10`;
    const data = await safeFetchJson(url, { headers: WIKI_HEADERS }, 8000);
    const items = data?.query?.search;
    if (!Array.isArray(items)) return [];

    return items
      .map((item) => item.title)
      .filter(
        (t) =>
          t &&
          t.toLowerCase() !== excludeTitle.toLowerCase() &&
          !t.startsWith("List of ") &&
          !t.startsWith("Category:")
      )
      .slice(0, 8);
  };

  try {
    // Step A: CountriesNow parallel calls
    const [cnAllCities, cnPop, cnStates, cnPos, cnCodes, cnCapital, cnCurrency, cnFlag] =
      await Promise.all([
        postCn("/cities", { country: countryQuery }),
        postCn("/population", { country: countryQuery }),
        postCn("/states", { country: countryQuery }),
        postCn("/positions", { country: countryQuery }),
        postCn("/codes", { country: countryQuery }),
        postCn("/capital", { country: countryQuery }),
        postCn("/currency", { country: countryQuery }),
        postCn("/flag/images", { country: countryQuery })
      ]);

    const resolvedName =
      cnCapital?.data?.name ||
      cnCurrency?.data?.name ||
      cnFlag?.data?.name ||
      countryQuery;

    const iso2 =
      cnCodes?.data?.code ||
      cnCurrency?.data?.iso2 ||
      cnFlag?.data?.iso2 ||
      null;

    // Step B: World Bank + Wikidata + Wikipedia in parallel
    const [wbCountryRes, wbPopRes, wbAreaRes, wikidata, wikiPlaces, wikiInventions, wikiPeople] =
      await Promise.all([
        iso2
          ? safeFetchJson(`https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}?format=json`)
          : null,
        iso2
          ? safeFetchJson(
              `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}/indicator/SP.POP.TOTL?format=json&per_page=5`
            )
          : null,
        iso2
          ? safeFetchJson(
              `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}/indicator/AG.SRF.TOTL.K2?format=json&per_page=5`
            )
          : null,
        fetchWikidataIntel(iso2, resolvedName),
        fetchWikiHighlights(`famous landmarks tourist attractions in ${resolvedName}`, resolvedName),
        fetchWikiHighlights(`inventions discoveries originating in ${resolvedName}`, resolvedName),
        fetchWikiHighlights(`famous notable people born in ${resolvedName}`, resolvedName)
      ]);

    const wbMeta = Array.isArray(wbCountryRes?.[1]) ? wbCountryRes[1][0] : null;
    const wbLatestPopEntry = Array.isArray(wbPopRes?.[1])
      ? wbPopRes[1].find((row) => row?.value !== null && row?.value !== undefined)
      : null;
    const wbLatestAreaEntry = Array.isArray(wbAreaRes?.[1])
      ? wbAreaRes[1].find((row) => row?.value !== null && row?.value !== undefined)
      : null;

    let allCities = Array.isArray(cnAllCities?.data)
      ? [...new Set(cnAllCities.data.map((c) => String(c).trim()).filter(Boolean))]
      : [];

    const statesList = Array.isArray(cnStates?.data?.states)
      ? cnStates.data.states.map((s) => s.name).filter(Boolean)
      : [];

    if (allCities.length === 0 && statesList.length > 0) {
      const stateCityResults = await Promise.all(
        statesList.slice(0, 12).map((state) => postCn("/state/cities", { country: resolvedName, state }))
      );
      const collected = [];
      for (const sr of stateCityResults) {
        if (Array.isArray(sr?.data)) collected.push(...sr.data);
      }
      allCities = [...new Set(collected.map((c) => String(c).trim()).filter(Boolean))];
    }

    const hasAnyData = Boolean(
      wbMeta ||
        wbLatestPopEntry ||
        wikidata ||
        allCities.length > 0 ||
        statesList.length > 0 ||
        cnCapital?.data
    );

    if (!hasAnyData) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.status(404).json({
        success: false,
        error: `Country '${countryQuery}' not found`,
        branding
      });
    }

    const popCounts = Array.isArray(cnPop?.data?.populationCounts)
      ? cnPop.data.populationCounts
      : [];
    const latestHistoryPop = popCounts.length ? popCounts[popCounts.length - 1] : null;

    const freshPopulation =
      wbLatestPopEntry?.value ??
      latestHistoryPop?.value ??
      null;

    const areaSqKm = wbLatestAreaEntry?.value ? Number(wbLatestAreaEntry.value) : null;

    const callingCode = cnCodes?.data?.dial_code
      ? cnCodes.data.dial_code.startsWith("+")
        ? cnCodes.data.dial_code
        : `+${cnCodes.data.dial_code}`
      : null;

    const capital =
      wbMeta?.capitalCity ||
      cnCapital?.data?.capital ||
      null;

    const lat =
      (wbMeta?.latitude ? Number(wbMeta.latitude) : null) ??
      cnPos?.data?.lat ??
      null;

    const lng =
      (wbMeta?.longitude ? Number(wbMeta.longitude) : null) ??
      cnPos?.data?.long ??
      null;

    const currencyCode = cnCurrency?.data?.currency || null;
    const currencies = currencyCode
      ? [{ code: currencyCode, name: currencyCode, symbol: null }]
      : [];

    // Real major cities sorted by population from Wikidata, with capital prioritized
    let famousCities = [];
    if (wikidata?.topCities?.length) {
      famousCities = wikidata.topCities;
    } else if (allCities.length) {
      famousCities = allCities.slice(0, 15);
    }
    if (capital && !famousCities.some((c) => c.toLowerCase() === capital.toLowerCase())) {
      famousCities = [capital, ...famousCities].slice(0, 15);
    }

    const payload = {
      success: true,
      fresh: true,
      sourcesUsed: {
        countriesNow: Boolean(allCities.length || statesList.length || cnCapital?.data),
        worldBank: Boolean(wbMeta || wbLatestPopEntry || wbLatestAreaEntry),
        wikidata: Boolean(wikidata),
        wikipedia: Boolean(wikiPlaces.length || wikiInventions.length || wikiPeople.length)
      },
      basic: {
        commonName: wikidata?.label || resolvedName,
        officialName: wikidata?.officialName || resolvedName,
        capital,
        allCapitals: capital ? [capital] : [],
        independent: true,
        unMember: true
      },
      demographics: {
        population: freshPopulation,
        populationYear: wbLatestPopEntry?.date || latestHistoryPop?.year || "Latest",
        populationHistoryLatest: latestHistoryPop,
        languages: wikidata?.languages || []
      },
      geography: {
        areaSqKm,
        region: wbMeta?.region?.value || null,
        subregion: wbMeta?.adminregion?.value || null,
        continents: [],
        borders: wikidata?.borders || [],
        coordinates: { lat, lng },
        maps: {
          googleMaps:
            lat !== null && lng !== null
              ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
              : null,
          openStreetMaps: null
        }
      },
      economyAndCodes: {
        currencies,
        callingCode,
        iso2,
        iso3: wbMeta?.id || cnCodes?.data?.iso3 || null,
        topLevelDomain: iso2 ? [`.${iso2.toLowerCase()}`] : [],
        timezones: [],
        drivingSide: null
      },
      visuals: {
        flagSvg:
          cnFlag?.data?.flag ||
          (iso2 ? `https://flagcdn.com/${iso2.toLowerCase()}.svg` : null),
        flagPng:
          cnFlag?.data?.flag ||
          (iso2 ? `https://flagcdn.com/w320/${iso2.toLowerCase()}.png` : null)
      },
      highlights: {
        famousCities,
        famousPlaces: wikiPlaces,
        famousInventions: wikiInventions,
        famousPeople: wikiPeople
      },
      administrative: {
        statesCount: statesList.length,
        states: statesList,
        allCitiesCount: allCities.length,
        allCities
      },
      branding
    };

    const acceptsHtml = (req.headers.accept || "").includes("text/html");
    const forceJson = req.query.format === "json";

    if (acceptsHtml && !forceJson) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      const popFormatted = payload.demographics.population
        ? `${Number(payload.demographics.population).toLocaleString("en-US")} (${payload.demographics.populationYear})`
        : "N/A";
      const areaFormatted = payload.geography.areaSqKm
        ? `${Number(payload.geography.areaSqKm).toLocaleString("en-US")} km²`
        : "N/A";
      const currencyText = currencies.length
        ? currencies.map((c) => c.code).join(", ")
        : "N/A";
      const bordersText = payload.geography.borders.length
        ? payload.geography.borders.join(", ")
        : "None / Island";

      return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(payload.basic.commonName)} — NexGen Tech</title>
  <style>
    body {
      margin: 0;
      padding: 18px;
      background: #060911;
      color: #e5e7eb;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .card {
      max-width: 920px;
      margin: 0 auto;
      background: #0e1525;
      border: 1px solid #1e293b;
      border-radius: 14px;
      padding: 20px;
    }
    .top-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    .badge {
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(34, 197, 94, 0.15);
      border: 1px solid rgba(34, 197, 94, 0.35);
      color: #4ade80;
      font-size: 12px;
      font-weight: 700;
    }
    .header { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
    .flag { width: 70px; height: auto; border-radius: 6px; border: 1px solid #334155; }
    h1 { margin: 0; font-size: 24px; color: #f8fafc; }
    .sub { font-size: 13px; color: #94a3b8; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .box { background: #080d18; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; }
    .label { font-size: 11px; color: #94a3b8; text-transform: uppercase; }
    .val { font-size: 14px; color: #f1f5f9; margin-top: 5px; word-break: break-word; }
    .section { background: #080d18; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; margin-bottom: 12px; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .tag { font-size: 12px; padding: 4px 8px; border-radius: 6px; background: #131d33; color: #cbd5e1; border: 1px solid #233252; }
    pre {
      background: #04070d;
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 14px;
      overflow-x: auto;
      font-size: 12px;
      color: #7dd3fc;
      max-height: 420px;
    }
    .footer { margin-top: 14px; font-size: 12px; color: #94a3b8; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top-bar">
      <div class="badge">Developer: NexGen Tech • Provider: NexGen Tech Zone</div>
      <div style="font-size:12px;color:#94a3b8;">JSON: ?name=${encodeURIComponent(countryQuery)}&format=json</div>
    </div>
    <div class="header">
      ${payload.visuals.flagSvg ? `<img class="flag" src="${escapeHtml(payload.visuals.flagSvg)}" alt="Flag" />` : ""}
      <div>
        <h1>${escapeHtml(payload.basic.commonName)}</h1>
        <div class="sub">${escapeHtml(payload.basic.officialName)}</div>
      </div>
    </div>
    <div class="grid">
      <div class="box"><div class="label">Capital</div><div class="val">${escapeHtml(payload.basic.capital || "N/A")}</div></div>
      <div class="box"><div class="label">Population</div><div class="val">${escapeHtml(popFormatted)}</div></div>
      <div class="box"><div class="label">Total Area</div><div class="val">${escapeHtml(areaFormatted)}</div></div>
      <div class="box"><div class="label">Currency</div><div class="val">${escapeHtml(currencyText)}</div></div>
      <div class="box"><div class="label">Languages</div><div class="val">${escapeHtml(payload.demographics.languages.join(", ") || "N/A")}</div></div>
      <div class="box"><div class="label">Region & Subregion</div><div class="val">${escapeHtml([payload.geography.region, payload.geography.subregion].filter(Boolean).join(" • ") || "N/A")}</div></div>
      <div class="box"><div class="label">Calling Code & ISO</div><div class="val">${escapeHtml(payload.economyAndCodes.callingCode || "-")} | ${escapeHtml(payload.economyAndCodes.iso2 || "-")} / ${escapeHtml(payload.economyAndCodes.iso3 || "-")}</div></div>
      <div class="box"><div class="label">Borders</div><div class="val">${escapeHtml(bordersText)}</div></div>
      <div class="box"><div class="label">States / All Cities</div><div class="val">${payload.administrative.statesCount} States • ${payload.administrative.allCitiesCount} Cities</div></div>
    </div>

    <div class="section">
      <div class="label">Famous Cities (Top by Population)</div>
      <div class="tags">${payload.highlights.famousCities.map((x) => `<span class="tag">${escapeHtml(x)}</span>`).join("")}</div>
    </div>
    <div class="section">
      <div class="label">Famous Places</div>
      <div class="tags">${payload.highlights.famousPlaces.map((x) => `<span class="tag">${escapeHtml(x)}</span>`).join("")}</div>
    </div>
    <div class="section">
      <div class="label">Famous Inventions</div>
      <div class="tags">${payload.highlights.famousInventions.map((x) => `<span class="tag">${escapeHtml(x)}</span>`).join("")}</div>
    </div>
    <div class="section">
      <div class="label">Famous People</div>
      <div class="tags">${payload.highlights.famousPeople.map((x) => `<span class="tag">${escapeHtml(x)}</span>`).join("")}</div>
    </div>

    <div class="label" style="margin-bottom:6px;">Full JSON Response</div>
    <pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
    <div class="footer">
      <span>Developer: <strong>NexGen Tech</strong> | Provider: <strong>NexGen Tech Zone</strong></span>
      <span>Fetched at: ${escapeHtml(branding.fetchedAt)}</span>
    </div>
  </div>
</body>
</html>`);
    }

    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json(payload);
  } catch (err) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(502).json({
      success: false,
      error: "Failed to fetch fresh data",
      branding
    });
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const CURRENCY_MAP = {
  PKR: { name: "Pakistani Rupee", symbol: "₨" },
  USD: { name: "United States Dollar", symbol: "$" },
  EUR: { name: "Euro", symbol: "€" },
  GBP: { name: "British Pound Sterling", symbol: "£" },
  INR: { name: "Indian Rupee", symbol: "₹" },
  CNY: { name: "Chinese Yuan", symbol: "¥" },
  JPY: { name: "Japanese Yen", symbol: "¥" },
  TRY: { name: "Turkish Lira", symbol: "₺" },
  SAR: { name: "Saudi Riyal", symbol: "﷼" },
  AED: { name: "UAE Dirham", symbol: "د.إ" },
  CAD: { name: "Canadian Dollar", symbol: "$" },
  AUD: { name: "Australian Dollar", symbol: "$" },
  BRL: { name: "Brazilian Real", symbol: "R$" },
  RUB: { name: "Russian Ruble", symbol: "₽" },
  KRW: { name: "South Korean Won", symbol: "₩" },
  QAR: { name: "Qatari Riyal", symbol: "ر.ق" },
  KWD: { name: "Kuwaiti Dinar", symbol: "د.ك" },
  OMR: { name: "Omani Rial", symbol: "ر.ع." },
  BHD: { name: "Bahraini Dinar", symbol: ".د.ب" },
  MYR: { name: "Malaysian Ringgit", symbol: "RM" },
  THB: { name: "Thai Baht", symbol: "฿" },
  IDR: { name: "Indonesian Rupiah", symbol: "Rp" },
  BDT: { name: "Bangladeshi Taka", symbol: "৳" },
  EGP: { name: "Egyptian Pound", symbol: "£" },
  ZAR: { name: "South African Rand", symbol: "R" },
  CHF: { name: "Swiss Franc", symbol: "CHF" },
  SEK: { name: "Swedish Krona", symbol: "kr" },
  NOK: { name: "Norwegian Krone", symbol: "kr" },
  SGD: { name: "Singapore Dollar", symbol: "S$" },
  HKD: { name: "Hong Kong Dollar", symbol: "HK$" }
};

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  const branding = {
    developer: "NexGen Tech",
    provider: "NexGen Tech Zone",
    apiName: "NexGen World Analyzer API",
    fetchedAt: new Date().toISOString()
  };

  const countryQuery = String(req.query.name || "").trim();

  if (!countryQuery) {
    return res.status(200).json({
      success: true,
      message: "Pass ?name=CountryName in URL (e.g. /api/country?name=Pakistan)",
      example: "/api/country?name=Pakistan",
      branding
    });
  }

  const cnBase = "https://countriesnow.space/api/v0.1/countries";
  const wikiHeaders = {
    "User-Agent": "NexGenWorldAnalyzerAPI/1.0 (https://nexgen-tech-pk.vercel.app)",
    "Accept": "application/json"
  };

  const fetchJson = async (url, options = {}, timeoutMs = 8500) => {
    try {
      const response = await fetch(url, {
        ...options,
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (!response.ok) return null;
      return await response.json();
    } catch {
      return null;
    }
  };

  const postCn = (endpoint, payloadObj) =>
    fetchJson(`${cnBase}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache"
      },
      body: JSON.stringify(payloadObj)
    });

  const getWikidata = async (iso2, name) => {
    const selector = iso2
      ? `?country wdt:P297 "${iso2.toUpperCase()}".`
      : `?country wdt:P31 wd:Q6256; rdfs:label "${name.replaceAll('"', '\\"')}"@en.`;

    const sparql = `
      SELECT ?countryLabel ?officialName
        (GROUP_CONCAT(DISTINCT ?langLabel; separator="|") AS ?languages)
        (GROUP_CONCAT(DISTINCT ?borderLabel; separator="|") AS ?borders)
        (GROUP_CONCAT(DISTINCT ?topCityLabel; separator="|") AS ?topCities)
      WHERE {
        ${selector}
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
            ${selector}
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
    const json = await fetchJson(url, { headers: wikiHeaders }, 9000);
    const row = json?.results?.bindings?.[0];
    if (!row) return null;

    const splitUnique = (raw) =>
      raw
        ? [...new Set(raw.split("|").map((item) => item.trim()).filter(Boolean))]
        : [];

    return {
      label: row.countryLabel?.value || null,
      officialName: row.officialName?.value || null,
      languages: splitUnique(row.languages?.value),
      borders: splitUnique(row.borders?.value),
      topCities: splitUnique(row.topCities?.value)
    };
  };

  const searchWiki = async (queryText, excludeTitle) => {
    const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
      queryText
    )}&format=json&srlimit=10`;
    const json = await fetchJson(url, { headers: wikiHeaders }, 8000);
    const list = json?.query?.search;
    if (!Array.isArray(list)) return [];

    return list
      .map((entry) => entry.title)
      .filter(
        (title) =>
          title &&
          title.toLowerCase() !== excludeTitle.toLowerCase() &&
          !title.startsWith("List of ") &&
          !title.startsWith("Category:")
      )
      .slice(0, 8);
  };

  try {
    const [cnCities, cnPop, cnStates, cnPos, cnCodes, cnCapital, cnCurrency, cnFlag] =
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

    const [wbCountry, wbPop, wbArea, wikidata, famousPlaces, famousInventions, famousPeople] =
      await Promise.all([
        iso2
          ? fetchJson(`https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}?format=json`)
          : null,
        iso2
          ? fetchJson(
              `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}/indicator/SP.POP.TOTL?format=json&per_page=5`
            )
          : null,
        iso2
          ? fetchJson(
              `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}/indicator/AG.SRF.TOTL.K2?format=json&per_page=5`
            )
          : null,
        getWikidata(iso2, resolvedName),
        searchWiki(`famous landmarks tourist attractions in ${resolvedName}`, resolvedName),
        searchWiki(`inventions discoveries originating in ${resolvedName}`, resolvedName),
        searchWiki(`famous notable people born in ${resolvedName}`, resolvedName)
      ]);

    const wbMeta = Array.isArray(wbCountry?.[1]) ? wbCountry[1][0] : null;
    const latestWbPop = Array.isArray(wbPop?.[1])
      ? wbPop[1].find((item) => item?.value !== null && item?.value !== undefined)
      : null;
    const latestWbArea = Array.isArray(wbArea?.[1])
      ? wbArea[1].find((item) => item?.value !== null && item?.value !== undefined)
      : null;

    let allCities = Array.isArray(cnCities?.data)
      ? [...new Set(cnCities.data.map((c) => String(c).trim()).filter(Boolean))]
      : [];

    const states = Array.isArray(cnStates?.data?.states)
      ? cnStates.data.states.map((s) => s.name).filter(Boolean)
      : [];

    if (allCities.length === 0 && states.length > 0) {
      const stateCityResponses = await Promise.all(
        states.slice(0, 12).map((state) => postCn("/state/cities", { country: resolvedName, state }))
      );
      const merged = [];
      for (const item of stateCityResponses) {
        if (Array.isArray(item?.data)) merged.push(...item.data);
      }
      allCities = [...new Set(merged.map((c) => String(c).trim()).filter(Boolean))];
    }

    const hasData = Boolean(
      wbMeta ||
        latestWbPop ||
        wikidata ||
        allCities.length > 0 ||
        states.length > 0 ||
        cnCapital?.data
    );

    if (!hasData) {
      return res.status(404).json({
        success: false,
        error: `Country '${countryQuery}' not found`,
        branding
      });
    }

    const popHistory = Array.isArray(cnPop?.data?.populationCounts)
      ? cnPop.data.populationCounts
      : [];
    const latestHistoryPop = popHistory.length ? popHistory[popHistory.length - 1] : null;

    const population = latestWbPop?.value ?? latestHistoryPop?.value ?? null;
    const populationYear = latestWbPop?.date || latestHistoryPop?.year || null;
    const areaSqKm = latestWbArea?.value ? Number(latestWbArea.value) : null;

    const callingCode = cnCodes?.data?.dial_code
      ? cnCodes.data.dial_code.startsWith("+")
        ? cnCodes.data.dial_code
        : `+${cnCodes.data.dial_code}`
      : null;

    const capital = wbMeta?.capitalCity || cnCapital?.data?.capital || null;

    const lat =
      (wbMeta?.latitude ? Number(wbMeta.latitude) : null) ??
      cnPos?.data?.lat ??
      null;
    const lng =
      (wbMeta?.longitude ? Number(wbMeta.longitude) : null) ??
      cnPos?.data?.long ??
      null;

    const currencyCode = cnCurrency?.data?.currency || null;
    const mappedCurrency = currencyCode ? CURRENCY_MAP[currencyCode.toUpperCase()] : null;
    const currencies = currencyCode
      ? [
          {
            code: currencyCode,
            name: mappedCurrency?.name || currencyCode,
            symbol: mappedCurrency?.symbol || null
          }
        ]
      : [];

    let famousCities = wikidata?.topCities?.length
      ? wikidata.topCities
      : allCities.slice(0, 15);
    if (capital && !famousCities.some((c) => c.toLowerCase() === capital.toLowerCase())) {
      famousCities = [capital, ...famousCities].slice(0, 15);
    }

    return res.status(200).json({
      success: true,
      fresh: true,
      sourcesUsed: {
        countriesNow: Boolean(allCities.length || states.length || cnCapital?.data),
        worldBank: Boolean(wbMeta || latestWbPop || latestWbArea),
        wikidata: Boolean(wikidata),
        wikipedia: Boolean(famousPlaces.length || famousInventions.length || famousPeople.length)
      },
      basic: {
        commonName: wikidata?.label || resolvedName,
        officialName: wikidata?.officialName || resolvedName,
        capital,
        allCapitals: capital ? [capital] : []
      },
      demographics: {
        population,
        populationYear,
        populationHistoryLatest: latestHistoryPop,
        languages: wikidata?.languages || []
      },
      geography: {
        areaSqKm,
        region: wbMeta?.region?.value || null,
        subregion: wbMeta?.adminregion?.value || null,
        borders: wikidata?.borders || [],
        coordinates: { lat, lng },
        maps: {
          googleMaps:
            lat !== null && lng !== null
              ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
              : null
        }
      },
      economyAndCodes: {
        currencies,
        callingCode,
        iso2,
        iso3: wbMeta?.id || cnCodes?.data?.iso3 || null,
        topLevelDomain: iso2 ? [`.${iso2.toLowerCase()}`] : []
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
        famousPlaces,
        famousInventions,
        famousPeople
      },
      administrative: {
        statesCount: states.length,
        states,
        allCitiesCount: allCities.length,
        allCities
      },
      branding
    });
  } catch {
    return res.status(502).json({
      success: false,
      error: "Failed to fetch fresh country data",
      branding
    });
  }
}

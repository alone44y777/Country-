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
  SGD: { name: "Singapore Dollar", symbol: "S$" },
  HKD: { name: "Hong Kong Dollar", symbol: "HK$" }
};

const ISO2_TIMEZONES = {
  PK: ["UTC+05:00"],
  CN: ["UTC+08:00"],
  IN: ["UTC+05:30"],
  TR: ["UTC+03:00"],
  JP: ["UTC+09:00"],
  SA: ["UTC+03:00"],
  AE: ["UTC+04:00"],
  GB: ["UTC+00:00"],
  US: ["UTC-05:00", "UTC-06:00", "UTC-07:00", "UTC-08:00"],
  DE: ["UTC+01:00"],
  FR: ["UTC+01:00"],
  BR: ["UTC-03:00"],
  RU: ["UTC+03:00", "UTC+05:00", "UTC+07:00", "UTC+08:00"],
  BD: ["UTC+06:00"],
  ID: ["UTC+07:00", "UTC+08:00", "UTC+09:00"],
  EG: ["UTC+02:00"],
  QA: ["UTC+03:00"],
  KW: ["UTC+03:00"],
  OM: ["UTC+04:00"],
  BH: ["UTC+03:00"],
  MY: ["UTC+08:00"],
  TH: ["UTC+07:00"],
  KR: ["UTC+09:00"],
  CA: ["UTC-05:00", "UTC-08:00"],
  AU: ["UTC+08:00", "UTC+10:00"]
};

const ADJECTIVE_MAP = {
  China: "Chinese",
  Pakistan: "Pakistani",
  India: "Indian",
  Turkey: "Turkish",
  Japan: "Japanese",
  "United States": "American",
  "United Kingdom": "British",
  Germany: "German",
  France: "French",
  Brazil: "Brazilian",
  Russia: "Russian",
  "Saudi Arabia": "Saudi",
  "United Arab Emirates": "Emirati"
};

function fetchWithTimeout(url, options = {}, timeoutMs = 6500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal })
    .then((res) => (res.ok ? res.json() : null))
    .catch(() => null)
    .finally(() => clearTimeout(timer));
}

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

  try {
    const queryObj = req.query || {};
    const countryQuery = String(queryObj.name || "").trim();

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
      "User-Agent": "NexGenWorldAnalyzerAPI/3.2 (https://empire-world-analyz-api-v-01.vercel.app)",
      "Accept": "application/json"
    };

    const postCn = (endpoint, payloadObj) =>
      fetchWithTimeout(`${cnBase}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache"
        },
        body: JSON.stringify(payloadObj)
      });

    const getWikidataEntityDetails = async (name) => {
      try {
        const searchUrl = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
          name
        )}&language=en&type=item&limit=5&format=json`;
        const searchJson = await fetchWithTimeout(searchUrl, { headers: wikiHeaders }, 6000);
        const results = Array.isArray(searchJson?.search) ? searchJson.search : [];

        const bestMatch =
          results.find((r) => String(r?.description || "").toLowerCase().includes("country")) ||
          results.find((r) => String(r?.label || "").toLowerCase() === name.toLowerCase()) ||
          results[0];

        if (!bestMatch?.id) return null;

        const qid = bestMatch.id;
        const entityJson = await fetchWithTimeout(
          `https://www.wikidata.org/wiki/Special:EntityData/${encodeURIComponent(qid)}.json`,
          { headers: wikiHeaders },
          6500
        );

        const entity = entityJson?.entities?.[qid];
        if (!entity?.claims) return null;

        const extractTargetQids = (prop) => {
          const arr = entity.claims[prop];
          if (!Array.isArray(arr)) return [];
          return arr
            .map((claim) => claim?.mainsnak?.datavalue?.value?.id)
            .filter((id) => typeof id === "string" && id.startsWith("Q"));
        };

        const langIds = [...new Set(extractTargetQids("P37"))].slice(0, 6);
        const borderIds = [...new Set(extractTargetQids("P47"))].slice(0, 15);
        const tzIds = [...new Set(extractTargetQids("P421"))].slice(0, 6);
        const allLookupIds = [...new Set([...langIds, ...borderIds, ...tzIds])];

        const labelMap = {};
        if (allLookupIds.length > 0) {
          const labelsUrl = `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(
            allLookupIds.join("|")
          )}&props=labels&languages=en&format=json`;
          const labelsJson = await fetchWithTimeout(labelsUrl, { headers: wikiHeaders }, 6000);
          const entitiesMap = labelsJson?.entities || {};
          for (const id of allLookupIds) {
            const lbl = entitiesMap?.[id]?.labels?.en?.value;
            if (lbl) labelMap[id] = lbl;
          }
        }

        const officialName =
          entity?.claims?.P1448?.[0]?.mainsnak?.datavalue?.value?.text ||
          entity?.labels?.en?.value ||
          name;

        return {
          qid,
          label: entity?.labels?.en?.value || name,
          officialName,
          languages: langIds.map((id) => labelMap[id]).filter(Boolean),
          borders: borderIds.map((id) => labelMap[id]).filter(Boolean),
          timezones: tzIds.map((id) => labelMap[id]).filter(Boolean)
        };
      } catch {
        return null;
      }
    };

    const cleanTitleFilter = (title, countryTitle) => {
      if (!title) return false;
      const t = String(title).trim();
      const low = t.toLowerCase();
      if (low === String(countryTitle || "").toLowerCase()) return false;
      if (low.startsWith("list of ")) return false;
      if (low.startsWith("architecture of ")) return false;
      if (low.startsWith("tourism in ")) return false;
      if (low.startsWith("history of ")) return false;
      if (low.startsWith("category:")) return false;
      if (low.includes("people in ") || low.endsWith(" people")) return false;
      return true;
    };

    const fetchCategoryMembers = async (categoryName, countryTitle) => {
      const url = `https://en.wikipedia.org/w/api.php?action=query&list=categorymembers&cmtitle=${encodeURIComponent(
        `Category:${categoryName}`
      )}&cmnamespace=0&cmlimit=15&format=json`;
      const json = await fetchWithTimeout(url, { headers: wikiHeaders }, 5500);
      const members = json?.query?.categorymembers;
      if (!Array.isArray(members)) return [];
      return members
        .map((m) => m?.title)
        .filter((t) => cleanTitleFilter(t, countryTitle))
        .slice(0, 8);
    };

    const fetchSearchFallback = async (queryText, countryTitle) => {
      const url = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        queryText
      )}&format=json&srlimit=10&srnamespace=0`;
      const json = await fetchWithTimeout(url, { headers: wikiHeaders }, 5500);
      const items = json?.query?.search;
      if (!Array.isArray(items)) return [];
      return items
        .map((item) => item?.title)
        .filter((t) => cleanTitleFilter(t, countryTitle))
        .slice(0, 8);
    };

    const resolveListWithFallbacks = async (categories, fallbackSearch, countryTitle) => {
      for (const cat of categories) {
        const items = await fetchCategoryMembers(cat, countryTitle);
        if (items.length > 0) return items;
      }
      return await fetchSearchFallback(fallbackSearch, countryTitle);
    };

    const getCountryHighlights = async (countryTitle) => {
      try {
        const adj = ADJECTIVE_MAP[countryTitle] || countryTitle;
        const [famousPlaces, famousInventions, famousPeople] = await Promise.all([
          resolveListWithFallbacks(
            [
              `Tourist attractions in ${countryTitle}`,
              `Landmarks in ${countryTitle}`,
              `Buildings and structures in ${countryTitle}`
            ],
            `famous landmark monument palace mosque in ${countryTitle}`,
            countryTitle
          ),
          resolveListWithFallbacks(
            [
              `${adj} inventions`,
              `${countryTitle} inventions`,
              `Inventions in ${countryTitle}`
            ],
            `invention invented in ${countryTitle} ${adj}`,
            countryTitle
          ),
          resolveListWithFallbacks(
            [
              `${adj} people`,
              `${countryTitle} people`,
              `People from ${countryTitle}`
            ],
            `famous scientist writer leader born in ${countryTitle}`,
            countryTitle
          )
        ]);
        return { famousPlaces, famousInventions, famousPeople };
      } catch {
        return { famousPlaces: [], famousInventions: [], famousPeople: [] };
      }
    };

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

    const [wbCountry, wbPop, wbArea, wdEntity, highlights] = await Promise.all([
      iso2
        ? fetchWithTimeout(`https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}?format=json`)
        : Promise.resolve(null),
      iso2
        ? fetchWithTimeout(
            `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}/indicator/SP.POP.TOTL?format=json&per_page=5`
          )
        : Promise.resolve(null),
      iso2
        ? fetchWithTimeout(
            `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2)}/indicator/AG.SRF.TOTL.K2?format=json&per_page=5`
          )
        : Promise.resolve(null),
      getWikidataEntityDetails(resolvedName),
      getCountryHighlights(resolvedName)
    ]);

    const wbMeta = Array.isArray(wbCountry?.[1]) ? wbCountry[1][0] : null;
    const latestWbPop = Array.isArray(wbPop?.[1])
      ? wbPop[1].find((item) => item?.value !== null && item?.value !== undefined)
      : null;
    const latestWbArea = Array.isArray(wbArea?.[1])
      ? wbArea[1].find((item) => item?.value !== null && item?.value !== undefined)
      : null;

    let allCities = Array.isArray(cnCities?.data)
      ? [...new Set(cnCities.data.map((c) => String(c || "").trim()).filter(Boolean))]
      : [];

    const states = Array.isArray(cnStates?.data?.states)
      ? cnStates.data.states.map((s) => s?.name).filter(Boolean)
      : [];

    if (allCities.length === 0 && states.length > 0) {
      const stateCityResponses = await Promise.all(
        states.slice(0, 12).map((state) => postCn("/state/cities", { country: resolvedName, state }))
      );
      const merged = [];
      for (const item of stateCityResponses) {
        if (Array.isArray(item?.data)) merged.push(...item.data);
      }
      allCities = [...new Set(merged.map((c) => String(c || "").trim()).filter(Boolean))];
    }

    const hasData = Boolean(
      wbMeta ||
        latestWbPop ||
        wdEntity ||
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
      ? String(cnCodes.data.dial_code).startsWith("+")
        ? String(cnCodes.data.dial_code)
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
    const mappedCurrency = currencyCode ? CURRENCY_MAP[String(currencyCode).toUpperCase()] : null;
    const currencies = currencyCode
      ? [
          {
            code: currencyCode,
            name: mappedCurrency?.name || currencyCode,
            symbol: mappedCurrency?.symbol || null
          }
        ]
      : [];

    const timezones =
      wdEntity?.timezones?.length
        ? wdEntity.timezones
        : iso2 && ISO2_TIMEZONES[String(iso2).toUpperCase()]
        ? ISO2_TIMEZONES[String(iso2).toUpperCase()]
        : [];

    const majorHints = [
      capital,
      "Karachi", "Lahore", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta",
      "Beijing", "Shanghai", "Guangzhou", "Shenzhen", "Chengdu", "Chongqing", "Wuhan", "Xi'an",
      "New Delhi", "Mumbai", "Bengaluru", "Kolkata", "Chennai", "Hyderabad",
      "Tokyo", "Osaka", "Kyoto", "Yokohama", "Nagoya",
      "Istanbul", "Ankara", "Izmir", "Antalya",
      "London", "Manchester", "Birmingham", "New York", "Los Angeles", "Chicago", "Houston"
    ]
      .filter(Boolean)
      .map((x) => String(x).toLowerCase());

    const prioritizedCities = allCities.filter((city) =>
      majorHints.includes(String(city).toLowerCase())
    );
    const otherCities = allCities.filter(
      (city) => !majorHints.includes(String(city).toLowerCase())
    );
    const famousCities = [...prioritizedCities, ...otherCities].slice(0, 15);

    return res.status(200).json({
      success: true,
      fresh: true,
      sourcesUsed: {
        countriesNow: Boolean(allCities.length || states.length || cnCapital?.data),
        worldBank: Boolean(wbMeta || latestWbPop || latestWbArea),
        wikidata: Boolean(wdEntity),
        wikipedia: Boolean(
          highlights.famousPlaces.length ||
            highlights.famousInventions.length ||
            highlights.famousPeople.length
        )
      },
      basic: {
        commonName: wdEntity?.label || resolvedName,
        officialName: wdEntity?.officialName || resolvedName,
        capital,
        allCapitals: capital ? [capital] : []
      },
      demographics: {
        population,
        populationYear,
        populationHistoryLatest: latestHistoryPop,
        languages: wdEntity?.languages || []
      },
      geography: {
        areaSqKm,
        region: wbMeta?.region?.value || null,
        subregion: wbMeta?.adminregion?.value || null,
        borders: wdEntity?.borders || [],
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
        topLevelDomain: iso2 ? [`.${String(iso2).toLowerCase()}`] : [],
        timezones
      },
      visuals: {
        flagSvg:
          cnFlag?.data?.flag ||
          (iso2 ? `https://flagcdn.com/${String(iso2).toLowerCase()}.svg` : null),
        flagPng:
          cnFlag?.data?.flag ||
          (iso2 ? `https://flagcdn.com/w320/${String(iso2).toLowerCase()}.png` : null)
      },
      highlights: {
        famousCities,
        famousPlaces: highlights.famousPlaces,
        famousInventions: highlights.famousInventions,
        famousPeople: highlights.famousPeople
      },
      administrative: {
        statesCount: states.length,
        states,
        allCitiesCount: allCities.length,
        allCities
      },
      branding
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      error: "Failed to fetch fresh country data",
      detail: err?.message || "Unknown runtime error",
      branding
    });
  }
}

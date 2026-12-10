const BUILTIN_COUNTRIES = {
  pakistan: {
    commonName: "Pakistan",
    officialName: "Islamic Republic of Pakistan",
    capital: "Islamabad",
    region: "Asia",
    subregion: "Southern Asia",
    continents: ["Asia"],
    areaSqKm: 881913,
    population: 247504495,
    currencies: [{ code: "PKR", name: "Pakistani Rupee", symbol: "₨" }],
    callingCode: "+92",
    iso2: "PK",
    iso3: "PAK",
    tld: [".pk"],
    timezones: ["UTC+05:00"],
    drivingSide: "right",
    borders: ["AFG", "CHN", "IND", "IRN"],
    languages: ["Urdu", "English"],
    lat: 30.3753,
    lng: 69.3451,
    flagSvg: "https://flagcdn.com/pk.svg",
    famousCities: ["Karachi", "Lahore", "Faisalabad", "Rawalpindi", "Islamabad", "Multan", "Peshawar", "Quetta"],
    famousPlaces: ["Badshahi Mosque", "Faisal Mosque", "Hunza Valley", "Mohenjo-daro", "Skardu", "Lahore Fort"],
    famousInventions: ["Modern Cricket Helmet Safety Innovations", "Pakistani Surgical Instruments Hub (Sialkot)", "Water-Powered Car Claims (Non-Standard / Folklore)"],
    famousPeople: ["Muhammad Ali Jinnah", "Allama Iqbal", "Abdus Salam", "Malala Yousafzai", "Arfa Karim", "Nusrat Fateh Ali Khan"]
  },
  india: {
    commonName: "India",
    officialName: "Republic of India",
    capital: "New Delhi",
    region: "Asia",
    subregion: "Southern Asia",
    continents: ["Asia"],
    areaSqKm: 3287263,
    population: 1428627663,
    currencies: [{ code: "INR", name: "Indian Rupee", symbol: "₹" }],
    callingCode: "+91",
    iso2: "IN",
    iso3: "IND",
    tld: [".in"],
    timezones: ["UTC+05:30"],
    drivingSide: "left",
    borders: ["BGD", "BTN", "MMR", "CHN", "NPL", "PAK"],
    languages: ["Hindi", "English"],
    lat: 20.5937,
    lng: 78.9629,
    flagSvg: "https://flagcdn.com/in.svg",
    famousCities: ["New Delhi", "Mumbai", "Bengaluru", "Kolkata", "Chennai", "Hyderabad", "Jaipur"],
    famousPlaces: ["Taj Mahal", "Jaipur Pink City", "Varanasi Ghats", "Kerala Backwaters", "Gateway of India"],
    famousInventions: ["Zero & Decimal Place System", "Ayurveda", "USB Invention Contribution (Ajay Bhatt)", "Yoga"],
    famousPeople: ["Mahatma Gandhi", "A. P. J. Abdul Kalam", "Ratan Tata", "Rabindranath Tagore", "Virat Kohli"]
  },
  turkey: {
    commonName: "Turkey",
    officialName: "Republic of Türkiye",
    capital: "Ankara",
    region: "Asia & Europe",
    subregion: "Western Asia",
    continents: ["Europe", "Asia"],
    areaSqKm: 783562,
    population: 85372377,
    currencies: [{ code: "TRY", name: "Turkish Lira", symbol: "₺" }],
    callingCode: "+90",
    iso2: "TR",
    iso3: "TUR",
    tld: [".tr"],
    timezones: ["UTC+03:00"],
    drivingSide: "right",
    borders: ["ARM", "AZE", "BGR", "GEO", "GRC", "IRN", "IRQ", "SYR"],
    languages: ["Turkish"],
    lat: 38.9637,
    lng: 35.2433,
    flagSvg: "https://flagcdn.com/tr.svg",
    famousCities: ["Istanbul", "Ankara", "Izmir", "Antalya", "Bursa", "Konya"],
    famousPlaces: ["Hagia Sophia", "Cappadocia", "Pamukkale", "Topkapi Palace", "Blue Mosque"],
    famousInventions: ["Early Mechanical Automata (Al-Jazari)", "Turkish Coffee Brewing Tradition", "Bosphorus Intercontinental Tunnel Engineering"],
    famousPeople: ["Mustafa Kemal Ataturk", "Mimar Sinan", "Aziz Sancar", "Orhan Pamuk"]
  }
};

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
      message: "Pass ?name=CountryName in URL (example: /api/country?name=Pakistan)",
      example: "/api/country?name=Pakistan",
      branding
    });
  }

  const cnBase = "https://countriesnow.space/api/v0.1/countries";

  const safeFetchJson = async (url, options = {}, timeoutMs = 8000) => {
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
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache"
      },
      body: JSON.stringify(bodyObj)
    });

  const fetchRestCountry = async (name) => {
    const exact = await safeFetchJson(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}?fullText=true`,
      { headers: { "User-Agent": "Mozilla/5.0", "Cache-Control": "no-cache" } }
    );
    if (Array.isArray(exact) && exact.length > 0) return exact[0];

    const broad = await safeFetchJson(
      `https://restcountries.com/v3.1/name/${encodeURIComponent(name)}`,
      { headers: { "User-Agent": "Mozilla/5.0", "Cache-Control": "no-cache" } }
    );
    if (Array.isArray(broad) && broad.length > 0) {
      return (
        broad.find((item) => item?.name?.common?.toLowerCase() === name.toLowerCase()) ||
        broad[0]
      );
    }
    return null;
  };

  const fetchWikiList = async (queryText) => {
    const data = await safeFetchJson(
      `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        queryText
      )}&format=json&srlimit=6&origin=*`
    );
    const items = data?.query?.search;
    if (!Array.isArray(items)) return [];
    return items.map((x) => x.title).filter(Boolean);
  };

  try {
    // 1. Primary country & cities parallel calls
    const [rc, cnAllCities, cnPop, cnStates, cnPos, cnCodes, cnCapital, cnCurrency, cnFlag] =
      await Promise.all([
        fetchRestCountry(countryQuery),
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
      rc?.name?.common ||
      cnCapital?.data?.name ||
      cnCurrency?.data?.name ||
      cnFlag?.data?.name ||
      countryQuery;

    const builtin = BUILTIN_COUNTRIES[resolvedName.toLowerCase()] || BUILTIN_COUNTRIES[countryQuery.toLowerCase()] || null;

    const iso2 =
      rc?.cca2 ||
      cnCodes?.data?.code ||
      cnCurrency?.data?.iso2 ||
      cnFlag?.data?.iso2 ||
      builtin?.iso2 ||
      null;

    // 2. World Bank latest fresh population & area indicators + Wikipedia highlights
    const [wbCountryRes, wbPopRes, wbAreaRes, wikiPlaces, wikiInventions, wikiPeople] =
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
        fetchWikiList(`tourist attractions landmarks in ${resolvedName}`),
        fetchWikiList(`inventions discoveries from ${resolvedName}`),
        fetchWikiList(`famous people from ${resolvedName}`)
      ]);

    const wbMeta = Array.isArray(wbCountryRes?.[1]) ? wbCountryRes[1][0] : null;
    const wbLatestPopEntry = Array.isArray(wbPopRes?.[1])
      ? wbPopRes[1].find((row) => row?.value !== null && row?.value !== undefined)
      : null;
    const wbLatestAreaEntry = Array.isArray(wbAreaRes?.[1])
      ? wbAreaRes[1].find((row) => row?.value !== null && row?.value !== undefined)
      : null;

    // All cities list from CountriesNow
    let allCities = Array.isArray(cnAllCities?.data)
      ? [...new Set(cnAllCities.data.map((c) => String(c).trim()).filter(Boolean))]
      : [];

    // If countriesnow /cities didn't return, try state-by-state cities as backup
    const statesList = Array.isArray(cnStates?.data?.states)
      ? cnStates.data.states.map((s) => s.name).filter(Boolean)
      : [];

    if (allCities.length === 0 && statesList.length > 0) {
      const stateCityResults = await Promise.all(
        statesList.slice(0, 12).map((state) => postCn("/state/cities", { country: resolvedName, state }))
      );
      const collected = [];
      for (const sr of stateCityResults) {
        if (Array.isArray(sr?.data)) {
          collected.push(...sr.data);
        }
      }
      allCities = [...new Set(collected.map((c) => String(c).trim()).filter(Boolean))];
    }

    const hasAnyRealData = Boolean(
      rc ||
        wbMeta ||
        wbLatestPopEntry ||
        allCities.length > 0 ||
        statesList.length > 0 ||
        builtin
    );

    if (!hasAnyRealData) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.status(404).json({
        success: false,
        error: `Country '${countryQuery}' not found`,
        branding
      });
    }

    const currencies = rc?.currencies
      ? Object.entries(rc.currencies).map(([code, info]) => ({
          code,
          name: info.name,
          symbol: info.symbol || null
        }))
      : builtin?.currencies
      ? builtin.currencies
      : cnCurrency?.data?.currency
      ? [{ code: cnCurrency.data.currency, name: cnCurrency.data.currency, symbol: null }]
      : [];

    const popCounts = Array.isArray(cnPop?.data?.populationCounts)
      ? cnPop.data.populationCounts
      : [];
    const latestHistoryPop = popCounts.length ? popCounts[popCounts.length - 1] : null;

    const freshPopulation =
      wbLatestPopEntry?.value ??
      rc?.population ??
      builtin?.population ??
      latestHistoryPop?.value ??
      null;

    const areaSqKm =
      rc?.area ??
      (wbLatestAreaEntry?.value ? Number(wbLatestAreaEntry.value) : null) ??
      builtin?.areaSqKm ??
      null;

    const callingCode =
      rc?.idd?.root && Array.isArray(rc?.idd?.suffixes) && rc.idd.suffixes.length
        ? `${rc.idd.root}${rc.idd.suffixes.length === 1 ? rc.idd.suffixes[0] : ""}`
        : cnCodes?.data?.dial_code
        ? cnCodes.data.dial_code.startsWith("+")
          ? cnCodes.data.dial_code
          : `+${cnCodes.data.dial_code}`
        : builtin?.callingCode || null;

    const capital =
      (Array.isArray(rc?.capital) ? rc.capital[0] : rc?.capital) ||
      wbMeta?.capitalCity ||
      cnCapital?.data?.capital ||
      builtin?.capital ||
      null;

    const lat =
      rc?.latlng?.[0] ??
      (wbMeta?.latitude ? Number(wbMeta.latitude) : null) ??
      cnPos?.data?.lat ??
      builtin?.lat ??
      null;

    const lng =
      rc?.latlng?.[1] ??
      (wbMeta?.longitude ? Number(wbMeta.longitude) : null) ??
      cnPos?.data?.long ??
      builtin?.lng ??
      null;

    const famousCities =
      allCities.length > 0
        ? allCities.slice(0, 15)
        : builtin?.famousCities || (capital ? [capital] : []);

    const famousPlaces =
      builtin?.famousPlaces && builtin.famousPlaces.length > 0
        ? builtin.famousPlaces
        : wikiPlaces;

    const famousInventions =
      builtin?.famousInventions && builtin.famousInventions.length > 0
        ? builtin.famousInventions
        : wikiInventions;

    const famousPeople =
      builtin?.famousPeople && builtin.famousPeople.length > 0
        ? builtin.famousPeople
        : wikiPeople;

    const payload = {
      success: true,
      fresh: true,
      sourcesUsed: {
        restCountries: Boolean(rc),
        worldBank: Boolean(wbMeta || wbLatestPopEntry || wbLatestAreaEntry),
        countriesNow: Boolean(allCities.length > 0 || statesList.length > 0 || cnCapital?.data),
        wikipedia: Boolean(wikiPlaces.length || wikiInventions.length || wikiPeople.length),
        builtinFallback: Boolean(builtin)
      },
      basic: {
        commonName: resolvedName,
        officialName: rc?.name?.official || builtin?.officialName || resolvedName,
        capital,
        allCapitals: rc?.capital || (capital ? [capital] : []),
        independent: rc?.independent ?? true,
        unMember: rc?.unMember ?? true
      },
      demographics: {
        population: freshPopulation,
        populationYear: wbLatestPopEntry?.date || latestHistoryPop?.year || "Latest",
        populationHistoryLatest: latestHistoryPop,
        languages: rc?.languages ? Object.values(rc.languages) : builtin?.languages || []
      },
      geography: {
        areaSqKm,
        region: rc?.region || wbMeta?.region?.value || builtin?.region || null,
        subregion: rc?.subregion || wbMeta?.adminregion?.value || builtin?.subregion || null,
        continents: rc?.continents || builtin?.continents || [],
        borders: rc?.borders || builtin?.borders || [],
        coordinates: { lat, lng },
        maps: {
          googleMaps:
            rc?.maps?.googleMaps ||
            (lat !== null && lng !== null
              ? `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`
              : null),
          openStreetMaps: rc?.maps?.openStreetMaps || null
        }
      },
      economyAndCodes: {
        currencies,
        callingCode,
        iso2,
        iso3: rc?.cca3 || wbMeta?.id || cnCodes?.data?.iso3 || builtin?.iso3 || null,
        topLevelDomain: rc?.tld || builtin?.tld || [],
        timezones: rc?.timezones || builtin?.timezones || [],
        drivingSide: rc?.car?.side || builtin?.drivingSide || null
      },
      visuals: {
        flagSvg:
          rc?.flags?.svg ||
          cnFlag?.data?.flag ||
          builtin?.flagSvg ||
          (iso2 ? `https://flagcdn.com/${iso2.toLowerCase()}.svg` : null),
        flagPng:
          rc?.flags?.png ||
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
        ? currencies.map((c) => `${c.name} (${c.code}${c.symbol ? " " + c.symbol : ""})`).join(", ")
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
      <div class="label">Famous Cities</div>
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

export default async function handler(req, res) {
  // Fresh data headers (no stale cache)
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
    developer: "Dark Empire",
    apiName: "Dark Empire Full Country Intelligence API",
    fetchedAt: new Date().toISOString()
  };

  const country = String(req.query.name || "").trim();

  if (!country) {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.status(200).json({
      success: true,
      message: "Pass ?name=CountryName in URL (example: /api/country?name=Pakistan)",
      example: "/api/country?name=Pakistan",
      branding
    });
  }

  const cnBase = "https://countriesnow.space/api/v0.1/countries";
  const postCn = (endpoint) =>
    fetch(`${cnBase}${endpoint}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-cache"
      },
      body: JSON.stringify({ country }),
      signal: AbortSignal.timeout(8000)
    })
      .then((r) => r.json())
      .catch(() => null);

  const fetchRestCountry = () =>
    fetch(`https://restcountries.com/v3.1/name/${encodeURIComponent(country)}`, {
      headers: { "Cache-Control": "no-cache" },
      signal: AbortSignal.timeout(8000)
    })
      .then((r) => (r.ok ? r.json() : null))
      .catch(() => null);

  try {
    const [restList, cnPop, cnStates, cnPos, cnCodes] = await Promise.all([
      fetchRestCountry(),
      postCn("/population"),
      postCn("/states"),
      postCn("/positions"),
      postCn("/codes")
    ]);

    // Match exact country name first if multiple partial matches return
    const rc = Array.isArray(restList)
      ? restList.find(
          (item) => item?.name?.common?.toLowerCase() === country.toLowerCase()
        ) || restList[0]
      : null;

    if (!rc && (!cnPop || cnPop.error) && (!cnStates || cnStates.error)) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.status(404).json({
        success: false,
        error: `Country '${country}' not found`,
        branding
      });
    }

    // Format currencies cleanly
    const currencies = rc?.currencies
      ? Object.entries(rc.currencies).map(([code, info]) => ({
          code,
          name: info.name,
          symbol: info.symbol || null
        }))
      : [];

    // Latest historical population from CountriesNow if available
    const popCounts = Array.isArray(cnPop?.data?.populationCounts)
      ? cnPop.data.populationCounts
      : [];
    const latestHistoryPop = popCounts.length ? popCounts[popCounts.length - 1] : null;

    // Dialing code
    const callingCode =
      rc?.idd?.root && Array.isArray(rc?.idd?.suffixes) && rc.idd.suffixes.length
        ? `${rc.idd.root}${rc.idd.suffixes.length === 1 ? rc.idd.suffixes[0] : ""}`
        : cnCodes?.data?.dial_code || null;

    const statesList = Array.isArray(cnStates?.data?.states)
      ? cnStates.data.states.map((s) => s.name)
      : [];

    const payload = {
      success: true,
      fresh: true,
      basic: {
        commonName: rc?.name?.common || cnCodes?.data?.name || country,
        officialName: rc?.name?.official || null,
        nativeNames: rc?.name?.nativeName ? Object.values(rc.name.nativeName) : [],
        capital: Array.isArray(rc?.capital) ? rc.capital[0] : rc?.capital || null,
        allCapitals: rc?.capital || [],
        independent: rc?.independent ?? null,
        unMember: rc?.unMember ?? null,
        status: rc?.status || null
      },
      demographics: {
        population: rc?.population || latestHistoryPop?.value || null,
        populationHistoryLatest: latestHistoryPop,
        demonym: rc?.demonyms?.eng || null,
        languages: rc?.languages ? Object.values(rc.languages) : []
      },
      geography: {
        areaSqKm: rc?.area || null,
        region: rc?.region || null,
        subregion: rc?.subregion || null,
        continents: rc?.continents || [],
        landlocked: rc?.landlocked ?? null,
        borders: rc?.borders || [],
        coordinates: {
          lat: rc?.latlng?.[0] ?? cnPos?.data?.lat ?? null,
          lng: rc?.latlng?.[1] ?? cnPos?.data?.long ?? null
        },
        maps: {
          googleMaps: rc?.maps?.googleMaps || null,
          openStreetMaps: rc?.maps?.openStreetMaps || null
        }
      },
      economyAndCodes: {
        currencies,
        callingCode,
        iso2: rc?.cca2 || cnCodes?.data?.code || null,
        iso3: rc?.cca3 || null,
        numericCode: rc?.ccn3 || null,
        topLevelDomain: rc?.tld || [],
        fifaCode: rc?.fifa || null,
        timezones: rc?.timezones || [],
        drivingSide: rc?.car?.side || null,
        startOfWeek: rc?.startOfWeek || null
      },
      visuals: {
        flagEmoji: rc?.flag || null,
        flagSvg: rc?.flags?.svg || null,
        flagPng: rc?.flags?.png || null,
        flagAlt: rc?.flags?.alt || null,
        coatOfArmsSvg: rc?.coatOfArms?.svg || null,
        coatOfArmsPng: rc?.coatOfArms?.png || null
      },
      administrative: {
        statesCount: statesList.length,
        states: statesList
      },
      branding
    };

    const acceptsHtml = (req.headers.accept || "").includes("text/html");
    const forceJson = req.query.format === "json";

    if (acceptsHtml && !forceJson) {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      const popFormatted = payload.demographics.population
        ? Number(payload.demographics.population).toLocaleString("en-US")
        : "N/A";
      const areaFormatted = payload.geography.areaSqKm
        ? `${Number(payload.geography.areaSqKm).toLocaleString("en-US")} km²`
        : "N/A";
      const currencyText = currencies.length
        ? currencies.map((c) => `${c.name} (${c.code} ${c.symbol || ""})`).join(", ")
        : "N/A";

      return res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(payload.basic.commonName)} — Dark Empire API</title>
  <style>
    body {
      margin: 0;
      padding: 20px;
      background: #070b14;
      color: #e5e7eb;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .card {
      max-width: 860px;
      margin: 0 auto;
      background: #0f172a;
      border: 1px solid #1e293b;
      border-radius: 14px;
      padding: 22px;
      box-shadow: 0 12px 35px rgba(0,0,0,0.5);
    }
    .top-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    .badge {
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #34d399;
      font-size: 12px;
      font-weight: 700;
    }
    .header { display: flex; align-items: center; gap: 16px; margin-bottom: 18px; }
    .flag { width: 68px; height: auto; border-radius: 6px; border: 1px solid #334155; }
    h1 { margin: 0; font-size: 24px; color: #f8fafc; }
    .sub { font-size: 13px; color: #94a3b8; margin-top: 4px; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 18px; }
    .box { background: #090e1a; border: 1px solid #1e293b; border-radius: 10px; padding: 12px; }
    .label { font-size: 11px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.5px; }
    .val { font-size: 14px; color: #f1f5f9; margin-top: 5px; word-break: break-word; }
    pre {
      background: #04070e;
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 14px;
      overflow-x: auto;
      font-size: 12px;
      color: #7dd3fc;
      max-height: 440px;
    }
    .footer { margin-top: 14px; font-size: 12px; color: #94a3b8; display: flex; justify-content: space-between; flex-wrap: wrap; gap: 8px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="top-bar">
      <div class="badge">Developer: Dark Empire • Live Fresh Data</div>
      <div style="font-size:12px;color:#94a3b8;">JSON Mode: ?name=${encodeURIComponent(country)}&format=json</div>
    </div>
    <div class="header">
      ${payload.visuals.flagSvg ? `<img class="flag" src="${escapeHtml(payload.visuals.flagSvg)}" alt="Flag" />` : ""}
      <div>
        <h1>${escapeHtml(payload.basic.commonName)}</h1>
        <div class="sub">${escapeHtml(payload.basic.officialName || "")}</div>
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
      <div class="box"><div class="label">Timezones</div><div class="val">${escapeHtml(payload.economyAndCodes.timezones.join(", ") || "N/A")}</div></div>
      <div class="box"><div class="label">Border Countries</div><div class="val">${escapeHtml(payload.geography.borders.join(", ") || "None (Island)")}</div></div>
      <div class="box"><div class="label">Driving Side & TLD</div><div class="val">${escapeHtml(payload.economyAndCodes.drivingSide || "-")} | ${escapeHtml(payload.economyAndCodes.topLevelDomain.join(", ") || "-")}</div></div>
      <div class="box"><div class="label">UN Member</div><div class="val">${payload.basic.unMember === true ? "Yes" : payload.basic.unMember === false ? "No" : "N/A"}</div></div>
      <div class="box"><div class="label">Provinces / States</div><div class="val">${payload.administrative.statesCount} States</div></div>
    </div>
    <div class="label" style="margin-bottom:6px;">Full JSON Response</div>
    <pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>
    <div class="footer">
      <span>Developer: <strong>Dark Empire</strong></span>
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
      error: err?.name === "TimeoutError" ? "Upstream API timeout" : "Failed to fetch fresh data",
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

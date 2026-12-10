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

  const postCn = async (endpoint) => {
    try {
      const r = await fetch(`${cnBase}${endpoint}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-cache"
        },
        body: JSON.stringify({ country }),
        signal: AbortSignal.timeout(8000)
      });
      if (!r.ok) return null;
      return await r.json();
    } catch {
      return null;
    }
  };

  const fetchRestCountry = async () => {
    const urls = [
      `https://restcountries.com/v3.1/name/${encodeURIComponent(country)}?fullText=true`,
      `https://restcountries.com/v3.1/name/${encodeURIComponent(country)}`
    ];
    for (const url of urls) {
      try {
        const r = await fetch(url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (compatible; DarkEmpireAPI/1.0)",
            "Cache-Control": "no-cache"
          },
          signal: AbortSignal.timeout(8000)
        });
        if (r.ok) {
          const json = await r.json();
          if (Array.isArray(json) && json.length > 0) return json;
        }
      } catch {
        // try next URL
      }
    }
    return null;
  };

  const fetchWorldBankCountry = async (iso2OrName) => {
    if (!iso2OrName) return null;
    try {
      const r = await fetch(
        `https://api.worldbank.org/v2/country/${encodeURIComponent(iso2OrName)}?format=json`,
        { signal: AbortSignal.timeout(8000) }
      );
      if (!r.ok) return null;
      const json = await r.json();
      if (Array.isArray(json) && Array.isArray(json[1]) && json[1][0]) {
        return json[1][0];
      }
      return null;
    } catch {
      return null;
    }
  };

  try {
    const [restList, cnPop, cnStates, cnPos, cnCodes, cnCapital, cnCurrency, cnFlag] =
      await Promise.all([
        fetchRestCountry(),
        postCn("/population"),
        postCn("/states"),
        postCn("/positions"),
        postCn("/codes"),
        postCn("/capital"),
        postCn("/currency"),
        postCn("/flag/images")
      ]);

    const rc = Array.isArray(restList)
      ? restList.find(
          (item) => item?.name?.common?.toLowerCase() === country.toLowerCase()
        ) || restList[0]
      : null;

    const iso2 =
      rc?.cca2 ||
      cnCodes?.data?.code ||
      cnCurrency?.data?.iso2 ||
      cnFlag?.data?.iso2 ||
      null;

    const wb = !rc ? await fetchWorldBankCountry(iso2 || country) : null;

    const hasAnyData = Boolean(
      rc ||
        wb ||
        (cnPop && !cnPop.error) ||
        (cnStates && !cnStates.error) ||
        (cnCapital && !cnCapital.error) ||
        (cnCurrency && !cnCurrency.error) ||
        (cnFlag && !cnFlag.error)
    );

    if (!hasAnyData) {
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      return res.status(404).json({
        success: false,
        error: `Country '${country}' not found or upstream APIs are unreachable`,
        branding
      });
    }

    const currencies = rc?.currencies
      ? Object.entries(rc.currencies).map(([code, info]) => ({
          code,
          name: info.name,
          symbol: info.symbol || null
        }))
      : cnCurrency?.data?.currency
      ? [{ code: cnCurrency.data.currency, name: cnCurrency.data.currency, symbol: null }]
      : [];

    const popCounts = Array.isArray(cnPop?.data?.populationCounts)
      ? cnPop.data.populationCounts
      : [];
    const latestHistoryPop = popCounts.length ? popCounts[popCounts.length - 1] : null;

    const callingCode =
      rc?.idd?.root && Array.isArray(rc?.idd?.suffixes) && rc.idd.suffixes.length
        ? `${rc.idd.root}${rc.idd.suffixes.length === 1 ? rc.idd.suffixes[0] : ""}`
        : cnCodes?.data?.dial_code
        ? cnCodes.data.dial_code.startsWith("+")
          ? cnCodes.data.dial_code
          : `+${cnCodes.data.dial_code}`
        : null;

    const statesList = Array.isArray(cnStates?.data?.states)
      ? cnStates.data.states.map((s) => s.name)
      : [];

    const commonName =
      rc?.name?.common ||
      wb?.name ||
      cnCapital?.data?.name ||
      cnCurrency?.data?.name ||
      cnFlag?.data?.name ||
      country;

    const capital =
      (Array.isArray(rc?.capital) ? rc.capital[0] : rc?.capital) ||
      wb?.capitalCity ||
      cnCapital?.data?.capital ||
      null;

    const lat =
      rc?.latlng?.[0] ??
      (wb?.latitude ? Number(wb.latitude) : null) ??
      cnPos?.data?.lat ??
      null;

    const lng =
      rc?.latlng?.[1] ??
      (wb?.longitude ? Number(wb.longitude) : null) ??
      cnPos?.data?.long ??
      null;

    const payload = {
      success: true,
      fresh: true,
      sourcesUsed: {
        restCountries: Boolean(rc),
        worldBank: Boolean(wb),
        countriesNow: Boolean(
          (cnPop && !cnPop.error) ||
            (cnStates && !cnStates.error) ||
            (cnCapital && !cnCapital.error) ||
            (cnCurrency && !cnCurrency.error) ||
            (cnFlag && !cnFlag.error)
        )
      },
      basic: {
        commonName,
        officialName: rc?.name?.official || null,
        nativeNames: rc?.name?.nativeName ? Object.values(rc.name.nativeName) : [],
        capital,
        allCapitals: rc?.capital || (capital ? [capital] : []),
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
        region: rc?.region || wb?.region?.value || null,
        subregion: rc?.subregion || wb?.adminregion?.value || null,
        continents: rc?.continents || [],
        landlocked: rc?.landlocked ?? null,
        borders: rc?.borders || [],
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
        iso3: rc?.cca3 || wb?.id || cnCodes?.data?.iso3 || null,
        numericCode: rc?.ccn3 || null,
        topLevelDomain: rc?.tld || [],
        fifaCode: rc?.fifa || null,
        timezones: rc?.timezones || [],
        drivingSide: rc?.car?.side || null,
        startOfWeek: rc?.startOfWeek || null
      },
      visuals: {
        flagEmoji: rc?.flag || null,
        flagSvg: rc?.flags?.svg || cnFlag?.data?.flag || null,
        flagPng: rc?.flags?.png || cnFlag?.data?.flag || null,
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
        ? currencies.map((c) => `${c.name} (${c.code}${c.symbol ? " " + c.symbol : ""})`).join(", ")
        : "N/A";
      const bordersText = payload.geography.borders.length
        ? payload.geography.borders.join(", ")
        : "Not available / None";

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
      <div class="box"><div class="label">Border Countries</div><div class="val">${escapeHtml(bordersText)}</div></div>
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

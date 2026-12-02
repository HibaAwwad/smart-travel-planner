/* ============================================================
 *  budget.js  —  Budget validation, Frankfurter currency conversion & breakdown
 *  Owner: Student 2 (Budget, Currency & Dashboard Integration)
 * ============================================================
 *  REST API:
 *    Frankfurter v2 (no API key needed)
 *      GET https://api.frankfurter.dev/v2/currencies
 *      GET https://api.frankfurter.dev/v2/rate/{base}/{quote}
 *  Depends on: config.js
 * ============================================================ */

const BUDGET_CATEGORIES = [
  { id: "accommodation", label: "Accommodation", percentage: 40, icon: "🏨", color: "#163D35" },
  { id: "food", label: "Food", percentage: 25, icon: "🍽️", color: "#D99B65" },
  { id: "transportation", label: "Transportation", percentage: 20, icon: "🚆", color: "#849B77" },
  { id: "activities", label: "Activities", percentage: 15, icon: "🎟️", color: "#4A6B5D" }
];

const DEFAULT_CURRENCIES = [
  { code: "USD", name: "United States Dollar" },
  { code: "EUR", name: "Euro" },
  { code: "GBP", name: "British Pound" },
  { code: "TRY", name: "Turkish Lira" },
  { code: "JOD", name: "Jordanian Dinar" },
  { code: "ILS", name: "Israeli New Shekel" },
  { code: "AED", name: "United Arab Emirates Dirham" },
  { code: "SAR", name: "Saudi Riyal" },
  { code: "EGP", name: "Egyptian Pound" },
  { code: "CAD", name: "Canadian Dollar" },
  { code: "AUD", name: "Australian Dollar" },
  { code: "CHF", name: "Swiss Franc" },
  { code: "JPY", name: "Japanese Yen" },
  { code: "CNY", name: "Chinese Renminbi Yuan" },
  { code: "INR", name: "Indian Rupee" }
];

let cachedCurrencies = null;

/**
 * Escape HTML special characters before inserting text into templates.
 */
function escapeBudgetHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Validate the user's budget amount and selected currency code.
 * @returns {{ valid: boolean, amount: number|null, currency: string, error: string|null }}
 */
function validateBudgetInput(rawAmount, rawCurrency) {
  const text = String(rawAmount ?? "").trim();
  const amount = Number(text);
  const currency = String(rawCurrency ?? "").trim().toUpperCase();

  if (!text || !Number.isFinite(amount) || amount <= 0) {
    return {
      valid: false,
      amount: null,
      currency,
      error: "Please enter a valid positive travel budget greater than 0."
    };
  }

  if (!/^[A-Z]{3}$/.test(currency)) {
    return {
      valid: false,
      amount: null,
      currency,
      error: "Please select a valid 3-letter budget currency."
    };
  }

  return { valid: true, amount, currency, error: null };
}

/**
 * Fetch available fiat currencies from Frankfurter v2, falling back to DEFAULT_CURRENCIES.
 * @returns {Promise<Array<{code: string, name: string}>>}
 */
async function fetchSupportedCurrencies() {
  if (cachedCurrencies) return cachedCurrencies;

  const baseUrl = (typeof CONFIG !== "undefined" && CONFIG.FRANKFURTER_BASE)
    ? CONFIG.FRANKFURTER_BASE
    : "https://api.frankfurter.dev/v2";

  try {
    const response = await fetch(`${baseUrl}/currencies`);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const items = await response.json();
    if (!Array.isArray(items) || items.length === 0) {
      throw new Error("Unexpected currency list format");
    }

    const fiatCurrencies = items
      .filter((item) => item && item.iso_code && (!item.type || item.type === "currency"))
      .map((item) => ({
        code: String(item.iso_code).toUpperCase(),
        name: item.name || item.iso_code
      }))
      .sort((a, b) => a.code.localeCompare(b.code));

    if (fiatCurrencies.length === 0) {
      throw new Error("No currencies returned");
    }

    cachedCurrencies = fiatCurrencies;
    return cachedCurrencies;
  } catch (err) {
    console.warn("[budget] Falling back to default currency list:", err.message);
    return DEFAULT_CURRENCIES;
  }
}

/**
 * Retrieve the latest exchange rate from Frankfurter API.
 * Skips the API call when source and destination currencies are identical.
 * @returns {Promise<{base: string, quote: string, rate: number, date: string|null, sameCurrency: boolean}>}
 */
async function getExchangeRate(fromCurrency, toCurrency) {
  const base = String(fromCurrency ?? "").trim().toUpperCase();
  const quote = String(toCurrency ?? "").trim().toUpperCase();

  if (!/^[A-Z]{3}$/.test(base)) {
    throw new Error("Please select a valid source currency.");
  }
  if (!/^[A-Z]{3}$/.test(quote)) {
    throw new Error("Destination currency is unavailable for this country.");
  }

  // Avoid an unnecessary API request when both currencies match
  if (base === quote) {
    return { base, quote, rate: 1, date: null, sameCurrency: true };
  }

  const baseUrl = (typeof CONFIG !== "undefined" && CONFIG.FRANKFURTER_BASE)
    ? CONFIG.FRANKFURTER_BASE
    : "https://api.frankfurter.dev/v2";

  const url = `${baseUrl}/rate/${encodeURIComponent(base)}/${encodeURIComponent(quote)}`;
  let response;

  try {
    response = await fetch(url);
  } catch {
    throw new Error("Could not reach the Frankfurter currency service. Check your connection and try again.");
  }

  const body = await response.json().catch(() => null);

  if (!response.ok) {
    const apiMessage = body?.message ? String(body.message) : "";
    if (response.status === 404 || response.status === 422 || /invalid|not found/i.test(apiMessage)) {
      throw new Error(`Currency conversion from ${base} to ${quote} is not supported by the Frankfurter API.`);
    }
    throw new Error(`Currency conversion failed (HTTP ${response.status}).`);
  }

  const rate = Number(body?.rate);
  if (!Number.isFinite(rate) || rate <= 0) {
    throw new Error(`Frankfurter returned an invalid exchange rate for ${base} to ${quote}.`);
  }

  return {
    base: body.base || base,
    quote: body.quote || quote,
    rate,
    date: body.date || null,
    sameCurrency: false
  };
}

/**
 * Split a converted budget into the 4 travel categories (40% + 25% + 20% + 15% = 100%).
 * @param {number} convertedAmount
 * @returns {Array<{id: string, label: string, percentage: number, icon: string, amount: number}>}
 */
function calculateBudgetBreakdown(convertedAmount) {
  return BUDGET_CATEGORIES.map((category) => ({
    ...category,
    amount: convertedAmount * (category.percentage / 100)
  }));
}

/**
 * Validate input, fetch live exchange rate, convert budget, and compute breakdown.
 * @returns {Promise<object>}
 */
async function convertTravelBudget({ amount, fromCurrency, toCurrency }) {
  const validation = validateBudgetInput(amount, fromCurrency);
  if (!validation.valid) {
    throw new Error(validation.error);
  }

  const rateInfo = await getExchangeRate(validation.currency, toCurrency);
  const convertedAmount = validation.amount * rateInfo.rate;
  const breakdown = calculateBudgetBreakdown(convertedAmount);

  return {
    originalAmount: validation.amount,
    fromCurrency: rateInfo.base,
    toCurrency: rateInfo.quote,
    rate: rateInfo.rate,
    rateDate: rateInfo.date,
    sameCurrency: rateInfo.sameCurrency,
    convertedAmount,
    breakdown
  };
}

/**
 * Format a numeric monetary value cleanly with its ISO currency code.
 */
function formatMoney(amount, currencyCode) {
  const value = Number(amount);
  const code = String(currencyCode || "").toUpperCase();

  if (!Number.isFinite(value)) return "—";

  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: code,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(value);
  } catch {
    const formatted = value.toLocaleString("en-US", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return code ? `${formatted} ${code}` : formatted;
  }
}

/**
 * Render the loading state inside the budget container.
 */
function renderBudgetLoading(container) {
  if (!container) return;
  container.innerHTML = `
    <div class="dw-card bd-card">
      <h3>Budget &amp; Currency Conversion</h3>
      <p class="bd-muted">Fetching live exchange rate and calculating budget breakdown…</p>
    </div>`;
}

/**
 * Render an error message inside the budget container.
 */
function renderBudgetError(message, container) {
  if (!container) return;
  container.innerHTML = `
    <div class="dw-card dw-error bd-card">
      <h3>Budget &amp; Currency Conversion</h3>
      <p>⚠️ ${escapeBudgetHtml(message)}</p>
    </div>`;
}

/**
 * Render converted budget summary, SVG donut chart, and category breakdown into the dashboard container.
 */
function renderBudget(result, destinationData, container) {
  if (!container) return;

  const originalFormatted = formatMoney(result.originalAmount, result.fromCurrency);
  const convertedFormatted = formatMoney(result.convertedAmount, result.toCurrency);
  const rateFormatted = result.rate.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4
  });

  const destCurrencyLabel = destinationData?.currencyName
    ? `${result.toCurrency} — ${destinationData.currencyName}`
    : result.toCurrency;

  const rateNote = result.sameCurrency
    ? `Same currency (${escapeBudgetHtml(result.fromCurrency)}) — no conversion API call needed`
    : `1 ${escapeBudgetHtml(result.fromCurrency)} = ${escapeBudgetHtml(rateFormatted)} ${escapeBudgetHtml(result.toCurrency)}${result.rateDate ? ` · Rate date: ${escapeBudgetHtml(result.rateDate)}` : ""}`;

  // Build SVG donut chart segments
  const radius = 56;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  const donutSegments = result.breakdown
    .map((item) => {
      const segLength = (item.percentage / 100) * circumference;
      const dashArray = `${segLength.toFixed(2)} ${(circumference - segLength).toFixed(2)}`;
      const dashOffset = (-offset).toFixed(2);
      offset += segLength;
      return `<circle
        class="bd-donut-seg"
        data-cat="${escapeBudgetHtml(item.id)}"
        cx="72"
        cy="72"
        r="${radius}"
        fill="transparent"
        stroke="${escapeBudgetHtml(item.color || "#163D35")}"
        stroke-width="18"
        stroke-dasharray="${dashArray}"
        stroke-dashoffset="${dashOffset}"
      />`;
    })
    .join("");

  const breakdownHtml = result.breakdown
    .map((item) => `
      <div class="bd-cat" data-cat="${escapeBudgetHtml(item.id)}" tabindex="0">
        <div class="bd-cat-head">
          <span class="bd-cat-name">
            <span class="bd-dot" style="background: ${escapeBudgetHtml(item.color || "#163D35")}"></span>
            ${item.icon} ${escapeBudgetHtml(item.label)}
          </span>
          <span class="bd-cat-pct">${item.percentage}%</span>
        </div>
        <div class="bd-bar" aria-hidden="true">
          <div class="bd-bar-fill" style="width: ${item.percentage}%; background: ${escapeBudgetHtml(item.color || "#163D35")}"></div>
        </div>
        <div class="bd-cat-amount">${escapeBudgetHtml(formatMoney(item.amount, result.toCurrency))}</div>
      </div>`)
    .join("");

  container.innerHTML = `
    <div class="dw-card bd-card">
      <div class="bd-header">
        <div>
          <h3>Budget &amp; Currency Conversion</h3>
          <p class="bd-muted">Destination currency: <b>${escapeBudgetHtml(destCurrencyLabel)}</b></p>
        </div>
        <span class="bd-badge">${result.sameCurrency ? "1:1 Match" : "Frankfurter Live Rate"}</span>
      </div>

      <div class="bd-summary">
        <div class="bd-metric">
          <span class="bd-metric-label">Original Budget (${escapeBudgetHtml(result.fromCurrency)})</span>
          <strong class="bd-metric-value">${escapeBudgetHtml(originalFormatted)}</strong>
          <span class="bd-metric-sub">Your entered travel budget</span>
        </div>
        <div class="bd-metric bd-metric-highlight">
          <span class="bd-metric-label">Converted Budget (${escapeBudgetHtml(result.toCurrency)})</span>
          <strong class="bd-metric-value">${escapeBudgetHtml(convertedFormatted)}</strong>
          <span class="bd-metric-sub">Ready to spend locally</span>
        </div>
        <div class="bd-metric">
          <span class="bd-metric-label">Exchange Rate</span>
          <strong class="bd-metric-value bd-rate-value">1 ${escapeBudgetHtml(result.fromCurrency)} = ${escapeBudgetHtml(rateFormatted)} ${escapeBudgetHtml(result.toCurrency)}</strong>
          <span class="bd-metric-sub">${rateNote}</span>
        </div>
      </div>

      <div class="bd-visual-layout">
        <div class="bd-chart-panel" aria-label="Budget allocation donut chart">
          <div class="bd-donut-wrap">
            <svg class="bd-donut-svg" viewBox="0 0 144 144" role="img" aria-label="Budget split 40% Accommodation, 25% Food, 20% Transportation, 15% Activities">
              <circle cx="72" cy="72" r="${radius}" fill="transparent" stroke="rgba(38,51,44,0.08)" stroke-width="18" />
              <g transform="rotate(-90 72 72)">
                ${donutSegments}
              </g>
            </svg>
            <div class="bd-donut-center">
              <span class="bd-donut-label">Total Split</span>
              <strong class="bd-donut-value">100%</strong>
            </div>
          </div>
          <p class="bd-chart-caption">Hover a slice or card to inspect each category</p>
        </div>

        <div class="bd-breakdown-panel">
          <div class="bd-breakdown-header">
            <h4>Suggested Budget Breakdown (100%)</h4>
            <span class="bd-muted">Calculated in ${escapeBudgetHtml(result.toCurrency)}</span>
          </div>

          <div class="bd-breakdown-grid">
            ${breakdownHtml}
          </div>
        </div>
      </div>
    </div>`;

  // Interactive hover/focus syncing between breakdown cards and donut segments
  const centerLabel = container.querySelector(".bd-donut-label");
  const centerValue = container.querySelector(".bd-donut-value");
  const cards = container.querySelectorAll(".bd-cat");
  const segs = container.querySelectorAll(".bd-donut-seg");

  const resetFocus = () => {
    cards.forEach((el) => el.classList.remove("is-active"));
    segs.forEach((el) => el.classList.remove("is-active"));
    if (centerLabel) centerLabel.textContent = "Total Split";
    if (centerValue) centerValue.textContent = "100%";
  };

  const highlightCategory = (catId) => {
    const item = result.breakdown.find((b) => b.id === catId);
    if (!item) return;
    cards.forEach((el) => el.classList.toggle("is-active", el.dataset.cat === catId));
    segs.forEach((el) => el.classList.toggle("is-active", el.dataset.cat === catId));
    if (centerLabel) centerLabel.textContent = item.label;
    if (centerValue) centerValue.textContent = `${item.percentage}%`;
  };

  cards.forEach((card) => {
    card.addEventListener("mouseenter", () => highlightCategory(card.dataset.cat));
    card.addEventListener("focus", () => highlightCategory(card.dataset.cat));
    card.addEventListener("mouseleave", resetFocus);
    card.addEventListener("blur", resetFocus);
  });

  segs.forEach((seg) => {
    seg.addEventListener("mouseenter", () => highlightCategory(seg.dataset.cat));
    seg.addEventListener("mouseleave", resetFocus);
  });
}

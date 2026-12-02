/* ============================================================
 *  app.js  —  Main Dashboard & Integration Controller
 *  Owner: Student 2 (Integration of Student 1 + Student 2 + Student 3)
 * ============================================================
 *  Preserves 100% of Student 1 & Student 3 API functions while
 *  delivering a cohesive destination hero, landmark photography,
 *  interactive charts, favorites, and unified map navigation.
 * ============================================================ */

(() => {
  const FAVORITES_STORAGE_KEY = "stp_favorite_attractions_v1";

  const form = document.getElementById("trip-form");
  const cityInput = document.getElementById("dw-city");
  const cityList = document.getElementById("dw-city-list");
  const dateInput = document.getElementById("dw-date");
  const budgetInput = document.getElementById("budget-amount");
  const currencySelect = document.getElementById("budget-currency");
  const formInterestSelect = document.getElementById("trip-interest");
  const submitBtn = document.getElementById("plan-submit");
  const formStatus = document.getElementById("form-status");

  const welcomeState = document.getElementById("welcome-state");
  const dashboard = document.getElementById("dashboard");
  const destBox = document.getElementById("dw-destination");
  const weatherBox = document.getElementById("dw-weather");
  const budgetBox = document.getElementById("budget-output");

  // Hero elements
  const heroMedia = document.getElementById("hero-media");
  const heroDatePill = document.getElementById("hero-date-pill");
  const heroFlagWrap = document.getElementById("hero-flag-wrap");
  const heroTitle = document.getElementById("hero-title");
  const heroSubtitle = document.getElementById("hero-subtitle");
  const heroExtract = document.getElementById("hero-extract");
  const kpiWeather = document.getElementById("kpi-weather");
  const kpiBudget = document.getElementById("kpi-budget");
  const kpiRate = document.getElementById("kpi-rate");
  const kpiSights = document.getElementById("kpi-sights");

  // Landmark highlights strip
  const highlightsWrap = document.getElementById("landmark-highlights");
  const highlightsGrid = document.getElementById("landmark-highlights-grid");

  // Attractions & Map elements
  const attractionsTitle = document.getElementById("attractions-title");
  const weatherHintEl = document.getElementById("weather-activity-hint");
  const interestFilter = document.getElementById("interest");
  const filterPills = document.querySelectorAll(".stp-pill");
  const attractionsStatus = document.getElementById("attractions-status");
  const attractionsList = document.getElementById("attractions");
  const favCountBadge = document.getElementById("favorites-count-badge");
  const pillFavCount = document.getElementById("pill-fav-count");
  const sidebarFavBtn = document.getElementById("sidebar-favorites-btn");

  // Quick-pick chips & sidebar navigation
  const quickPickChips = document.querySelectorAll(".stp-chip");
  const navLinks = document.querySelectorAll(".stp-nav-link");

  let isSubmitting = false;
  let activeDestination = null;
  let loadedPlaces = [];
  let nearbyPhotos = [];
  let activeFilter = "all";
  let map = null;
  let markers = null;
  let markerByPlaceId = new Map();
  let favorites = loadFavorites();

  /* ---------------- Initialization ---------------- */

  const dateRange = getForecastDateRange();
  dateInput.min = dateRange.min;
  dateInput.value = dateRange.min;

  const getSelectedCity = attachCityAutocomplete(cityInput, cityList);

  initCurrencyDropdown();
  initMap();
  updateFavoriteCounts();
  initNavigation();

  function initMap() {
    if (typeof L === "undefined") {
      attractionsStatus.textContent =
        "Interactive map could not be loaded (Leaflet library unavailable).";
      return;
    }

    map = L.map("map").setView([41.0082, 28.9784], 13);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
    markers = L.layerGroup().addTo(map);
  }

  async function initCurrencyDropdown() {
    const previousValue = currencySelect.value || "USD";
    const currencies = await fetchSupportedCurrencies();

    currencySelect.replaceChildren();
    for (const item of currencies) {
      const option = document.createElement("option");
      option.value = item.code;
      option.textContent = `${item.code} — ${item.name}`;
      currencySelect.append(option);
    }

    if (currencies.some((c) => c.code === previousValue)) {
      currencySelect.value = previousValue;
    }
  }

  function initNavigation() {
    navLinks.forEach((link) => {
      link.addEventListener("click", () => {
        navLinks.forEach((l) => l.classList.remove("is-active"));
        link.classList.add("is-active");
      });
    });

    quickPickChips.forEach((chip) => {
      chip.addEventListener("click", () => {
        cityInput.value = chip.dataset.city || "";
        if (!budgetInput.value) {
          budgetInput.value = "1000";
        }
        cityInput.focus();
      });
    });

    sidebarFavBtn.addEventListener("click", () => {
      const section = document.getElementById("attractions-section");
      if (dashboard.hidden) {
        setFormStatus("Plan a trip first to browse and filter your saved attractions.", "loading");
        cityInput.focus();
        return;
      }
      setActiveFilter("favorites");
      section?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  /* ---------------- Favorites Persistence ---------------- */

  function loadFavorites() {
    try {
      const raw = localStorage.getItem(FAVORITES_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return new Set(Array.isArray(parsed) ? parsed : []);
    } catch {
      return new Set();
    }
  }

  function saveFavorites() {
    try {
      localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify([...favorites]));
    } catch {
      // Ignore storage quota errors
    }
    updateFavoriteCounts();
  }

  function updateFavoriteCounts() {
    const count = favorites.size;
    if (favCountBadge) favCountBadge.textContent = String(count);
    if (pillFavCount) pillFavCount.textContent = String(count);
  }

  /* ---------------- Status & Hero Helpers ---------------- */

  function setFormStatus(message, type = "") {
    if (!message) {
      formStatus.hidden = true;
      formStatus.textContent = "";
      formStatus.className = "stp-banner";
      return;
    }
    formStatus.hidden = false;
    formStatus.textContent = message;
    formStatus.className = type ? `stp-banner stp-banner-${type}` : "stp-banner";
  }

  function renderHeroSkeleton(destData) {
    heroMedia.style.backgroundImage = "";
    heroMedia.classList.remove("has-photo");

    heroDatePill.textContent = `Travel Date: ${destData.travelDate}`;
    heroTitle.textContent = destData.city;
    heroSubtitle.textContent = [destData.country, destData.continent].filter(Boolean).join(" · ");
    heroExtract.textContent = "";

    heroFlagWrap.replaceChildren();
    if (destData.flagUrl) {
      const flagImg = document.createElement("img");
      flagImg.src = destData.flagUrl;
      flagImg.alt = `Flag of ${destData.country}`;
      heroFlagWrap.append(flagImg);
    } else if (destData.flagEmoji) {
      const emoji = document.createElement("span");
      emoji.className = "stp-hero-flag-emoji";
      emoji.textContent = destData.flagEmoji;
      heroFlagWrap.append(emoji);
    }

    if (destData.forecastAvailable && destData.weather) {
      kpiWeather.textContent = `${destData.weather.icon} ${destData.weather.temperature}°C · ${destData.weather.condition}`;
    } else {
      kpiWeather.textContent = "Beyond 16-day forecast";
    }

    kpiBudget.textContent = "Calculating…";
    kpiRate.textContent = "Fetching…";
    kpiSights.textContent = "Searching…";
  }

  function applyHeroMedia(media) {
    if (!media) return;
    if (media.imageUrl || media.thumbUrl) {
      const photoUrl = media.imageUrl || media.thumbUrl;
      const preloader = new Image();
      preloader.onload = () => {
        heroMedia.style.backgroundImage = `url("${photoUrl.replaceAll('"', '\\"')}")`;
        heroMedia.classList.add("has-photo");
      };
      preloader.src = photoUrl;
    }
    if (media.extract) {
      heroExtract.textContent = media.extract;
    }
  }

  function renderLandmarkHighlights(photos) {
    highlightsGrid.replaceChildren();
    const topPhotos = (photos || []).slice(0, 4);

    if (topPhotos.length === 0) {
      highlightsWrap.hidden = true;
      return;
    }

    for (const photo of topPhotos) {
      const card = document.createElement("button");
      card.type = "button";
      card.className = "stp-highlight-item";

      const img = document.createElement("img");
      img.src = photo.imageUrl;
      img.alt = photo.title;
      img.loading = "lazy";

      const caption = document.createElement("div");
      caption.className = "stp-highlight-caption";
      const titleEl = document.createElement("strong");
      titleEl.textContent = photo.title;
      const descEl = document.createElement("span");
      descEl.textContent = photo.description || "View on map";
      caption.append(titleEl, descEl);

      card.append(img, caption);
      card.addEventListener("click", () => {
        if (map && Number.isFinite(photo.latitude) && Number.isFinite(photo.longitude)) {
          document.getElementById("map")?.scrollIntoView({ behavior: "smooth", block: "center" });
          map.setView([photo.latitude, photo.longitude], 15, { animate: true });
        }
      });

      highlightsGrid.append(card);
    }

    highlightsWrap.hidden = false;
  }

  function updateWeatherActivityHint(destData) {
    if (!destData.forecastAvailable || !destData.weather) {
      weatherHintEl.hidden = true;
      weatherHintEl.textContent = "";
      weatherHintEl.className = "stp-weather-hint";
      return;
    }

    weatherHintEl.hidden = false;
    if (destData.weather.isOutdoorFriendly) {
      weatherHintEl.className = "stp-weather-hint stp-weather-hint-good";
      weatherHintEl.textContent =
        `✅ Weather looks great for outdoor sightseeing in ${destData.city} (${destData.weather.condition}, ${destData.weather.temperature}°C).`;
    } else {
      weatherHintEl.className = "stp-weather-hint stp-weather-hint-indoor";
      weatherHintEl.textContent =
        `☔ Forecast suggests indoor-friendly places like museums in ${destData.city} (${destData.weather.condition}, ${destData.weather.rainProbability ?? 0}% rain chance).`;
    }
  }

  /* ---------------- Attractions Enhancement & Filtering ---------------- */

  function getActiveOtmKey() {
    return (typeof CONFIG !== "undefined" && CONFIG.OPENTRIPMAP_API_KEY)
      ? CONFIG.OPENTRIPMAP_API_KEY.trim()
      : "";
  }

  function getCategoryIcon(kinds = []) {
    if (kinds.includes("museums")) return "🏛️";
    if (kinds.includes("historic")) return "🏰";
    if (kinds.includes("natural")) return "🌿";
    if (kinds.includes("amusements")) return "🎡";
    return "📍";
  }

  function setActiveFilter(nextFilter) {
    activeFilter = nextFilter;

    filterPills.forEach((pill) => {
      pill.classList.toggle("is-active", pill.dataset.filter === nextFilter);
    });

    if (nextFilter !== "favorites") {
      interestFilter.value = nextFilter;
      formInterestSelect.value = nextFilter;
    }

    if (loadedPlaces.length > 0 || activeFilter === "favorites") {
      updateAttractionsView();
    }
  }

  /**
   * Non-destructively decorate the <li> cards rendered by Student 3's renderAttractions()
   * with real landmark photography, descriptions, category chips, favorites, and map focus.
   */
  function decorateAttractionCards(visiblePlaces) {
    const cards = [...attractionsList.children];

    // Map Student 3's created Leaflet markers by place id/index
    markerByPlaceId = new Map();
    if (markers && typeof markers.getLayers === "function") {
      const markerLayers = markers.getLayers();
      visiblePlaces.forEach((place, idx) => {
        if (place.id && markerLayers[idx]) {
          markerByPlaceId.set(place.id, markerLayers[idx]);
        }
      });
    }

    cards.forEach((card, index) => {
      const place = visiblePlaces[index];
      if (!place) return;

      const titleEl = card.querySelector("strong");
      const rawCategoryEl = card.querySelector("p");
      const detailsBtn = card.querySelector(".at-details-button");
      const detailsEl = card.querySelector(".at-details");

      const matched = matchPlaceMedia(place, nearbyPhotos);

      // Build photo / fallback media banner
      const mediaWrap = document.createElement("div");
      mediaWrap.className = "at-card-media";

      const setCardPhoto = (src) => {
        const existingFav = mediaWrap.querySelector(".at-fav-btn");
        mediaWrap.replaceChildren();
        const img = document.createElement("img");
        img.src = src;
        img.alt = place.name;
        img.loading = "lazy";
        img.addEventListener("error", () => {
          img.replaceWith(createFallbackMedia(place));
        });
        mediaWrap.append(img);
        if (existingFav) mediaWrap.append(existingFav);
      };

      if (matched?.imageUrl) {
        setCardPhoto(matched.imageUrl);
      } else {
        mediaWrap.append(createFallbackMedia(place));
      }

      // Favorite toggle button
      if (place.id) {
        const favBtn = document.createElement("button");
        favBtn.type = "button";
        const isFav = favorites.has(place.id);
        favBtn.className = `at-fav-btn${isFav ? " is-favorited" : ""}`;
        favBtn.setAttribute("aria-label", isFav ? `Remove ${place.name} from favorites` : `Save ${place.name} to favorites`);
        favBtn.setAttribute("aria-pressed", String(isFav));
        favBtn.textContent = isFav ? "♥" : "♡";

        favBtn.addEventListener("click", () => {
          if (favorites.has(place.id)) {
            favorites.delete(place.id);
          } else {
            favorites.add(place.id);
          }
          saveFavorites();
          const nowFav = favorites.has(place.id);
          favBtn.classList.toggle("is-favorited", nowFav);
          favBtn.setAttribute("aria-pressed", String(nowFav));
          favBtn.textContent = nowFav ? "♥" : "♡";
          if (activeFilter === "favorites") {
            updateAttractionsView();
          }
        });

        mediaWrap.append(favBtn);
      }

      // Build clean card body while keeping Student 3's elements intact
      const bodyWrap = document.createElement("div");
      bodyWrap.className = "at-card-body";

      if (titleEl) bodyWrap.append(titleEl);

      if (matched?.description) {
        const desc = document.createElement("p");
        desc.className = "at-card-desc";
        desc.textContent = matched.description;
        bodyWrap.append(desc);
      }

      // Format categories as clean pills
      if (rawCategoryEl) rawCategoryEl.remove();
      const visibleKinds = (place.kinds || []).slice(0, 3);
      if (visibleKinds.length > 0) {
        const tagsWrap = document.createElement("div");
        tagsWrap.className = "at-tags";
        for (const kind of visibleKinds) {
          const tag = document.createElement("span");
          tag.className = "at-tag";
          tag.textContent = kind.replaceAll("_", " ");
          tagsWrap.append(tag);
        }
        bodyWrap.append(tagsWrap);
      }

      // Actions row: Student 3's View Details + Locate on Map
      const actionsWrap = document.createElement("div");
      actionsWrap.className = "at-card-actions";
      if (detailsBtn) actionsWrap.append(detailsBtn);

      if (map && Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) {
        const locateBtn = document.createElement("button");
        locateBtn.type = "button";
        locateBtn.className = "at-locate-btn";
        locateBtn.textContent = "📍 Map";
        locateBtn.addEventListener("click", () => {
          document.getElementById("map")?.scrollIntoView({ behavior: "smooth", block: "center" });
          map.setView([place.latitude, place.longitude], 16, { animate: true });
          const targetMarker = place.id ? markerByPlaceId.get(place.id) : null;
          if (targetMarker && typeof targetMarker.openPopup === "function") {
            targetMarker.openPopup();
          }
        });
        actionsWrap.append(locateBtn);
      }

      bodyWrap.append(actionsWrap);
      if (detailsEl) {
        bodyWrap.append(detailsEl);

        // If Student 3's View Details loads a real OpenTripMap photo and card didn't have one,
        // promote it to the card header too!
        if (!matched?.imageUrl && typeof MutationObserver !== "undefined") {
          const observer = new MutationObserver(() => {
            const loadedImg = detailsEl.querySelector("img");
            if (loadedImg?.src) {
              setCardPhoto(loadedImg.src);
              observer.disconnect();
            }
          });
          observer.observe(detailsEl, { childList: true, subtree: true });
        }
      }

      card.replaceChildren(mediaWrap, bodyWrap);
    });
  }

  function createFallbackMedia(place) {
    const fallback = document.createElement("div");
    fallback.className = "at-card-fallback";
    const icon = document.createElement("span");
    icon.className = "at-card-fallback-icon";
    icon.textContent = getCategoryIcon(place.kinds);
    const label = document.createElement("span");
    label.className = "at-card-fallback-label";
    label.textContent = (place.kinds?.[0] || "Landmark").replaceAll("_", " ");
    fallback.append(icon, label);
    return fallback;
  }

  function updateAttractionsView() {
    const visiblePlaces = activeFilter === "favorites"
      ? loadedPlaces.filter((place) => place.id && favorites.has(place.id))
      : filterAttractions(loadedPlaces, activeFilter);

    const apiKey = getActiveOtmKey();

    if (markers) {
      renderAttractions(visiblePlaces, attractionsList, markers, apiKey);
    } else {
      renderAttractions(visiblePlaces, attractionsList, { clearLayers() {}, addLayer() {} }, apiKey);
    }

    decorateAttractionCards(visiblePlaces);

    if (loadedPlaces.length === 0) {
      attractionsStatus.textContent = activeDestination
        ? `No tourist attractions were found near ${activeDestination.city}.`
        : "No attractions found.";
      return;
    }

    if (visiblePlaces.length === 0) {
      attractionsStatus.textContent = activeFilter === "favorites"
        ? "No saved favorites in this destination yet. Click ♥ on any attraction card to save it."
        : `No attractions match the selected filter. Try "All Attractions".`;
      return;
    }

    attractionsStatus.textContent = `Showing ${visiblePlaces.length} of ${loadedPlaces.length} nearby attractions.`;
  }

  // Sync form interest dropdown, toolbar select, and filter pills
  formInterestSelect.addEventListener("change", () => {
    setActiveFilter(formInterestSelect.value);
  });

  interestFilter.addEventListener("change", () => {
    setActiveFilter(interestFilter.value);
  });

  filterPills.forEach((pill) => {
    pill.addEventListener("click", () => {
      setActiveFilter(pill.dataset.filter || "all");
    });
  });

  /* ---------------- Attractions Loader ---------------- */

  async function loadAttractionsForDestination(destData) {
    const apiKey = getActiveOtmKey();
    loadedPlaces = [];
    interestFilter.disabled = true;
    attractionsList.replaceChildren();
    if (markers) markers.clearLayers();

    attractionsTitle.textContent = `Tourist Attractions in ${destData.city}`;
    updateWeatherActivityHint(destData);

    if (map) {
      map.setView([destData.latitude, destData.longitude], 13);
      setTimeout(() => map.invalidateSize(), 60);
    }

    if (!apiKey) {
      kpiSights.textContent = "Key missing";
      attractionsStatus.textContent = "OpenTripMap API key is missing in js/config.js.";
      return { loaded: false, skipped: true };
    }

    attractionsStatus.textContent = `Loading tourist attractions near ${destData.city}…`;

    try {
      const [placesResult, landmarkPhotosResult] = await Promise.allSettled([
        fetchAttractions({
          latitude: destData.latitude,
          longitude: destData.longitude,
          apiKey
        }),
        fetchNearbyLandmarkPhotos(destData.latitude, destData.longitude)
      ]);

      nearbyPhotos = landmarkPhotosResult.status === "fulfilled" ? landmarkPhotosResult.value : [];
      renderLandmarkHighlights(nearbyPhotos);

      if (placesResult.status === "rejected") {
        throw placesResult.reason;
      }

      loadedPlaces = placesResult.value;
      kpiSights.textContent = `${loadedPlaces.length} places`;
      interestFilter.disabled = loadedPlaces.length === 0;
      setActiveFilter(formInterestSelect.value || "all");
      return { loaded: true, count: loadedPlaces.length };
    } catch (err) {
      kpiSights.textContent = "Unavailable";
      const hint = /401|403/.test(err.message)
        ? " Check CONFIG.OPENTRIPMAP_API_KEY in js/config.js."
        : "";
      attractionsStatus.textContent = `⚠️ ${err.message}${hint}`;
      return { loaded: false, error: err.message };
    }
  }

  /* ---------------- Main Trip Submission Workflow ---------------- */

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const selectedCity = getSelectedCity();
    const rawCity = cityInput.value.trim();
    if (!selectedCity && rawCity.length < 2) {
      setFormStatus("Please enter a valid destination city (at least 2 characters).", "error");
      cityInput.focus();
      return;
    }

    const travelDate = dateInput.value;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(travelDate)) {
      setFormStatus("Please choose a valid travel date.", "error");
      dateInput.focus();
      return;
    }
    if (travelDate < dateRange.min) {
      setFormStatus("The travel date cannot be in the past.", "error");
      dateInput.focus();
      return;
    }

    const budgetValidation = validateBudgetInput(budgetInput.value, currencySelect.value);
    if (!budgetValidation.valid) {
      setFormStatus(budgetValidation.error, "error");
      budgetInput.focus();
      return;
    }

    isSubmitting = true;
    submitBtn.disabled = true;
    const submitLabel = submitBtn.querySelector("span");
    if (submitLabel) submitLabel.textContent = "Planning…";
    setFormStatus("Fetching destination details, weather, exchange rates, photos, and attractions…", "loading");

    welcomeState.hidden = true;
    dashboard.hidden = false;
    highlightsWrap.hidden = true;
    destBox.innerHTML = `<div class="dw-card">Searching destination…</div>`;
    weatherBox.innerHTML = `<div class="dw-card">Loading weather forecast…</div>`;
    renderBudgetLoading(budgetBox);
    if (map) {
      setTimeout(() => map.invalidateSize(), 60);
    }

    try {
      // 1) Student 1: Destination & Weather
      const cityArg = selectedCity || rawCity.split(",")[0].trim();
      const destData = await getDestinationData(cityArg, travelDate);
      activeDestination = destData;

      renderHeroSkeleton(destData);
      renderDestination(destData, destBox);
      renderWeather(destData, weatherBox);

      // 2) Parallel: Hero Photography + Student 2 Budget + Student 3 Attractions
      const [heroOutcome, budgetOutcome, attractionsOutcome] = await Promise.allSettled([
        fetchDestinationMedia(destData),
        convertTravelBudget({
          amount: budgetValidation.amount,
          fromCurrency: budgetValidation.currency,
          toCurrency: destData.currency
        }),
        loadAttractionsForDestination(destData)
      ]);

      if (heroOutcome.status === "fulfilled" && heroOutcome.value) {
        applyHeroMedia(heroOutcome.value);
      }

      let hasPartialError = false;

      if (budgetOutcome.status === "fulfilled") {
        const b = budgetOutcome.value;
        renderBudget(b, destData, budgetBox);
        kpiBudget.textContent = formatMoney(b.convertedAmount, b.toCurrency);
        kpiRate.textContent = b.sameCurrency
          ? `1:1 (${b.fromCurrency})`
          : `1 ${b.fromCurrency} = ${b.rate.toFixed(2)} ${b.toCurrency}`;
      } else {
        hasPartialError = true;
        renderBudgetError(budgetOutcome.reason.message, budgetBox);
        kpiBudget.textContent = "Unavailable";
        kpiRate.textContent = "Unavailable";
      }

      if (attractionsOutcome.status === "fulfilled" && attractionsOutcome.value?.error) {
        hasPartialError = true;
      } else if (attractionsOutcome.status === "rejected") {
        hasPartialError = true;
        attractionsStatus.textContent = `⚠️ ${attractionsOutcome.reason.message}`;
      }

      if (hasPartialError) {
        setFormStatus(
          `Loaded trip dashboard for ${destData.city}, ${destData.country} (some sections reported warnings below).`,
          "success"
        );
      } else {
        setFormStatus(
          `Trip dashboard ready for ${destData.city}, ${destData.country}!`,
          "success"
        );
      }
    } catch (err) {
      activeDestination = null;
      renderDestinationError(err.message, destBox);
      weatherBox.innerHTML = "";
      renderBudgetError("Waiting for a valid destination before converting budget.", budgetBox);
      attractionsList.replaceChildren();
      if (markers) markers.clearLayers();
      attractionsStatus.textContent = "";
      weatherHintEl.hidden = true;
      highlightsWrap.hidden = true;
      setFormStatus(err.message, "error");
    } finally {
      isSubmitting = false;
      submitBtn.disabled = false;
      if (submitLabel) submitLabel.textContent = "Plan My Trip";
    }
  });
})();

/* ============================================================
 *  media.js  —  Real travel photography & landmark enrichment
 *  Owner: Student 2 (Dashboard Redesign)
 * ============================================================
 *  Uses public, keyless Wikimedia / Wikipedia APIs (CORS-enabled):
 *    1) Wikipedia REST Summary API (destination hero image + overview)
 *    2) Wikipedia Geosearch API (nearby landmark thumbnails + descriptions)
 *  Never invents or hardcodes fake photo URLs; returns null if unavailable.
 * ============================================================ */

const destinationMediaCache = new Map();
const nearbyMediaCache = new Map();

function normalizePlaceName(name) {
  return String(name || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function approxDistanceMeters(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchWikipediaSummary(title) {
  const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replaceAll(" ", "_"))}`;
  const response = await fetch(url);
  if (!response.ok) return null;
  const data = await response.json().catch(() => null);
  if (!data || data.type === "disambiguation") return null;

  const imageUrl = data.originalimage?.source || data.thumbnail?.source || null;
  const thumbUrl = data.thumbnail?.source || data.originalimage?.source || null;
  return {
    title: data.title || title,
    imageUrl,
    thumbUrl,
    description: data.description || "",
    extract: data.extract || "",
    pageUrl: data.content_urls?.desktop?.page || ""
  };
}

/**
 * Fetch real destination hero photography and editorial overview for a city.
 * @returns {Promise<{title, imageUrl, thumbUrl, description, extract, pageUrl}|null>}
 */
async function fetchDestinationMedia(destData) {
  if (!destData?.city) return null;
  const cacheKey = `${destData.city}|${destData.country || ""}`;
  if (destinationMediaCache.has(cacheKey)) {
    return destinationMediaCache.get(cacheKey);
  }

  const candidates = [destData.city];
  if (destData.country) {
    candidates.push(`${destData.city}, ${destData.country}`);
  }

  let best = null;
  for (const candidate of candidates) {
    try {
      const summary = await fetchWikipediaSummary(candidate);
      if (summary && summary.imageUrl) {
        best = summary;
        break;
      }
      if (!best && summary) {
        best = summary;
      }
    } catch {
      // Ignore transient lookup errors and try fallback candidate
    }
  }

  destinationMediaCache.set(cacheKey, best);
  return best;
}

/**
 * Fetch real photos & short descriptions of nearby landmarks around coordinates.
 * @returns {Promise<Array<{title, imageUrl, description, latitude, longitude}>>}
 */
async function fetchNearbyLandmarkPhotos(latitude, longitude) {
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return [];
  const cacheKey = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  if (nearbyMediaCache.has(cacheKey)) {
    return nearbyMediaCache.get(cacheKey);
  }

  const url = new URL("https://en.wikipedia.org/w/api.php");
  url.search = new URLSearchParams({
    action: "query",
    generator: "geosearch",
    ggscoord: `${latitude}|${longitude}`,
    ggsradius: "5000",
    ggslimit: "50",
    prop: "pageimages|description|coordinates",
    pithumbsize: "640",
    format: "json",
    origin: "*"
  });

  try {
    const response = await fetch(url);
    if (!response.ok) return [];
    const data = await response.json();
    const pages = Object.values(data?.query?.pages || {});

    const items = pages
      .filter((page) => page?.thumbnail?.source && page?.title)
      .map((page) => ({
        title: page.title,
        normalizedTitle: normalizePlaceName(page.title),
        imageUrl: page.thumbnail.source,
        description: page.description || "",
        latitude: page.coordinates?.[0]?.lat ?? null,
        longitude: page.coordinates?.[0]?.lon ?? null
      }));

    nearbyMediaCache.set(cacheKey, items);
    return items;
  } catch {
    return [];
  }
}

/**
 * Match an OpenTripMap place against nearby Wikipedia landmark photos by name or proximity.
 */
function matchPlaceMedia(place, landmarkPhotos) {
  if (!place || !Array.isArray(landmarkPhotos) || landmarkPhotos.length === 0) {
    return null;
  }

  const targetName = normalizePlaceName(place.name);
  if (targetName) {
    const exactMatch = landmarkPhotos.find(
      (item) =>
        item.normalizedTitle === targetName ||
        (targetName.length >= 6 &&
          (item.normalizedTitle.includes(targetName) || targetName.includes(item.normalizedTitle)))
    );
    if (exactMatch) return exactMatch;
  }

  if (Number.isFinite(place.latitude) && Number.isFinite(place.longitude)) {
    let closest = null;
    let minDistance = 90; // meters
    for (const item of landmarkPhotos) {
      if (!Number.isFinite(item.latitude) || !Number.isFinite(item.longitude)) continue;
      const dist = approxDistanceMeters(place.latitude, place.longitude, item.latitude, item.longitude);
      if (dist < minDistance) {
        minDistance = dist;
        closest = item;
      }
    }
    if (closest) return closest;
  }

  return null;
}

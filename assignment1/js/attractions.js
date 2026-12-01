async function fetchAttractions({ latitude, longitude, apiKey }) {
  const url = new URL("https://api.opentripmap.com/0.1/en/places/radius");

  url.search = new URLSearchParams({
    lat: latitude,
    lon: longitude,
    radius: 5000,
    limit: 40,
    format: "json",
    apikey: apiKey
  });

  let response;

  try {
    response = await fetch(url);
  } catch {
    throw new Error("Could not connect to OpenTripMap. Check the Network tab.");
  }

  if (!response.ok) {
    throw new Error(`OpenTripMap request failed (HTTP ${response.status}).`);
  }

  const places = await response.json();

  if (!Array.isArray(places)) {
    throw new Error("OpenTripMap returned an unexpected response.");
  }

  return places
    .filter((place) => (
      place.name?.trim() &&
      Number.isFinite(place.point?.lat) &&
      Number.isFinite(place.point?.lon)
    ))
    .map((place) => ({
      id: place.xid,
      name: place.name.trim(),
      kinds: (place.kinds || "").split(",").filter(Boolean),
      latitude: place.point.lat,
      longitude: place.point.lon
    }));
}

function filterAttractions(places, kind) {
  return kind === "all"
    ? places
    : places.filter((place) => place.kinds.includes(kind));
}
function renderAttractions(places, list, markers, apiKey) {
  list.replaceChildren();
  markers.clearLayers();

  for (const place of places) {
    const card = document.createElement("li");
    const title = document.createElement("strong");
    const category = document.createElement("p");

    title.textContent = place.name;
    category.textContent = place.kinds
      .map((kind) => kind.replaceAll("_", " "))
      .join(" · ");

    card.append(title, category);

    if (place.id && apiKey) {
  const detailsButton = document.createElement("button");
  detailsButton.type = "button";
  detailsButton.className = "at-button at-details-button";
  detailsButton.textContent = "View Details";

  const details = document.createElement("div");
  details.className = "at-details";
  details.setAttribute("aria-live", "polite");

  detailsButton.addEventListener("click", async () => {
  detailsButton.disabled = true;
  detailsButton.textContent = "Loading details…";
  details.replaceChildren();

  try {
    const data = await fetchAttractionDetails(place.id, apiKey);

    const commonsImage = await resolveCommonsImage(data.image);

const photoUrls = [...new Set(
  [data.preview?.source, commonsImage, data.image]
    .filter((url) => typeof url === "string")
    .map((url) => url.trim().replace(/^http:\/\//i, "https://"))
    .filter((url) => /^https:\/\//i.test(url))
    .filter((url) => !url.startsWith("https://commons.wikimedia.org/wiki/"))
)];

    if (photoUrls.length > 0) {
      const image = document.createElement("img");
      image.alt = place.name;
      let photoIndex = 0;

      image.addEventListener("error", () => {
        photoIndex += 1;

        if (photoIndex < photoUrls.length) {
          image.src = photoUrls[photoIndex];
        } else {
          const message = document.createElement("p");
          message.textContent = "The photo could not be loaded.";
          image.replaceWith(message);
        }
      });

      details.append(image);
      image.src = photoUrls[0];
    } else {
      const message = document.createElement("p");
      message.textContent = "OpenTripMap has no photo for this attraction.";
      details.append(message);
    }

    const description = document.createElement("p");
    description.textContent =
      data.wikipedia_extracts?.text || "No description available.";
    details.append(description);
    detailsButton.remove();
  } catch (error) {
    details.textContent = error.message;
    detailsButton.textContent = "View Details";
    detailsButton.disabled = false;
  }
});

  card.append(detailsButton, details);
}
    list.append(card);

    const popup = document.createElement("span");
    popup.textContent = place.name;

    const marker = L.marker([place.latitude, place.longitude]);
    marker.bindPopup(popup);
    markers.addLayer(marker);
  }
}


async function fetchAttractionDetails(id, apiKey) {
  const url = new URL(
    `https://api.opentripmap.com/0.1/en/places/xid/${encodeURIComponent(id)}`
  );
  url.searchParams.set("apikey", apiKey);

  const response = await fetch(url);
  

  if (!response.ok) {
    throw new Error(`Could not load details (HTTP ${response.status}).`);
  }

  return response.json();
}

async function resolveCommonsImage(filePageUrl) {
  if (typeof filePageUrl !== "string") return null;

  try {
    const page = new URL(filePageUrl);
    const title = decodeURIComponent(page.pathname);

    if (
      page.hostname !== "commons.wikimedia.org" ||
      !title.startsWith("/wiki/File:")
    ) {
      return null;
    }

    const api = new URL("https://commons.wikimedia.org/w/api.php");
    api.search = new URLSearchParams({
      action: "query",
      titles: title.slice("/wiki/".length),
      prop: "imageinfo",
      iiprop: "url",
      format: "json",
      formatversion: "2",
      origin: "*"
    });

    const response = await fetch(api);
    if (!response.ok) return null;

    const data = await response.json();
    return data.query?.pages?.[0]?.imageinfo?.[0]?.url ?? null;
  } catch {
    return null;
  }
}
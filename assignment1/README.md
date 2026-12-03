# Smart Travel Planner ✈️🌍

**COM4381: Web Services Technologies — Project 1 (Consuming RESTful Web Service APIs)**  
Birzeit University · 1st Semester 2026/2027

## Group members

| Name | Student ID | Part |
|---|---|---|
| Hiba | 1220722 | Destination & Weather (REST Countries + Open-Meteo) |
| Amal | 1221630 | Tourist Attractions + Map (OpenTripMap) |
| Dalia | 1221592 | Budget & Currency + media + Dashboard (Frankfurter) |

## Description

Smart Travel Planner helps a traveler plan a trip from one page. The user enters
a destination city, a travel date, a budget and their interests. The app combines
public REST APIs to show the following:

- **Destination info** includes the country, flag, capital, currency, languages
  and population (*REST Countries v5*), plus the city's coordinates
  (*Open-Meteo Geocoding*).
- **Weather** includes the forecast for the travel date, a 16-day forecast and an
  outdoor-activity hint (*Open-Meteo Forecast*).
- **Budget** converts the traveler's budget to the local currency and splits it
  into categories (*Frankfurter*).
- **Tourist attractions** uses the selected city's coordinates to find nearby
  places (*OpenTripMap*). Attractions appear as cards and markers on a Leaflet
  map with OpenStreetMap tiles. The interest filter updates the cards and
  markers together. **View Details** loads the selected place's photo and
  description when available.

The frontend uses the JavaScript **Fetch API** to call the web services.

## APIs used

| API | Endpoint example | Key |
|---|---|---|
| Open-Meteo Geocoding | `GET https://geocoding-api.open-meteo.com/v1/search?name=Istanbul&count=5` | No |
| Open-Meteo Forecast | `GET https://api.open-meteo.com/v1/forecast?latitude=41.01&longitude=28.95&daily=...` | No |
| REST Countries v5 | `GET https://api.restcountries.com/countries/v5/codes.alpha_2/TR` | Free key |
| Frankfurter | `GET https://api.frankfurter.dev/...` | No |
| OpenTripMap — nearby attractions | `GET https://api.opentripmap.com/0.1/en/places/radius?...` | Free key |
| OpenTripMap — attraction details | `GET https://api.opentripmap.com/0.1/en/places/xid/{xid}?...` | Free key |
| Wikimedia Commons | `GET https://commons.wikimedia.org/w/api.php?action=query&prop=imageinfo&...` | No |

## How to run

1. Clone the repository, open `assignment1` in VS Code and install the
   **Live Server** extension.
2. To use REST Countries locally, set `REST_COUNTRIES_API_KEY` in `js/config.js`
   and allow `localhost` and `127.0.0.1` in the key's CORS settings.
3. To test **Destination & Weather**, right-click `student1-test.html` and choose
   **Open with Live Server**.
4. To test **Tourist Attractions & Map**, open `student3-test.html` with
   **Live Server**. Enter a city and your OpenTripMap key, then click
   **Show Attractions**. Try **Filter by Interest** and **View Details** on a card.
5. Once the team's dashboard is integrated, open `index.html` with Live Server.

Enter the OpenTripMap key in the test page and keep API key values out of Git.
Leaflet loads from a CDN, so there is no package installation step.

## Project structure

```text
assignment1/
├── index.html
├── student1-test.html
├── student3-test.html
├── css/
│   ├── attractions.css
│   └── destination.css
|   └── dashboard.css
├── js/
│   ├── apps.js
│   ├── attractions.js
│   ├── budget.js
│   ├── config.js
│   ├── destination.js
│   ├── media.js
│   ├── mockData.js
│   └── weather.js
├── postman/
│   ├── Student1_Destination_Weather.postman_collection.json
│   └── student1-requests.http
├── README.md
└── STUDENT1_NOTES.md
```

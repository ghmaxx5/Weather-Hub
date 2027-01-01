# Weather Hub

A weather app you can see, hear and plan around. Live at [weatherhubind.netlify.app](https://weatherhubind.netlify.app).

## What makes it different

- **Drag through the day.** One strip moves the sky, the light, the rain and the sound through the next 24 hours, or any day this week.
- **Hear it from where you are.** Real recordings of rain in the open, by a window, in a tent, in a car, under an umbrella or under trees, mixed live from the forecast. Includes a sleep timer.
- **A sky computed from the numbers.** Cloud cover, rain rate, wind, sun height and moon phase all come from the forecast. Rain runs down the glass and bends the numerals, and you can wipe the mist off with a finger.
- **Good time to...** The best hours to dry clothes, ride a two-wheeler, run, sit with chai or look at the stars.
- **Happening somewhere right now.** Step into a real thunderstorm, snowfall or clear night elsewhere.
- **Air quality on India's own scale.**

## Code

Plain HTML, CSS and JavaScript modules with no build step, all in `client/public`.

| File | Job |
| --- | --- |
| `js/sky.js` | WebGL2 renderer: clouds, sun, stars, rain, snow, lightning, drops on glass |
| `js/sound.js` | Loads, loops and mixes the recordings |
| `js/data.js` | Forecast, search, sun and moon position, advice |
| `js/app.js` | Interface |

Run it locally:

```bash
python3 -m http.server 8000 -d client/public
```

Open `http://localhost:8000/?demo` to use sample weather without calling the forecast service.

`netlify.toml` publishes `client/public`. The React files in `client/src` are an unused starter template.

## Before you earn from it

Open-Meteo's free service is for non-commercial use, and ads count as commercial, so the app carries none. Get a [paid plan](https://open-meteo.com/en/pricing) before adding any. Sound and font licences are in `client/public/credits.html`.

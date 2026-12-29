# UZ Transfers

Front-end of [uztransfers.com](https://uztransfers.com), a website for booking private car transfers in Uzbekistan.

## Features

- Booking form with route, vehicle and pick-up details
- Fixed prices for main routes, price on request for the others
- English, Russian and Uzbek versions
- Plain HTML, CSS and JavaScript with no build step; Supabase is optional

## Run locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000

## Setup

- `catalog.js`: vehicles, routes and prices
- `config.js`: contact details and, optionally, a Supabase URL and publishable key. Never commit a `service_role` key.

Phone numbers and email addresses in this repository are placeholders. Replace them in `config.js` and in the HTML pages.

## What is not included

The admin panel, images, fonts and most individual route pages are not included, so some links and images will not work in a local copy.

## Contributing

Issues and pull requests are welcome, especially for translations, accessibility and traveler safety information.

## License

The source code is under the MIT License. The UZ Transfers name, logo, texts and photos are not covered by it.

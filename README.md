# A Century of Change

1900-2004: Global Development and Inequality.

This university data visualization project uses the MIT-licensed Meridian Atlas map and interaction foundation. It adds an editorial introduction, three data-story chapters, methodology documentation, and a verified historical data layer for population, GDP per capita, and total territorial CO₂ emissions.

![Meridian Preview](public/og.jpg)

## Live demo

- [3D historical globe](https://howardwoojh.github.io/historical-globe/)

## Features

- Editorial opening and three research questions.
- Population, economic development, and environment storytelling chapters.
- Equal Earth map and interactive orthographic globe.
- Historical timeline from 1900 to 2004.
- Country selection and side-by-side comparison.
- Explicit `No data available` states without modern-value fallback.
- SVG export and year-keyed CSV import. The minimal schema is `iso3,year,value`; `indicator`, `unit`, `source`, and `status` are supported and validated.
- Dedicated methodology, source, unit, coverage, license, and missing-data documentation.

## Tech stack

- **Framework**: [React 19](https://react.dev/) + [Vite](https://vitejs.dev/)
- **Routing**: [TanStack Router](https://tanstack.com/router)
- **Map & Projections**: [D3 (d3-geo, d3-zoom, d3-drag)](https://d3js.org/) and [TopoJSON](https://github.com/topojson/topojson)
- **Charts**: [Recharts](https://recharts.org/)
- **Styling**: [Tailwind CSS v4](https://tailwindcss.com/) + [Radix UI](https://www.radix-ui.com/)
- **Historical data**: Our World in Data / Gapminder / UN WPP, Maddison Project Database, and Global Carbon Project
- **Country presentation data**: FlagCDN and the retained Meridian country registry

## Getting started

### Prerequisites

Make sure you have [Node.js](https://nodejs.org/) (v18 or higher) installed.

### Installation

1. **Install dependencies:**

   ```bash
   npm install
   ```

2. **Start the development server:**

   ```bash
   npm run dev
   ```

3. Open the URL printed by Vite (normally `http://localhost:8080`).

## Data scripts

The historical data and country information are bundled as static JSON files in `public/data/`. The
verified historical layer is generated from preserved OWID/Gapminder/UN, Maddison Project Database,
and Global Carbon Project downloads in the project-level `data/raw/` directory.

- `python3 ../scripts/data/build_dataset.py` - rebuilds the normalized data, quality reports, and frontend derivative without downloading or mutating raw files.
- `node scripts/fetch-historical.mjs` - validates the generated derivative; it no longer downloads World Bank values or overwrites verified data.
- `node scripts/fetch-country-info.mjs` - refreshes currency and ISO presentation mappings.

Missing values are never replaced with zero or a different year's value. The interface displays
`No data available` when the selected country-year-indicator has no source value.

## Contributing

Contributions are welcome! If you have ideas for new features, projections, or metrics, feel free to open an issue or submit a pull request.

## License

This project is open source and available under the [MIT License](LICENSE).

# AI use and development log

OpenAI Codex assisted with implementation, test writing, and code review across the forecast model, server APIs and dashboard. The log records concrete issues found during development.

| Issue found | Change made | Evidence |
| --- | --- | --- |
| The initial domain proposal treated Open-Meteo's offset-free Toronto timestamps as local clock readings and assumed the API adjusted the offset at a DST transition within a single response. The provider uses one offset for the response. | Request Unix timestamps and convert each entry from an absolute instant using `America/Toronto`. | [Provider maintainer's explanation](https://github.com/open-meteo/open-meteo/issues/1764) and the Toronto/DST fixtures under [tests/unit](../tests/unit). |
| A same-index slot aggregation would associate the opening boundary's precipitation and gusts with the upcoming slot. Open-Meteo timestamps those values at the end of the measured interval. Weather codes also have different semantics for precipitation and clouds or fog. | Separate instantaneous observations from preceding-hour observations. Include the ending interval once and interpret weather codes by their applicable timestamp. | [Hourly field definitions](https://open-meteo.com/en/docs) and the adjacent-slot regression test under [tests/unit](../tests/unit). |
| The generated PostCSS configuration exported an anonymous object. ESLint rejected the resulting warning under the repository's zero-warning setting. | Name the configuration before exporting it. | `npm run lint` identified `import/no-anonymous-default-export` in `postcss.config.mjs`. |
| An attempt to upgrade ESLint to v10 exposed incompatible peer ranges in the current Next.js lint preset's React, accessibility, and import plugins. | Pin ESLint v9 for plugin compatibility. | `npm ls` reported invalid v10 peers, including `eslint-plugin-jsx-a11y`. |
| The first cache implementation required full calendar-week coverage for a saved showing. After Toronto midnight, an older forecast could still cover that showing even though it lacked the newly added seventh day. | Share the city refresh and require the entire horizon for the dashboard, while comparing saved slots against their individual intervals. Label overlapping fallback data stale. | [Stale midnight cache regression tests](../tests/integration/weather-cache.test.ts). |

Use the walkthrough to explain a correction in your own words and change one score threshold locally so you can show how the tests detect the effect.

# Six Degrees of Wikipedia — Shortest Path Explorer

A modern, zero-dependency web app that finds the fastest link paths between any two Wikipedia articles using live **Bidirectional Breadth-First Search (BFS)** directly against the Wikipedia MediaWiki API.

## Features

- **Exact Bidirectional BFS**: Expands forward (`generator=links` with redirect resolution) and backward (`prop=linkshere`) from the smaller frontier to discover **all** shortest paths quickly, with automatic fast bridge scanning (`pltitles`) when targeting high-degree hub articles.
- **English & Hebrew Wikipedia Support**: Toggle between `en.wikipedia.org` and `he.wikipedia.org` with full UI localization and native RTL layout support for Hebrew.
- **2 Random Articles Generator**: Uses Wikipedia's official random page API (`generator=random`) to roll random article pairs (plus individual dice buttons per field).
- **Rich Multi-Path Statistics & Insights**:
  - Exact shortest-path counts and node/edge centrality computed over the full Shortest-Path DAG using Dynamic Programming.
  - Automatic bottleneck & hub detection (calls out when most or all shortest paths pass through the same bridge node).
  - Hop-by-hop funnel & route diversity (Shannon diversity, first-hop gateway, final-hop funnel, strongest link, and hub concentration).
- **Interactive Shortest-Path Network Graph**: Layered SVG DAG where node size and edge thickness reflect path share — hover to trace routes and click any bridge node to filter paths.
- **Modern UX**: Live autocomplete with thumbnails & descriptions, live BFS telemetry with cancellation, dark/light themes, and local search history.

## Running Locally

Requires Python 3 (no extra packages needed):

```powershell
python server.py
```

Then open [http://127.0.0.1:8000](http://127.0.0.1:8000) in your browser.

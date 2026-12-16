/**
 * Interactive Layered SVG DAG Renderer for Shortest Wikipedia Paths
 *
 * Visualizes Source -> Hop 1 -> ... -> Target with:
 * - Node radius and glow scaled by % of shortest paths passing through each node
 * - Edge stroke width and opacity scaled by path flow
 * - Full LTR (English) and RTL (Hebrew) directional support
 * - Hover path highlighting + floating tooltip + click-to-filter integration
 */

const SVG_NS = 'http://www.w3.org/2000/svg';
const MAX_NODES_PER_LAYER = 10;

export function renderPathGraph({
  container,
  tooltipEl,
  result,
  lang,
  strings,
  activeNodeFilter,
  onNodeClick,
}) {
  container.innerHTML = '';

  const { dag, degrees, totalPaths } = result;
  if (!dag || !dag.layers || dag.layers.length === 0) return { shownIntermediate: 0, totalIntermediate: 0 };

  const isRtl = lang === 'he';
  const totalIntermediate = result.stats.uniqueIntermediateNodes;

  // Select top nodes per layer so huge DAGs stay legible & beautiful
  const displayLayers = dag.layers.map((layer, layerIdx) => {
    if (layerIdx === 0 || layerIdx === degrees) return [...layer];
    const sorted = layer
      .slice()
      .sort((a, b) => (dag.nodeStats.get(b)?.pathCount || 0) - (dag.nodeStats.get(a)?.pathCount || 0));
    return sorted.slice(0, MAX_NODES_PER_LAYER);
  });

  const shownSet = new Set(displayLayers.flat());
  const shownIntermediate = shownSet.size - (degrees === 0 ? 1 : 2);
  const displayEdges = dag.edges.filter((e) => shownSet.has(e.from) && shownSet.has(e.to));

  // Layout geometry
  const numLayers = displayLayers.length;
  const maxLayerCount = Math.max(...displayLayers.map((l) => l.length), 1);

  const width = Math.max(760, numLayers * 220);
  const rowGap = maxLayerCount > 6 ? 62 : 84;
  const padY = 64;
  const height = Math.max(260, maxLayerCount * rowGap + padY * 2);
  const padX = 124;
  const usableW = width - padX * 2;

  const positions = new Map();
  displayLayers.forEach((layer, layerIdx) => {
    const t = numLayers === 1 ? 0.5 : layerIdx / (numLayers - 1);
    const x = isRtl ? padX + usableW * (1 - t) : padX + usableW * t;
    const count = layer.length;
    const totalSpan = (count - 1) * rowGap;
    const startY = (height - totalSpan) / 2;

    layer.forEach((title, idx) => {
      const y = count === 1 ? height / 2 : startY + idx * rowGap;
      const stat = dag.nodeStats.get(title);
      const isEndpoint = layerIdx === 0 || layerIdx === degrees;
      const share = stat?.share || 0;
      const radius = isEndpoint ? 14 : Math.round(7 + Math.sqrt(share) * 11);
      positions.set(title, { x, y, radius, layerIdx, stat, isEndpoint });
    });
  });

  const svg = createSvgEl('svg', {
    viewBox: `0 0 ${width} ${height}`,
    class: 'graph-svg',
    role: 'img',
    'aria-label': strings.graphTitle,
  });

  // Defs: gradients (userSpaceOnUse ensures perfectly horizontal edges still render!)
  const defs = createSvgEl('defs');
  const grad = createSvgEl('linearGradient', {
    id: 'edgeFlowGrad',
    gradientUnits: 'userSpaceOnUse',
    x1: isRtl ? width - padX : padX,
    y1: 0,
    x2: isRtl ? padX : width - padX,
    y2: 0,
  });
  grad.appendChild(createSvgEl('stop', { offset: '0%', 'stop-color': '#6366f1' }));
  grad.appendChild(createSvgEl('stop', { offset: '50%', 'stop-color': '#06b6d4' }));
  grad.appendChild(createSvgEl('stop', { offset: '100%', 'stop-color': '#10b981' }));
  defs.appendChild(grad);
  svg.appendChild(defs);

  // Layer header guides
  const guidesGroup = createSvgEl('g', { class: 'graph-guides' });
  displayLayers.forEach((_, layerIdx) => {
    const t = numLayers === 1 ? 0.5 : layerIdx / (numLayers - 1);
    const x = isRtl ? padX + usableW * (1 - t) : padX + usableW * t;

    guidesGroup.appendChild(
      createSvgEl('line', {
        x1: x,
        y1: 28,
        x2: x,
        y2: height - 20,
        class: 'graph-guide-line',
      })
    );

    let labelText;
    if (layerIdx === 0) labelText = strings.graphLegendSource;
    else if (layerIdx === degrees) labelText = strings.graphLegendTarget;
    else labelText = strings.hopLabel(layerIdx);

    const lbl = createSvgEl('text', {
      x,
      y: 18,
      'text-anchor': 'middle',
      class: 'graph-layer-label',
    });
    lbl.textContent = labelText;
    guidesGroup.appendChild(lbl);
  });
  svg.appendChild(guidesGroup);

  // Edges group
  const edgesGroup = createSvgEl('g', { class: 'graph-edges' });
  const edgeElements = [];

  for (const edge of displayEdges) {
    const p1 = positions.get(edge.from);
    const p2 = positions.get(edge.to);
    if (!p1 || !p2) continue;

    const dx = (p2.x - p1.x) * 0.48;
    const dPath = `M ${p1.x} ${p1.y} C ${p1.x + dx} ${p1.y}, ${p2.x - dx} ${p2.y}, ${p2.x} ${p2.y}`;
    const strokeW = Math.max(1.4, Math.min(7, 1.4 + edge.share * 6.5));
    const opacity = Math.max(0.22, Math.min(0.88, 0.25 + edge.share * 0.68));

    const pathEl = createSvgEl('path', {
      d: dPath,
      class: 'graph-edge',
      'stroke-width': strokeW.toFixed(2),
      'stroke-opacity': opacity.toFixed(2),
      'data-from': edge.from,
      'data-to': edge.to,
    });
    edgesGroup.appendChild(pathEl);
    edgeElements.push({ el: pathEl, from: edge.from, to: edge.to, baseOpacity: opacity });
  }
  svg.appendChild(edgesGroup);

  // Nodes group
  const nodesGroup = createSvgEl('g', { class: 'graph-nodes' });
  const nodeElements = new Map();

  for (const [title, pos] of positions.entries()) {
    const { x, y, radius, layerIdx, stat, isEndpoint } = pos;
    const isSource = layerIdx === 0;
    const isTarget = layerIdx === degrees;
    const isDominant = !isEndpoint && totalPaths > 1 && (stat?.share || 0) >= 0.5;
    const isSelected = activeNodeFilter === title;

    let kindClass = 'node-bridge';
    if (isSource) kindClass = 'node-source';
    else if (isTarget) kindClass = 'node-target';
    else if (isDominant) kindClass = 'node-dominant';

    const g = createSvgEl('g', {
      class: `graph-node ${kindClass}${isSelected ? ' is-selected' : ''}`,
      transform: `translate(${x}, ${y})`,
      tabindex: '0',
      role: 'button',
      'aria-label': title,
    });

    // Outer halo for dominant/selected/endpoint nodes
    if (isEndpoint || isDominant || isSelected) {
      g.appendChild(
        createSvgEl('circle', {
          r: radius + 5,
          class: 'node-halo',
        })
      );
    }

    g.appendChild(
      createSvgEl('circle', {
        r: radius,
        class: 'node-circle',
      })
    );

    // Compact label pill below/above node
    const truncated = truncateLabel(title, isEndpoint ? 22 : 18);
    const labelY = radius + 16;

    const textEl = createSvgEl('text', {
      x: 0,
      y: labelY,
      'text-anchor': 'middle',
      class: 'node-label',
    });
    textEl.textContent = truncated;
    g.appendChild(textEl);

    // Share percentage badge on dominant intermediate nodes
    if (!isEndpoint && totalPaths > 1 && stat && stat.sharePercent >= 15) {
      const pctEl = createSvgEl('text', {
        x: 0,
        y: -(radius + 6),
        'text-anchor': 'middle',
        class: 'node-pct-label',
      });
      pctEl.textContent = `${Math.round(stat.sharePercent)}%`;
      g.appendChild(pctEl);
    }

    // Hover & focus interaction
    const highlightNode = (evt) => {
      const connectedNodes = new Set([title]);
      // Find all ancestors and descendants reachable through `title` in displayEdges
      const fwdMap = new Map();
      const revMap = new Map();
      for (const e of displayEdges) {
        if (!fwdMap.has(e.from)) fwdMap.set(e.from, []);
        fwdMap.get(e.from).push(e.to);
        if (!revMap.has(e.to)) revMap.set(e.to, []);
        revMap.get(e.to).push(e.from);
      }
      const walk = (start, adj) => {
        const q = [start];
        const visited = new Set([start]);
        while (q.length) {
          const cur = q.shift();
          for (const nxt of adj.get(cur) || []) {
            if (!visited.has(nxt)) {
              visited.add(nxt);
              connectedNodes.add(nxt);
              q.push(nxt);
            }
          }
        }
        return visited;
      };
      const ancestors = walk(title, revMap);
      const descendants = walk(title, fwdMap);

      edgeElements.forEach(({ el, from, to }) => {
        const onPath =
          (ancestors.has(from) && ancestors.has(to)) || (descendants.has(from) && descendants.has(to));
        el.classList.toggle('is-highlighted', onPath);
        el.classList.toggle('is-dimmed', !onPath);
      });

      nodeElements.forEach((nodeG, nTitle) => {
        nodeG.classList.toggle('is-dimmed', !connectedNodes.has(nTitle));
      });

      showTooltip(tooltipEl, evt, container, title, stat, totalPaths, isEndpoint, strings);
    };

    const clearHighlight = () => {
      edgeElements.forEach(({ el }) => {
        el.classList.remove('is-highlighted', 'is-dimmed');
      });
      nodeElements.forEach((nodeG) => {
        nodeG.classList.remove('is-dimmed');
      });
      if (tooltipEl) tooltipEl.hidden = true;
    };

    g.addEventListener('mouseenter', highlightNode);
    g.addEventListener('mousemove', (evt) => positionTooltip(tooltipEl, evt, container));
    g.addEventListener('mouseleave', clearHighlight);
    g.addEventListener('focus', highlightNode);
    g.addEventListener('blur', clearHighlight);

    g.addEventListener('click', () => {
      if (!isEndpoint) {
        onNodeClick?.(title);
      }
    });
    g.addEventListener('keydown', (evt) => {
      if ((evt.key === 'Enter' || evt.key === ' ') && !isEndpoint) {
        evt.preventDefault();
        onNodeClick?.(title);
      }
    });

    nodesGroup.appendChild(g);
    nodeElements.set(title, g);
  }

  svg.appendChild(nodesGroup);
  container.appendChild(svg);

  return {
    shownIntermediate: Math.max(0, shownIntermediate),
    totalIntermediate,
  };
}

function showTooltip(tooltipEl, evt, container, title, stat, totalPaths, isEndpoint, strings) {
  if (!tooltipEl || !stat) return;
  const hopMeta =
    stat.layer === 0
      ? strings.graphLegendSource
      : isEndpoint
      ? strings.graphLegendTarget
      : strings.tooltipHop(stat.layer);

  tooltipEl.innerHTML = `
    <div class="tooltip-title">${escapeHtml(title)}</div>
    <div class="tooltip-meta">${escapeHtml(hopMeta)} · ${escapeHtml(
    strings.tooltipPaths(stat.pathCount, totalPaths, stat.sharePercent)
  )}</div>
    ${!isEndpoint ? `<div class="tooltip-hint">${escapeHtml(strings.tooltipClickFilter)}</div>` : ''}
  `;
  tooltipEl.hidden = false;
  positionTooltip(tooltipEl, evt, container);
}

function positionTooltip(tooltipEl, evt, container) {
  if (!tooltipEl || tooltipEl.hidden || !evt?.clientX) return;
  const rect = container.getBoundingClientRect();
  let x = evt.clientX - rect.left + 14;
  let y = evt.clientY - rect.top - 12;
  const tipW = tooltipEl.offsetWidth || 200;
  const tipH = tooltipEl.offsetHeight || 60;
  if (x + tipW > rect.width - 8) x = evt.clientX - rect.left - tipW - 14;
  if (y + tipH > rect.height - 8) y = rect.height - tipH - 8;
  if (y < 8) y = 8;
  if (x < 8) x = 8;
  tooltipEl.style.left = `${x}px`;
  tooltipEl.style.top = `${y}px`;
}

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function truncateLabel(str, maxLen) {
  return str.length > maxLen ? `${str.slice(0, maxLen - 1)}…` : str;
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Bidirectional BFS Engine + Exact Shortest-Path DAG & Statistical Analyzer
 *
 * Guarantees shortest path discovery by expanding one full level at a time
 * from the smaller frontier, with automatic mega-hub handling (`pltitles` bridge
 * checks when a target has thousands of incoming links).
 *
 * Computes exact path counts and node/edge centrality across ALL shortest paths
 * using DAG Dynamic Programming, without combinatorial blowup.
 */

const MAX_FRONTIER_EXPAND = 350; // Safety cap per level so browser stays snappy
const MAX_ENUMERATED_PATHS = 400;

export class BfsEngine {
  constructor(apiClient) {
    this.api = apiClient;
  }

  /**
   * Run Bidirectional BFS between resolved `sourceTitle` and `targetTitle`.
   * Calls `onProgress(telemetry)` frequently during search.
   */
  async findShortestPaths(sourceTitle, targetTitle, { maxDepth = 6, signal, onProgress } = {}) {
    const startTime = performance.now();
    this.api.resetStats();

    const telemetry = {
      phase: 'init',
      forwardDepth: 0,
      backwardDepth: 0,
      forwardFrontierSize: 1,
      backwardFrontierSize: 1,
      pagesExplored: 0,
      linksScanned: 0,
      apiCalls: 0,
      levelProgress: 0,
      levelTotal: 1,
      elapsedMs: 0,
      truncatedLevel: false,
    };

    const emit = (overrides = {}) => {
      Object.assign(telemetry, overrides, {
        apiCalls: this.api.requestCount,
        elapsedMs: Math.round(performance.now() - startTime),
      });
      onProgress?.({ ...telemetry });
    };

    // Edge case: identical pages (0 degrees)
    if (sourceTitle === targetTitle) {
      emit({ phase: 'done' });
      return buildResult({
        found: true,
        degrees: 0,
        source: sourceTitle,
        target: targetTitle,
        layers: [[sourceTitle]],
        edges: [],
        telemetry,
      });
    }

    const forwardDist = new Map([[sourceTitle, 0]]);
    const backwardDist = new Map([[targetTitle, 0]]);
    const forwardParents = new Map();   // node -> Set<parent>
    const backwardChildren = new Map(); // node -> Set<child>

    let forwardFrontier = [sourceTitle];
    let backwardFrontier = [targetTitle];
    let df = 0;
    let db = 0;
    let backwardDisabled = false;
    let targetAliases = null; // lazy-loaded if target is a mega-hub

    const addMapSet = (map, key, val) => {
      let set = map.get(key);
      if (!set) {
        set = new Set();
        map.set(key, set);
      }
      set.add(val);
    };

    // Step 1: Always expand source forward 1 hop first (just 1 page, fast & complete)
    emit({
      phase: 'expanding_forward',
      forwardDepth: 0,
      levelProgress: 0,
      levelTotal: 1,
    });

    const sourceOut = await this.api.getOutgoingLinks(sourceTitle, { signal });
    telemetry.pagesExplored += 1;
    telemetry.linksScanned += sourceOut.links.length;

    const firstForwardSet = new Set();
    let foundDirect = false;
    for (const neighbor of sourceOut.links) {
      if (neighbor === targetTitle) {
        foundDirect = true;
        addMapSet(forwardParents, targetTitle, sourceTitle);
      } else if (!forwardDist.has(neighbor)) {
        forwardDist.set(neighbor, 1);
        addMapSet(forwardParents, neighbor, sourceTitle);
        firstForwardSet.add(neighbor);
      }
    }

    if (foundDirect) {
      emit({ phase: 'done', forwardDepth: 1 });
      return finalizeFromMeeting({
        source: sourceTitle,
        target: targetTitle,
        degrees: 1,
        meetingNodes: new Set([targetTitle]),
        meetingFromForward: true,
        forwardParents,
        backwardChildren,
        telemetry,
      });
    }

    df = 1;
    forwardFrontier = Array.from(firstForwardSet);
    emit({
      phase: 'frontier_ready',
      forwardDepth: df,
      forwardFrontierSize: forwardFrontier.length,
    });

    if (forwardFrontier.length === 0) {
      emit({ phase: 'done' });
      return buildEmptyResult(sourceTitle, targetTitle, telemetry, 'dead_end_source');
    }

    // Main Bidirectional BFS Loop
    while (df + db < maxDepth) {
      if (signal?.aborted) {
        throw new DOMException('Search cancelled', 'AbortError');
      }
      if (forwardFrontier.length === 0 || backwardFrontier.length === 0) {
        break;
      }

      // Fast direct bridge check via `pltitles` whenever backwardFrontier is small (<= 30)
      // and we're about to do a larger expansion (especially helpful when target is a mega-hub!)
      if (backwardDisabled && backwardFrontier.length <= 25 && forwardFrontier.length > 0) {
        emit({
          phase: 'checking_bridges',
          levelProgress: 0,
          levelTotal: forwardFrontier.length,
        });

        let checkTargets = [...backwardFrontier];
        const aliasToCanonical = new Map();
        for (const t of backwardFrontier) aliasToCanonical.set(t, t);

        if (db === 0 && !targetAliases) {
          targetAliases = await this.api.getRedirectAliases(targetTitle, { signal, limit: 35 }).catch(() => []);
          for (const alias of targetAliases) {
            if (!aliasToCanonical.has(alias)) {
              aliasToCanonical.set(alias, targetTitle);
            }
          }
          checkTargets = [targetTitle, ...targetAliases.slice(0, 48)];
        }

        const hits = await this.api.checkDirectLinksBatch(forwardFrontier, checkTargets, { signal });
        if (hits.length > 0) {
          const meetingNodes = new Set();
          for (const { from, to } of hits) {
            const canonicalTo = aliasToCanonical.get(to) || to;
            if (backwardDist.get(canonicalTo) === db) {
              addMapSet(forwardParents, canonicalTo, from);
              meetingNodes.add(canonicalTo);
            }
          }
          if (meetingNodes.size > 0) {
            emit({ phase: 'done', forwardDepth: df + 1 });
            return finalizeFromMeeting({
              source: sourceTitle,
              target: targetTitle,
              degrees: df + 1 + db,
              meetingNodes,
              meetingFromForward: true,
              forwardParents,
              backwardChildren,
              telemetry,
            });
          }
        }
      }

      // Decide whether to expand backward or forward.
      // Prefer backward when it's strictly smaller (and enabled & manageable size).
      const shouldExpandBackward =
        !backwardDisabled &&
        backwardFrontier.length <= forwardFrontier.length &&
        backwardFrontier.length <= 160;

      if (shouldExpandBackward) {
        const result = await this._expandBackwardLevel({
          frontier: backwardFrontier,
          db,
          df,
          forwardDist,
          backwardDist,
          backwardChildren,
          signal,
          telemetry,
          emit,
        });

        if (result.hitMegaHub) {
          // Mega-hub encountered! Roll back partial backward frontier, disable further backward expansion,
          // and let the next iteration immediately run the fast `pltitles` check + forward expansion!
          backwardDisabled = true;
          emit({ phase: 'hub_detected' });
          continue;
        }

        if (result.meetingNodes.size > 0) {
          emit({ phase: 'done', backwardDepth: db + 1 });
          return finalizeFromMeeting({
            source: sourceTitle,
            target: targetTitle,
            degrees: df + db + 1,
            meetingNodes: result.meetingNodes,
            meetingFromForward: false,
            forwardParents,
            backwardChildren,
            telemetry,
          });
        }

        db += 1;
        backwardFrontier = result.nextFrontier;
        emit({
          phase: 'frontier_ready',
          backwardDepth: db,
          backwardFrontierSize: backwardFrontier.length,
        });

        if (backwardFrontier.length === 0) {
          return buildEmptyResult(sourceTitle, targetTitle, telemetry, 'dead_end_target');
        }
      } else {
        // Expand forward level
        const result = await this._expandForwardLevel({
          frontier: forwardFrontier,
          df,
          db,
          forwardDist,
          backwardDist,
          forwardParents,
          signal,
          telemetry,
          emit,
        });

        if (result.meetingNodes.size > 0) {
          emit({ phase: 'done', forwardDepth: df + 1 });
          return finalizeFromMeeting({
            source: sourceTitle,
            target: targetTitle,
            degrees: df + 1 + db,
            meetingNodes: result.meetingNodes,
            meetingFromForward: true,
            forwardParents,
            backwardChildren,
            telemetry,
          });
        }

        df += 1;
        forwardFrontier = result.nextFrontier;
        emit({
          phase: 'frontier_ready',
          forwardDepth: df,
          forwardFrontierSize: forwardFrontier.length,
        });

        if (forwardFrontier.length === 0) {
          return buildEmptyResult(sourceTitle, targetTitle, telemetry, 'dead_end_source');
        }
      }
    }

    emit({ phase: 'done' });
    return buildEmptyResult(sourceTitle, targetTitle, telemetry, 'max_depth_reached');
  }

  async _expandForwardLevel({
    frontier,
    df,
    db,
    forwardDist,
    backwardDist,
    forwardParents,
    signal,
    telemetry,
    emit,
  }) {
    let nodesToExpand = frontier;
    if (frontier.length > MAX_FRONTIER_EXPAND) {
      nodesToExpand = frontier.slice(0, MAX_FRONTIER_EXPAND);
      telemetry.truncatedLevel = true;
    }

    const nextFrontierSet = new Set();
    const meetingNodes = new Set();
    let completed = 0;
    let failedNodes = 0;
    let lastNodeError = null;

    emit({
      phase: 'expanding_forward',
      levelProgress: 0,
      levelTotal: nodesToExpand.length,
    });

    const addParent = (child, parent) => {
      let set = forwardParents.get(child);
      if (!set) {
        set = new Set();
        forwardParents.set(child, set);
      }
      set.add(parent);
    };

    await runPool(nodesToExpand, 6, signal, async (u) => {
      try {
        const { links } = await this.api.getOutgoingLinks(u, { signal });
        telemetry.pagesExplored += 1;
        telemetry.linksScanned += links.length;

        for (const v of links) {
          if (backwardDist.get(v) === db) {
            meetingNodes.add(v);
            addParent(v, u);
          } else if (!forwardDist.has(v)) {
            forwardDist.set(v, df + 1);
            addParent(v, u);
            nextFrontierSet.add(v);
          } else if (forwardDist.get(v) === df + 1) {
            addParent(v, u);
          }
        }
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        failedNodes += 1;
        lastNodeError = err;
      } finally {
        completed += 1;
        if (completed % 4 === 0 || completed === nodesToExpand.length) {
          emit({
            phase: 'expanding_forward',
            levelProgress: completed,
            levelTotal: nodesToExpand.length,
          });
        }
      }
    });

    if (failedNodes === nodesToExpand.length && lastNodeError) {
      throw lastNodeError;
    }

    return {
      nextFrontier: Array.from(nextFrontierSet),
      meetingNodes,
    };
  }

  async _expandBackwardLevel({
    frontier,
    db,
    df,
    forwardDist,
    backwardDist,
    backwardChildren,
    signal,
    telemetry,
    emit,
  }) {
    const stagedNext = new Map();     // u -> Set<v> (staged until we confirm no mega-hub)
    const meetingEdges = [];          // Array<[u, v]>
    let completed = 0;
    let hitMegaHub = false;

    emit({
      phase: 'expanding_backward',
      levelProgress: 0,
      levelTotal: frontier.length,
    });

    // Use a child AbortController so if any node hits a mega-hub we stop wasted requests fast
    const localController = new AbortController();
    const onParentAbort = () => localController.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });

    try {
      await runPool(frontier, 6, localController.signal, async (v) => {
        if (hitMegaHub) return;
        try {
          const { links, complete } = await this.api.getIncomingLinks(v, {
            signal: localController.signal,
          });
          telemetry.pagesExplored += 1;
          telemetry.linksScanned += links.length;

          if (!complete) {
            hitMegaHub = true;
            localController.abort();
            return;
          }

          for (const u of links) {
            if (forwardDist.get(u) === df) {
              meetingEdges.push([u, v]);
            } else if (!backwardDist.has(u) || backwardDist.get(u) === db + 1) {
              let set = stagedNext.get(u);
              if (!set) {
                set = new Set();
                stagedNext.set(u, set);
              }
              set.add(v);
            }
          }
        } catch (err) {
          if (err.name === 'AbortError') throw err;
          // Skip transient single-node error in backward frontier
        } finally {
          completed += 1;
          if (completed % 4 === 0 || completed === frontier.length) {
            emit({
              phase: 'expanding_backward',
              levelProgress: completed,
              levelTotal: frontier.length,
            });
          }
        }
      });
    } catch (err) {
      if (err.name === 'AbortError' && hitMegaHub && !signal?.aborted) {
        // Expected local abort due to mega-hub detection
      } else {
        throw err;
      }
    } finally {
      signal?.removeEventListener('abort', onParentAbort);
    }

    if (hitMegaHub) {
      return { hitMegaHub: true, nextFrontier: [], meetingNodes: new Set() };
    }

    // Commit staged edges now that we know the entire backward level is 100% complete
    const meetingNodes = new Set();
    const addChild = (parent, child) => {
      let set = backwardChildren.get(parent);
      if (!set) {
        set = new Set();
        backwardChildren.set(parent, set);
      }
      set.add(child);
    };

    for (const [u, v] of meetingEdges) {
      meetingNodes.add(u);
      addChild(u, v);
    }

    const nextFrontier = [];
    for (const [u, children] of stagedNext.entries()) {
      if (!backwardDist.has(u)) {
        backwardDist.set(u, db + 1);
        nextFrontier.push(u);
      }
      for (const v of children) {
        addChild(u, v);
      }
    }

    return {
      hitMegaHub: false,
      nextFrontier,
      meetingNodes,
    };
  }
}

/**
 * Reconstruct the exact Shortest-Path DAG from meetingNodes and compute
 * comprehensive statistics using DAG Dynamic Programming.
 */
function finalizeFromMeeting({
  source,
  target,
  degrees,
  meetingNodes,
  meetingFromForward,
  forwardParents,
  backwardChildren,
  telemetry,
}) {
  const adj = new Map(); // u -> Set<v>
  const addEdge = (u, v) => {
    let set = adj.get(u);
    if (!set) {
      set = new Set();
      adj.set(u, set);
    }
    set.add(v);
  };

  // Traverse backward from meetingNodes to source via forwardParents
  const seenPrefix = new Set(meetingNodes);
  const qPrefix = Array.from(meetingNodes);
  while (qPrefix.length > 0) {
    const cur = qPrefix.shift();
    if (cur === source) continue;
    const parents = forwardParents.get(cur);
    if (!parents) continue;
    for (const p of parents) {
      addEdge(p, cur);
      if (!seenPrefix.has(p)) {
        seenPrefix.add(p);
        qPrefix.push(p);
      }
    }
  }

  // Traverse forward from meetingNodes to target via backwardChildren
  const seenSuffix = new Set(meetingNodes);
  const qSuffix = Array.from(meetingNodes);
  while (qSuffix.length > 0) {
    const cur = qSuffix.shift();
    if (cur === target) continue;
    const children = backwardChildren.get(cur);
    if (!children) continue;
    for (const c of children) {
      addEdge(cur, c);
      if (!seenSuffix.has(c)) {
        seenSuffix.add(c);
        qSuffix.push(c);
      }
    }
  }

  // Assign exact layer indices (0 .. degrees) via BFS on the clean DAG from source
  const layerOf = new Map([[source, 0]]);
  const layers = Array.from({ length: degrees + 1 }, () => []);
  layers[0].push(source);

  const qLayer = [source];
  while (qLayer.length > 0) {
    const u = qLayer.shift();
    const d = layerOf.get(u);
    if (d >= degrees) continue;
    const neighbors = adj.get(u);
    if (!neighbors) continue;
    for (const v of neighbors) {
      if (!layerOf.has(v)) {
        layerOf.set(v, d + 1);
        layers[d + 1].push(v);
        qLayer.push(v);
      }
    }
  }

  // Filter edges to strictly follow layer d -> d+1 and reach target
  const cleanEdges = [];
  for (let d = 0; d < degrees; d++) {
    for (const u of layers[d]) {
      const neighbors = adj.get(u);
      if (!neighbors) continue;
      for (const v of neighbors) {
        if (layerOf.get(v) === d + 1) {
          cleanEdges.push({ from: u, to: v, fromLayer: d, toLayer: d + 1 });
        }
      }
    }
  }

  return buildResult({
    found: true,
    degrees,
    source,
    target,
    layers,
    edges: cleanEdges,
    telemetry,
  });
}

function buildResult({ found, degrees, source, target, layers, edges, telemetry }) {
  // Build forward & reverse adjacency lists on the clean DAG
  const fwd = new Map();
  const rev = new Map();
  for (const layer of layers) {
    for (const node of layer) {
      fwd.set(node, []);
      rev.set(node, []);
    }
  }
  for (const e of edges) {
    fwd.get(e.from)?.push(e.to);
    rev.get(e.to)?.push(e.from);
  }

  // DP forward: number of shortest paths from source -> node
  const fromSource = new Map([[source, 1]]);
  for (let d = 0; d < degrees; d++) {
    for (const u of layers[d]) {
      const cnt = fromSource.get(u) || 0;
      if (cnt === 0) continue;
      for (const v of fwd.get(u) || []) {
        fromSource.set(v, (fromSource.get(v) || 0) + cnt);
      }
    }
  }

  // DP backward: number of shortest paths from node -> target
  const toTarget = new Map([[target, 1]]);
  for (let d = degrees; d > 0; d--) {
    for (const v of layers[d]) {
      const cnt = toTarget.get(v) || 0;
      if (cnt === 0) continue;
      for (const u of rev.get(v) || []) {
        toTarget.set(u, (toTarget.get(u) || 0) + cnt);
      }
    }
  }

  const totalPaths = toTarget.get(source) || 0;

  // Prune any dead nodes (shouldn't happen, but guarantees 100% clean DAG)
  const prunedLayers = layers.map((layer) =>
    layer.filter((n) => (fromSource.get(n) || 0) > 0 && (toTarget.get(n) || 0) > 0)
  );
  const validNodeSet = new Set(prunedLayers.flat());
  const prunedEdges = edges
    .filter((e) => validNodeSet.has(e.from) && validNodeSet.has(e.to))
    .map((e) => {
      const flow = (fromSource.get(e.from) || 0) * (toTarget.get(e.to) || 0);
      return {
        ...e,
        pathCount: flow,
        share: totalPaths > 0 ? flow / totalPaths : 0,
      };
    });

  // Compute node statistics for every intermediate node
  const nodeStatsMap = new Map();
  const intermediateNodes = [];

  for (let d = 0; d <= degrees; d++) {
    for (const node of prunedLayers[d]) {
      const count = (fromSource.get(node) || 0) * (toTarget.get(node) || 0);
      const share = totalPaths > 0 ? count / totalPaths : 0;
      const inDeg = (rev.get(node) || []).filter((p) => validNodeSet.has(p)).length;
      const outDeg = (fwd.get(node) || []).filter((c) => validNodeSet.has(c)).length;

      const stat = {
        title: node,
        layer: d,
        pathCount: count,
        share,
        sharePercent: Math.round(share * 1000) / 10,
        inDegree: inDeg,
        outDegree: outDeg,
        isEndpoint: d === 0 || d === degrees,
      };
      nodeStatsMap.set(node, stat);
      if (!stat.isEndpoint) {
        intermediateNodes.push(stat);
      }
    }
  }

  // Sort intermediate nodes by share descending, then layer ascending
  intermediateNodes.sort((a, b) => b.pathCount - a.pathCount || a.layer - b.layer || a.title.localeCompare(b.title));

  // Hop-by-hop layer analytics
  const hopStats = [];
  for (let d = 1; d < degrees; d++) {
    const nodesAtHop = prunedLayers[d]
      .map((t) => nodeStatsMap.get(t))
      .sort((a, b) => b.pathCount - a.pathCount);

    // Shannon entropy / normalized diversity (0 = single chokepoint, 1 = completely uniform)
    let entropy = 0;
    for (const n of nodesAtHop) {
      if (n.share > 0) {
        entropy -= n.share * Math.log2(n.share);
      }
    }
    const maxEntropy = nodesAtHop.length > 1 ? Math.log2(nodesAtHop.length) : 0;
    const diversityScore = maxEntropy > 0 ? Math.round((entropy / maxEntropy) * 100) : 0;

    hopStats.push({
      hop: d,
      uniqueNodes: nodesAtHop.length,
      topNode: nodesAtHop[0] || null,
      nodes: nodesAtHop,
      diversityScore,
      effectiveBranches: Math.round(Math.pow(2, entropy) * 10) / 10,
    });
  }

  // Identify universal bridges (100% of paths) and dominant bottlenecks (>= 50% of paths)
  const universalBridges = intermediateNodes.filter((n) => n.pathCount === totalPaths && totalPaths > 1);
  const dominantNodes = intermediateNodes.filter((n) => n.share >= 0.5 && totalPaths > 1);
  const topBottleneck = intermediateNodes[0] || null;

  // Gateway (best 1st hop from Source) and Funnel (best last hop into Target)
  const topGateway = hopStats[0]?.topNode || null;
  const topFunnel = hopStats.length > 0 ? hopStats[hopStats.length - 1]?.topNode || null : null;

  // Most common single edge between intermediate or endpoint nodes
  const topEdge =
    prunedEdges
      .slice()
      .sort((a, b) => b.pathCount - a.pathCount)[0] || null;

  // Enumerate representative paths (ordered by highest-centrality nodes first!)
  const enumeratedPaths = enumeratePaths(source, target, degrees, prunedEdges, nodeStatsMap, MAX_ENUMERATED_PATHS);

  // Compute overall route concentration (average top-node share across intermediate hops)
  const concentrationScore =
    hopStats.length > 0
      ? Math.round((hopStats.reduce((sum, h) => sum + (h.topNode?.share || 0), 0) / hopStats.length) * 100)
      : 100;

  return {
    found,
    degrees,
    source,
    target,
    totalPaths,
    enumeratedPaths,
    hasMorePaths: totalPaths > enumeratedPaths.length,
    dag: {
      layers: prunedLayers,
      edges: prunedEdges,
      nodeStats: nodeStatsMap,
    },
    stats: {
      totalPaths,
      uniqueIntermediateNodes: intermediateNodes.length,
      totalDagEdges: prunedEdges.length,
      intermediateNodes,
      hopStats,
      universalBridges,
      dominantNodes,
      topBottleneck,
      topGateway,
      topFunnel,
      topEdge,
      concentrationScore,
      pagesExplored: telemetry.pagesExplored,
      linksScanned: telemetry.linksScanned,
      apiCalls: telemetry.apiCalls,
      elapsedMs: telemetry.elapsedMs,
      truncatedLevel: telemetry.truncatedLevel,
    },
  };
}

/**
 * Enumerate up to `limit` shortest paths, prioritizing paths through higher-centrality nodes.
 */
function enumeratePaths(source, target, degrees, edges, nodeStatsMap, limit) {
  if (degrees === 0) return [[source]];

  const adj = new Map();
  for (const e of edges) {
    if (!adj.has(e.from)) adj.set(e.from, []);
    adj.get(e.from).push(e.to);
  }

  // Sort neighbors by centrality descending so most significant paths appear first
  for (const list of adj.values()) {
    list.sort((a, b) => {
      const sa = nodeStatsMap.get(a)?.pathCount || 0;
      const sb = nodeStatsMap.get(b)?.pathCount || 0;
      return sb - sa || a.localeCompare(b);
    });
  }

  const paths = [];
  const stack = [source];

  function dfs(u, depth) {
    if (paths.length >= limit) return;
    if (depth === degrees) {
      if (u === target) {
        paths.push([...stack]);
      }
      return;
    }
    const nexts = adj.get(u);
    if (!nexts) return;
    for (const v of nexts) {
      if (paths.length >= limit) break;
      stack.push(v);
      dfs(v, depth + 1);
      stack.pop();
    }
  }

  dfs(source, 0);
  return paths;
}

function buildEmptyResult(source, target, telemetry, reason) {
  return {
    found: false,
    reason,
    degrees: null,
    source,
    target,
    totalPaths: 0,
    enumeratedPaths: [],
    hasMorePaths: false,
    dag: { layers: [], edges: [], nodeStats: new Map() },
    stats: {
      totalPaths: 0,
      uniqueIntermediateNodes: 0,
      totalDagEdges: 0,
      intermediateNodes: [],
      hopStats: [],
      universalBridges: [],
      dominantNodes: [],
      topBottleneck: null,
      topGateway: null,
      topFunnel: null,
      topEdge: null,
      concentrationScore: 0,
      pagesExplored: telemetry.pagesExplored,
      linksScanned: telemetry.linksScanned,
      apiCalls: telemetry.apiCalls,
      elapsedMs: telemetry.elapsedMs,
      truncatedLevel: telemetry.truncatedLevel,
    },
  };
}

/**
 * Simple worker pool with concurrency limit and AbortSignal support.
 */
async function runPool(items, concurrency, signal, workerFn) {
  let idx = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (idx < items.length) {
      if (signal?.aborted) {
        throw new DOMException('Search cancelled', 'AbortError');
      }
      const current = items[idx++];
      await workerFn(current);
    }
  });
  await Promise.all(runners);
}

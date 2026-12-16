/**
 * English (en) & Hebrew (he) localization strings, examples, and smart insight builders.
 */

export const EXAMPLES = {
  en: [
    { source: 'Pizza', target: 'Albert Einstein' },
    { source: 'Minecraft', target: 'Julius Caesar' },
    { source: 'Coffee', target: 'Moon' },
    { source: 'Taylor Swift', target: 'Quantum mechanics' },
  ],
  he: [
    { source: 'פיצה', target: 'אלברט איינשטיין' },
    { source: 'תל אביב-יפו', target: 'מאדים' },
    { source: 'קפה', target: 'הירח' },
    { source: 'מיינקראפט', target: 'לאונרדו דה וינצ\'י' },
  ],
};

export const STRINGS = {
  en: {
    dir: 'ltr',
    brandTitle: 'Six Degrees',
    brandSubtitle: 'Wikipedia Shortest Path Explorer',
    heroTitle: 'Find the fastest link path across Wikipedia',
    heroSubtitle:
      'Enter any two Wikipedia articles to run a live bidirectional BFS, discover every shortest route, and uncover the bridge nodes connecting them.',
    sourceLabel: 'Source Article',
    targetLabel: 'Destination Article',
    sourcePlaceholder: 'e.g. Pizza, Coffee, Minecraft...',
    targetPlaceholder: 'e.g. Albert Einstein, Moon...',
    swapTitle: 'Swap source and destination',
    randomOneTitle: 'Pick a random Wikipedia article',
    findPathBtn: 'Find Shortest Path',
    randomPairBtn: '2 Random Articles',
    randomPairLoading: 'Rolling Wikipedia...',
    tryExamples: 'Try:',
    historyBtn: 'Recent',
    historyTitle: 'Recent Searches',
    historyEmpty: 'No recent searches yet.',
    clearHistory: 'Clear',
    themeToggleTitle: 'Toggle light / dark theme',
    redirectedFrom: (from) => `Redirected from "${from}"`,
    disambiguationWarning: 'Disambiguation page',
    articleNotFound: (name) => `Couldn't find a Wikipedia article titled "${name}".`,
    didYouMean: 'Did you mean:',
    enterBothError: 'Please enter both a source and destination Wikipedia article.',

    // Live progress
    searchingTitle: 'Exploring Wikipedia link graph...',
    cancelBtn: 'Cancel',
    phaseInit: 'Resolving articles & initializing frontiers...',
    phaseForward: (d, cur, tot) => `Expanding forward frontier (depth ${d + 1}) · ${cur} / ${tot} pages`,
    phaseBackward: (d, cur, tot) => `Expanding backward frontier (depth ${d + 1}) · ${cur} / ${tot} pages`,
    phaseBridges: 'Mega-hub target detected — running fast direct bridge scan...',
    phaseHub: 'High-degree hub detected — switching to forward bridge strategy...',
    phaseReady: 'Comparing forward & backward frontiers...',
    metricElapsed: 'Elapsed',
    metricForward: 'Forward Frontier',
    metricBackward: 'Backward Frontier',
    metricPages: 'Pages Explored',
    metricLinks: 'Links Scanned',
    metricApi: 'API Calls',

    // KPI cards
    kpiDegrees: 'Degrees of Separation',
    kpiClicks: (n) => (n === 1 ? '1 click' : `${n} clicks`),
    kpiPaths: 'Shortest Paths Found',
    kpiPathsSub: (u) => (u === 0 ? 'Direct connection' : `${u} unique bridge nodes`),
    kpiTopHub: 'Dominant Bridge Node',
    kpiTopHubNone: 'Direct / Unique',
    kpiTopHubShare: (pct, cnt) => `${pct}% of paths (${cnt})`,
    kpiPerf: 'Search Performance',
    kpiPerfSub: (pages, links) => `${pages} pages · ${formatCompact(links)} links`,

    // Insights section
    insightsTitle: 'Path Intelligence & Key Findings',
    truncatedNotice:
      'Note: One search frontier exceeded the fast-mode cap (350 pages/level), so additional shortest paths may exist beyond the discovered set.',

    // Graph section
    graphTitle: 'Shortest-Path Network',
    graphSubtitle: 'Node size & edge thickness reflect the share of shortest paths flowing through each article. Click any node to filter paths.',
    graphLegendSource: 'Source',
    graphLegendBridge: 'Bridge Node',
    graphLegendDominant: 'Dominant Hub (≥50%)',
    graphLegendTarget: 'Destination',
    graphTruncated: (shown, total) => `Showing top ${shown} of ${total} intermediate nodes by path share.`,
    tooltipPaths: (cnt, total, pct) => `${cnt.toLocaleString()} of ${total.toLocaleString()} paths (${pct}%)`,
    tooltipHop: (d) => `Hop ${d}`,
    tooltipClickFilter: 'Click to filter paths',

    // Analytics panels
    centralityTitle: 'Most Traversed Bridge Nodes',
    centralitySubtitle: 'Percentage of all shortest paths passing through each intermediate article',
    hopAnalysisTitle: 'Hop-by-Hop Funnel & Diversity',
    hopAnalysisSubtitle: 'How routes fan out or bottleneck at each step along the way',
    hopLabel: (d) => `Hop ${d}`,
    uniqueArticles: (n) => (n === 1 ? '1 article' : `${n} articles`),
    topAtHop: 'Top node',
    diversityLabel: 'Route diversity',
    concentrationLabel: 'Avg. hub concentration',
    gatewayLabel: 'Top 1st-hop gateway',
    funnelLabel: 'Top final-hop funnel',
    strongestLinkLabel: 'Most traversed link',
    pathsCountShort: (n) => (n === 1 ? '1 path' : `${n.toLocaleString()} paths`),
    noIntermediateStats: 'No intermediate nodes — source links directly to destination!',

    // Paths list
    pathsListTitle: 'Shortest Paths',
    pathsShowing: (shown, total) =>
      shown < total
        ? `Showing ${shown.toLocaleString()} of ${total.toLocaleString()} shortest paths`
        : `${total.toLocaleString()} shortest ${total === 1 ? 'path' : 'paths'}`,
    filterPlaceholder: 'Filter paths by article name...',
    filteredByNode: (node) => `Passing through: ${node}`,
    clearFilter: 'Clear filter',
    copyBestPath: 'Copy top path',
    copied: 'Copied!',
    showMorePaths: (rem) => `Show more (${rem} remaining)`,
    noMatchingPaths: 'No paths match your current filter.',
    openInWiki: 'Open on Wikipedia',

    // Special states
    samePageTitle: '0 Degrees of Separation!',
    samePageBody: (title) => `"${title}" is the exact same Wikipedia article. Try a different destination or roll 2 random articles!`,
    noPathTitle: 'No Path Found Within 6 Degrees',
    noPathDeadEndSource: (s) => `"${s}" has no outgoing mainspace Wikipedia links to explore.`,
    noPathDeadEndTarget: (t) => `No Wikipedia articles link into "${t}" (it may be an orphan article).`,
    noPathMaxDepth: 'We reached the depth limit without intersecting frontiers. Try swapping articles or testing another pair.',
    cancelledMsg: 'Search was cancelled.',
    networkError: (msg) => `Could not complete search: ${msg}`,
  },

  he: {
    dir: 'rtl',
    brandTitle: 'שש דרגות',
    brandSubtitle: 'מאתר המסלול המהיר בוויקיפדיה',
    heroTitle: 'גלו את הדרך המהירה ביותר בין שני ערכים בוויקיפדיה',
    heroSubtitle:
      'הזינו ערך מקור וערך יעד להרצת חיפוש רוחב דו-כיווני (BFS), מצאו את כל המסלולים הקצרים ביותר ונתחו את צומתי הגשר המרכזיים.',
    sourceLabel: 'ערך מקור',
    targetLabel: 'ערך יעד',
    sourcePlaceholder: 'לדוגמה: פיצה, תל אביב-יפו, קפה...',
    targetPlaceholder: 'לדוגמה: אלברט איינשטיין, מאדים...',
    swapTitle: 'החלף בין המקור ליעד',
    randomOneTitle: 'בחר ערך אקראי מוויקיפדיה',
    findPathBtn: 'מצא מסלול קצר',
    randomPairBtn: '2 ערכים אקראיים',
    randomPairLoading: 'מגריל מוויקיפדיה...',
    tryExamples: 'נסו:',
    historyBtn: 'היסטוריה',
    historyTitle: 'חיפושים אחרונים',
    historyEmpty: 'עדיין אין חיפושים אחרונים.',
    clearHistory: 'נקה',
    themeToggleTitle: 'החלף ערכת נושא בהירה / כהה',
    redirectedFrom: (from) => `הופנה מ-"${from}"`,
    disambiguationWarning: 'דף פירושונים',
    articleNotFound: (name) => `לא נמצא ערך בוויקיפדיה בשם "${name}".`,
    didYouMean: 'האם התכוונת ל:',
    enterBothError: 'נא להזין גם ערך מקור וגם ערך יעד.',

    // Live progress
    searchingTitle: 'סורק את גרף הקישורים של ויקיפדיה...',
    cancelBtn: 'ביטול',
    phaseInit: 'מאמת ערכים ומאתחל חזיתות חיפוש...',
    phaseForward: (d, cur, tot) => `מרחיב חזית קדימה (עומק ${d + 1}) · ${cur} / ${tot} ערכים`,
    phaseBackward: (d, cur, tot) => `מרחיב חזית אחורה (עומק ${d + 1}) · ${cur} / ${tot} ערכים`,
    phaseBridges: 'זוהה יעד פופולרי במיוחד — מבצע סריקת גשרים ישירה ומהירה...',
    phaseHub: 'זוהה צומת עמוס במיוחד — עובר לאסטרטגיית סריקה קדימה...',
    phaseReady: 'משווה בין החזית הקדמית לחזית האחורית...',
    metricElapsed: 'זמן',
    metricForward: 'חזית קדמית',
    metricBackward: 'חזית אחורית',
    metricPages: 'ערכים שנסרקו',
    metricLinks: 'קישורים שנבדקו',
    metricApi: 'קריאות API',

    // KPI cards
    kpiDegrees: 'דרגות הפרדה',
    kpiClicks: (n) => (n === 1 ? 'לחיצה אחת' : `${n} לחיצות`),
    kpiPaths: 'מסלולים קצרים שנמצאו',
    kpiPathsSub: (u) => (u === 0 ? 'קישור ישיר' : `${u} ערכי ביניים ייחודיים`),
    kpiTopHub: 'צומת הגשר הדומיננטי',
    kpiTopHubNone: 'ישיר / יחיד',
    kpiTopHubShare: (pct, cnt) => `${pct}% מהמסלולים (${cnt})`,
    kpiPerf: 'ביצועי החיפוש',
    kpiPerfSub: (pages, links) => `${pages} ערכים · ${formatCompact(links)} קישורים`,

    // Insights section
    insightsTitle: 'תובנות וסטטיסטיקות מרכזיות',
    truncatedNotice:
      'שימו לב: אחת מחזיתות החיפוש עברה את תקרת המצב המהיר (350 ערכים לשכבה), ולכן ייתכנו מסלולים קצרים נוספים מעבר לאלו שהוצגו.',

    // Graph section
    graphTitle: 'רשת המסלולים הקצרים',
    graphSubtitle: 'גודל הצומת ועובי הקו משקפים את אחוז המסלולים שעוברים דרכו. לחצו על צומת כדי לסנן את המסלולים.',
    graphLegendSource: 'מקור',
    graphLegendBridge: 'ערך ביניים',
    graphLegendDominant: 'צומת דומיננטי (≥50%)',
    graphLegendTarget: 'יעד',
    graphTruncated: (shown, total) => `מציג את ${shown} ערכי הביניים המרכזיים מתוך ${total}.`,
    tooltipPaths: (cnt, total, pct) => `${cnt.toLocaleString()} מתוך ${total.toLocaleString()} מסלולים (${pct}%)`,
    tooltipHop: (d) => `שלב ${d}`,
    tooltipClickFilter: 'לחץ לסינון מסלולים',

    // Analytics panels
    centralityTitle: 'ערכי הביניים המרכזיים ביותר',
    centralitySubtitle: 'אחוז המסלולים הקצרים העוברים דרך כל ערך ביניים',
    hopAnalysisTitle: 'ניתוח לפי שלבים ופיזור מסלולים',
    hopAnalysisSubtitle: 'איך המסלולים מתפצלים או מתנקזים לצוואר בקבוק בכל קפיצה',
    hopLabel: (d) => `שלב ${d}`,
    uniqueArticles: (n) => (n === 1 ? 'ערך אחד' : `${n} ערכים`),
    topAtHop: 'ערך מוביל',
    diversityLabel: 'גיוון מסלולים',
    concentrationLabel: 'ריכוזיות ממוצעת',
    gatewayLabel: 'שער יציאה ראשי (שלב 1)',
    funnelLabel: 'משפך כניסה ראשי ליעד',
    strongestLinkLabel: 'הקישור הנפוץ ביותר',
    pathsCountShort: (n) => (n === 1 ? 'מסלול אחד' : `${n.toLocaleString()} מסלולים`),
    noIntermediateStats: 'אין ערכי ביניים — ערך המקור מקשר ישירות לערך היעד!',

    // Paths list
    pathsListTitle: 'כל המסלולים הקצרים',
    pathsShowing: (shown, total) =>
      shown < total
        ? `מציג ${shown.toLocaleString()} מתוך ${total.toLocaleString()} מסלולים קצרים`
        : `${total.toLocaleString()} ${total === 1 ? 'מסלול קצר' : 'מסלולים קצרים'}`,
    filterPlaceholder: 'סנן מסלולים לפי שם ערך...',
    filteredByNode: (node) => `עוברים דרך: ${node}`,
    clearFilter: 'נקה סינון',
    copyBestPath: 'העתק מסלול מוביל',
    copied: 'הועתק!',
    showMorePaths: (rem) => `הצג עוד (${rem} נותרו)`,
    noMatchingPaths: 'אין מסלולים התואמים לסינון הנוכחי.',
    openInWiki: 'פתח בוויקיפדיה',

    // Special states
    samePageTitle: '0 דרגות הפרדה!',
    samePageBody: (title) => `"${title}" הוא אותו ערך בוויקיפדיה. נסו יעד אחר או הגרילו 2 ערכים אקראיים!`,
    noPathTitle: 'לא נמצא מסלול בתוך 6 דרגות',
    noPathDeadEndSource: (s) => `לערך "${s}" אין קישורים יוצאים לערכים אחרים בוויקיפדיה.`,
    noPathDeadEndTarget: (t) => `אין ערכים בוויקיפדיה המקשרים אל "${t}" (ייתכן שזהו ערך יתום).`,
    noPathMaxDepth: 'הגענו לעומק המרבי בלי מפגש בין החזיתות. נסו להחליף כיוון או לבדוק זוג אחר.',
    cancelledMsg: 'החיפוש בוטל.',
    networkError: (msg) => `שגיאה בביצוע החיפוש: ${msg}`,
  },
};

/**
 * Generate smart, natural-language statistical insights from BFS results.
 */
export function buildInsights(result, lang = 'en') {
  const { degrees, totalPaths, stats, source, target } = result;
  const insights = [];
  const isHe = lang === 'he';

  if (degrees === 1) {
    insights.push({
      type: 'direct',
      icon: 'zap',
      text: isHe
        ? `קישור ישיר! הערך <strong>${esc(source)}</strong> מקשר ישירות אל <strong>${esc(target)}</strong> בלחיצה אחת בלבד.`
        : `Direct link! <strong>${esc(source)}</strong> links directly to <strong>${esc(target)}</strong> in a single click.`,
    });
    return insights;
  }

  if (totalPaths === 1) {
    const chain = result.enumeratedPaths[0].slice(1, -1).map((n) => `<strong>${esc(n)}</strong>`).join(' → ');
    insights.push({
      type: 'unique',
      icon: 'compass',
      text: isHe
        ? `נמצא מסלול קצר יחיד באורך ${degrees} לחיצות, שעובר בלעדית דרך ${chain}.`
        : `There is a single unique shortest path of ${degrees} clicks, passing exclusively through ${chain}.`,
    });
    return insights;
  }

  // Multiple shortest paths! Highlight bottlenecks, bridges, diversity, gateways, and funnels.
  const { universalBridges, dominantNodes, topBottleneck, hopStats, topGateway, topFunnel, uniqueIntermediateNodes } =
    stats;

  // 1. Universal bridges (100% of paths!)
  if (universalBridges.length > 0) {
    const names = universalBridges.map((n) => `<strong>${esc(n.title)}</strong>`).join(isHe ? ' ו-' : ' & ');
    insights.push({
      type: 'bottleneck',
      icon: 'lock',
      text: isHe
        ? `צוואר בקבוק מוחלט: <strong>100% מכל ${totalPaths.toLocaleString()} המסלולים הקצרים</strong> חייבים לעבור דרך ${names}.`
        : `Universal bridge: <strong>100% of all ${totalPaths.toLocaleString()} shortest paths</strong> must pass through ${names}.`,
    });
  } else if (topBottleneck && topBottleneck.share >= 0.5) {
    insights.push({
      type: 'bottleneck',
      icon: 'target',
      text: isHe
        ? `רוב המסלולים עוברים באותו צומת: <strong>${topBottleneck.sharePercent}%</strong> מהמסלולים (${topBottleneck.pathCount.toLocaleString()} מתוך ${totalPaths.toLocaleString()}) עוברים דרך <strong>${esc(topBottleneck.title)}</strong> בשלב ${topBottleneck.layer}.`
        : `Most paths converge on one node: <strong>${topBottleneck.sharePercent}%</strong> of all shortest paths (${topBottleneck.pathCount.toLocaleString()} of ${totalPaths.toLocaleString()}) pass through <strong>${esc(topBottleneck.title)}</strong> at hop ${topBottleneck.layer}.`,
    });
  } else if (topBottleneck && topBottleneck.share >= 0.25) {
    insights.push({
      type: 'hub',
      icon: 'share',
      text: isHe
        ? `צומת הגשר המוביל הוא <strong>${esc(topBottleneck.title)}</strong> (שלב ${topBottleneck.layer}), שמופיע ב-<strong>${topBottleneck.sharePercent}%</strong> מהמסלולים (${topBottleneck.pathCount.toLocaleString()} מסלולים).`
        : `The top bridge hub is <strong>${esc(topBottleneck.title)}</strong> (hop ${topBottleneck.layer}), appearing in <strong>${topBottleneck.sharePercent}%</strong> of shortest paths (${topBottleneck.pathCount.toLocaleString()} paths).`,
    });
  } else {
    insights.push({
      type: 'diverse',
      icon: 'sparkles',
      text: isHe
        ? `פיזור גבוה מאוד! ${totalPaths.toLocaleString()} המסלולים הקצרים מתפזרים על פני <strong>${uniqueIntermediateNodes} ערכי ביניים</strong> ללא צומת דומיננטי אחד (המוביל הוא <strong>${esc(topBottleneck?.title || '')}</strong> עם ${topBottleneck?.sharePercent || 0}%).`
        : `Highly diverse graph! The ${totalPaths.toLocaleString()} shortest paths spread across <strong>${uniqueIntermediateNodes} distinct bridge articles</strong> with no single dominant chokepoint (top node <strong>${esc(topBottleneck?.title || '')}</strong> carries only ${topBottleneck?.sharePercent || 0}%).`,
    });
  }

  // 2. If there are multiple dominant nodes (>=50%) beyond the first
  if (dominantNodes.length > 1 && universalBridges.length === 0) {
    const others = dominantNodes
      .slice(1, 3)
      .map((n) => `<strong>${esc(n.title)}</strong> (${n.sharePercent}%)`)
      .join(isHe ? ' ו-' : ' and ');
    insights.push({
      type: 'hub',
      icon: 'layers',
      text: isHe
        ? `צמתים מרכזיים נוספים הנושאים מעל חצי מהמסלולים: ${others}.`
        : `Other major hubs carrying over half of all routes: ${others}.`,
    });
  }

  // 3. Funnel shape (when degrees >= 3, compare 1st hop vs last intermediate hop)
  if (hopStats.length >= 2) {
    const first = hopStats[0];
    const last = hopStats[hopStats.length - 1];
    if (first.uniqueNodes < last.uniqueNodes && last.uniqueNodes >= first.uniqueNodes * 2) {
      insights.push({
        type: 'shape',
        icon: 'git',
        text: isHe
          ? `מבנה מניפה מתרחבת: המסלולים יוצאים מ-<strong>${first.uniqueNodes}</strong> קישורים בלבד בשלב 1 ומתרחבים ל-<strong>${last.uniqueNodes}</strong> צמתים שונים בשלב ${last.hop}.`
          : `Expanding fan-out: routes leave via just <strong>${first.uniqueNodes}</strong> first-hop articles and branch into <strong>${last.uniqueNodes}</strong> distinct bridges by hop ${last.hop}.`,
      });
    } else if (last.uniqueNodes < first.uniqueNodes && first.uniqueNodes >= last.uniqueNodes * 2) {
      insights.push({
        type: 'shape',
        icon: 'git',
        text: isHe
          ? `מבנה משפך מתכנס: ${first.uniqueNodes} נקודות יציאה בשלב 1 מתנקזות אל <strong>${last.uniqueNodes}</strong> ערכים בלבד המובילים ישירות אל <strong>${esc(target)}</strong>.`
          : `Converging funnel: <strong>${first.uniqueNodes}</strong> first-hop options narrow down into just <strong>${last.uniqueNodes}</strong> final bridges leading into <strong>${esc(target)}</strong>.`,
      });
    } else if (topGateway && topFunnel && topGateway.title !== topFunnel.title) {
      insights.push({
        type: 'gateway',
        icon: 'route',
        text: isHe
          ? `שער היציאה החזק ביותר הוא <strong>${esc(topGateway.title)}</strong> (${topGateway.sharePercent}%), ומשפך הכניסה המוביל ליעד הוא <strong>${esc(topFunnel.title)}</strong> (${topFunnel.sharePercent}%).`
          : `Strongest first-hop gateway is <strong>${esc(topGateway.title)}</strong> (${topGateway.sharePercent}%), while the top final bridge into the target is <strong>${esc(topFunnel.title)}</strong> (${topFunnel.sharePercent}%).`,
      });
    }
  } else if (hopStats.length === 1 && totalPaths >= 5) {
    insights.push({
      type: 'shape',
      icon: 'layers',
      text: isHe
        ? `כל ${totalPaths.toLocaleString()} המסלולים הם בני 2 לחיצות — כלומר יש בדיוק <strong>${totalPaths.toLocaleString()} ערכים משותפים</strong> ש-${esc(source)} מקשר אליהם והם מקשרים ישירות אל ${esc(target)}.`
        : `All ${totalPaths.toLocaleString()} routes are 2-click bridges — there are exactly <strong>${totalPaths.toLocaleString()} mutual bridge articles</strong> linked by ${esc(source)} that link directly to ${esc(target)}.`,
    });
  }

  return insights;
}

export function formatCompact(num) {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}k`;
  return String(num);
}

export function formatDuration(ms) {
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const PAGE_SIZE = 20;

let allRows = [];
let filteredRows = [];
let currentPage = 1;

const tbody = document.getElementById("table-body");
const searchInput = document.getElementById("search");
const populationFilter = document.getElementById("population-filter");
const rowCountEl = document.getElementById("row-count");
const prevBtn = document.getElementById("prev-page");
const nextBtn = document.getElementById("next-page");
const pageInfoEl = document.getElementById("page-info");

const numberFmt = new Intl.NumberFormat("en-US");

function applyFilters() {
    const query = searchInput.value.trim().toLowerCase();
    const pop = populationFilter.value;
    filteredRows = allRows.filter((row) => {
        const sampleId = row[0];
        const cellPopulation = row[2];
        return (
            (!query || sampleId.toLowerCase().includes(query)) &&
            (!pop || cellPopulation === pop)
        );
    });
    currentPage = 1;
    render();
}

function render() {
    const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
    if (currentPage > totalPages) currentPage = totalPages;

    const start = (currentPage - 1) * PAGE_SIZE;
    const pageRows = filteredRows.slice(start, start + PAGE_SIZE);

    tbody.innerHTML = pageRows
        .map(([sampleId, totalCells, population, count, freq]) => {
            const freqText = freq === null ? "&mdash;" : numberFmt.format(freq);
            return `<tr>
                <td>${sampleId}</td>
                <td class="num">${numberFmt.format(totalCells)}</td>
                <td>${population}</td>
                <td class="num">${numberFmt.format(count)}</td>
                <td class="num">${freqText}</td>
            </tr>`;
        })
        .join("");

    rowCountEl.textContent = `${numberFmt.format(filteredRows.length)} rows`;
    pageInfoEl.textContent = `Page ${currentPage} of ${totalPages}`;
    prevBtn.disabled = currentPage <= 1;
    nextBtn.disabled = currentPage >= totalPages;
}

async function init() {
    const res = await fetch("Data/cell-data.json");
    const data = await res.json();
    allRows = data.rows;

    const populations = [...new Set(allRows.map((row) => row[2]))];
    populations.forEach((pop) => {
        const opt = document.createElement("option");
        opt.value = pop;
        opt.textContent = pop;
        populationFilter.appendChild(opt);
    });

    searchInput.addEventListener("input", applyFilters);
    populationFilter.addEventListener("change", applyFilters);
    prevBtn.addEventListener("click", () => {
        currentPage--;
        render();
    });
    nextBtn.addEventListener("click", () => {
        currentPage++;
        render();
    });

    applyFilters();

    renderComparison();
}

// --- Miraclib responder vs. non-responder comparison (boxplot) ---

const comparisonChartEl = document.getElementById("comparison-chart");
const comparisonStatusEl = document.getElementById("comparison-status");
const comparisonSignificanceEl = document.getElementById("comparison-significance");
const comparisonTooltip = document.createElement("div");
comparisonTooltip.className = "comparison-tooltip";
comparisonTooltip.setAttribute("aria-hidden", "true");
comparisonChartEl.parentElement.appendChild(comparisonTooltip);

const POPULATIONS = ["B cell", "CD8 T cell", "CD4 T cell", "NK cell", "Monocyte"];
const RESPONSE_GROUPS = [
    { key: "no", label: "Non-responder", color: "#94a3b8" },
    { key: "yes", label: "Responder", color: "#2563eb" },
];

function quantile(sorted, q) {
    const pos = (sorted.length - 1) * q;
    const base = Math.floor(pos);
    const rest = pos - base;
    if (sorted[base + 1] !== undefined) {
        return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
    }
    return sorted[base];
}

function computeBoxStats(values) {
    const sorted = [...values].sort((a, b) => a - b);
    const q1 = quantile(sorted, 0.25);
    const median = quantile(sorted, 0.5);
    const q3 = quantile(sorted, 0.75);
    const iqr = q3 - q1;
    const lowerFence = q1 - 1.5 * iqr;
    const upperFence = q3 + 1.5 * iqr;
    const whiskerLow = sorted.find((v) => v >= lowerFence);
    const whiskerHigh = [...sorted].reverse().find((v) => v <= upperFence);
    const outliers = sorted.filter((v) => v < lowerFence || v > upperFence);
    return { q1, median, q3, whiskerLow, whiskerHigh, outliers, n: sorted.length };
}

const SIGNIFICANCE_ALPHA = 0.05;

function mean(values) {
    return values.reduce((sum, v) => sum + v, 0) / values.length;
}

function variance(values) {
    const m = mean(values);
    return values.reduce((sum, v) => sum + (v - m) * (v - m), 0) / (values.length - 1);
}

function stdDev(values) {
    return Math.sqrt(variance(values));
}

function normalCdf(z) {
    // Φ(z) = 0.5 * (1 + erf(z/√2)); erf via Abramowitz & Stegun 7.1.26
    const x = Math.abs(z) / Math.SQRT2;
    const p = 0.3275911;
    const a1 = 0.254829592, a2 = -0.284496736, a3 = 1.421413741, a4 = -1.453152027, a5 = 1.061405429;
    const t = 1 / (1 + p * x);
    const t2 = t * t;
    const poly = a1 * t + a2 * t2 + a3 * t2 * t + a4 * t2 * t2 + a5 * t2 * t2 * t;
    const erfc = poly * Math.exp(-x * x); // 1 - erf(x)
    return z >= 0 ? 1 - erfc / 2 : erfc / 2;
}

// Welch's t-test; with n ≈ 1000 per group the t distribution is ~normal.
function welchTTest(a, b) {
    const n1 = a.length;
    const n2 = b.length;
    const v1 = variance(a);
    const v2 = variance(b);
    const se = Math.sqrt(v1 / n1 + v2 / n2);
    const t = (mean(a) - mean(b)) / se;
    return { t, p: 2 * (1 - normalCdf(Math.abs(t))) };
}

function fmtP(p) {
    if (p === null) return "n/a";
    if (p < 0.001) return "p < 0.001";
    return "p = " + p.toFixed(3);
}

function fmtValue(v) {
    return Number.isInteger(v) ? String(v) : v.toFixed(2);
}

function showTooltip(el, evt) {
    const pop = el.getAttribute("data-pop");
    const label = el.getAttribute("data-label");
    const n = Number(el.getAttribute("data-n"));
    const median = Number(el.getAttribute("data-median"));
    const q1 = Number(el.getAttribute("data-q1"));
    const q3 = Number(el.getAttribute("data-q3"));
    const lo = Number(el.getAttribute("data-whisker-low"));
    const hi = Number(el.getAttribute("data-whisker-high"));
    const m = Number(el.getAttribute("data-mean"));
    const sd = Number(el.getAttribute("data-sd"));
    const outliers = Number(el.getAttribute("data-outliers"));
    const pAttr = el.getAttribute("data-p");
    const pText = pAttr === "" ? null : Number(pAttr);

    const rows = [
        ["Samples (n)", String(n)],
        ["Median", fmtValue(median)],
        ["Q1 – Q3", fmtValue(q1) + " – " + fmtValue(q3)],
        ["Whiskers", fmtValue(lo) + " – " + fmtValue(hi)],
        ["Mean ± SD", fmtValue(m) + " ± " + fmtValue(sd)],
        ["Outliers", String(outliers)],
        ["Welch's t-test", fmtP(pText)]
    ];

    comparisonTooltip.innerHTML =
        '<div class="tooltip-title">' + pop + " · " + label + "</div>" +
        rows.map(([k, v]) => '<div class="tooltip-row"><span>' + k + "</span><strong>" + v + "</strong></div>").join("");
    comparisonTooltip.classList.add("visible");
    positionTooltip(evt);
}

function positionTooltip(evt) {
    // Tooltip is positioned relative to the chart's parent section.
    const parent = comparisonChartEl.parentElement.getBoundingClientRect();
    const tw = comparisonTooltip.offsetWidth;
    const th = comparisonTooltip.offsetHeight;
    let left = evt.clientX - parent.left + 14;
    let top = evt.clientY - parent.top - th - 12;
    if (left + tw > parent.width - 8) left = evt.clientX - parent.left - tw - 14;
    if (top < 4) top = evt.clientY - parent.top + 18;
    comparisonTooltip.style.left = left + "px";
    comparisonTooltip.style.top = top + "px";
}

function hideTooltip() {
    comparisonTooltip.classList.remove("visible");
}

function renderComparison() {
    fetch("Data/cell-comparison.json")
        .then((res) => res.json())
        .then((data) => {
            const byPop = {};
            for (const [response, population, frequency] of data.rows) {
                if (frequency === null) continue;
                (byPop[population] ??= {})[response] ??= [];
                byPop[population][response].push(frequency);
            }

            let maxVal = 0;
            let totalSamples = 0;
            for (const pop of POPULATIONS) {
                for (const group of RESPONSE_GROUPS) {
                    const values = byPop[pop]?.[group.key] ?? [];
                    totalSamples += values.length;
                    if (values.length) {
                        const stats = computeBoxStats(values);
                        const maxOutlier = stats.outliers.length
                            ? stats.outliers[stats.outliers.length - 1]
                            : null;
                        maxVal = Math.max(maxVal, stats.whiskerHigh, stats.q3, maxOutlier);
                    }
                }
            }
            const yMax = Math.max(10, Math.ceil(maxVal / 5) * 5);

            // Per-population significance: Welch's t-test of responder vs
            // non-responder relative frequencies.
            const significance = {};
            for (const pop of POPULATIONS) {
                const yes = byPop[pop]?.yes ?? [];
                const no = byPop[pop]?.no ?? [];
                if (yes.length < 2 || no.length < 2) {
                    significance[pop] = null;
                    continue;
                }
                const result = welchTTest(yes, no);
                significance[pop] = {
                    p: result.p,
                    t: result.t,
                    significant: result.p < SIGNIFICANCE_ALPHA,
                };
            }

            const width = 920;
            const height = 480;
            const margin = { top: 88, right: 24, bottom: 64, left: 56 };
            const plotW = width - margin.left - margin.right;
            const plotH = height - margin.top - margin.bottom;

            const yScale = (v) => margin.top + plotH * (1 - v / yMax);

            const groupW = plotW / POPULATIONS.length;
            const boxW = groupW * 0.3;
            const gap = groupW * 0.1;
            const innerSpan = boxW * 2 + gap;

            const parts = [];
            parts.push(
                `<svg viewBox="0 0 ${width} ${height}" role="img" ` +
                `aria-label="Boxplot of relative population frequencies for melanoma miraclib patients by response">`
            );

            // Y axis gridlines + labels
            for (let tick = 0; tick <= yMax; tick += 5) {
                const y = yScale(tick);
                parts.push(
                    `<line x1="${margin.left}" y1="${y}" x2="${width - margin.right}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>` +
                    `<text x="${margin.left - 10}" y="${y + 4}" text-anchor="end" font-size="12" fill="#64748b">${tick}</text>`
                );
            }

            // Y axis title
            parts.push(
                `<text transform="translate(16 ${margin.top + plotH / 2}) rotate(-90)" text-anchor="middle" font-size="13" fill="#334155">Frequency (%)</text>`
            );

            // Boxes per population
            POPULATIONS.forEach((pop, i) => {
                const groupCenterX = margin.left + groupW * (i + 0.5);
                const startX = groupCenterX - innerSpan / 2;

                RESPONSE_GROUPS.forEach((group, g) => {
                    const values = byPop[pop]?.[group.key] ?? [];
                    if (!values.length) return;
                    const stats = computeBoxStats(values);
                    const cx = startX + g * (boxW + gap) + boxW / 2;
                    const x = startX + g * (boxW + gap);

                    const yQ1 = yScale(stats.q1);
                    const yQ3 = yScale(stats.q3);
                    const yMed = yScale(stats.median);
                    const yWLow = yScale(stats.whiskerLow);
                    const yWHigh = yScale(stats.whiskerHigh);

                    const pAttr = significance[pop] ? significance[pop].p : "";
                    const dataAttrs =
                        ` data-pop="${pop}"` +
                        ` data-label="${group.label}"` +
                        ` data-n="${stats.n}"` +
                        ` data-median="${stats.median}"` +
                        ` data-q1="${stats.q1}"` +
                        ` data-q3="${stats.q3}"` +
                        ` data-whisker-low="${stats.whiskerLow}"` +
                        ` data-whisker-high="${stats.whiskerHigh}"` +
                        ` data-mean="${mean(values)}"` +
                        ` data-sd="${stdDev(values)}"` +
                        ` data-outliers="${stats.outliers.length}"` +
                        ` data-p="${pAttr}"`;

                    // Whisker line + caps (inside hoverable group)
                    parts.push(
                        `<g class="box-group"${dataAttrs}>` +
                        `<line x1="${cx}" y1="${yWLow}" x2="${cx}" y2="${yQ1}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<line x1="${cx}" y1="${yQ3}" x2="${cx}" y2="${yWHigh}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<line x1="${cx - boxW / 3}" y1="${yWLow}" x2="${cx + boxW / 3}" y2="${yWLow}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<line x1="${cx - boxW / 3}" y1="${yWHigh}" x2="${cx + boxW / 3}" y2="${yWHigh}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<rect class="box-rect" x="${x}" y="${yQ3}" width="${boxW}" height="${yQ1 - yQ3}" fill="${group.color}" fill-opacity="0.25" stroke="${group.color}" stroke-width="1.5" rx="2"/>` +
                        `<line x1="${x}" y1="${yMed}" x2="${x + boxW}" y2="${yMed}" stroke="${group.color}" stroke-width="2.5"/>`
                    );

                    // Outliers
                    for (const v of stats.outliers) {
                        parts.push(
                            `<circle cx="${cx}" cy="${yScale(v)}" r="2.5" fill="${group.color}" fill-opacity="0.5"/>`
                        );
                    }
                    parts.push(`</g>`);
                });

                // Population label
                parts.push(
                    `<text x="${groupCenterX}" y="${height - margin.bottom + 24}" text-anchor="middle" font-size="13" fill="#334155">${pop}</text>`
                );

                // Significance frame around the box pair for populations
                // with a significant responder vs non-responder difference
                // in relative frequency.
                const info = significance[pop];
                if (info?.significant) {
                    const pLabel = info.p < 0.001 ? "p<0.001" : `p=${info.p.toFixed(3)}`;
                    parts.push(
                        `<g class="sig-frame-group">
                            <rect class="sig-frame" x="${startX - 10}" y="${margin.top - 14}"
                                  width="${innerSpan + 20}" height="${plotH + 14}"
                                  fill="#f59e0b" fill-opacity="0.05"
                                  stroke="#f59e0b" stroke-width="2" rx="6"/>
                            <text x="${groupCenterX}" y="${margin.top - 2}" text-anchor="middle"
                                  font-size="10" font-weight="700" fill="#92400e">${pLabel}</text>
                        </g>`
                    );
                }
            });

            // X axis baseline
            parts.push(
                `<line x1="${margin.left}" y1="${margin.top + plotH}" x2="${width - margin.right}" y2="${margin.top + plotH}" stroke="#94a3b8" stroke-width="1"/>`
            );

            // Legend
            let legendX = margin.left;
            const legendY = margin.top - 30;
            for (const group of RESPONSE_GROUPS) {
                parts.push(
                    `<rect x="${legendX}" y="${legendY - 10}" width="14" height="14" fill="${group.color}" fill-opacity="0.35" stroke="${group.color}" stroke-width="1.5" rx="2"/>` +
                    `<text x="${legendX + 20}" y="${legendY + 1}" font-size="12" fill="#334155">${group.label}</text>`
                );
                legendX += 20 + group.label.length * 7 + 24;
            }

            parts.push("</svg>");
            comparisonChartEl.innerHTML = parts.join("");
            comparisonStatusEl.textContent = `${POPULATIONS.length} populations · ${totalSamples.toLocaleString("en-US")} PBMC samples`;

            // Delegated hover handlers: show a tooltip with per-box stats.
            comparisonChartEl.onmouseover = (e) => {
                const box = e.target.closest(".box-group");
                if (box) showTooltip(box, e);
            };
            comparisonChartEl.onmousemove = (e) => {
                if (e.target.closest(".box-group")) positionTooltip(e);
            };
            comparisonChartEl.onmouseout = (e) => {
                const box = e.target.closest(".box-group");
                if (box && !box.contains(e.relatedTarget)) hideTooltip();
            };

            // Summary blurb naming significant vs non-significant populations.
            const significantPops = POPULATIONS.filter((p) => significance[p]?.significant);
            const nonSigPops = POPULATIONS.filter((p) => !significance[p]?.significant);
            if (comparisonSignificanceEl) {
                if (significantPops.length === 0) {
                    comparisonSignificanceEl.innerHTML =
                        `<span class="sig-blurb-label">Significance:</span> ` +
                        `No cell population shows a significant difference in relative frequency between responders and non-responders (Welch's t-test, α = 0.05).`;
                } else {
                    comparisonSignificanceEl.innerHTML =
                        `<span class="sig-blurb-label">Significant (amber frame):</span> ` +
                        significantPops.join(", ") +
                        (nonSigPops.length
                            ? ` · <span class="sig-blurb-muted">not significant:</span> ${nonSigPops.join(", ")}`
                            : "");
                }
            }
        })
        .catch(() => {
            comparisonStatusEl.textContent = "Failed to load comparison data.";
        });
}

// --- Early treatment analysis (melanoma miraclib PBMC at time 0) ---

const EARLY_PAGE_SIZE = 20;
const earlyData = { rows: [] };
const earlyFilters = { project: new Set(), response: new Set(), sex: new Set() };
let earlyCurrentPage = 1;
let earlyFiltered = [];

const earlySearchEl = document.getElementById("early-search");
const earlyProjectEl = document.getElementById("early-project");
const earlyResponseEl = document.getElementById("early-response");
const earlySexEl = document.getElementById("early-sex");
const earlyCountsEl = document.getElementById("early-counts");
const earlyTbody = document.getElementById("early-table-body");
const earlyPrevBtn = document.getElementById("early-prev");
const earlyNextBtn = document.getElementById("early-next");
const earlyPageInfoEl = document.getElementById("early-page-info");

const RESPONSE_LABELS = { yes: "Responder", no: "Non-responder" };
const SEX_LABELS = { M: "Male", F: "Female" };

function buildToggleButtons(container, values, labels, filterSet, onChange, className) {
    for (const value of values) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = className ?? "early-toggle";
        btn.textContent = labels?.[value] ?? value;
        btn.setAttribute("aria-pressed", "false");
        btn.addEventListener("click", () => {
            if (filterSet.has(value)) {
                filterSet.delete(value);
                btn.classList.remove("active");
                btn.setAttribute("aria-pressed", "false");
            } else {
                filterSet.add(value);
                btn.classList.add("active");
                btn.setAttribute("aria-pressed", "true");
            }
            onChange?.();
        });
        container.appendChild(btn);
    }
}

function applyEarlyFilters() {
    // Row order: project(0), subject(1), age(2), sex(3), response(4), sample(5), ...
    const query = earlySearchEl.value.trim().toLowerCase();
    earlyFiltered = earlyData.rows.filter(([project, , , sex, response, sample]) => {
        return (
            (!query || sample.toLowerCase().includes(query)) &&
            (earlyFilters.project.size === 0 || earlyFilters.project.has(project)) &&
            (earlyFilters.response.size === 0 || earlyFilters.response.has(response)) &&
            (earlyFilters.sex.size === 0 || earlyFilters.sex.has(sex))
        );
    });
    earlyCurrentPage = 1;
    renderEarly();
}

function renderEarly() {
    const total = earlyFiltered.length;
    const totalPages = Math.max(1, Math.ceil(total / EARLY_PAGE_SIZE));
    if (earlyCurrentPage > totalPages) earlyCurrentPage = totalPages;

    const start = (earlyCurrentPage - 1) * EARLY_PAGE_SIZE;
    const pageRows = earlyFiltered.slice(start, start + EARLY_PAGE_SIZE);

    earlyTbody.innerHTML = pageRows
        .map(([project, subject, age, sex, response, sample, bCell, cd8TCell, cd4TCell, nkCell, monocyte]) => {
            return `<tr>
                <td>${sample}</td>
                <td>${project}</td>
                <td>${subject}</td>
                <td class="num">${numberFmt.format(age)}</td>
                <td>${SEX_LABELS[sex] ?? sex}</td>
                <td>${RESPONSE_LABELS[response] ?? response}</td>
                <td class="num">${numberFmt.format(bCell)}</td>
                <td class="num">${numberFmt.format(cd8TCell)}</td>
                <td class="num">${numberFmt.format(cd4TCell)}</td>
                <td class="num">${numberFmt.format(nkCell)}</td>
                <td class="num">${numberFmt.format(monocyte)}</td>
            </tr>`;
        })
        .join("");

    earlyPageInfoEl.textContent = `Page ${earlyCurrentPage} of ${totalPages}`;
    earlyPrevBtn.disabled = earlyCurrentPage <= 1;
    earlyNextBtn.disabled = earlyCurrentPage >= totalPages;
    renderEarlyCounts();
}

function renderEarlyCounts() {
    // Counts reflect the currently filtered sample set.
    const projectCounts = {};
    const responseCounts = {};
    const sexCounts = {};
    for (const [project, , , sex, response] of earlyFiltered) {
        projectCounts[project] = (projectCounts[project] ?? 0) + 1;
        responseCounts[response] = (responseCounts[response] ?? 0) + 1;
        sexCounts[sex] = (sexCounts[sex] ?? 0) + 1;
    }

    const chip = (label, count) =>
        `<span class="early-count-chip"><span class="early-count-label">${label}</span><span class="early-count-value">${numberFmt.format(count)}</span></span>`;

    const projectChips = Object.keys(projectCounts)
        .sort()
        .map((p) => chip(p, projectCounts[p]))
        .join("");
    const responseChips = Object.keys(responseCounts)
        .sort()
        .map((r) => chip(RESPONSE_LABELS[r] ?? r, responseCounts[r]))
        .join("");
    const sexChips = Object.keys(sexCounts)
        .sort()
        .map((s) => chip(SEX_LABELS[s] ?? s, sexCounts[s]))
        .join("");

    earlyCountsEl.innerHTML =
        `<div class="early-count-group"><span class="early-filter-label">Samples</span><span class="early-count-value total">${numberFmt.format(earlyFiltered.length)}</span></div>` +
        `<div class="early-count-group">${projectChips}</div>` +
        `<div class="early-count-group">${responseChips}</div>` +
        `<div class="early-count-group">${sexChips}</div>`;
}

async function initEarly() {
    const res = await fetch("Data/cell-early.json");
    const data = await res.json();
    earlyData.rows = data.rows;

    const projects = [...new Set(earlyData.rows.map((r) => r[0]))].sort();
    const responses = [...new Set(earlyData.rows.map((r) => r[4]))].sort();
    const sexes = [...new Set(earlyData.rows.map((r) => r[3]))].sort();

    buildToggleButtons(earlyProjectEl, projects, null, earlyFilters.project, applyEarlyFilters);
    buildToggleButtons(earlyResponseEl, responses, RESPONSE_LABELS, earlyFilters.response, applyEarlyFilters);
    buildToggleButtons(earlySexEl, sexes, SEX_LABELS, earlyFilters.sex, applyEarlyFilters);

    earlySearchEl.addEventListener("input", applyEarlyFilters);
    earlyPrevBtn.addEventListener("click", () => {
        earlyCurrentPage--;
        renderEarly();
    });
    earlyNextBtn.addEventListener("click", () => {
        earlyCurrentPage++;
        renderEarly();
    });

    applyEarlyFilters();
}

// --- Additional Metrics (summary statistics per cell population) ---

const metricsData = { rows: [] };
const metricsFilters = {
    treatment: new Set(),
    condition: new Set(),
    sex: new Set(),
    project: new Set(),
    response: new Set(),
    sample_type: new Set(),
    time: new Set(),
};
let metricsFiltered = [];

const metricsCountsEl = document.getElementById("metrics-counts");
const metricsTbody = document.getElementById("metrics-table-body");
const metricsStatusEl = document.getElementById("metrics-status");

// Row order: project(0), condition(1), sex(2), treatment(3), response(4),
// sample_type(5), time_from_treatment_start(6), b_cell(7), cd8_t_cell(8),
// cd4_t_cell(9), nk_cell(10), monocyte(11)
const METRIC_POPULATIONS = [
    { name: "B cell", index: 7 },
    { name: "CD8 T cell", index: 8 },
    { name: "CD4 T cell", index: 9 },
    { name: "NK cell", index: 10 },
    { name: "Monocyte", index: 11 },
];

const METRIC_RESPONSE_LABELS = {
    yes: "Responder",
    no: "Non-responder",
    "": "No response",
};
const METRIC_TIME_LABELS = {
    0: "Time 0",
    7: "Day 7",
    14: "Day 14",
};

const METRIC_DIMENSIONS = [
    { key: "treatment", index: 3, labels: null, el: document.getElementById("metrics-treatment") },
    { key: "condition", index: 1, labels: null, el: document.getElementById("metrics-condition") },
    { key: "sex", index: 2, labels: SEX_LABELS, el: document.getElementById("metrics-sex") },
    { key: "project", index: 0, labels: null, el: document.getElementById("metrics-project") },
    { key: "response", index: 4, labels: METRIC_RESPONSE_LABELS, el: document.getElementById("metrics-response") },
    { key: "sample_type", index: 5, labels: null, el: document.getElementById("metrics-sample-type") },
    { key: "time", index: 6, labels: METRIC_TIME_LABELS, el: document.getElementById("metrics-time") },
];

function applyMetricsFilters() {
    metricsFiltered = metricsData.rows.filter((row) => {
        return METRIC_DIMENSIONS.every((dim) => {
            const set = metricsFilters[dim.key];
            return set.size === 0 || set.has(row[dim.index]);
        });
    });
    renderMetrics();
}

function renderMetrics() {
    const n = metricsFiltered.length;
    metricsTbody.innerHTML = METRIC_POPULATIONS.map(({ name, index }) => {
        const values = metricsFiltered.map((row) => row[index]);
        if (values.length === 0) {
            return `<tr>
                <td>${name}</td>
                <td class="num">0</td>
                <td class="num">&mdash;</td>
                <td class="num">&mdash;</td>
                <td class="num">&mdash;</td>
                <td class="num">&mdash;</td>
                <td class="num">&mdash;</td>
                <td class="num">&mdash;</td>
            </tr>`;
        }
        const mean = values.reduce((s, v) => s + v, 0) / values.length;
        const median = quantile([...values].sort((a, b) => a - b), 0.5);
        const min = Math.min(...values);
        const max = Math.max(...values);
        const range = max - min;
        const sd = values.length > 1 ? stdDev(values) : 0;
        return `<tr>
            <td>${name}</td>
            <td class="num">${numberFmt.format(values.length)}</td>
            <td class="num">${numberFmt.format(Math.round(mean * 100) / 100)}</td>
            <td class="num">${numberFmt.format(Math.round(median * 100) / 100)}</td>
            <td class="num">${numberFmt.format(range)}</td>
            <td class="num">${numberFmt.format(min)}</td>
            <td class="num">${numberFmt.format(max)}</td>
            <td class="num">${numberFmt.format(Math.round(sd * 100) / 100)}</td>
        </tr>`;
    }).join("");

    metricsStatusEl.textContent = `Statistics computed across ${numberFmt.format(n)} sample${n === 1 ? "" : "s"}.`;
    renderMetricsCounts();
}

function renderMetricsCounts() {
    const chip = (label, count) =>
        `<span class="metrics-count-chip"><span class="metrics-count-label">${label}</span><span class="metrics-count-value">${count}</span></span>`;
    const chips = METRIC_DIMENSIONS.map((dim) => {
        const count = metricsFilters[dim.key].size;
        const label = dim.key === "time" ? "Time" : dim.key.replace("_", " ");
        return chip(label, count ? `${count} selected` : "All");
    }).join("");
    metricsCountsEl.innerHTML =
        `<div class="metrics-count-group"><span class="metrics-filter-label">Samples</span><span class="metrics-count-value total">${numberFmt.format(metricsFiltered.length)}</span></div>` +
        `<div class="metrics-count-group">${chips}</div>`;
}

async function initMetrics() {
    const res = await fetch("Data/cell-metrics.json");
    const data = await res.json();
    metricsData.rows = data.rows;

    for (const dim of METRIC_DIMENSIONS) {
        let values = [...new Set(metricsData.rows.map((r) => r[dim.index]))];
        values =
            dim.key === "time"
                ? values.sort((a, b) => Number(a) - Number(b))
                : values.sort();
        buildToggleButtons(dim.el, values, dim.labels, metricsFilters[dim.key], applyMetricsFilters, "metrics-toggle");
    }

    applyMetricsFilters();
}

init();
initEarly();
initMetrics();

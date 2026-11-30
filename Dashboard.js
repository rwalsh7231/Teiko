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
    const res = await fetch("cell-data.json");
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

function renderComparison() {
    fetch("cell-comparison.json")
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
                        maxVal = Math.max(maxVal, stats.whiskerHigh, stats.q3);
                    }
                }
            }
            const yMax = Math.max(10, Math.ceil(maxVal / 5) * 5);

            const width = 920;
            const height = 440;
            const margin = { top: 24, right: 24, bottom: 64, left: 56 };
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

                    // Whisker line + caps
                    parts.push(
                        `<line x1="${cx}" y1="${yWLow}" x2="${cx}" y2="${yQ1}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<line x1="${cx}" y1="${yQ3}" x2="${cx}" y2="${yWHigh}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<line x1="${cx - boxW / 3}" y1="${yWLow}" x2="${cx + boxW / 3}" y2="${yWLow}" stroke="${group.color}" stroke-width="1.5"/>` +
                        `<line x1="${cx - boxW / 3}" y1="${yWHigh}" x2="${cx + boxW / 3}" y2="${yWHigh}" stroke="${group.color}" stroke-width="1.5"/>`
                    );

                    // Box
                    parts.push(
                        `<rect x="${x}" y="${yQ3}" width="${boxW}" height="${yQ1 - yQ3}" fill="${group.color}" fill-opacity="0.25" stroke="${group.color}" stroke-width="1.5" rx="2"/>`
                    );

                    // Median
                    parts.push(
                        `<line x1="${x}" y1="${yMed}" x2="${x + boxW}" y2="${yMed}" stroke="${group.color}" stroke-width="2.5"/>`
                    );

                    // Outliers
                    for (const v of stats.outliers) {
                        parts.push(
                            `<circle cx="${cx}" cy="${yScale(v)}" r="2.5" fill="${group.color}" fill-opacity="0.5"/>`
                        );
                    }
                });

                // Population label
                parts.push(
                    `<text x="${groupCenterX}" y="${height - margin.bottom + 24}" text-anchor="middle" font-size="13" fill="#334155">${pop}</text>`
                );
            });

            // X axis baseline
            parts.push(
                `<line x1="${margin.left}" y1="${margin.top + plotH}" x2="${width - margin.right}" y2="${margin.top + plotH}" stroke="#94a3b8" stroke-width="1"/>`
            );

            // Legend
            let legendX = margin.left;
            const legendY = margin.top - 8;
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
        })
        .catch(() => {
            comparisonStatusEl.textContent = "Failed to load comparison data.";
        });
}

init();

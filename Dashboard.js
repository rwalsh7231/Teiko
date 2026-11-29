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
}

init();

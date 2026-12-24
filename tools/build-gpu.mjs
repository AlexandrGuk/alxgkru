import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ASSET = "20261209";
const LASTMOD = "2026-12-09";
const SITE = "https://alxgk.site";
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const PAIRS = [
    ["rtx-4070", "rx-7800-xt"],
    ["rtx-5090", "rtx-4090"],
    ["rtx-4060", "rtx-3060"],
    ["rtx-4060-ti", "rx-7700-xt"],
    ["rtx-4070-super", "rx-7800-xt"],
    ["rtx-4080", "rtx-4090"],
    ["rtx-5070", "rtx-4070"],
    ["rtx-5080", "rtx-4080-super"],
    ["rx-9070-xt", "rtx-5070-ti"],
    ["rx-6600", "rtx-3060"],
    ["rtx-3060-ti", "rx-6700-xt"],
    ["arc-b580", "rtx-4060"],
    ["rtx-4060-laptop", "rtx-4050-laptop"],
    ["gtx-1660-super", "rx-580"],
    ["rtx-4070", "rtx-4070-super"],
    ["rx-7900-xtx", "rtx-4080"]
];

const nf = new Intl.NumberFormat("ru-RU");

function esc(value) {
    return String(value).replace(/[&<>"']/g, (char) => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[char]));
}

function jsonld(data) {
    return JSON.stringify(data, null, 2).replace(/</g, "\\u003c");
}

function fmt(value) {
    if (value == null || value === "") return "—";
    return nf.format(value);
}

function plural(n, one, few, many) {
    const n10 = n % 10;
    const n100 = n % 100;
    if (n10 === 1 && n100 !== 11) return one;
    if (n10 >= 2 && n10 <= 4 && (n100 < 12 || n100 > 14)) return few;
    return many;
}

function clockText(gpu) {
    if (gpu.base && gpu.boost) return `${fmt(gpu.base)}–${fmt(gpu.boost)} МГц`;
    if (gpu.boost) return `до ${fmt(gpu.boost)} МГц`;
    if (gpu.base) return `${fmt(gpu.base)} МГц`;
    return "—";
}

function clockNum(gpu) {
    return gpu.boost || gpu.base || null;
}

function memoryText(gpu) {
    if (gpu.memory == null) return "—";
    return `${fmt(gpu.memory)} ГБ ${gpu.memoryType || ""}`.trim();
}

const SPEC = [
    { label: "Год", text: (g) => String(g.year), num: (g) => g.year, better: null },
    { label: "Сегмент", text: (g) => (g.laptop ? "Ноутбук" : "Десктоп"), num: () => null, better: null },
    { label: "Архитектура", text: (g) => g.architecture, num: () => null, better: null },
    { label: "Ядро", text: (g) => g.core, num: () => null, better: null },
    { label: "Техпроцесс", text: (g) => (g.process == null ? "—" : `${fmt(g.process)} нм`), num: (g) => g.process, better: null },
    { label: "Интерфейс", text: (g) => g.iface || "—", num: () => null, better: null },
    { label: "Частота", text: clockText, num: clockNum, better: "high" },
    { label: "Шейдеры", text: (g) => fmt(g.shaders), num: (g) => g.shaders, better: "high" },
    { label: "RT-блоки", text: (g) => fmt(g.rt), num: (g) => g.rt, better: "high" },
    { label: "Tensor / AI", text: (g) => fmt(g.matrix), num: (g) => g.matrix, better: "high" },
    { label: "ROP", text: (g) => fmt(g.rop), num: (g) => g.rop, better: "high" },
    { label: "TMU", text: (g) => fmt(g.tmu), num: (g) => g.tmu, better: "high" },
    { label: "Память", text: memoryText, num: (g) => g.memory, better: "high" },
    { label: "Шина", text: (g) => (g.bus == null ? "—" : `${fmt(g.bus)} бит`), num: (g) => g.bus, better: "high" },
    { label: "Пропускная способность", text: (g) => (g.bandwidth == null ? "—" : `${fmt(g.bandwidth)} ГБ/с`), num: (g) => g.bandwidth, better: "high" },
    { label: "TDP", text: (g) => (g.tdp == null ? "—" : `${fmt(g.tdp)} Вт`), num: (g) => g.tdp, better: "low" },
    { label: "Блок питания", text: (g) => (g.psu ? `от ${fmt(g.psu)} Вт` : "—"), num: (g) => g.psu, better: "low" },
    { label: "Доп. питание", text: (g) => g.power || "—", num: () => null, better: null },
    { label: "DirectX", text: (g) => g.dx || "—", num: () => null, better: null },
    { label: "Индекс", text: (g) => `${g.score} из 100`, num: (g) => g.score, better: "high" }
];

function specTable(gpu) {
    const rows = SPEC.map((row) => `<tr><th scope="row">${esc(row.label)}</th><td>${esc(row.text(gpu))}</td></tr>`).join("\n");
    return `<div class="window data-wrap"><table class="data-table">\n${rows}\n</table></div>`;
}

function compareTable(a, b) {
    const rows = SPEC.map((row) => {
        const av = row.num(a);
        const bv = row.num(b);
        let aBest = false;
        let bBest = false;
        if (row.better && av != null && bv != null && av !== bv) {
            const high = row.better === "high";
            aBest = high ? av > bv : av < bv;
            bBest = !aBest;
        }
        return `<tr><th scope="row">${esc(row.label)}</th><td${aBest ? ' class="is-best"' : ""}>${esc(row.text(a))}</td><td${bBest ? ' class="is-best"' : ""}>${esc(row.text(b))}</td></tr>`;
    }).join("\n");
    return `<div class="window data-wrap"><table class="data-table">
<thead><tr><th>Характеристика</th><th>${esc(a.name)}</th><th>${esc(b.name)}</th></tr></thead>
<tbody>
${rows}
</tbody>
</table></div>`;
}

function segmentPool(gpu, list) {
    return list
        .filter((item) => Boolean(item.laptop) === Boolean(gpu.laptop))
        .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name, "ru"));
}

function readFaq(html) {
    const section = html.match(/<section class="guide" id="faq">([\s\S]*?)<\/section>/);
    if (!section) return [];
    return section[1].split(/<h3>/).slice(1).map((part) => {
        const [question, rest] = part.split("</h3>");
        const answer = [...rest.matchAll(/<p>([\s\S]*?)<\/p>/g)]
            .map((match) => match[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
            .join(" ");
        return {
            q: question.replace(/<[^>]+>/g, "").trim(),
            a: answer
        };
    }).filter((item) => item.q && item.a);
}

function faqEntities(items) {
    return items.map((item) => ({
        "@type": "Question",
        name: item.q,
        acceptedAnswer: { "@type": "Answer", text: item.a }
    }));
}

function breadcrumb(items) {
    return {
        "@type": "BreadcrumbList",
        itemListElement: items.map((item, index) => ({
            "@type": "ListItem",
            position: index + 1,
            name: item.name,
            item: item.url
        }))
    };
}

function shell({ title, description, canonical, depth, crumbs, body, graph }) {
    const up = "../".repeat(depth);
    return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <script src="${up}assets/metrika.js?v=${ASSET}" async></script>
    <noscript><div><img src="https://mc.yandex.ru/watch/115515859" style="position:absolute; left:-9999px;" alt=""></div></noscript>
    <meta name="generator" content="tools/build-gpu.mjs">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${canonical}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="alxgk.site">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:url" content="${canonical}">
    <meta property="og:image" content="${SITE}/assets/og.png">
    <meta name="twitter:card" content="summary_large_image">
    <link rel="icon" type="image/png" href="${up}assets/favicon.png">
    <link rel="stylesheet" href="${up}assets/fonts/fonts.css?v=${ASSET}">
    <link rel="stylesheet" href="${up}assets/retro.css?v=${ASSET}">
    <script type="application/ld+json">
${jsonld({ "@context": "https://schema.org", "@graph": graph })}
    </script>
</head>
<body>
    <nav class="nav">
        <a href="${up}" class="nav-home">alxgk.site</a>
        <a href="${up}">Главная</a>
    </nav>
    <main class="page">
        <p class="crumbs"><a href="${up}">Главная</a> / <a href="${up}gpu/">Сравнение видеокарт</a> / ${crumbs}</p>
        ${body}
    </main>
</body>
</html>
`;
}

function modelPage(gpu, list, leader) {
    const pool = segmentPool(gpu, list);
    const index = pool.findIndex((item) => item.id === gpu.id);
    const slower = pool[index - 1];
    const faster = pool[index + 1];
    const kind = gpu.laptop ? "ноутбучная" : "десктопная";
    const segmentName = gpu.laptop ? "ноутбуков" : "десктопных карт";
    const tdp = gpu.tdp == null ? "TDP в базе не указан" : `TDP ${fmt(gpu.tdp)} Вт`;
    const bus = gpu.bus == null ? "шина в базе не указана" : `шина ${fmt(gpu.bus)} бит`;
    const bandwidth = gpu.bandwidth == null ? "пропускная способность в базе не указана" : `пропускная способность ${fmt(gpu.bandwidth)} ГБ/с`;
    const psu = gpu.psu ? ` Ориентир по блоку питания — от ${fmt(gpu.psu)} Вт.` : "";
    const near = [
        slower ? `Ближайшая более слабая карта того же сегмента — <a href="../${slower.id}/">${esc(slower.name)}</a>, индекс ${slower.score}.` : `Среди ${segmentName} в этой базе ниже по индексу карт нет.`,
        faster ? `Ближайшая более быстрая — <a href="../${faster.id}/">${esc(faster.name)}</a>, индекс ${faster.score}.` : `Среди ${segmentName} в этой базе выше по индексу карт нет.`
    ].join(" ");
    const canonical = `${SITE}/gpu/${gpu.id}/`;
    const title = `${gpu.name} — характеристики и индекс`;
    const description = `${gpu.name}: ${kind} видеокарта ${gpu.vendor}, ${gpu.year} год. ${memoryText(gpu)}, ${tdp}, индекс растеризации ${gpu.score} из 100.`;
    const body = `<h1 class="page-title">${esc(gpu.name)}</h1>
        <p class="lede">${esc(gpu.name)} — ${kind} видеокарта ${esc(gpu.vendor)}, ${gpu.year} год, архитектура ${esc(gpu.architecture)}, ядро ${esc(gpu.core)}, техпроцесс ${fmt(gpu.process)} нм. Индекс растеризации в этой базе — ${gpu.score} из 100, где 100 — это ${esc(leader.name)}. Память ${esc(memoryText(gpu))}, ${bus}, ${bandwidth}. Частота: ${esc(clockText(gpu))}. ${tdp}, дополнительное питание: ${esc(gpu.power || "—")}.${esc(psu)} Интерфейс ${esc(gpu.iface || "—")}, DirectX ${esc(gpu.dx || "—")}.</p>
        <p class="lede">${near} Открыть карту в общей таблице: <a href="../?cards=${gpu.id}">сравнение ${esc(gpu.name)}</a>.</p>
        <section class="guide">
            <h2>Характеристики</h2>
            ${specTable(gpu)}
            <h2>Как читать индекс</h2>
            <p>Индекс сравнивает растеризацию и не включает трассировку лучей, DLSS и FSR. Для карт уровня GeForce RTX 3080 и выше в исходной сводке больше вес у разрешения 4K. У ноутбучных карт в строке TDP указан верхний TGP: в конкретном ноутбуке лимит часто ниже. Частоты, питание и TDP десктопных карт — референсные. У Radeon RX 5000 и новее нижняя частота — Game Clock. RT-блоки и Tensor / AI у NVIDIA, AMD и Intel устроены по-разному, эти числа между производителями лучше не складывать.</p>
        </section>`;
    const graph = [
        {
            "@type": "WebPage",
            "@id": `${canonical}#webpage`,
            url: canonical,
            name: title,
            description,
            inLanguage: "ru",
            isPartOf: { "@id": `${SITE}/#website` }
        },
        breadcrumb([
            { name: "Главная", url: `${SITE}/` },
            { name: "Сравнение видеокарт", url: `${SITE}/gpu/` },
            { name: gpu.name, url: canonical }
        ])
    ];
    return shell({
        title,
        description,
        canonical,
        depth: 2,
        crumbs: esc(gpu.name),
        body,
        graph
    });
}

function compareLead(a, b, leader) {
    const diff = Math.abs(a.score - b.score);
    const score = a.score === b.score
        ? `Индекс растеризации у ${a.name} и ${b.name} одинаковый: ${a.score} из 100.`
        : `По индексу растеризации впереди ${a.score > b.score ? a.name : b.name}: ${Math.max(a.score, b.score)} против ${Math.min(a.score, b.score)}. Разница — ${diff} ${plural(diff, "пункт", "пункта", "пунктов")} из 100, где 100 — это ${leader.name}.`;
    const memory = a.memory === b.memory
        ? `Объём памяти совпадает: ${fmt(a.memory)} ГБ (${a.memoryType} и ${b.memoryType}).`
        : `Памяти больше у ${a.memory > b.memory ? a.name : b.name}: ${fmt(Math.max(a.memory, b.memory))} ГБ против ${fmt(Math.min(a.memory, b.memory))} ГБ.`;
    const bus = a.bus == null || b.bus == null
        ? ""
        : a.bus === b.bus
            ? ` Шина у обеих ${fmt(a.bus)} бит.`
            : ` Шина шире у ${a.bus > b.bus ? a.name : b.name}: ${fmt(Math.max(a.bus, b.bus))} бит против ${fmt(Math.min(a.bus, b.bus))}.`;
    const tdp = a.tdp == null || b.tdp == null
        ? ""
        : a.tdp === b.tdp
            ? ` TDP совпадает: ${fmt(a.tdp)} Вт.`
            : ` TDP ниже у ${a.tdp < b.tdp ? a.name : b.name}: ${fmt(Math.min(a.tdp, b.tdp))} Вт против ${fmt(Math.max(a.tdp, b.tdp))} Вт.`;
    return `${score} ${memory}${bus}${tdp}`;
}

function comparePage(a, b, leader) {
    const slug = `${a.id}-vs-${b.id}`;
    const canonical = `${SITE}/gpu/compare/${slug}/`;
    const title = `${a.name} и ${b.name} — сравнение`;
    const description = `Сравнение ${a.name} и ${b.name}: память, шина, TDP и индекс растеризации. ${a.score} и ${b.score} из 100.`;
    const faq = [
        {
            q: "Что означает индекс в этом сравнении?",
            a: `Индекс — относительная скорость растеризации по одной шкале, где 100 — это ${leader.name}. У ${a.name} индекс ${a.score}, у ${b.name} — ${b.score}. Полоска на странице показывает эту же шкалу, а не долю внутри пары.`
        },
        {
            q: "Учитываются ли DLSS, FSR и трассировка?",
            a: "Нет. Индекс про растеризацию. Трассировка лучей, DLSS, FSR и генерация кадров в число не входят. RT-блоки и матричные блоки NVIDIA, AMD и Intel считаются по-разному."
        },
        {
            q: `Как открыть ${a.name} и ${b.name} в общей таблице?`,
            a: "На странице сравнения видеокарт в адрес можно передать параметр cards. Ссылка «Открыть в таблице» на этой странице уже подставляет обе модели, лимит таблицы — шесть карт."
        }
    ];
    const body = `<h1 class="page-title page-title-long">${esc(a.name)} и ${esc(b.name)}</h1>
        <p class="lede">${esc(compareLead(a, b, leader))} ${a.laptop || b.laptop ? "Если в паре есть ноутбучная карта, её TDP — верхний TGP, в конкретном ноутбуке он часто ниже." : "Частоты и питание десктопных карт — референсные."}</p>
        <p class="lede"><a href="../../?cards=${a.id},${b.id}">Открыть в таблице</a> · <a href="../../${a.id}/">${esc(a.name)}</a> · <a href="../../${b.id}/">${esc(b.name)}</a></p>
        <div class="meters">
            <p>${esc(a.name)} — ${a.score}</p>
            <div class="meter"><span style="width:${a.score}%"></span></div>
            <p>${esc(b.name)} — ${b.score}</p>
            <div class="meter"><span style="width:${b.score}%"></span></div>
        </div>
        <section class="guide">
            <h2>Характеристики рядом</h2>
            ${compareTable(a, b)}
            <p>Зелёным отмечено лучшее число в строке, если для неё задано направление. Для TDP и блока питания лучше меньшее значение. Архитектуру, техпроцесс и разъёмы так не сравнивают.</p>
            <h2>Вопросы и ответы</h2>
            ${faq.map((item) => `<h3>${esc(item.q)}</h3>\n<p>${esc(item.a)}</p>`).join("\n")}
        </section>`;
    const graph = [
        {
            "@type": "WebPage",
            "@id": `${canonical}#webpage`,
            url: canonical,
            name: title,
            description,
            inLanguage: "ru",
            isPartOf: { "@id": `${SITE}/#website` }
        },
        {
            "@type": "FAQPage",
            mainEntity: faqEntities(faq)
        },
        breadcrumb([
            { name: "Главная", url: `${SITE}/` },
            { name: "Сравнение видеокарт", url: `${SITE}/gpu/` },
            { name: `${a.name} и ${b.name}`, url: canonical }
        ])
    ];
    return { slug, html: shell({
        title,
        description,
        canonical,
        depth: 3,
        crumbs: `${esc(a.name)} и ${esc(b.name)}`,
        body,
        graph
    }) };
}

function catalog(list, pairs) {
    const rows = list.map((gpu) => `<tr>
<td><a href="${gpu.id}/">${esc(gpu.name)}</a></td>
<td>${esc(gpu.vendor)}</td>
<td>${gpu.laptop ? "Ноутбук" : "Десктоп"}</td>
<td>${gpu.year}</td>
<td>${esc(memoryText(gpu))}</td>
<td>${gpu.tdp == null ? "—" : `${fmt(gpu.tdp)} Вт`}</td>
<td>${gpu.score}</td>
</tr>`).join("\n");
    const links = pairs.map(([a, b]) => `<li><a href="compare/${a.id}-vs-${b.id}/">${esc(a.name)} и ${esc(b.name)}</a></li>`).join("\n");
    return `<div class="window data-wrap"><table class="data-table">
<thead><tr><th>Модель</th><th>Производитель</th><th>Тип</th><th>Год</th><th>Память</th><th>TDP</th><th>Индекс</th></tr></thead>
<tbody>
${rows}
</tbody>
</table></div>
<h2>Готовые сравнения</h2>
<ul class="pair-list">
${links}
</ul>`;
}

function sitemap(urls) {
    const body = urls.map((url) => `    <url><loc>${url}</loc><lastmod>${LASTMOD}</lastmod></url>`).join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`;
}

async function cleanGenerated(dir, keep) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
        if (!entry.isDirectory() || keep.has(entry.name)) continue;
        const file = path.join(dir, entry.name, "index.html");
        const html = await readFile(file, "utf8").catch(() => "");
        if (html.includes('content="tools/build-gpu.mjs"')) {
            await rm(path.join(dir, entry.name), { recursive: true, force: true });
        }
    }
}

const source = await readFile("gpu/gpus.js", "utf8");
const GPUS = new Function(`${source}\nreturn GPUS;`)();
if (!Array.isArray(GPUS) || GPUS.length < 100) throw new Error("gpu/gpus.js did not load");
const byId = new Map(GPUS.map((gpu) => [gpu.id, gpu]));
const leader = GPUS.reduce((best, gpu) => (gpu.score > best.score ? gpu : best));
const pairs = PAIRS.map(([left, right]) => {
    const a = byId.get(left);
    const b = byId.get(right);
    if (!a || !b) throw new Error(`unknown pair ${left} vs ${right}`);
    return [a, b];
});

await cleanGenerated("gpu", new Set([...byId.keys(), "compare"]));
await mkdir("gpu/compare", { recursive: true });
await cleanGenerated("gpu/compare", new Set(pairs.map(([a, b]) => `${a.id}-vs-${b.id}`)));

for (const gpu of GPUS) {
    const dir = path.join("gpu", gpu.id);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "index.html"), modelPage(gpu, GPUS, leader));
}

for (const [a, b] of pairs) {
    const page = comparePage(a, b, leader);
    const dir = path.join("gpu/compare", page.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, "index.html"), page.html);
}

let indexHtml = await readFile("gpu/index.html", "utf8");
const catalogHtml = catalog(GPUS, pairs);
if (!indexHtml.includes("<!-- gpu-build:catalog:start -->")) throw new Error("catalog markers missing");
indexHtml = indexHtml.replace(
    /<!-- gpu-build:catalog:start -->[\s\S]*?<!-- gpu-build:catalog:end -->/,
    `<!-- gpu-build:catalog:start -->\n${catalogHtml}\n<!-- gpu-build:catalog:end -->`
);
const faq = readFaq(indexHtml);
if (faq.length < 3) throw new Error("gpu faq missing");
const indexGraph = {
    "@context": "https://schema.org",
    "@graph": [
        {
            "@type": "WebApplication",
            "@id": `${SITE}/gpu/#app`,
            name: "Сравнение видеокарт",
            url: `${SITE}/gpu/`,
            description: "Сравнение десктопных и ноутбучных видеокарт NVIDIA, AMD и Intel: характеристики и индекс растеризации.",
            applicationCategory: "UtilitiesApplication",
            operatingSystem: "Any",
            browserRequirements: "Requires JavaScript for the interactive table. The catalog is in the HTML.",
            inLanguage: "ru",
            isAccessibleForFree: true,
            offers: { "@type": "Offer", price: "0", priceCurrency: "RUB" },
            isPartOf: { "@id": `${SITE}/#website` }
        },
        breadcrumb([
            { name: "Главная", url: `${SITE}/` },
            { name: "Сравнение видеокарт", url: `${SITE}/gpu/` }
        ]),
        { "@type": "FAQPage", mainEntity: faqEntities(faq) },
        {
            "@type": "ItemList",
            name: "Видеокарты в базе",
            numberOfItems: GPUS.length,
            itemListElement: GPUS.map((gpu, index) => ({
                "@type": "ListItem",
                position: index + 1,
                name: gpu.name,
                url: `${SITE}/gpu/${gpu.id}/`
            }))
        }
    ]
};
if (!indexHtml.includes('id="gpu-jsonld"')) throw new Error("json-ld placeholder missing");
indexHtml = indexHtml.replace(
    /<script type="application\/ld\+json" id="gpu-jsonld">[\s\S]*?<\/script>/,
    `<script type="application/ld+json" id="gpu-jsonld">\n${jsonld(indexGraph)}\n    </script>`
);
await writeFile("gpu/index.html", indexHtml);

const urls = [
    `${SITE}/`,
    `${SITE}/gpu/`,
    ...GPUS.map((gpu) => `${SITE}/gpu/${gpu.id}/`),
    ...pairs.map(([a, b]) => `${SITE}/gpu/compare/${a.id}-vs-${b.id}/`),
    `${SITE}/json-parser/`,
    `${SITE}/html-minifier/`,
    `${SITE}/user-agent/`,
    `${SITE}/vin-code/`,
    `${SITE}/game-forest/`
];
await writeFile("sitemap.xml", sitemap(urls));
const namesMissing = GPUS.filter((gpu) => !indexHtml.includes(gpu.name)).map((gpu) => gpu.name);
if (namesMissing.length) throw new Error(`names missing from catalog: ${namesMissing.join(", ")}`);
console.log(`gpus ${GPUS.length}, compares ${pairs.length}, urls ${urls.length}`);

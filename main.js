// National Parks charts using D3.js
'use strict';

const C = {
  pine: '#2e7b63',
  forest: '#173d32',
  amber: '#cf8956',
  sage: '#a7c3ab',
  muted: '#718579',
  paper: '#f9f8f3',
  grid: '#e8ede6'
};

const fmt = d3.format(',');
const fmtShort = d3.format('.2s');
const pct = d3.format('+.1f');

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
];

const state = {
  rank: [],
  monthly: [],
  annual: [],
  ready: false,
  a: 'GRSM',
  b: 'ZION',
  heatYear: 2025
};

const tooltip = d3.select('#tooltip');

function showTip(event, html) {
  tooltip.html(html).style('opacity', 1);
  moveTip(event);
}

function moveTip(event) {
  let x = event.clientX + 16;
  let y = event.clientY + 16;

  const w = 270;
  const h = 160;

  x = Math.min(x, window.innerWidth - w - 8);
  y = Math.min(y, window.innerHeight - h - 8);

  tooltip
    .style('left', Math.max(8, x) + 'px')
    .style('top', Math.max(8, y) + 'px');
}

function hideTip() {
  tooltip.style('opacity', 0);
}

const vFmt = v =>
  v >= 1e6
    ? (v / 1e6).toFixed(2) + 'M'
    : v >= 1000
      ? (v / 1000).toFixed(0) + 'K'
      : fmt(v);

const parkName = code =>
  state.rank.find(d => d.code === code)?.park || code;

function svgAt(id, w, h) {
  const host = d3.select('#' + id);

  host.selectAll('*').remove();

  return host.append('svg')
    .attr('viewBox', `0 0 ${w} ${h}`)
    .attr('xmlns', 'http://www.w3.org/2000/svg')
    .attr('aria-hidden', 'true');
}

function note(id, message) {
  d3.select('#' + id).html(
    `<div class="placeholder"><strong>Monthly data needed</strong><span>${message}</span><code>node scripts/fetch-data.mjs</code></div>`
  );
}

function tspanText(svg, x, y, txt, cls) {
  return svg.append('text')
    .attr('x', x)
    .attr('y', y)
    .attr('class', cls || 'chart-label')
    .text(txt);
}

function axes(
  svg, x, y, width, height, left, bottom,
  xTicks = null, yTicks = null
) {
  const gx = svg.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${bottom})`)
    .call(
      d3.axisBottom(x)
        .ticks(xTicks || 6)
        .tickSizeOuter(0)
    );

  const gy = svg.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(${left},0)`)
    .call(
      d3.axisLeft(y)
        .ticks(yTicks || 5)
        .tickSizeOuter(0)
        .tickFormat(vFmt)
    );

  return [gx, gy];
}

function rankChart() {
  const w = 1040;
  const h = 505;
  const m = { t: 10, r: 91, b: 35, l: 229 };

  const s = d3.scaleLinear()
    .domain([0, d3.max(state.rank, d => d.visits) * 1.08])
    .range([m.l, w - m.r]);

  const y = d3.scaleBand()
    .domain(state.rank.map(d => d.code))
    .range([m.t, h - m.b])
    .padding(.27);

  const svg = svgAt('ranking-chart', w, h);

  svg.append('g')
    .attr('transform', `translate(0,${h - m.b})`)
    .attr('class', 'axis')
    .call(
      d3.axisBottom(s)
        .ticks(5)
        .tickFormat(vFmt)
        .tickSizeOuter(0)
    );

  svg.selectAll('.bar-line')
    .data(state.rank)
    .join('line')
    .attr('x1', m.l)
    .attr('x2', w - m.r)
    .attr('y1', d => y(d.code) + y.bandwidth() + 4)
    .attr('y2', d => y(d.code) + y.bandwidth() + 4)
    .attr('stroke', '#f0f1e9');

  svg.selectAll('.rank-label')
    .data(state.rank)
    .join('text')
    .attr('x', m.l - 14)
    .attr('y', d => y(d.code) + y.bandwidth() / 2 + 4)
    .attr('text-anchor', 'end')
    .attr('font-size', 13)
    .attr('font-weight', d => d.code === state.a ? 700 : 500)
    .attr('fill', '#294d3f')
    .text(d => d.park);

  svg.selectAll('.bar')
    .data(state.rank)
    .join('rect')
    .attr('class', 'selectable')
    .attr('x', m.l)
    .attr('y', d => y(d.code))
    .attr('width', d => s(d.visits) - m.l)
    .attr('height', y.bandwidth())
    .attr('rx', 2)
    .attr('fill', d => d.code === state.a ? C.amber : C.pine)
    .on('mousemove', (event, d) => {
      showTip(
        event,
        `<strong>${d.park} NP</strong><br>${fmt(d.visits)} recreation visits<br><small>2025 · click to compare history</small>`
      );
    })
    .on('mouseleave', hideTip)
    .on('click', (event, d) => {
  state.a = d.code;
  document.querySelector('#park-a').value = d.code;
  updateSelection();

  document.querySelector('#change').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
});

  svg.selectAll('.values')
    .data(state.rank)
    .join('text')
    .attr('x', d => s(d.visits) + 10)
    .attr('y', d => y(d.code) + y.bandwidth() / 2 + 4)
    .attr('font-size', 12)
    .attr('fill', '#2d5645')
    .attr('font-weight', 700)
    .text(d => vFmt(d.visits));
}

function treemapChart() {
  const w = 520;
  const h = 300;
  const svg = svgAt('treemap-chart', w, h);

  const root = d3.hierarchy({
    children: state.rank.map(d => ({
      ...d,
      value: d.visits
    }))
  })
    .sum(d => d.value || 0)
    .sort((a, b) => b.value - a.value);

  d3.treemap()
    .size([w, h])
    .paddingInner(3)
    .round(true)(root);

  const g = svg.selectAll('.leaf')
    .data(root.leaves())
    .join('g')
    .attr('class', 'leaf selectable')
    .attr('transform', d => `translate(${d.x0},${d.y0})`);

  g.append('rect')
    .attr('width', d => Math.max(0, d.x1 - d.x0))
    .attr('height', d => Math.max(0, d.y1 - d.y0))
    .attr('fill', (d, i) =>
      i === 0
        ? '#2d604e'
        : ['#6a9a7e', '#88b09a', '#436b59', '#b6cfb9', '#6b8b79'][i % 5]
    );

  g.append('text')
    .attr('x', 9)
    .attr('y', 20)
    .attr('fill', '#fff')
    .attr('font-size', d => d.x1 - d.x0 < 100 ? 10 : 13)
    .attr('font-weight', 700)
    .text(d => {
  if (d.x1 - d.x0 < 60) return '';

  if (d.data.park === 'Grand Canyon') return 'Grand Cyn.';
  if (d.data.park === 'Grand Teton') return 'Grand Teton';

  return d.data.park.split(' ')[0];
});

  g.append('text')
    .attr('x', 9)
    .attr('y', 38)
    .attr('font-size', 11)
    .attr('fill', '#ebf1e8')
    .text(d =>
      d.x1 - d.x0 < 68 ? '' : vFmt(d.value)
    );

  g.on('mousemove', (event, d) => {
    showTip(
      event,
      `<strong>${d.data.park} NP</strong><br>${fmt(d.value)} visits<br>${(100 * d.value / root.value).toFixed(1)}% of top-ten total`
    );
  })
    .on('mouseleave', hideTip)
    .on('click', (event, d) => {
      state.a = d.data.code;
      document.querySelector('#park-a').value = d.data.code;
      updateSelection();
    });
}

function annualRow(code, year) {
  return state.annual.find(
    d => d.code === code && d.year === year
  );
}

function monthlyRow(code, year, month) {
  return state.monthly.find(
    d => d.code === code && d.year === year && d.month === month
  );
}

function trendChart() {
  if (!state.ready) {
    return note(
      'trends-chart',
      'Download real 2016–2025 monthly data using the included script, then reload this page.'
    );
  }

  const w = 1040;
  const h = 435;
  const m = { top: 38, right: 48, bottom: 55, left: 80 };

  const a = state.annual.filter(d => d.code === state.a);
  const b = state.annual.filter(d => d.code === state.b);

  const ymax = d3.max([...a, ...b], d => d.visits) * 1.2;

  const x = d3.scaleLinear()
    .domain([2016, 2025])
    .range([m.left, w - m.right]);

  const y = d3.scaleLinear()
    .domain([0, ymax])
    .nice()
    .range([h - m.bottom, m.top]);

  const svg = svgAt('trends-chart', w, h);

  svg.append('g')
    .selectAll('line')
    .data(y.ticks(5))
    .join('line')
    .attr('x1', m.left)
    .attr('x2', w - m.right)
    .attr('y1', y)
    .attr('y2', y)
    .attr('stroke', C.grid);

  svg.append('rect')
    .attr('x', x(2019.62))
    .attr('y', m.top)
    .attr('width', x(2020.42) - x(2019.62))
    .attr('height', h - m.bottom - m.top)
    .attr('fill', '#dfebdf')
    .attr('opacity', .55);

  tspanText(svg, x(2020), m.top - 12, '2020', '#chart-year');

  svg.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${h - m.bottom})`)
    .call(
      d3.axisBottom(x)
        .tickValues(d3.range(2016, 2026))
        .tickFormat(d3.format('d'))
        .tickSizeOuter(0)
    );

  svg.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(${m.left},0)`)
    .call(
      d3.axisLeft(y)
        .ticks(5)
        .tickFormat(vFmt)
    );

  const line = d3.line()
    .x(d => x(d.year))
    .y(d => y(d.visits));

  for (const [s, color] of [[a, C.pine], [b, C.amber]]) {
    svg.append('path')
      .datum(s)
      .attr('d', line)
      .attr('fill', 'none')
      .attr('stroke', color)
      .attr('stroke-width', 3.2);

    svg.append('g')
      .selectAll('circle')
      .data(s)
      .join('circle')
      .attr('cx', d => x(d.year))
      .attr('cy', d => y(d.visits))
      .attr('r', 5)
      .attr('fill', color)
      .attr('stroke', 'white')
      .attr('stroke-width', 2)
      .on('mousemove', (event, d) => {
        showTip(
          event,
          `<strong>${parkName(d.code)}</strong><br>${d.year}: ${fmt(d.visits)} visits`
        );
      })
      .on('mouseleave', hideTip);
  }

  const a0 = annualRow(state.a, 2016);
  const a1 = annualRow(state.a, 2025);
  const b0 = annualRow(state.b, 2016);
  const b1 = annualRow(state.b, 2025);

  if (a0 && a1 && b0 && b1) {
    const p1 = 100 * (a1.visits / a0.visits - 1);
    const p2 = 100 * (b1.visits / b0.visits - 1);

    d3.select('#trend-insight').text(
      `${parkName(state.a)}: ${pct(p1)}% between 2016 and 2025. ${parkName(state.b)}: ${pct(p2)}% over the same period. These are visit counts, not distinct people.`
    );
  }
}

function scatterChart() {
  if (!state.ready) {
    return note(
      'scatter-chart',
      'The 2016 baseline is needed to calculate each park’s percentage change.'
    );
  }

  const pts = state.rank.map(r => ({
    code: r.code,
    park: r.park,
    visits: r.visits,
    growth: 100 * (
      annualRow(r.code, 2025).visits /
      annualRow(r.code, 2016).visits - 1
    )
  }));

  const w = 1040;
  const h = 450;
  const m = { t: 36, r: 38, b: 75, l: 95 };

  const x = d3.scaleLinear()
    .domain([0, d3.max(pts, d => d.visits) * 1.12])
    .range([m.l, w - m.r]);

  const min = d3.min(pts, d => d.growth);
  const max = d3.max(pts, d => d.growth);

  const y = d3.scaleLinear()
    .domain([Math.min(-10, min - 10), Math.max(15, max + 10)])
    .nice()
    .range([h - m.b, m.t]);

  const svg = svgAt('scatter-chart', w, h);

  svg.append('g')
    .selectAll('line')
    .data(y.ticks(6))
    .join('line')
    .attr('x1', m.l)
    .attr('x2', w - m.r)
    .attr('y1', y)
    .attr('y2', y)
    .attr('stroke', C.grid);

  svg.append('line')
    .attr('x1', m.l)
    .attr('x2', w - m.r)
    .attr('y1', y(0))
    .attr('y2', y(0))
    .attr('stroke', '#d6a47d')
    .attr('stroke-dasharray', '5 5');

  svg.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(0,${h - m.b})`)
    .call(
      d3.axisBottom(x)
        .ticks(6)
        .tickFormat(vFmt)
    );

  svg.append('g')
    .attr('class', 'axis')
    .attr('transform', `translate(${m.l},0)`)
    .call(
      d3.axisLeft(y)
        .ticks(6)
        .tickFormat(d => `${d}%`)
    );

  tspanText(
    svg,
    (w + m.l - m.r) / 2,
    h - 23,
    '2025 recreation visits',
    'chart-axis-title'
  ).attr('text-anchor', 'middle');

  tspanText(
    svg,
    12,
    20,
    '% change 2016 → 2025',
    'chart-axis-title'
  );

  svg.selectAll('circle.point')
    .data(pts)
    .join('circle')
    .attr('class', 'point selectable')
    .attr('cx', d => x(d.visits))
    .attr('cy', d => y(d.growth))
    .attr('r', d => d.code === state.a ? 12 : 9)
    .attr('fill', d => d.code === state.a ? C.amber : C.pine)
    .attr('fill-opacity', .83)
    .attr('stroke', 'white')
    .attr('stroke-width', 2)
    .on('mousemove', (event, d) => {
      showTip(
        event,
        `<strong>${d.park}</strong><br>2025: ${fmt(d.visits)} visits<br>2016–25: ${pct(d.growth)}%`
      );
    })
    .on('mouseleave', hideTip)
    .on('click', (event, d) => {
      state.a = d.code;
      document.querySelector('#park-a').value = d.code;
      updateSelection();
    });

  const labelCodes = new Set([
    'GRSM', 'ZION', state.a, 'GLAC'
  ]);

  svg.selectAll('.sc-label')
    .data(pts.filter(d => labelCodes.has(d.code)))
    .join('text')
    .attr('x', d => x(d.visits) + 13)
    .attr('y', d => y(d.growth) - 10)
    .attr('font-size', 11)
    .attr('fill', '#315747')
    .text(d => d.park);
}

function heatmapChart() {
  if (!state.ready) {
    return note(
      'heatmap-chart',
      'Monthly figures are required. The NPS data-loading script creates the verified CSV.'
    );
  }

  const w = 1040;
  const h = 425;
  const m = { t: 50, r: 30, b: 10, l: 220 };

  const svg = svgAt('heatmap-chart', w, h);

  const x = d3.scaleBand()
    .domain(d3.range(1, 13))
    .range([m.l, w - m.r])
    .padding(.07);

  const y = d3.scaleBand()
    .domain(state.rank.map(d => d.code))
    .range([m.t, h - m.b])
    .padding(.1);

  const rows = state.rank.flatMap(r => {
    const months = d3.range(1, 13).map(m =>
      monthlyRow(r.code, state.heatYear, m)
    );

    const peak = d3.max(months, d => d?.visits || 0);

    return months.map(d => ({
      ...d,
      ratio: peak ? d.visits / peak : 0,
      peak
    }));
  });

  const color = d3.scaleSequential()
    .domain([0, 1])
    .interpolator(
      d3.interpolateRgbBasis([
        '#eef2e7',
        '#c0d7c3',
        '#76a98a',
        '#235a45'
      ])
    );

  svg.selectAll('.month-label')
    .data(d3.range(12))
    .join('text')
    .attr('x', d => x(d + 1) + x.bandwidth() / 2)
    .attr('y', 29)
    .attr('text-anchor', 'middle')
    .attr('font-size', 12)
    .attr('fill', '#61756a')
    .text(d => MONTHS[d]);

  svg.selectAll('.park-label')
    .data(state.rank)
    .join('text')
    .attr('x', m.l - 15)
    .attr('y', d => y(d.code) + y.bandwidth() / 2 + 4)
    .attr('text-anchor', 'end')
    .attr('font-size', 12)
    .attr('fill', '#345948')
    .text(d => d.park);

  svg.selectAll('.heat')
    .data(rows)
    .join('rect')
    .attr('x', d => x(d.month))
    .attr('y', d => y(d.code))
    .attr('width', x.bandwidth())
    .attr('height', y.bandwidth())
    .attr('fill', d => color(d.ratio))
    .attr('stroke', '#f4f4ee')
    .attr('stroke-width', 1)
    .on('mousemove', (event, d) => {
      showTip(
        event,
        `<strong>${d.park}</strong><br>${MONTHS[d.month - 1]} ${d.year}: ${fmt(d.visits)} visits<br><small>${Math.round(d.ratio * 100)}% of this park's busiest month</small>`
      );
    })
    .on('mouseleave', hideTip);
}

function fingerprintsChart() {
  if (!state.ready) {
    return note(
      'fingerprints-chart',
      'To make fair month-by-month comparisons between 2016 and 2025, the verified NPS monthly data must be loaded.'
    );
  }

  const codes = ['GRSM', 'YELL', 'GRCA', 'ACAD'];
  const w = 1040;
  const h = 350;

  const svg = svgAt('fingerprints-chart', w, h);

  codes.forEach((code, i) => {
    const cx = 130 + 260 * i;
    const cy = 161;
    const outer = 93;

    const mons16 = d3.range(1, 13).map(m =>
      monthlyRow(code, 2016, m)
    );

    const mons25 = d3.range(1, 13).map(m =>
      monthlyRow(code, 2025, m)
    );

    const sum16 = d3.sum(mons16, d => d.visits);
    const sum25 = d3.sum(mons25, d => d.visits);

    const shares16 = mons16.map(d => d.visits / sum16);
    const shares25 = mons25.map(d => d.visits / sum25);

    const maxShare = d3.max([...shares16, ...shares25]);

    const r = d3.scaleLinear()
      .domain([0, maxShare])
      .range([26, outer]);

    const g = svg.append('g')
      .attr('transform', `translate(${cx},${cy})`);

    [45, 72, 93].forEach(rad => {
      g.append('circle')
        .attr('r', rad)
        .attr('fill', 'none')
        .attr('stroke', '#e5ebdd');
    });

    // Compare the monthly patterns for 2016 and 2025
    for (let m = 0; m < 12; m++) {
      const theta = (m + .5) * Math.PI * 2 / 12 - Math.PI / 2;

      const r25 = r(shares25[m]);
      const r16 = r(shares16[m]);

      const delta = shares25[m] - shares16[m];

      const fill = d3.interpolateRgb(
        '#a6c7b2',
        '#245a46'
      )(Math.min(1, .45 + Math.abs(delta) * 12));

      g.append('path')
        .attr(
          'd',
          d3.arc()
            .innerRadius(24)
            .outerRadius(r25)
            .startAngle(m * 2 * Math.PI / 12 + .025)
            .endAngle((m + 1) * 2 * Math.PI / 12 - .025)()
        )
        .attr('fill', fill)
        .attr('fill-opacity', .88)
        .on('mousemove', event => {
          showTip(
            event,
            `<strong>${parkName(code)} · ${MONTHS[m]}</strong><br>2025: ${(shares25[m] * 100).toFixed(1)}% (${fmt(mons25[m].visits)} visits)<br>2016: ${(shares16[m] * 100).toFixed(1)}% (${fmt(mons16[m].visits)} visits)<br>Change: ${pct(delta * 100)} percentage points`
          );
        })
        .on('mouseleave', hideTip);

      g.append('circle')
        .attr('cx', Math.cos(theta) * r16)
        .attr('cy', Math.sin(theta) * r16)
        .attr('r', 3)
        .attr('fill', C.amber)
        .attr('stroke', '#fff8ed')
        .attr('stroke-width', .8);

      if (m % 3 === 0) {
        const tx = Math.cos(theta) * (outer + 19);
        const ty = Math.sin(theta) * (outer + 19);

        g.append('text')
          .attr('x', tx)
          .attr('y', ty + 3)
          .attr('text-anchor', 'middle')
          .attr('font-size', 10)
          .attr('fill', '#708277')
          .text(MONTHS[m]);
      }
    }

    g.append('circle')
      .attr('r', 23)
      .attr('fill', '#1c4739');

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '-.1em')
      .attr('font-weight', '700')
      .attr('font-size', 9)
      .attr('fill', '#fff')
      .text(vFmt(sum25));

    g.append('text')
      .attr('text-anchor', 'middle')
      .attr('dy', '1em')
      .attr('font-size', 7.5)
      .attr('fill', '#c1dbc8')
      .text('2025 visits');

    svg.append('text')
      .attr('x', cx)
      .attr('y', 310)
      .attr('text-anchor', 'middle')
      .attr('font-weight', 700)
      .attr('fill', '#284e40')
      .attr('font-size', 14)
      .text(parkName(code));
  });
}

function dynamics() {
  if (!state.ready) {
    return;
  }

  const monthly25 = state.monthly.filter(d => d.year === 2025);

  const peaks = state.rank.map(r => ({
    park: r.park,
    peak: d3.greatest(
      monthly25.filter(d => d.code === r.code),
      d => d.visits
    )
  }));

  const most = d3.greatest(
    peaks,
    d => d.peak?.visits || 0
  );

  d3.select('#season-conclusion').text(
    `The busiest month for ${most.park} in 2025 was ${MONTHS[most.peak.month - 1]}, with ${fmt(most.peak.visits)} recreation visits. Each park has its own seasonal pattern, which can be explored using the heatmap and fingerprints.`
  );
}

function updateSelection() {
  rankChart();
  trendChart();
  scatterChart();
}

function initControls() {
  for (const id of ['park-a', 'park-b']) {
    const select = d3.select('#' + id);

    select.selectAll('option')
      .data(state.rank)
      .join('option')
      .attr('value', d => d.code)
      .text(d => d.park);

    select.property(
      'value',
      id === 'park-a' ? state.a : state.b
    );
  }

  d3.select('#park-a').on('change', event => {
    state.a = event.target.value;
    updateSelection();
  });

  d3.select('#park-b').on('change', event => {
    state.b = event.target.value;
    trendChart();
  });

  d3.select('#heat-year')
    .selectAll('option')
    .data(d3.range(2025, 2015, -1))
    .join('option')
    .attr('value', d => d)
    .text(d => d);

  d3.select('#heat-year')
    .property('value', state.heatYear)
    .on('change', event => {
      state.heatYear = Number(event.target.value);
      heatmapChart();
    });

  // Save the chart as an SVG file
  d3.selectAll('[data-save]').on('click', event => {
    const id = event.currentTarget.dataset.save;
    const svg = document.querySelector('#' + id + ' svg');

    if (!svg) {
      return alert(
        'Load real monthly data to create this chart first.'
      );
    }

    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

    const xml = '<?xml version="1.0" encoding="UTF-8"?>\n' +
      new XMLSerializer().serializeToString(clone);

    const url = URL.createObjectURL(
      new Blob([xml], {
        type: 'image/svg+xml;charset=utf-8'
      })
    );

    const a = document.createElement('a');

    a.href = url;
    a.download = id + '.svg';
    a.click();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

async function init() {
  const status = d3.select('#data-status');

  try {
    const rank = await d3.csv(
      'data/rankings_2025.csv',
      d => ({
        code: d.code,
        park: d.park,
        state: d.state,
        visits: Number(d.recreation_visits)
      })
    );

    if (
      rank.length !== 10 ||
      rank.some(d => !d.code || !Number.isFinite(d.visits))
    ) {
      throw Error('rankings_2025.csv invalid');
    }

    state.rank = rank;

    initControls();
    rankChart();
    treemapChart();

    try {
      const month = await d3.csv(
        'data/park_monthly.csv',
        d => ({
          code: d.code,
          park: d.park,
          year: +d.year,
          month: +d.month,
          visits: +d.recreation_visits
        })
      );

      if (month.length !== 1200) {
        throw Error(
          `expected 1200 monthly rows, got ${month.length}`
        );
      }

      const seen = new Set();

      for (const d of month) {
        const k = `${d.code}:${d.year}:${d.month}`;

        if (
          seen.has(k) ||
          !state.rank.some(r => r.code === d.code) ||
          d.year < 2016 ||
          d.year > 2025 ||
          d.month < 1 ||
          d.month > 12 ||
          !Number.isInteger(d.visits) ||
          d.visits < 0
        ) {
          throw Error(`invalid/duplicate row ${k}`);
        }

        seen.add(k);
      }

      state.monthly = month;

      state.annual = d3.rollups(
        month,
        v => ({
          visits: d3.sum(v, d => d.visits),
          months: v.length
        }),
        d => d.code,
        d => d.year
      ).flatMap(([code, years]) =>
        years.map(([year, v]) => ({
          code,
          year,
          visits: v.visits,
          months: v.months
        }))
      );

      if (
        state.annual.length !== 100 ||
        state.annual.some(d => d.months !== 12)
      ) {
        throw Error('incomplete years');
      }

      for (const r of state.rank) {
        if (
          state.annual.find(
            d => d.code === r.code && d.year === 2025
          )?.visits !== r.visits
        ) {
          throw Error(`2025 total mismatch for ${r.code}`);
        }
      }

      state.ready = true;

      status
        .attr('class', 'data-status ready')
        .text(
          '✓ Verified NPS monthly data loaded: 1,200 real park-month observations, 2016–2025. All 2025 park totals match the official rankings.'
        );

    } catch (e) {
      state.ready = false;

      console.warn(
        'Monthly data unavailable or invalid:',
        e.message
      );

      status
        .attr('class', 'data-status needs-data')
        .text(
          '2025 rankings loaded. Full interactive charts need data/park_monthly.csv. Open a terminal in this project, run: node scripts/fetch-data.mjs, then refresh the page. Detail: ' + e.message
        );
    }

    trendChart();
    scatterChart();
    heatmapChart();
    fingerprintsChart();
    dynamics();

  } catch (e) {
    status
      .attr('class', 'data-status needs-data')
      .text('Data error: ' + e.message);

    console.error(e);
  }
}

if (typeof d3 === 'undefined') {
  document.querySelector('#data-status').textContent =
    'D3.js did not load. Please connect to the internet so the D3 library can load from the CDN.';
} else {
  init();
}

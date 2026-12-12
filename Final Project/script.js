

mapboxgl.accessToken = 'pk.eyJ1IjoiYmVubGl1OTIiLCJhIjoiY211d3ptZzA1MDJoMDM0b2xvdDQwb2plZyJ9.7vN74C3GF6W7YOVJLNmNlw';

const map = new mapboxgl.Map({
    container: 'map',
    style: 'mapbox://styles/mapbox/light-v11',
    center: [-122.335, 47.615],
    zoom: 11,
    projection: 'mercator'
});

map.addControl(new mapboxgl.NavigationControl());

map.addControl(new mapboxgl.ScaleControl({
    unit: 'metric'
}));

map.on('load', async function() {

        function updateLegend() {
        const zoom = map.getZoom();

        document.getElementById('density-legend')
            .style.display = zoom < 15 ? 'block' : 'none';

        document.getElementById('severity-legend')
            .style.display = zoom >= 14 ? 'block' : 'none';
    }

    map.on('zoom', updateLegend);

    updateLegend();

    const data = await d3.json('./data/collisions.geojson');

    data.features.forEach(feature => {
    const p = feature.properties;
    const severity = (p.severity || '').toLowerCase();

    if (severity.includes('fatal')) {
        p.category = 'Fatal';
    } else if (severity.includes('serious')) {
        p.category = 'Serious Injury';
    } else if (severity.includes('injury')) {
        p.category = 'Injury';
    } else if (severity.includes('property damage')) {
        p.category = 'Property Damage';
    } else {
        p.category = 'Unknown';
    }
});

console.log(d3.rollup(
    data.features, d => d.length,
    d => d.properties.category
));

    map.addSource('boundary', {
        type: 'geojson',
        data: './data/seattle_boundary.geojson'
    });

    const bounds = new mapboxgl.LngLatBounds();

    data.features.forEach(feature => {
        bounds.extend(feature.geometry.coordinates);
    });

    map.fitBounds(bounds, {
        padding: 40,
        duration: 0,
        maxZoom: 12
    });

    map.addLayer({
        id: 'boundary-fill',
        type: 'fill',
        source: 'boundary',
        paint: {
            'fill-color': '#64748b',
            'fill-opacity': 0.06
        }
    });

    map.addLayer({
        id: 'boundary-line',
        type: 'line',
        source: 'boundary',
        paint: {
            'line-color': '#64748b',
            'line-width': 1.5
        }
    });

    map.addSource('collisions', {
        type: 'geojson',
        data: data
    });

    
    // Collision heatmap

    map.addLayer({
        id: 'collision-heatmap',
        type: 'heatmap',
        source: 'collisions',
        maxzoom: 15,
        paint: {
            'heatmap-weight': 0.12,

            'heatmap-intensity': [
            'interpolate', ['linear'], ['zoom'],
            10, 0.4,
            12, 0.7,
            15, 1.2
        ],

            'heatmap-color': [
            'interpolate', ['linear'], ['heatmap-density'],
            0, 'rgba(255,237,160,0)',
            0.2, '#ffeda0',
            0.4, '#feb24c',
            0.6, '#fc4e2a',
            0.8, '#e31a1c',
            1, '#800026'
            ],

            'heatmap-radius': [
            'interpolate', ['linear'], ['zoom'],
            10, 6,
            12, 10,
            15, 18
            ],

            'heatmap-opacity': [
            'interpolate', ['linear'], ['zoom'],
            13, 0.9,
            15, 0
            ]
        }
    });


    // Individual collision points
    map.addLayer({
        id: 'collision-points',
        type: 'circle',
        source: 'collisions',
        minzoom: 14,
        paint: {
            'circle-radius': [
                'interpolate', ['linear'], ['zoom'],
                13, 2,
                18, 6
            ],
            'circle-color': [
            'match', ['get', 'category'],
            'Property Damage', '#facc15',
            'Injury', '#f97316',
            'Serious Injury', '#dc2626',
            'Fatal', '#7f1d1d',
            '#9ca3af'
            ],
            'circle-stroke-color': '#ffffff',
            'circle-stroke-width': 0.5,
            'circle-opacity': [
                'interpolate', ['linear'], ['zoom'],
                13, 0,
                15, 0.8
            ]
        }
    });


    map.on('mouseenter', 'collision-points', () => {
            map.getCanvas().style.cursor = 'pointer';
        });

        map.on('mouseleave', 'collision-points', () => {
            map.getCanvas().style.cursor = '';
        });

        map.on('click', 'collision-points', event => {
            if (map.getZoom() < 10) return;
            const feature = event.features[0];
            const p = feature.properties;

            const content = document.createElement('div');
            content.style.whiteSpace = 'pre-line';

            content.textContent = [
                'Collision Details',
                `Location: ${p.LOCATION || 'Unknown'}`,
                `Date: ${p.INCDATE || 'Unknown'}`,
                `Severity: ${p.category}`,
                `Weather: ${p.WEATHER || 'Unknown'}`,
                `Road Condition: ${p.ROADCOND || 'Unknown'}`,
                `Injuries: ${p.INJURIES ?? 'Unknown'}`,
                `Fatalities: ${p.FATALITIES ?? 'Unknown'}`
            ].join('\n');

            new mapboxgl.Popup()
                .setLngLat(feature.geometry.coordinates)
                .setDOMContent(content)
                .addTo(map);
        });


            function updateChart(features) {

                const years = d3.range(2021, 2026);

                const counts = d3.rollup(
                    features,
                    d => d.length,
                    d => Number(d.properties.year)
                );

                const series = years.map(year => ({
                    year: year,
                    count: counts.get(year) || 0
                }));

                d3.select('#collision-chart').selectAll('*').remove();

                const svg = d3.select('#collision-chart')
                    .append('svg')
                    .attr('viewBox', '0 0 300 220');

                const x = d3.scaleBand()
                    .domain(years)
                    .range([45, 290])
                    .padding(0.25);

                const y = d3.scaleLinear()
                    .domain([0, d3.max(series, d => d.count) || 1])
                    .nice()
                    .range([185, 20]);

                svg.append('g')
                    .attr('transform', 'translate(0,185)')
                    .call(d3.axisBottom(x).tickFormat(d3.format('d')));

                svg.append('g')
                    .attr('transform', 'translate(45,0)')
                    .call(d3.axisLeft(y).ticks(5));

                svg.selectAll('rect')
                    .data(series)
                    .join('rect')
                    .attr('x', d => x(d.year))
                    .attr('y', d => y(d.count))
                    .attr('width', x.bandwidth())
                    .attr('height', d => 185 - y(d.count))
                    .attr('fill', '#ffb547')
                    .append('title')
                    .text(d => `${d.year}: ${d.count.toLocaleString()} records`);
            }


            function updateHotspots(features) {

                const valid = features.filter(d => {
                    const location = d.properties.LOCATION;

                    return location &&
                        !['UNKNOWN', 'N/A'].includes(
                            location.trim().toUpperCase()
                        ) &&
                        location.trim() !== '';
                });

                const grouped = d3.group(
                    valid,
                    d => d.properties.LOCATION.trim().toUpperCase()
                );

                const hotspots = Array.from(
                    grouped, ([location, records]) => ({
                        location: location,
                        count: records.length,
                        coordinates: records[0].geometry.coordinates
                    })
                )
                .sort((a, b) => b.count - a.count)
                .slice(0, 10);

                const maxCount = d3.max(hotspots, d => d.count) || 1;

                const chart = d3.select('#hotspot-chart');

                chart.selectAll('*').remove();

                if (!hotspots.length) {
                    chart.append('p').text('No matching locations.');
                    return;
                }

                const rows = chart.selectAll('.hotspot-row')
                    .data(hotspots)
                    .join('div')
                    .attr('class', 'hotspot-row')
                    .attr('tabindex', 0)
                    .attr('role', 'button');

                const labels = rows.append('div')
                    .attr('class', 'hotspot-label');

                labels.append('span')
                    .text((d, i) => `${i + 1}. ${d.location}`);

                labels.append('strong')
                    .text(d => d.count.toLocaleString());

                rows.append('div')
                    .attr('class', 'hotspot-track')
                    .append('div')
                    .attr('class', 'hotspot-bar')
                    .style('width', d => `${d.count / maxCount * 100}%`);

                function zoomToHotspot(d) {
                    map.flyTo({
                        center: d.coordinates,
                        zoom: 16,
                        duration: 1500
                    });
                }

                rows.on('click', (event, d) => zoomToHotspot(d));

                rows.on('keydown', (event, d) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        zoomToHotspot(d);
                    }
                });
            }


            // Supplementary collision maps

            const miniMaps = [
                {
                    id: 'pedestrian-map',
                    field: 'PEDCOUNT',
                    color: '#dc2626',
                    countId: 'pedestrian-count'
                },
                {
                    id: 'cyclist-map',
                    field: 'PEDCYLCOUNT',
                    color: '#0284c7',
                    countId: 'cyclist-count'
                }
            ];

            const comparisonBounds = new mapboxgl.LngLatBounds();

            data.features.forEach(feature => {
                comparisonBounds.extend(feature.geometry.coordinates);
            });

            miniMaps.forEach(item => {

                item.features = [];
                item.ready = false;

                item.map = new mapboxgl.Map({
                    container: item.id,
                    style: 'mapbox://styles/mapbox/light-v11',
                    projection: 'mercator',
                    bounds: comparisonBounds,
                    fitBoundsOptions: { padding: 12 },
                    scrollZoom: false
                });

                item.map.on('load', () => {

                    item.map.addSource('collisions', {
                        type: 'geojson',
                        data: {
                            type: 'FeatureCollection',
                            features: item.features
                        }
                    });

                    item.map.addLayer({
                        id: 'collision-points',
                        type: 'circle',
                        source: 'collisions',
                        paint: {
                            'circle-radius': 2.5,
                            'circle-color': item.color,
                            'circle-opacity': 0.7
                        }
                    });

                    item.ready = true;
                });
            });


            function updateSupplementaryMaps(features) {

                miniMaps.forEach(item => {

                    item.features = features.filter(
                        d => Number(d.properties[item.field]) > 0
                    );

                    document.getElementById(item.countId)
                        .textContent = item.features.length.toLocaleString();

                    if (item.ready) {

                        item.map.getSource('collisions').setData({
                            type: 'FeatureCollection',
                            features: item.features
                        });

                    }
                });
            }

        

    function updateDashboard() {

        const year = document.getElementById('year-filter').value;

        const severity =
            document.getElementById('severity-filter').value;

        const filtered = data.features.filter(feature => {

            const p = feature.properties;

            return (
                (year === 'All' || Number(p.year) === Number(year)) &&
                (severity === 'All' || p.category === severity)
            );
        });

        map.getSource('collisions').setData({
            type: 'FeatureCollection',
            features: filtered
        });

        document.getElementById('collision-count')
            .textContent = filtered.length.toLocaleString();

        updateChart(filtered);
        updateHotspots(filtered);
        updateSupplementaryMaps(filtered);
    }

    document.getElementById('year-filter')
        .addEventListener('change', updateDashboard);

    document.getElementById('severity-filter')
        .addEventListener('change', updateDashboard);

    document.getElementById('reset-filter')
        .addEventListener('click', () => {

            document.getElementById('year-filter').value = 'All';

            document.getElementById('severity-filter').value = 'All';

            updateDashboard();
        });

    updateDashboard();


    });

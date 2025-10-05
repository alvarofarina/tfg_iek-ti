// --- CONFIGURACIÓN ---
const brokerIp = "34.9.130.38";
const brokerPort = 9001;
const topic = "estaciones/+/data";

// --- DEFINICIÓN DE COLORES ---
const COLOR_GREEN = '#28a745';
const COLOR_YELLOW = '#ffc107';
const COLOR_RED = '#dc3545';
const COLOR_CELESTE = '#17a2b8';
const COLOR_ORANGE = '#fd7e14';

// --- LÓGICA DE SELECCIÓN DE COLOR ---
function getPm25Color(value) {
    if (value <= 15) return COLOR_GREEN;
    if (value <= 35) return COLOR_YELLOW;
    return COLOR_RED;
}
function getPm10Color(value) {
    if (value <= 45) return COLOR_GREEN;
    if (value <= 75) return COLOR_YELLOW;
    return COLOR_RED;
}
function getTemperaturaColor(value) {
    if (value < 15) return COLOR_CELESTE;
    if (value <= 25) return COLOR_GREEN;
    return COLOR_ORANGE;
}

const colorFunctions = {
    'pm25': getPm25Color,
    'pm10': getPm10Color,
    'temperatura': getTemperaturaColor
};

const charts = {}; // Almacén para los objetos de las gráficas

// --- LÓGICA DE MQTT ---
const client = new Paho.MQTT.Client(brokerIp, brokerPort, "dashboard-" + Date.now());
client.onConnectionLost = onConnectionLost;
client.onMessageArrived = onMessageArrived;

function onConnect() {
    console.log("¡Conectado al broker MQTT para actualizaciones en tiempo real!");
    client.subscribe(topic);
}

function onConnectFailure(response) {
    console.error("Fallo al conectar con MQTT: " + response.errorMessage);
}

function onConnectionLost(responseObject) {
    if (responseObject.errorCode !== 0) {
        console.log("Conexión MQTT perdida: " + responseObject.errorMessage);
    }
}

function onMessageArrived(message) {
    console.log(`Mensaje MQTT recibido en el tema: ${message.destinationName}`);
    const topicParts = message.destinationName.split('/');
    if (topicParts.length !== 3 || topicParts[0] !== 'estaciones' || topicParts[2] !== 'data') return;

    const stationId = topicParts[1];
    try {
        const payload = JSON.parse(message.payloadString);
        const timestamp = new Date().toLocaleTimeString();
        
        // Actualizar las gráficas con los nuevos datos en tiempo real
        updateChartData(charts[`${stationId}_pm25`], timestamp, payload.pm25);
        updateChartData(charts[`${stationId}_pm10`], timestamp, payload.pm10);
        updateChartData(charts[`${stationId}_temperatura`], timestamp, payload.temperatura);
    } catch (e) {
        console.error("Error al procesar mensaje MQTT JSON:", e);
    }
}

// --- LÓGICA DE LAS GRÁFICAS ---
function createChart(canvasId, yAxisLabel, metricType) {
    const ctx = document.getElementById(canvasId).getContext('2d');
    const chart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: [],
            datasets: [{
                label: yAxisLabel,
                data: [],
                fill: true,
                backgroundColor: 'rgba(0, 123, 255, 0.05)',
                pointBackgroundColor: [],
                pointBorderColor: [],
                pointRadius: 5,
                pointHoverRadius: 7,
                borderWidth: 2,
                tension: 0.3
            }]
        },
        options: {
            metricType: metricType,
            scales: { y: { beginAtZero: false, title: { display: true, text: yAxisLabel } } },
            responsive: true,
            maintainAspectRatio: true,
            plugins: { legend: { display: false } }
        }
    });
    return chart;
}

function updateChartData(chart, label, data) {
    if (!chart || data === undefined || data === null) return;

    const maxDataPoints = 20;
    const labels = chart.data.labels;
    const dataset = chart.data.datasets[0];

    labels.push(label);
    dataset.data.push(data);

    const metricType = chart.options.metricType;
    const colorFunc = colorFunctions[metricType];
    const pointColor = colorFunc ? colorFunc(data) : '#007bff';
    dataset.pointBackgroundColor.push(pointColor);
    dataset.pointBorderColor.push(pointColor);

    if (labels.length > maxDataPoints) {
        labels.shift();
        dataset.data.shift();
        dataset.pointBackgroundColor.shift();
        dataset.pointBorderColor.shift();
    }
    
    updateChartGradient(chart);
    chart.update('none');
}

function updateChartGradient(chart) {
    if (!chart) return;
    const dataset = chart.data.datasets[0];
    if (dataset.data.length > 1) {
        const gradient = chart.ctx.createLinearGradient(0, 0, chart.width, 0);
        const colorFuncForGradient = colorFunctions[chart.options.metricType] || (() => '#007bff');
        dataset.data.forEach((value, index) => {
            const position = index / (dataset.data.length - 1);
            gradient.addColorStop(position, colorFuncForGradient(value));
        });
        dataset.borderColor = gradient;
    } else if (dataset.data.length === 1) {
        dataset.borderColor = dataset.pointBackgroundColor[0];
    }
}

// --- INICIALIZACIÓN DE LA PÁGINA ---
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Crear las gráficas vacías
    initializeCharts();
    
    // 2. Cargar los datos históricos desde nuestra API
    await fetchInitialData();
    
    // 3. Conectarse a MQTT para recibir actualizaciones en tiempo real
    client.connect({ onSuccess: onConnect, onFailure: onConnectFailure });
});

function initializeCharts() {
    charts['estacion_01_pm25'] = createChart('chart_estacion_01_pm25', 'µg/m³', 'pm25');
    charts['estacion_01_pm10'] = createChart('chart_estacion_01_pm10', 'µg/m³', 'pm10');
    charts['estacion_01_temperatura'] = createChart('chart_estacion_01_temperatura', '°C', 'temperatura');
    charts['estacion_02_pm25'] = createChart('chart_estacion_02_pm25', 'µg/m³', 'pm25');
    charts['estacion_02_pm10'] = createChart('chart_estacion_02_pm10', 'µg/m³', 'pm10');
    charts['estacion_02_temperatura'] = createChart('chart_estacion_02_temperatura', '°C', 'temperatura');
}

async function fetchInitialData() {
    console.log("Pidiendo datos históricos a la API...");
    try {
        const response = await fetch('/api/datos_recientes');
        if (!response.ok) {
            console.error("Error de la API: ", response.status, response.statusText);
            alert(`Error al cargar datos históricos: ${response.statusText}. ¿Está corriendo la API (api.py)?`);
            return;
        }
        const data = await response.json();
        console.log(`Recibidos ${data.length} registros históricos.`);

        // Los datos vienen del más nuevo al más viejo, así que los invertimos para graficarlos en orden cronológico
        data.reverse();

        // Llenamos las gráficas con los datos históricos
        data.forEach(record => {
            const stationId = record.station_id;
            const timestamp = new Date(record.timestamp).toLocaleTimeString();
            updateChartData(charts[`${stationId}_pm25`], timestamp, record.pm25);
            updateChartData(charts[`${stationId}_pm10`], timestamp, record.pm10);
            updateChartData(charts[`${stationId}_temperatura`], timestamp, record.temperatura);
        });

    } catch (error) {
        console.error("No se pudo cargar los datos iniciales. Revisa si la API está corriendo y si Nginx está bien configurado.", error);
        alert("No se pudo cargar los datos iniciales. Revisa la consola (F12) para más detalles.");
    }
}
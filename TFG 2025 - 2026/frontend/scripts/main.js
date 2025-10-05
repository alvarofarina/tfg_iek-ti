// IMPORTAMOS las variables de configuración
import { brokerIp, brokerPort, topic } from './config.js';
// IMPORTAMOS las funciones para manejar las gráficas
import { createChart, updateChartData } from './chart-logic.js';

// --- ESTADO GLOBAL DE LA APLICACIÓN ---
const charts = {};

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

// Esta función es el "puente" entre MQTT y las Gráficas
function onMessageArrived(message) {
    console.log(`Mensaje MQTT recibido en el tema: ${message.destinationName}`);
    const topicParts = message.destinationName.split('/');
    if (topicParts.length !== 3 || topicParts[0] !== 'estaciones' || topicParts[2] !== 'data') return;

    const stationId = topicParts[1];
    try {
        const payload = JSON.parse(message.payloadString);
        const timestamp = new Date().toLocaleTimeString();
        
        // Llamamos a la función importada para actualizar las gráficas
        updateChartData(charts[`${stationId}_pm25`], timestamp, payload.pm25);
        updateChartData(charts[`${stationId}_pm10`], timestamp, payload.pm10);
        updateChartData(charts[`${stationId}_temperatura`], timestamp, payload.temperatura);
    } catch (e) {
        console.error("Error al procesar mensaje MQTT JSON:", e);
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
    // Usamos la función importada para crear cada gráfica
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

        data.reverse();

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
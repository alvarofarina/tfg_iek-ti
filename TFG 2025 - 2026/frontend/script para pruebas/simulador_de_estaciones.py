import paho.mqtt.client as mqtt
import time
import json
import random
from datetime import datetime, timezone

# --- CONFIGURACIÓN ---
BROKER_IP = "34.9.130.38" # Asegúrate de que tu IP esté aquí
BROKER_PORT = 1883
PUBLISH_INTERVAL = 20

TOPIC_STATION_1 = "estaciones/estacion_01/data"
TOPIC_STATION_2 = "estaciones/estacion_02/data"

# --- LÓGICA ---
def on_connect(client, userdata, flags, rc):
    if rc == 0:
        print("¡Conectado exitosamente al Broker MQTT!")
    else:
        print(f"Fallo al conectar, código de retorno: {rc}")

def generate_station_data():
    """Genera datos simulados, AÑADIENDO el timestamp en UTC."""
    data = {
        # El timestamp se genera aquí, en el origen, en formato UTC
        "timestamp": datetime.now(timezone.utc).isoformat(), 
        "pm25": round(random.uniform(5.0, 50.0), 2),
        "pm10": round(random.uniform(20.0, 100.0), 2),
        "temperatura": round(random.uniform(18.0, 35.0), 2)
    }
    return data

client = mqtt.Client(client_id="simulador_python_v2", clean_session=True)
client.on_connect = on_connect
try:
    client.connect(BROKER_IP, BROKER_PORT, 60)
except Exception as e:
    print(f"No se pudo conectar al broker. Error: {e}")
    exit()

client.loop_start()

try:
    while True:
        # Publicar datos para la Estación 1
        payload1 = json.dumps(generate_station_data())
        client.publish(TOPIC_STATION_1, payload1, retain=True)
        print(f"Publicado en {TOPIC_STATION_1}: {payload1}")

        # Publicar datos para la Estación 2
        time.sleep(1) 
        payload2 = json.dumps(generate_station_data())
        client.publish(TOPIC_STATION_2, payload2, retain=True)
        print(f"Publicado en {TOPIC_STATION_2}: {payload2}")
        
        print(f"--- Esperando {PUBLISH_INTERVAL} segundos ---")
        time.sleep(PUBLISH_INTERVAL)
except KeyboardInterrupt:
    print("\nDeteniendo el simulador...")
finally:
    client.loop_stop()
    client.disconnect()
    print("Desconectado del broker.")
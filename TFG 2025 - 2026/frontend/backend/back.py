from flask import Flask, jsonify
import sqlite3

# --- CONFIGURACIÓN ---
DB_FILE = "sensores.db" # El mismo archivo de base de datos que usa tu otro script

# --- APLICACIÓN FLASK ---
app = Flask(__name__)

def dict_factory(cursor, row):
    """Convierte las filas de la base de datos en diccionarios."""
    d = {}
    for idx, col in enumerate(cursor.description):
        d[col[0]] = row[idx]
    return d

@app.route('/api/datos_recientes', methods=['GET'])
def get_datos_recientes():
    """El endpoint de la API que la página web consultará."""
    try:
        conn = sqlite3.connect(DB_FILE)
        # Usamos dict_factory para que los resultados sean fáciles de convertir a JSON
        conn.row_factory = dict_factory
        cursor = conn.cursor()

        # Obtenemos las últimas 40 mediciones (aprox. 20 por estación)
        cursor.execute("SELECT * FROM mediciones ORDER BY timestamp DESC LIMIT 40")
        datos = cursor.fetchall()
        conn.close()

        # Devolvemos los datos en formato JSON
        return jsonify(datos)

    except Exception as e:
        # Si hay un error, lo devolvemos también como JSON para depuración
        return jsonify({"error": str(e)}), 500

# Esta parte solo se usa para pruebas. En producción usaremos Gunicorn.
if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
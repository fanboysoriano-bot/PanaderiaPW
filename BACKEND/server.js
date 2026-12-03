
require('dotenv').config();

const express = require('express');
const path = require('path');
const { MongoClient } = require('mongodb');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

const client = new MongoClient(process.env.MONGODB_URI);

let db;

app.get('/api/estado', (req, res) => {
    res.json({
        servidor: true,
        mongodb: !!db,
        mensaje: db ? 'MongoDB conectado correctamente' : 'MongoDB desconectado'
    });
});

app.get('/api/productos', async (req, res) => {
    try {
        const productos = await db.collection('productos').find({}).toArray();

        res.json(productos);
    } catch (error) {
        console.error('Error al consultar productos:', error);

        res.status(500).json({
            mensaje: 'Error al obtener los productos'
        });
    }
});

app.use(express.static(path.join(__dirname, '../FRONTEND')));

async function iniciarServidor() {
    try {
        await client.connect();

        db = client.db(process.env.DB_NAME || 'panaderia');

        console.log('MongoDB conectado correctamente');

        app.listen(PORT, '0.0.0.0', () => {
            console.log(`Servidor ejecutándose en el puerto ${PORT}`);
        });
    } catch (error) {
        console.error('Error al conectar con MongoDB:', error);
        process.exit(1);
    }
}

iniciarServidor();


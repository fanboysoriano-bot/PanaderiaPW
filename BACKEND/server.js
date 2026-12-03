
require('dotenv').config();

const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const { MongoClient } = require('mongodb');

const { createAuthRouter, authRequired } = require('./auth');
const createPedidosRouter = require('./pedidos');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json({ limit: '30kb' }));
app.use(cookieParser());

if (!process.env.MONGODB_URI) {
    throw new Error('Falta configurar MONGODB_URI');
}

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET debe tener al menos 32 caracteres');
}

const client = new MongoClient(process.env.MONGODB_URI);

let db;

app.get('/api/estado', (req, res) => {
    res.json({
        servidor: true,
        mongodb: !!db,
        mensaje: db
            ? 'MongoDB conectado correctamente'
            : 'MongoDB desconectado'
    });
});

app.get('/api/productos', async (req, res) => {
    try {
        const resultado = await db.collection('productos')
            .find({})
            .toArray();

        res.json(resultado);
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

        await db.collection('usuarios').createIndex(
            { emailNormalizado: 1 },
            {
                unique: true,
                partialFilterExpression: {
                    emailNormalizado: { $type: 'string' }
                }
            }
        );

        app.use('/api/auth', createAuthRouter(db));
        app.use('/api/pedidos', createPedidosRouter(db, authRequired));

        app.listen(PORT, '0.0.0.0', () => {
            console.log('MongoDB conectado correctamente');
            console.log(`Servidor ejecutándose en el puerto ${PORT}`);
        });

    } catch (error) {
        console.error('Error al iniciar el servidor:', error);
        process.exit(1);
    }
}

iniciarServidor();

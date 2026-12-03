
const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/', (req, res) => {
    res.json({
        proyecto: 'Panadería La Magnífica',
        mensaje: 'Servidor funcionando correctamente'
    });
});

app.get('/api/estado', (req, res) => {
    res.json({
        servidor: true,
        mongodb: false,
        mensaje: 'Servidor activo. Base de datos pendiente de conexión.'
    });
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor ejecutándose en el puerto ${PORT}`);
});

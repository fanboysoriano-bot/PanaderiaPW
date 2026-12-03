
const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.get('/api/estado', (req, res) => {
    res.json({
        servidor: true,
        mongodb: false,
        mensaje: 'Servidor funcionando correctamente'
    });
});

app.use(express.static(path.join(__dirname, '../FRONTEND')));

app.listen(PORT, '0.0.0.0', () => {
    console.log(`Servidor ejecutándose en el puerto ${PORT}`);
});

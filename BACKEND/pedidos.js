const express = require('express');
const crypto = require('crypto');
const { ObjectId } = require('mongodb');

function createPedidosRouter(db, authRequired) {
    const router = express.Router();

    const usuarios = db.collection('usuarios');
    const productos = db.collection('productos');
    const pedidos = db.collection('pedidos');

    const ENVIO_DOMICILIO = 100;

    // Registrar una nueva compra
    router.post('/', authRequired, async (req, res) => {
        try {
            const {
                items,
                tipoEntrega,
                metodoPago,
                direccion,
                pagoValidado
            } = req.body;

            if (!Array.isArray(items) || items.length === 0 || items.length > 40) {
                return res.status(400).json({
                    mensaje: 'El carrito está vacío o contiene demasiados productos'
                });
            }

            if (!['tienda', 'domicilio'].includes(tipoEntrega)) {
                return res.status(400).json({
                    mensaje: 'Selecciona un tipo de entrega válido'
                });
            }

            const cantidades = new Map();

            for (const item of items) {
                const id = String(item.productoId || '');
                const cantidad = Number(item.cantidad);

                if (
                    !ObjectId.isValid(id) ||
                    !Number.isInteger(cantidad) ||
                    cantidad < 1 ||
                    cantidad > 99
                ) {
                    return res.status(400).json({
                        mensaje: 'Hay productos o cantidades inválidas'
                    });
                }

                cantidades.set(id, (cantidades.get(id) || 0) + cantidad);
            }

            if ([...cantidades.values()].some(cantidad => cantidad > 99)) {
                return res.status(400).json({
                    mensaje: 'La cantidad máxima por producto es 99'
                });
            }

            let metodoFinal;
            let estado;
            let direccionFinal = null;

            if (tipoEntrega === 'tienda') {
                if (!['efectivo', 'tarjeta'].includes(metodoPago)) {
                    return res.status(400).json({
                        mensaje: 'Selecciona un método de pago válido'
                    });
                }

                if (metodoPago === 'tarjeta' && pagoValidado !== true) {
                    return res.status(400).json({
                        mensaje: 'Primero debes completar la validación de tarjeta'
                    });
                }

                metodoFinal = metodoPago === 'tarjeta' ? 'Tarjeta' : 'Efectivo';
                estado = metodoPago === 'tarjeta' ? 'Pagado' : 'Pendiente de pago';
            }

            if (tipoEntrega === 'domicilio') {
                if (metodoPago !== 'tarjeta' || pagoValidado !== true) {
                    return res.status(400).json({
                        mensaje: 'Debes completar el formulario de tarjeta para solicitar envío a domicilio'
                    });
                }

                const campos = [
                    'destinatario',
                    'telefono',
                    'calle',
                    'numeroExterior',
                    'colonia',
                    'codigoPostal',
                    'municipio',
                    'estado'
                ];

                for (const campo of campos) {
                    if (!String(direccion?.[campo] || '').trim()) {
                        return res.status(400).json({
                            mensaje: 'Completa todos los datos obligatorios del domicilio'
                        });
                    }
                }

                direccionFinal = {
                    destinatario: String(direccion.destinatario).trim(),
                    telefono: String(direccion.telefono).trim(),
                    calle: String(direccion.calle).trim(),
                    numeroExterior: String(direccion.numeroExterior).trim(),
                    numeroInterior: String(direccion.numeroInterior || '').trim(),
                    colonia: String(direccion.colonia).trim(),
                    codigoPostal: String(direccion.codigoPostal).trim(),
                    municipio: String(direccion.municipio).trim(),
                    estado: String(direccion.estado).trim(),
                    referencias: String(direccion.referencias || '').trim()
                };

                metodoFinal = 'Tarjeta';
                estado = 'Pagado';
            }

            const ids = [...cantidades.keys()].map(id => new ObjectId(id));
            const productosDB = await productos.find({
                _id: { $in: ids }
            }).toArray();

            if (productosDB.length !== ids.length) {
                return res.status(400).json({
                    mensaje: 'Uno o más productos ya no están disponibles'
                });
            }

            const detalleProductos = productosDB.map(producto => {
                const cantidad = cantidades.get(producto._id.toString());
                const precio = Number(producto.precio);

                if (!Number.isFinite(precio) || precio < 0) {
                    throw new Error('Precio de producto inválido');
                }

                return {
                    productoId: producto._id,
                    nombre: producto.nombre,
                    categoria: producto.categoria,
                    imagen: producto.imagen || '',
                    precioUnitario: precio,
                    cantidad,
                    subtotal: precio * cantidad
                };
            });

            const subtotal = detalleProductos.reduce(
                (total, item) => total + item.subtotal,
                0
            );

            const costoEnvio = tipoEntrega === 'domicilio' ? ENVIO_DOMICILIO : 0;
            const total = subtotal + costoEnvio;

            const usuario = await usuarios.findOne({
                _id: new ObjectId(req.user.id)
            });

            if (!usuario) {
                return res.status(404).json({
                    mensaje: 'No se encontró la cuenta del cliente'
                });
            }

            const fecha = new Date();
            const numeroOrden = `MAG-${fecha.toISOString().slice(0, 10).replace(/-/g, '')}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

            const pedido = {
                numeroOrden,
                usuarioId: usuario._id,
                cliente: {
                    nombre: usuario.nombre,
                    email: usuario.email,
                    telefono: tipoEntrega === 'domicilio'
                        ? direccionFinal.telefono
                        : usuario.telefono || ''
                },
                productos: detalleProductos,
                tipoEntrega,
                direccion: direccionFinal,
                metodoPago: metodoFinal,
                subtotal,
                costoEnvio,
                total,
                estado,
                fechaCreacion: fecha,
                archivado: false,
                fechaArchivado: null
            };

            if (tipoEntrega === 'domicilio') {
                await usuarios.updateOne(
                    { _id: usuario._id },
                    {
                        $set: {
                            direccion: direccionFinal,
                            telefono: direccionFinal.telefono,
                            fechaActualizacion: fecha
                        }
                    }
                );
            }

            const resultado = await pedidos.insertOne(pedido);
            pedido._id = resultado.insertedId;

            res.status(201).json({
                mensaje: 'Pedido registrado correctamente',
                pedido
            });
        } catch (error) {
            console.error('Error al registrar pedido:', error);
            res.status(500).json({
                mensaje: 'No se pudo registrar el pedido'
            });
        }
    });

    // Consultar todas las compras del cliente: activas e históricas
    router.get('/mis-pedidos', authRequired, async (req, res) => {
        try {
            const resultado = await pedidos.find({
                usuarioId: new ObjectId(req.user.id)
            })
                .sort({ fechaCreacion: -1 })
                .toArray();

            res.json(resultado);
        } catch (error) {
            console.error('Error al consultar pedidos:', error);
            res.status(500).json({
                mensaje: 'No se pudieron consultar tus pedidos'
            });
        }
    });

    // Archivar un pedido sin eliminarlo de MongoDB
    router.patch('/:id/archivar', authRequired, async (req, res) => {
        try {
            const { id } = req.params;

            if (!ObjectId.isValid(id)) {
                return res.status(400).json({
                    mensaje: 'El identificador del pedido no es válido'
                });
            }

            const fechaArchivado = new Date();
            const resultado = await pedidos.updateOne(
                {
                    _id: new ObjectId(id),
                    usuarioId: new ObjectId(req.user.id),
                    archivado: { $ne: true }
                },
                {
                    $set: {
                        archivado: true,
                        fechaArchivado
                    }
                }
            );

            if (resultado.matchedCount === 0) {
                const existente = await pedidos.findOne({
                    _id: new ObjectId(id),
                    usuarioId: new ObjectId(req.user.id)
                });

                if (!existente) {
                    return res.status(404).json({
                        mensaje: 'No se encontró el pedido en tu cuenta'
                    });
                }

                return res.status(409).json({
                    mensaje: 'Este pedido ya se encuentra en tu historial'
                });
            }

            res.json({
                mensaje: 'Pedido enviado al historial correctamente',
                archivado: true,
                fechaArchivado
            });
        } catch (error) {
            console.error('Error al archivar pedido:', error);
            res.status(500).json({
                mensaje: 'No se pudo archivar el pedido'
            });
        }
    });

    return router;
}

module.exports = createPedidosRouter;

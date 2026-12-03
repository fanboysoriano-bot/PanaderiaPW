
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ObjectId } = require('mongodb');

const COOKIE_NAME = 'magnifica_session';

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 7 * 24 * 60 * 60 * 1000
};

function authRequired(req, res, next) {
    const token = req.cookies?.[COOKIE_NAME];

    if (!token) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesión para continuar'
        });
    }

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        if (!ObjectId.isValid(decoded.sub)) {
            throw new Error('Identificador inválido');
        }

        req.user = { id: decoded.sub };
        next();
    } catch (error) {
        return res.status(401).json({
            mensaje: 'Tu sesión no es válida. Inicia sesión nuevamente.'
        });
    }
}

function createAuthRouter(db) {
    const router = express.Router();
    const usuarios = db.collection('usuarios');

    function crearSesion(res, usuario) {
        const token = jwt.sign(
            { sub: usuario._id.toString() },
            process.env.JWT_SECRET,
            { expiresIn: '7d' }
        );

        res.cookie(COOKIE_NAME, token, cookieOptions);
    }

    function usuarioPublico(usuario) {
        return {
            id: usuario._id.toString(),
            nombre: usuario.nombre,
            email: usuario.email,
            telefono: usuario.telefono || '',
            direccion: usuario.direccion || null
        };
    }

    router.post('/register', async (req, res) => {
        try {
            const nombre = String(req.body.nombre || '').trim();
            const email = String(req.body.email || '').trim().toLowerCase();
            const telefono = String(req.body.telefono || '').trim();
            const password = String(req.body.password || '');
            const confirmPassword = String(req.body.confirmPassword || '');

            if (!nombre || !email || !password || !confirmPassword) {
                return res.status(400).json({
                    mensaje: 'Completa todos los campos obligatorios'
                });
            }

            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
                return res.status(400).json({
                    mensaje: 'Ingresa un correo electrónico válido'
                });
            }

            if (
                password.length < 8 ||
                !/[A-Z]/.test(password) ||
                !/[a-z]/.test(password) ||
                !/[0-9]/.test(password)
            ) {
                return res.status(400).json({
                    mensaje: 'La contraseña debe tener 8 caracteres, una mayúscula, una minúscula y un número'
                });
            }

            if (password !== confirmPassword) {
                return res.status(400).json({
                    mensaje: 'Las contraseñas no coinciden'
                });
            }

            const existente = await usuarios.findOne({
                $or: [
                    { emailNormalizado: email },
                    { email: email }
                ]
            });

            if (existente) {
                return res.status(409).json({
                    mensaje: 'Este correo ya está registrado'
                });
            }

            const passwordHash = await bcrypt.hash(password, 12);

            const usuario = {
                nombre,
                email,
                emailNormalizado: email,
                telefono,
                passwordHash,
                direccion: null,
                fechaRegistro: new Date()
            };

            const resultado = await usuarios.insertOne(usuario);
            usuario._id = resultado.insertedId;

            crearSesion(res, usuario);

            res.status(201).json({
                mensaje: 'Cuenta creada correctamente',
                usuario: usuarioPublico(usuario)
            });

        } catch (error) {
            console.error('Error en registro:', error);

            if (error.code === 11000) {
                return res.status(409).json({
                    mensaje: 'Este correo ya está registrado'
                });
            }

            res.status(500).json({
                mensaje: 'No se pudo crear la cuenta'
            });
        }
    });

    router.post('/login', async (req, res) => {
        try {
            const email = String(req.body.email || '').trim().toLowerCase();
            const password = String(req.body.password || '');

            if (!email || !password) {
                return res.status(400).json({
                    mensaje: 'Ingresa tu correo y contraseña'
                });
            }

            const usuario = await usuarios.findOne({
                $or: [
                    { emailNormalizado: email },
                    { email: email }
                ]
            });

            if (!usuario || !usuario.passwordHash) {
                return res.status(401).json({
                    mensaje: 'Correo o contraseña incorrectos'
                });
            }

            const valido = await bcrypt.compare(
                password,
                usuario.passwordHash
            );

            if (!valido) {
                return res.status(401).json({
                    mensaje: 'Correo o contraseña incorrectos'
                });
            }

            crearSesion(res, usuario);

            res.json({
                mensaje: 'Inicio de sesión correcto',
                usuario: usuarioPublico(usuario)
            });

        } catch (error) {
            console.error('Error en inicio de sesión:', error);

            res.status(500).json({
                mensaje: 'No se pudo iniciar sesión'
            });
        }
    });

    router.get('/me', authRequired, async (req, res) => {
        try {
            const usuario = await usuarios.findOne({
                _id: new ObjectId(req.user.id)
            });

            if (!usuario) {
                return res.status(404).json({
                    mensaje: 'Usuario no encontrado'
                });
            }

            res.json({
                usuario: usuarioPublico(usuario)
            });

        } catch (error) {
            console.error('Error al consultar usuario:', error);

            res.status(500).json({
                mensaje: 'No se pudo consultar la sesión'
            });
        }
    });

    router.post('/logout', (req, res) => {
        res.clearCookie(COOKIE_NAME, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            path: '/'
        });

        res.json({
            mensaje: 'Sesión cerrada correctamente'
        });
    });

    return router;
}

module.exports = {
    createAuthRouter,
    authRequired
};

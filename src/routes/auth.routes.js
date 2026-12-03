const { Router } = require('express');
const controller = require('../controllers/auth.controller');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { authLimiter } = require('../middleware/rateLimit');
const {
  idParam,
  registerSchema,
  loginSchema,
  refreshSchema,
  updateMeSchema,
  changeRoleSchema,
} = require('../validators/schemas');

const router = Router();

router.post('/register', authLimiter, validate({ body: registerSchema }), controller.register);
router.post('/login', authLimiter, validate({ body: loginSchema }), controller.login);
router.post('/refresh', validate({ body: refreshSchema }), controller.refresh);
router.post('/logout', authenticate, controller.logout);
router.get('/me', authenticate, controller.me);
router.patch('/me', authenticate, validate({ body: updateMeSchema }), controller.updateMe);

// Только администратор
router.get('/users', authenticate, requireRole('admin'), controller.listUsers);
router.patch(
  '/users/:id/role',
  authenticate,
  requireRole('admin'),
  validate({ params: idParam, body: changeRoleSchema }),
  controller.changeRole
);

module.exports = router;

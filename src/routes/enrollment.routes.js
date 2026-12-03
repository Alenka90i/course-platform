const { Router } = require('express');
const controller = require('../controllers/enrollment.controller');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const {
  idParam,
  enrollmentBodySchema,
  enrollmentUpdateSchema,
  enrollmentQuerySchema,
} = require('../validators/schemas');

const router = Router();

router.use(authenticate);

router.get('/', validate({ query: enrollmentQuerySchema }), controller.listEnrollments);
router.get('/stats', requireRole('admin'), controller.enrollmentStats);
router.post('/', validate({ body: enrollmentBodySchema }), controller.createEnrollment);
router.patch('/:id', validate({ params: idParam, body: enrollmentUpdateSchema }), controller.updateEnrollment);
router.delete('/:id', validate({ params: idParam }), controller.deleteEnrollment);

module.exports = router;

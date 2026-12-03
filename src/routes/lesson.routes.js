const { Router } = require('express');
const lessonController = require('../controllers/lesson.controller');
const { authenticate, optionalAuthenticate } = require('../middleware/auth');
const { loadLesson, loadOwnedLesson } = require('../middleware/ownership');
const { validate } = require('../middleware/validate');
const { idParam, lessonUpdateSchema } = require('../validators/schemas');

const router = Router();

router.get('/:id', optionalAuthenticate, validate({ params: idParam }), loadLesson, lessonController.getLesson);
router.put(
  '/:id',
  authenticate,
  validate({ params: idParam, body: lessonUpdateSchema }),
  loadOwnedLesson,
  lessonController.updateLesson
);
router.delete('/:id', authenticate, validate({ params: idParam }), loadOwnedLesson, lessonController.deleteLesson);

module.exports = router;

import { Router } from 'express';
import {
  addNote,
  changeStatus,
  createIncident,
  deleteIncident,
  exportIncidents,
  getIncident,
  listIncidents,
  updateIncident,
} from '../controllers/incident.controller.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createIncidentSchema,
  idParamSchema,
  listQuerySchema,
  noteSchema,
  statusChangeSchema,
  updateIncidentSchema,
} from '../validators/incident.schemas.js';

const router = Router();

router.use(requireAuth); // every incident route needs a logged-in user

router.get('/', validate({ query: listQuerySchema }), listIncidents);
router.post('/', validate({ body: createIncidentSchema }), createIncident);
router.get('/export', validate({ query: listQuerySchema }), exportIncidents); // must precede /:id
router.get('/:id',validate({ params: idParamSchema }), getIncident);
router.patch('/:id', validate({ params: idParamSchema, body: updateIncidentSchema }), updateIncident);
router.delete('/:id', validate({ params: idParamSchema }), deleteIncident);
router.patch('/:id/status', validate({ params: idParamSchema, body: statusChangeSchema }), changeStatus);
router.post('/:id/notes', validate({ params: idParamSchema, body: noteSchema }), addNote);

export default router;

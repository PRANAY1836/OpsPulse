import { z } from 'zod';
import { SEVERITIES, STATUSES } from '../constants/incident.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const idParamSchema = z.object({ id: objectId });

const title = z
  .string({ error: 'Title is required' })
  .trim()
  .min(3, 'Title must be at least 3 characters')
  .max(120, 'Title must be at most 120 characters');

const description = z.string().trim().max(2000, 'Description must be at most 2000 characters');

const service = z
  .string({ error: 'Service is required' })
  .trim()
  .toLowerCase()
  .min(2, 'Service must be at least 2 characters')
  .max(50, 'Service must be at most 50 characters')
  .regex(/^[a-z0-9-]+$/, 'Service may only contain letters, numbers and hyphens');

const severity = z.enum(SEVERITIES, { error: `Severity must be one of ${SEVERITIES.join(', ')}` });

// null = explicitly unassign
const assignee = objectId.nullable();

export const createIncidentSchema = z.object({
  title,
  description: description.optional(),
  service,
  severity,
  assignee: assignee.optional(),
});

// Same fields, all optional, but at least one must be sent.
export const updateIncidentSchema = z
  .object({
    title: title.optional(),
    description: description.optional(),
    service: service.optional(),
    severity: severity.optional(),
    assignee: assignee.optional(),
  })
  .refine((data) => Object.values(data).some((value) => value !== undefined), {
    message: 'Provide at least one field to update',
  });

export const statusChangeSchema = z.object({
  status: z.enum(STATUSES, { error: `Status must be one of ${STATUSES.join(', ')}` }),
  note: z.string().trim().max(1000, 'Note must be at most 1000 characters').optional(),
});

export const noteSchema = z.object({
  message: z
    .string({ error: 'Message is required' })
    .trim()
    .min(1, 'Message cannot be empty')
    .max(1000, 'Message must be at most 1000 characters'),
});

const booleanFlag = z.enum(['true', 'false']).transform((value) => value === 'true');

export const listQuerySchema = z.object({
  status: z.enum(STATUSES).optional(),
  severity: z.enum(SEVERITIES).optional(),
  service: z.string().trim().toLowerCase().max(50).optional(),
  q: z.string().trim().max(100).optional(),
  active: booleanFlag.optional(), // true = everything except "resolved"
  assignedToMe: booleanFlag.optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  sort: z.enum(['newest', 'oldest', 'severity']).default('newest'),
});
